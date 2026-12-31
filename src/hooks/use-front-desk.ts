'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { toInputDateStr } from '@/lib/date-utils';

// Data for the front desk workspace (item 028): the patient the desk has
// selected, what they owe, and what they have booked for today.
//
// Every key starts with 'front-desk', so the queue's own refresh
// (invalidateQueries(['front-desk'])) keeps the header in step with it.

/** The patient the desk is working with. Enough to show them before /patients/:id loads. */
export interface DeskPatient {
  id: string;
  firstName: string;
  lastName?: string | null;
  mrn?: string | null;
  phone?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
}

export const deskKeys = {
  all: ['front-desk'] as const,
  bills: (patientId: string) => ['front-desk', 'patient', patientId, 'bills'] as const,
  today: (patientId: string, date: string) => ['front-desk', 'patient', patientId, 'today', date] as const,
};

// ── Bills and dues ─────────────────────────────────────────

export interface DeskBill {
  id: string;
  billNumber: string;
  billDate: string | null;
  createdAt: string | null;
  status: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  admissionId: string | null;
}

interface RawBill {
  id: string;
  billNumber: string;
  billDate?: string | null;
  createdAt?: string | null;
  status: string;
  totalAmount?: number | string | null;
  amountPaid?: number | string | null;
  balanceDue?: number | string | null;
  admissionId?: string | null;
}

const money = (v: unknown) => Number(v ?? 0) || 0;

/** Issued and not settled — what the cash counter's Pending List shows. */
export const UNPAID_BILL_STATUSES = ['pending', 'partially_paid'] as const;

export interface DeskDues {
  /** Sum of the balances still owed on issued bills. */
  outstanding: number;
  unpaid: DeskBill[];
  /** Bills started but not issued yet — not owed, but the desk may continue one. */
  drafts: DeskBill[];
  /** Every bill except drafts and cancelled ones, newest first. */
  issued: DeskBill[];
}

export function summariseDues(bills: DeskBill[]): DeskDues {
  const unpaid = bills.filter(
    (b) => (UNPAID_BILL_STATUSES as readonly string[]).includes(b.status) && b.balanceDue > 0,
  );
  return {
    outstanding: Math.round(unpaid.reduce((n, b) => n + b.balanceDue, 0) * 100) / 100,
    unpaid,
    drafts: bills.filter((b) => b.status === 'draft'),
    issued: bills.filter((b) => b.status !== 'draft' && b.status !== 'cancelled'),
  };
}

export function useDeskPatientBills(patientId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: deskKeys.bills(patientId ?? ''),
    queryFn: async () => {
      const res = await apiGet<RawBill[]>(`/billing/patient/${patientId}`);
      const bills: DeskBill[] = (res.data ?? []).map((b) => ({
        id: b.id,
        billNumber: b.billNumber,
        billDate: b.billDate ?? null,
        createdAt: b.createdAt ?? null,
        status: b.status,
        totalAmount: money(b.totalAmount),
        amountPaid: money(b.amountPaid),
        balanceDue: money(b.balanceDue),
        admissionId: b.admissionId ?? null,
      }));
      return { bills, ...summariseDues(bills) };
    },
    enabled: !!patientId && enabled,
    staleTime: 15_000,
  });
}

// ── Today's appointments ───────────────────────────────────

export interface DeskAppointment {
  id: string;
  patientId?: string;
  doctorId?: string;
  appointmentDate: string;
  startTime: string;
  endTime?: string;
  status: string;
  type?: string;
  consultationType?: string;
  priority?: string;
  reason?: string | null;
  patient?: {
    id: string;
    firstName: string;
    lastName: string;
    mrn?: string | null;
    phone?: string | null;
  } | null;
  doctor?: { user?: { firstName?: string | null; lastName?: string | null } | null } | null;
  queueTokens?: Array<{ tokenNumber: string | number }>;
  paymentInfo?: {
    billId: string;
    billNumber: string;
    billStatus: string;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    paymentStatus: string;
  } | null;
}

/** Appointments that are over, one way or another — nothing left to do at the desk. */
const CLOSED = ['completed', 'cancelled', 'no_show'];

export const isLiveAppointment = (a: Pick<DeskAppointment, 'status'>) => !CLOSED.includes(a.status);

export function tokenOf(a: Pick<DeskAppointment, 'queueTokens'>): string | null {
  const n = a.queueTokens?.[0]?.tokenNumber;
  return n === undefined || n === null || n === '' ? null : String(n);
}

