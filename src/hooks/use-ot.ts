import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPatch, apiDelete, apiPut } from '@/lib/api';
import type { OtConsentSummary } from '@/hooks/use-ot-consent';

// ============================================================
// Types — match the OtRequest schema (extended on 2026-05-14)
// ============================================================

export interface OTRequest {
  id: string;
  patientId: string;
  patient?: {
    id: string;
    mrn?: string;
    firstName: string;
    lastName: string;
    uhid?: string;
    phone?: string;
    dateOfBirth?: string;
    gender?: string;
  };
  visitId: string;
  doctorId: string;
  doctor?: {
    id: string;
    user?: { id?: string; firstName: string; lastName: string };
  };
  surgeonId?: string | null;
  surgeon?: {
    id: string;
    user?: { id?: string; firstName: string; lastName: string };
  } | null;
  anaesthetistId?: string | null;
  anaesthetist?: {
    id: string;
    user?: { id?: string; firstName: string; lastName: string };
  } | null;
  otId?: string | null;
  ot?: { id: string; name: string; location?: string | null; status?: string } | null;
  // The backend column is `procedureName`; we mirror it as `surgeryName` for the UI.
  procedureName: string;
  surgeryName: string;
  procedureDetails?: string | null;
  surgeryType?: string | null;
  speciality?: string | null;
  /** DB column. Mapped values: elective → priority "routine". */
  urgency: string;
  /** UI alias for urgency. routine / urgent / emergency. */
  priority: string;
  preferredDate?: string | null;
  preferredTime?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  actualStartTime?: string | null;
  actualEndTime?: string | null;
  durationMinutes?: number | null;
  estimatedDuration?: number | null;
  requiredEquipment?: string[] | null;
  preOpDiagnosis?: string | null;
  postOpDiagnosis?: string | null;
  notes?: string | null;
  billingAmount?: number | null;
  billingStatus?: string | null;
  cancellationReason?: string | null;
  status: 'requested' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | string;
  // ── Reschedule ↔ doctor-confirmation loop ────────────────────────────────
  // `awaiting_doctor` = the OT admin booked a slot other than the one the
  // doctor asked for; the surgery cannot start until the doctor accepts.
  scheduleState?: 'awaiting_doctor' | 'confirmed' | null;
  rescheduleReason?: string | null;
  rescheduledBy?: string | null;
  rescheduledAt?: string | null;
  previousScheduledDate?: string | null;
  previousScheduledTime?: string | null;
  doctorResponse?: 'accepted' | 'rejected' | null;
  doctorResponseNote?: string | null;
  doctorRespondedAt?: string | null;
  rescheduleCount?: number;
  /** The patient's latest signed decision; null when not taken yet. */
  consent?: OtConsentSummary | null;
  /** The latest anaesthesia check; null when none is submitted. */
  anaesthesia?: import('@/hooks/use-ot-anaesthesia').AnaesthesiaSummary | null;
  /** Who started and completed it, and what was set aside to start an emergency. */
  surgeryRecord?: {
    started?: {
      by: string;
      at: string;
      withoutConsent?: { reason: string; doctors: string[] };
      notFitOverruled?: { reason: string };
      labsPending?: string[];
      samplesNotSent?: boolean;
    };
    completed?: { by: string; at: string };
  } | null;
  // The OT Home table also handles the legacy display alias "pending" which the
  // frontend was originally mapping. We accept it on the type for back-compat.
  otName?: string | null;
  createdAt: string;
  updatedAt: string;
  // ── Detail-only (GET /ot-requests/:id) — gaps 352/354 ──────────────────
  /** What will go on the bill when the front desk or admin adds it; null when no price is configured. */
  chargePreview?: {
    amount: number;
    source: 'manual' | 'tariff' | 'tariff_match';
    label: string;
    /** Gap 352: one entry per bill line Complete will post (components, or one). */
    lines?: Array<{ component: 'procedure' | 'theatre' | 'surgeon' | 'anaesthesia' | 'assistant'; label: string; amount: number }>;
    /** An explicit ₹0 price — posted as a labelled "no charge" line. */
    noCharge?: boolean;
  } | null;
  /** Set when chargePreview is null: says plainly that nothing will be billed. */
  chargePreviewMessage?: string | null;
  /** Charges actually posted to bills for this surgery. */
  postedCharges?: Array<{
    billId: string; billNumber: string | null; status: string; amount: number;
    /** Gap 352: the individual posted lines (theatre / surgeon / anaesthesia / no charge). */
    lines?: Array<{ description: string; amount: number }>;
  }>;
  postedAmount?: number;
  /** Gap 352: true once any line is on a bill — a posted ₹0 no-charge line counts. */
  isPosted?: boolean;
  /** Returned by the Complete call: who adds the cost. */
  billing?: { posted: boolean; message: string };
}

