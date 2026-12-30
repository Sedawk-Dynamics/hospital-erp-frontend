import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, apiGet, apiPatch, apiPost, apiPut } from '@/lib/api';

// Item 054: the three lab report cards (test volume, TAT, revenue) and the
// outside partner labs: their agreed price per test, sending an order out, and
// the monthly statement that settles what the lab owes them.

export type ReportRange = { fromDate?: string; toDate?: string };
export type ReportKind = 'test-volume' | 'tat' | 'revenue';

export interface TestVolumeReport {
  fromDate: string;
  toDate: string;
  distinctTests: number;
  rows: Array<{
    testId: string; testName: string; testCode: string | null; sampleType: string | null;
    total: number; completed: number; pending: number; inHouse: number; outsourced: number;
  }>;
  totals: { total: number; completed: number; pending: number; inHouse: number; outsourced: number };
}

export interface TatReport {
  fromDate: string;
  toDate: string;
  rows: Array<{
    testId: string; testName: string; count: number; avgHours: number; medianHours: number;
    p95Hours: number; targetHours: number | null; breaches: number; breachRate: number;
  }>;
  summary: {
    ordersMeasured: number; avgHours: number; medianHours: number; p95Hours: number;
    breaches: number; breachRate: number;
  };
}

export interface RevenueReport {
  fromDate: string;
  toDate: string;
  rows: Array<{
    testId: string; testName: string; tests: number; billed: number; collected: number;
    outstanding: number; outsourced: number; partnerCost: number; net: number;
  }>;
  totals: { tests: number; billed: number; collected: number; outstanding: number; partnerCost: number; net: number };
}

export interface PartnerLab {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  activeRateCount: number;
  createdAt: string;
  updatedAt: string;
}

export type PartnerLabInput = {
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
};

export interface PartnerRate {
  id: string;
  testId: string;
  testName: string;
  testCode: string | null;
  testIsActive: boolean;
  price: number;
  patientPrice: number | null;
  margin: number | null;
  isActive: boolean;
  updatedAt: string;
}

export const PAYMENT_MODES = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number]['value'];

export interface PartnerStatement {
  month: string;
  partnerLabId: string | null;
  unlinkedOrders: number;
  partners: Array<{
    partnerLabId: string; name: string; isActive: boolean; ordersSent: number; testsSent: number;
    owed: number; paid: number; balance: number; charged: number; margin: number;
  }>;
  totals: { testsSent: number; owed: number; paid: number; balance: number; charged: number; margin: number };
  lines: Array<{
    partnerLabId: string; orderId: string; sentOn: string; patientName: string; mrn: string | null;
    testName: string; orderStatus: string; charge: number | null; chargeSource: 'bill' | 'list' | 'none';
    partnerCost: number; margin: number | null;
  }>;
  payments: Array<{
    id: string; partnerLabId: string; amount: number; paidOn: string; mode: string;
    reference: string | null; notes: string | null; isVoided: boolean; voidReason: string | null; createdAt: string;
  }>;
}

const keys = {
  report: (kind: ReportKind, range: ReportRange) => ['lab', 'report-cards', kind, range] as const,
  partners: (opts: object) => ['lab', 'partner-labs', 'list', opts] as const,
  rates: (id: string, opts: object) => ['lab', 'partner-labs', 'rates', id, opts] as const,
  statement: (q: object) => ['lab', 'partner-labs', 'statement', q] as const,
};

// ------------------------------------------------------------
// Report cards
// ------------------------------------------------------------

function useReport<T>(kind: ReportKind, range: ReportRange, enabled = true) {
  return useQuery({
    queryKey: keys.report(kind, range),
    queryFn: async () => (await apiGet<T>(`/lab/reports/${kind}`, { params: range })).data,
    enabled,
  });
}

export const useTestVolumeReport = (range: ReportRange, enabled = true) =>
  useReport<TestVolumeReport>('test-volume', range, enabled);
export const useTatReport = (range: ReportRange, enabled = true) => useReport<TatReport>('tat', range, enabled);
export const useRevenueReport = (range: ReportRange, enabled = true) =>
  useReport<RevenueReport>('revenue', range, enabled);

/**
 * Download a CSV the server builds. The server checks lab_reports:export, so a
 * role without it gets a 403 here and nothing is saved; the error message the
 * server sent is read out of the blob so the toast says why.
 */
export async function downloadServerCsv(url: string, params: Record<string, string | undefined>, fallbackName: string) {
  try {
    const res = await apiClient.get(url, { params, responseType: 'blob' });
    const disposition = String(res.headers?.['content-disposition'] ?? '');
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const href = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = match?.[1] ?? fallbackName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(href);
  } catch (err) {
    throw new Error(await blobErrorMessage(err));
  }
}