export function doctorLabel(a: Pick<DeskAppointment, 'doctor'>): string {
  const name = [a.doctor?.user?.firstName, a.doctor?.user?.lastName].filter(Boolean).join(' ').trim();
  return name ? `Dr. ${name}` : 'Doctor not set';
}

/** "10:30" from "10:30", "10:30:00" or an ISO time. */
export function shortTime(value?: string | null): string {
  if (!value) return '';
  const m = /(\d{2}):(\d{2})/.exec(value.includes('T') ? value.split('T')[1] : value);
  return m ? `${m[1]}:${m[2]}` : value;
}

/** Still waiting for a token or for check-in. */
export function needsToken(a: DeskAppointment): boolean {
  if (!isLiveAppointment(a)) return false;
  return !tokenOf(a) || CHECK_IN_STEPS[a.status] !== undefined;
}

export async function fetchDeskToday(patientId: string, date: string): Promise<DeskAppointment[]> {
  const res = await apiGet<DeskAppointment[]>('/appointments', {
    params: { patientId, date, limit: 20 },
  });
  return res.data ?? [];
}

/** Query options for today's visits — shared by the hook and a fresh read before acting. */
export function deskTodayQuery(patientId: string, date = toInputDateStr()) {
  return {
    queryKey: deskKeys.today(patientId, date),
    queryFn: () => fetchDeskToday(patientId, date),
  };
}

export function useDeskTodayAppointments(patientId: string | null | undefined, enabled = true) {
  return useQuery({
    ...deskTodayQuery(patientId ?? ''),
    enabled: !!patientId && enabled,
    staleTime: 15_000,
  });
}

// ── Issue token ────────────────────────────────────────────

/**
 * How each status reaches checked-in. The server only allows one step at a
 * time (booked → confirmed → checked_in), so a booking is confirmed first.
 */
export const CHECK_IN_STEPS: Record<string, string[]> = {
  pending_payment: ['confirmed', 'checked_in'],
  booked: ['confirmed', 'checked_in'],
  confirmed: ['checked_in'],
};

export interface IssuedToken {
  tokenNumber: string | null;
  /** The token was already there; only the check-in was done now. */
  alreadyHadToken: boolean;
  checkedIn: boolean;
  /** The token went through but the check-in did not. */
  checkInError?: unknown;
}

/**
 * Give the patient today's queue token and check them in — what the walk-in
 * flow does for a new booking, done for one they already have.
 */
export async function issueToken(apt: DeskAppointment): Promise<IssuedToken> {
  let tokenNumber = tokenOf(apt);
  const alreadyHadToken = !!tokenNumber;

  if (!tokenNumber) {
    try {
      const res = await apiPost<{ tokenNumber: string | number }>(`/appointments/${apt.id}/queue`);
      const n = res.data?.tokenNumber;
      tokenNumber = n === undefined || n === null ? null : String(n);
    } catch (err) {
      // Another counter issued it a moment ago. Carry on to the check-in.
      if ((err as { response?: { status?: number } })?.response?.status !== 409) throw err;
    }
  }

  const steps = CHECK_IN_STEPS[apt.status] ?? [];
  try {
    for (const status of steps) {
      await apiPatch(`/appointments/${apt.id}/status`, { status });
    }
  } catch (checkInError) {
    return { tokenNumber, alreadyHadToken, checkedIn: false, checkInError };
  }
  return { tokenNumber, alreadyHadToken, checkedIn: steps.length > 0 || apt.status === 'checked_in' };
}

/**
 * Check a walk-in in once they are booked and billed: read where the
 * appointment is now (paid → confirmed, unpaid → booked) and step it to
 * checked in. Returns the status it ended on.
 */
export async function checkInAppointment(appointmentId: string, knownStatus?: string): Promise<string> {
  const now = await apiGet<{ status: string }>(`/appointments/${appointmentId}`);
  let status = now.data?.status ?? knownStatus ?? '';
  for (const next of CHECK_IN_STEPS[status] ?? []) {
    await apiPatch(`/appointments/${appointmentId}/status`, { status: next });
    status = next;
  }
  return status;
}

export function useIssueToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: issueToken,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: deskKeys.all });
      queryClient.invalidateQueries({ queryKey: ['hospital'] });
    },
  });
}