/** One clash the server found for a proposed slot (gap 351). */
export interface OtConflict {
  kind: 'theatre' | 'theatre_closed' | 'surgeon' | 'anaesthetist' | 'patient' | 'doctor_availability';
  message: string;
  otRequestId?: string;
}

/** The clashes, and whether this booking may go ahead despite them. */
export interface OtConflictInfo {
  conflicts: OtConflict[];
  canOverride: boolean;
  /** An emergency taking a busy slot has to say why. */
  reasonRequired: boolean;
}

type ApiErrorShape = {
  response?: { status?: number; data?: { code?: string; message?: string; details?: Partial<OtConflictInfo> } };
};

/** Conflicts from a 409 OT_CONFLICT response, or null for any other error. */
export function otConflictsFromError(err: unknown): OtConflictInfo | null {
  const data = (err as ApiErrorShape)?.response?.data;
  if (data?.code !== 'OT_CONFLICT') return null;
  return {
    conflicts: data.details?.conflicts ?? [],
    canOverride: data.details?.canOverride ?? false,
    reasonRequired: data.details?.reasonRequired ?? true,
  };
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface OTRequestParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  urgency?: string;
  sortOrder?: 'asc' | 'desc';
  date?: string;
  otId?: string;
  surgeonId?: string;
  doctorId?: string;
  /** Doctor's own list — the server resolves the caller's DoctorProfile. */
  mine?: boolean;
  scheduleState?: 'awaiting_doctor' | 'confirmed';
}

// ============================================================
// Query Keys
// ============================================================

export const otKeys = {
  all: ['ot'] as const,
  requests: {
    all: ['ot', 'requests'] as const,
    list: (params?: OTRequestParams) => ['ot', 'requests', 'list', params] as const,
    detail: (id: string) => ['ot', 'requests', 'detail', id] as const,
  },
  analytics: (params?: OTAnalyticsParams) => ['ot', 'analytics', params] as const,
  theaters: ['ot', 'theaters'] as const,
};

// ============================================================
// OT Request Hooks
// ============================================================

export function useOTRequests(params?: OTRequestParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: otKeys.requests.list(params),
    queryFn: async () => {
      const response = await apiGet<OTRequest[]>('/compliance/ot-requests', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
    enabled: options?.enabled ?? true,
  });
}

export function useOTRequest(id: string | null) {
  return useQuery({
    queryKey: otKeys.requests.detail(id ?? ''),
    queryFn: async () => {
      const response = await apiGet<OTRequest>(`/compliance/ot-requests/${id}`);
      return response.data;
    },
    enabled: !!id,
  });
}

