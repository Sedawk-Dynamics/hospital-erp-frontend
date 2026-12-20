import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import type { FormSchema, UserStub } from '@/hooks/use-forms';
import type { OtConsentSummary } from '@/hooks/use-ot-consent';

export type AnaesthesiaDecision = 'fit' | 'fit_high_risk' | 'not_fit';

/** A surgery that names the signed-in doctor as its anaesthetist. */
export interface AnaesthesiaCase {
  id: string;
  status: string;
  urgency: 'elective' | 'urgent' | 'emergency';
  procedureName: string;
  surgeryType: string | null;
  preOpDiagnosis: string | null;
  notes: string | null;
  /** "YYYY-MM-DD" */
  preferredDate: string | null;
  scheduledDate: string | null;
  scheduledStartTime: string | null;
  scheduledEndTime: string | null;
  room: string | null;
  surgeonName: string | null;
  anaesthetist: { name: string; registrationNumber: string | null } | null;
  patient: {
    id: string;
    mrn: string | null;
    firstName: string;
    lastName: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    bloodGroup: string | null;
  };
  /** 'full' for planned surgery, 'short' for an emergency. */
  formType: 'full' | 'short';
  /** False once the surgery has started, finished or been cancelled. */
  canCheck: boolean;
  consent: OtConsentSummary | null;
}

export interface AnaesthesiaCaseRow extends AnaesthesiaCase {
  check: { decision: AnaesthesiaDecision; submittedAt: string } | null;
  hasDraft: boolean;
}

/** A submitted check. It is never changed. */
export interface AnaesthesiaCheck {
  id: string;
  procedureName: string;
  formType: 'full' | 'short';
  formSnapshot: FormSchema;
  data: Record<string, unknown>;
  decision: AnaesthesiaDecision;
  remarks: string | null;
  submittedAt: string;
  checkedBy: UserStub;
}

/** What an OT list row says about the check. */
export interface AnaesthesiaSummary {
  status: 'cleared' | 'not_cleared';
  submittedAt: string;
  /** Only the surgeon and the anaesthetist on the surgery. */
  canRead: boolean;
  /** Sent only with `canRead`. */
  decision?: AnaesthesiaDecision;
}

/** Decimal columns arrive as strings. */
type Num = number | string | null;

export interface AnaesthesiaCheckData {
  request: AnaesthesiaCase;
  form: FormSchema;
  draft: {
    data: Record<string, unknown>;
    decision: AnaesthesiaDecision | null;
    remarks: string | null;
    updatedAt: string;
  } | null;
  prefill: Record<string, unknown>;
  record: {
    vital: {
      recordedAt: string;
      bloodPressureSystolic: number | null;
      bloodPressureDiastolic: number | null;
      pulseRate: number | null;
      oxygenSaturation: Num;
      respiratoryRate: number | null;
      temperature: Num;
      bloodSugar: Num;
    } | null;
    allergies: { allergen: string; severity: string | null; reaction: string | null }[];
    labs: {
      parameterName: string;
      value: string;
      unit: string | null;
      normalRange: string | null;
      isAbnormal: boolean;
      status: string;
      enteredAt: string;
    }[];
    pendingLabs: { name: string; sampleTaken: boolean }[];
  };
  /** Newest first. */
  checks: AnaesthesiaCheck[];
}

const keys = {
  all: ['ot', 'anaesthesia'] as const,
  cases: ['ot', 'anaesthesia', 'cases'] as const,
  check: (id: string) => ['ot', 'anaesthesia', 'check', id] as const,
  report: (id: string) => ['ot', 'anaesthesia', 'report', id] as const,
};
const checkUrl = (id: string) => `/compliance/ot-requests/${id}/anaesthesia-check`;

export function useAnaesthesiaCases() {
  return useQuery({
    queryKey: keys.cases,
    queryFn: async () => (await apiGet<AnaesthesiaCaseRow[]>('/compliance/ot-anaesthesia/cases')).data ?? [],
  });
}

export function useAnaesthesiaCheck(otRequestId: string) {
  return useQuery({
    queryKey: keys.check(otRequestId),
    queryFn: async () => (await apiGet<AnaesthesiaCheckData>(checkUrl(otRequestId))).data,
    // New data would reset a half-filled form, so only load it on opening.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
    gcTime: 0,
    // "Not your case" will not change by asking again.
    retry: false,
  });
}

/** The submitted checks, for the surgeon and the anaesthetist on the surgery. */
export function useAnaesthesiaReport(otRequestId: string) {
  return useQuery({
    queryKey: keys.report(otRequestId),
    queryFn: async () =>
      (
        await apiGet<{ request: AnaesthesiaCase; checks: AnaesthesiaCheck[] }>(
          `/compliance/ot-requests/${otRequestId}/anaesthesia-report`,
        )
      ).data,
    // Always the latest report, and no copy left behind for the next login.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

export function useSaveAnaesthesiaDraft(otRequestId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      data: Record<string, unknown>;
      decision: AnaesthesiaDecision | null;
      remarks: string | null;
    }) => apiPut(`${checkUrl(otRequestId)}/draft`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.cases }),
  });
}

export function useSubmitAnaesthesiaCheck(otRequestId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      data: Record<string, unknown>;
      decision: AnaesthesiaDecision;
      remarks: string | null;
      previousCheckId: string | null;
    }) => apiPost(checkUrl(otRequestId), body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['ot', 'requests'] });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
    },
  });
}