async function blobErrorMessage(err: unknown): Promise<string> {
  const res = (err as { response?: { status?: number; data?: unknown } })?.response;
  if (res?.status === 403) return 'Your role cannot download this export. Ask a lab supervisor or hospital admin.';
  if (res?.data instanceof Blob) {
    try {
      const body = JSON.parse(await res.data.text());
      if (body?.message) return String(body.message);
    } catch {
      /* not JSON */
    }
  }
  return 'Could not download the file. Try again.';
}

// ------------------------------------------------------------
// Partner labs
// ------------------------------------------------------------

export function usePartnerLabs(opts: { includeInactive?: boolean; search?: string } = {}, enabled = true) {
  return useQuery({
    queryKey: keys.partners(opts),
    queryFn: async () =>
      (await apiGet<PartnerLab[]>('/lab/partner-labs', {
        params: { includeInactive: opts.includeInactive ? 'true' : undefined, search: opts.search || undefined },
      })).data,
    enabled,
  });
}

function useInvalidatePartners() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['lab', 'partner-labs'] });
    qc.invalidateQueries({ queryKey: ['lab', 'orders'] });
    qc.invalidateQueries({ queryKey: ['lab', 'report-cards'] });
  };
}

export function useCreatePartnerLab() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async (data: PartnerLabInput) => (await apiPost<PartnerLab>('/lab/partner-labs', data)).data,
    onSuccess: invalidate,
  });
}

export function useUpdatePartnerLab() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: PartnerLabInput }) =>
      (await apiPut<PartnerLab>(`/lab/partner-labs/${id}`, data)).data,
    onSuccess: invalidate,
  });
}

export function useSetPartnerLabActive() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ id, isActive, reason }: { id: string; isActive: boolean; reason?: string }) =>
      (await apiPatch<PartnerLab>(`/lab/partner-labs/${id}/active`, { isActive, reason })).data,
    onSuccess: invalidate,
  });
}

export function usePartnerRates(partnerLabId: string | null, opts: { includeInactive?: boolean } = {}) {
  return useQuery({
    queryKey: keys.rates(partnerLabId ?? 'none', opts),
    queryFn: async () =>
      (await apiGet<PartnerRate[]>(`/lab/partner-labs/${partnerLabId}/rates`, {
        params: { includeInactive: opts.includeInactive ? 'true' : undefined },
      })).data,
    enabled: !!partnerLabId,
  });
}

export function useUpsertPartnerRate() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ partnerLabId, testId, price }: { partnerLabId: string; testId: string; price: number }) =>
      (await apiPut(`/lab/partner-labs/${partnerLabId}/rates/${testId}`, { price })).data,
    onSuccess: invalidate,
  });
}

export function useSetPartnerRateActive() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ partnerLabId, testId, isActive }: { partnerLabId: string; testId: string; isActive: boolean }) =>
      (await apiPatch(`/lab/partner-labs/${partnerLabId}/rates/${testId}/active`, { isActive })).data,
    onSuccess: invalidate,
  });
}

/** Send an order to a partner lab, move it to another, or (null) bring it back in-house. */
export function useOutsourceLabOrder() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ orderId, partnerLabId }: { orderId: string; partnerLabId: string | null }) =>
      (await apiPatch<{ orderId: string; partnerLabId: string | null; partnerCost?: number }>(
        `/lab/orders/${orderId}/outsource`,
        { partnerLabId },
      )).data,
    onSuccess: invalidate,
  });
}

export function usePartnerStatement(q: { month: string; partnerLabId?: string }) {
  return useQuery({
    queryKey: keys.statement(q),
    queryFn: async () =>
      (await apiGet<PartnerStatement>('/lab/partner-labs/statement', {
        params: { month: q.month, partnerLabId: q.partnerLabId || undefined },
      })).data,
  });
}

export function useRecordPartnerPayment() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({
      partnerLabId,
      ...body
    }: {
      partnerLabId: string; month: string; amount: number; paidOn: string; mode: PaymentMode;
      reference?: string; notes?: string;
    }) => (await apiPost(`/lab/partner-labs/${partnerLabId}/payments`, body)).data,
    onSuccess: invalidate,
  });
}

export function useVoidPartnerPayment() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ paymentId, reason }: { paymentId: string; reason: string }) =>
      (await apiPatch(`/lab/partner-labs/payments/${paymentId}/void`, { reason })).data,
    onSuccess: invalidate,
  });
}

/** The message the API sent with a failed call, for a toast. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Try again.'): string {
  const data = (err as {
    response?: { data?: { message?: string; errors?: Array<{ message?: string }>; error?: { message?: string } } };
  })?.response?.data;
  // A zod failure arrives as "Validation error" plus the field messages; the field message is the useful one.
  const field = data?.errors?.find((e) => e?.message)?.message;
  if (data?.message === 'Validation error' && field) return field;
  return data?.message ?? data?.error?.message ?? (err instanceof Error && err.message ? err.message : fallback);
}

export const inr = (n: number | null | undefined) =>
  n == null ? '—' : n.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