export interface CreateOTInput {
  patientId: string;
  visitId?: string;
  doctorId?: string;
  surgeryName?: string;
  procedureName?: string;
  surgeryType?: string;
  speciality?: string;
  surgeonId?: string;
  anaesthetistId?: string;
  scheduledDate?: string;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  estimatedDuration?: number;
  priority?: string;
  urgency?: string;
  preOpDiagnosis?: string;
  procedureDetails?: string;
  notes?: string;
  otId?: string;
  otName?: string;
  /**
   * What the *doctor* asks for. Leaving scheduledDate empty keeps the request
   * in the OT admin's pending queue instead of self-scheduling it.
   */
  preferredDate?: string;
  preferredTime?: string;
  /** Book despite the clashes the server listed (gap 351). */
  overrideConflicts?: boolean;
  /** Required when an emergency takes a busy slot. */
  overrideReason?: string;
}

export function useCreateOTRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateOTInput) => {
      const response = await apiPost<OTRequest>('/compliance/ot-requests', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: otKeys.requests.all });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
    },
  });
}

export function useApproveOTRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiPatch<OTRequest>(`/compliance/ot-requests/${id}/approve`);
      return response.data;
    },
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: otKeys.requests.all });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
      queryClient.invalidateQueries({ queryKey: otKeys.requests.detail(id) });
    },
  });
}

export interface ScheduleOTInput {
  scheduledDate: string;
  scheduledStartTime: string;
  scheduledEndTime?: string;
  otId?: string;
  otName?: string;
  surgeonId?: string;
  anaesthetistId?: string;
  durationMinutes?: number;
  /**
   * Required by the server whenever the booked slot is not the one the doctor
   * asked for, or moves an already-scheduled surgery. The doctor is notified
   * with this reason and must accept before the surgery can start.
   */
  rescheduleReason?: string;
  /** Book despite the clashes the server listed (gap 351). */
  overrideConflicts?: boolean;
  /** Required when an emergency takes a busy slot. */
  overrideReason?: string;
}

export function useScheduleOT() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & ScheduleOTInput) => {
      const response = await apiPatch<OTRequest>(`/compliance/ot-requests/${id}/schedule`, data);
      return response.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: otKeys.requests.all });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
      queryClient.invalidateQueries({ queryKey: otKeys.requests.detail(variables.id) });
    },
  });
}

/**
 * The doctor's answer to a slot the OT admin proposed:
 *   accept     → booking confirmed, surgery may start
 *   reschedule → counter-proposal; needs a new preferred slot + reason, and
 *                sends the request back to the OT admin's pending queue
 *   cancel     → surgery called off, reason required
 */
export interface OtScheduleResponseInput {
  action: 'accept' | 'reschedule' | 'cancel';
  note?: string;
  preferredDate?: string;
  preferredTime?: string;
  onBehalf?: boolean;
}

export function useRespondToOtSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & OtScheduleResponseInput) => {
      const response = await apiPatch<OTRequest>(`/compliance/ot-requests/${id}/respond`, data);
      return response.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: otKeys.requests.all });
      queryClient.invalidateQueries({ queryKey: otKeys.requests.detail(variables.id) });
      // The doctor's own OT list lives under a different key namespace.
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export interface UpdateOTInput {
  status?: 'requested' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  actualStartTime?: string;
  actualEndTime?: string;
  postOpDiagnosis?: string;
  cancellationReason?: string;
  notes?: string;
  billingAmount?: number;
  billingStatus?: 'pending' | 'paid' | 'partially_paid' | 'cancelled';
  surgeonId?: string;
  anaesthetistId?: string;
  surgeryType?: string;
  speciality?: string;
  overrideConflicts?: boolean;
  /** Required when an emergency takes a busy slot. */
  overrideReason?: string;
  /** Start / complete before the scheduled date, confirmed by the user (gap 354). */
  confirmEarly?: boolean;
  /** A booked surgery turns out to be an emergency. */
  urgency?: 'emergency';
  /** Why an emergency goes ahead without consent, or although not fit. */
  startOverride?: { consentReason?: string; consentDoctorIds?: string[]; notFitReason?: string };
}

export interface OtStartItem {
  key: 'booking' | 'consent' | 'anaesthesia' | 'labs';
  /** `reason`: may go ahead once a reason is given. `warn`: may go ahead as it is. */
  state: 'ok' | 'warn' | 'reason' | 'blocked';
  message: string;
}

/** What is ready and what still stops this surgery from starting. */
export function useOtStartCheck(id: string) {
  return useQuery({
    queryKey: [...otKeys.requests.detail(id), 'start-check'],
    queryFn: async () =>
      (
        await apiGet<{ emergency: boolean; early: boolean; items: OtStartItem[] }>(
          `/compliance/ot-requests/${id}/start-check`,
        )
      ).data,
    // Another person may be signing or checking right now.
    staleTime: 0,
    gcTime: 0,
  });
}

export interface EmergencyRoom {
  id: string;
  name: string;
  location: string | null;
  /** `reason`: busy, but an emergency may take it with a reason. */
  state: 'free' | 'reason' | 'unavailable';
  problems: string[];
}

export interface EmergencyRoomsParams {
  patientId?: string;
  anaesthetistId?: string;
  durationMinutes?: number;
}

/** Every OT room as it is this minute, free ones first. */
export function useEmergencyRooms(params: EmergencyRoomsParams) {
  return useQuery({
    queryKey: [...otKeys.requests.all, 'emergency-rooms', params],
    queryFn: async () =>
      (
        await apiGet<{
          durationMinutes: number;
          rooms: EmergencyRoom[];
          people: Array<{ message: string; blocked: boolean }>;
        }>('/compliance/ot-emergency/rooms', { params })
      ).data,
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchInterval: 30_000,
  });
}

export interface BookEmergencyInput {
  patientId: string;
  surgeryName: string;
  anaesthetistId: string;
  otId: string;
  durationMinutes?: number;
  preOpDiagnosis?: string;
  reason?: string;
}

export function useBookEmergencyOt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: BookEmergencyInput) =>
      (await apiPost<OTRequest>('/compliance/ot-emergency', data)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: otKeys.requests.all });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
    },
  });
}

export function useUpdateOTRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & UpdateOTInput) => {
      const response = await apiPatch<OTRequest>(`/compliance/ot-requests/${id}`, data);
      return response.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: otKeys.requests.all });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
      queryClient.invalidateQueries({ queryKey: otKeys.requests.detail(variables.id) });
    },
  });
}

// Push an OT surgery's charge onto a hospital bill (+ optional full payment).
export interface BillOtResult {
  billId: string;
  billNumber: string | null;
  billStatus: string | null;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paid: boolean;
}

export function useBillOtRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      collectPayment,
      paymentMethod,
      serviceTariffId,
    }: {
      id: string;
      collectPayment?: boolean;
      paymentMethod?: string;
      /** The price picked from the hospital's price list. */
      serviceTariffId?: string;
    }) => {
      const response = await apiPost<BillOtResult>(`/billing/ot/${id}/bill`, {
        collectPayment,
        paymentMethod,
        serviceTariffId,
      });
      return response.data;
    },
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries({ queryKey: otKeys.requests.all });
      queryClient.invalidateQueries({ queryKey: otKeys.requests.detail(v.id) });
      queryClient.invalidateQueries({ queryKey: ['ip-ledger'] });
      queryClient.invalidateQueries({ queryKey: ['ip-ledger-activity'] });
      queryClient.invalidateQueries({ queryKey: ['hospital'] });
    },
  });
}

// ============================================================
// OT Analytics
// ============================================================

export interface OTAnalyticsParams {
  fromDate?: string;
  toDate?: string;
  otId?: string;
  surgeonId?: string;
}

export interface OTAnalytics {
  fromDate: string;
  toDate: string;
  // Average minutes between scheduled and actual start (positive = late starts);
  // startDelaySampleSize is how many surgeries had both timestamps.
  avgStartDelayMin: number;
  startDelaySampleSize: number;
  totals: { total: number; completed: number; cancelled: number; scheduled: number; inProgress: number; requested: number };
  byStatus: Record<string, number>;
  surgeonWorkload: Array<{
    surgeonId: string;
    surgeonName: string;
    total: number;
    completed: number;
    cancelled: number;
    avgDurationMin: number;
    totalDuration: number;
    durationCount: number;
  }>;
  otUtilization: Array<{
    otId: string;
    otName: string;
    total: number;
    completed: number;
    totalDuration: number;
    utilizationPercent: number;
  }>;
  surgeryList: Array<{
    id: string;
    patient: { id: string; mrn?: string; firstName: string; lastName: string };
    procedureName: string;
    surgeryType?: string | null;
    speciality?: string | null;
    surgeonName: string;
    otName: string | null;
    status: string;
    scheduledDate?: string | null;
    scheduledStartTime?: string | null;
    durationMinutes?: number | null;
    billingAmount: number | null;
    billingStatus: string | null;
    /** Posted to bills (gap 353) — billingAmount is only the planned charge. */
    billedAmount?: number;
    /** Gap 352: a posted ₹0 no-charge line still counts as billed. */
    isPosted?: boolean;
    postedNoCharge?: boolean;
    /** What Complete will post for a case not on a bill yet (null = no price). */
    plannedAmount?: number | null;
    plannedNoCharge?: boolean;
  }>;
  /** Theatres in the master (gap 353). */
  theatreCount?: number;
  /** Non-cancelled cases in the window with no theatre assigned. */
  unassignedTheatreCount?: number;
  /** Sum of OT charges actually posted to bills. */
  billedTotal?: number;
}

export function useOTAnalytics(params?: OTAnalyticsParams) {
  return useQuery({
    queryKey: otKeys.analytics(params),
    queryFn: async () => {
      const response = await apiGet<OTAnalytics>('/compliance/ot-requests/analytics', { params });
      return response.data;
    },
  });
}

// ============================================================
// Operating Theaters (rooms)
// ============================================================

export interface OperatingTheater {
  id: string;
  name: string;
  location: string | null;
  status: 'available' | 'in_use' | 'maintenance';
  equipmentList: string[] | null;
  createdAt: string;
}

export function useOperatingTheaters() {
  return useQuery({
    queryKey: otKeys.theaters,
    queryFn: async () => {
      const response = await apiGet<OperatingTheater[]>('/compliance/operating-theaters');
      return response.data;
    },
  });
}

export interface CreateOTInputRoom {
  name: string;
  location?: string;
  status?: 'available' | 'in_use' | 'maintenance';
  equipmentList?: string[];
}

export function useCreateOperatingTheater() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateOTInputRoom) => {
      const response = await apiPost<OperatingTheater>('/compliance/operating-theaters', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: otKeys.theaters });
    },
  });
}

export function useUpdateOperatingTheater() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Partial<CreateOTInputRoom>) => {
      const response = await apiPut<OperatingTheater>(`/compliance/operating-theaters/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: otKeys.theaters });
    },
  });
}

export function useDeleteOperatingTheater() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiDelete(`/compliance/operating-theaters/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: otKeys.theaters });
    },
  });
}

// ============================================================
// OT scheduling preferences (per tenant)
// ============================================================

export interface OtSchedulingSettings {
  defaultDurationMinutes: number;
  bufferMinutes: number;
  maxSurgeriesPerDay: number;
  dayStartTime: string | null;
  dayEndTime: string | null;
}

export function useOtSchedulingSettings() {
  return useQuery({
    queryKey: ['ot', 'settings'],
    queryFn: async () => {
      const response = await apiGet<OtSchedulingSettings>('/compliance/ot-settings');
      return response.data;
    },
  });
}

export function useUpdateOtSchedulingSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<OtSchedulingSettings>) => {
      const response = await apiPut<OtSchedulingSettings>('/compliance/ot-settings', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ot', 'settings'] });
    },
  });
}
