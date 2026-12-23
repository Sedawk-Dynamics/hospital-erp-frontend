import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api';
import { otKeys } from '@/hooks/use-ot';
import type { FormSchema, UserStub } from '@/hooks/use-forms';

/** The latest decision on a surgery, sent with every OT list row. */
export interface OtConsentSummary {
  decision: 'agreed' | 'refused';
  signedByName: string;
  signedByRelation: string;
  refusalReason: string | null;
  recordedAt: string;
}

/** A signed record. `formSnapshot` is the wording that was actually shown. */
export interface OtConsentRecord {
  id: string;
  decision: 'agreed' | 'refused';
  refusalReason: string | null;
  signedByName: string;
  signedByRelation: string;
  procedureName: string;
  formVersion: number;
  formSnapshot: FormSchema;
  data: Record<string, unknown>;
  createdAt: string;
  recordedBy?: UserStub;
  form?: { name: string };
}

export interface OtConsentData {
  request: {
    id: string;
    status: string;
    procedureName: string;
    surgeonName: string | null;
    patient: {
      id: string;
      mrn: string | null;
      firstName: string;
      lastName: string | null;
      phone: string | null;
      dateOfBirth: string | null;
      gender: string | null;
    };
  };
  /** Null until the hospital admin chooses an OT consent form. */
  form: { id: string; name: string; description: string | null; version: number; schema: FormSchema } | null;
  canRecord: boolean;
  /** Newest first. */
  records: OtConsentRecord[];
}

/** A surgery on the patient portal that needs consent, or already has it. */
export interface PortalConsentItem {
  id: string;
  admissionId: string | null;
  procedureName: string;
  patientName: string;
  surgeonName: string | null;
  hospital: string;
  status: string;
  scheduledDate: string | null;
  scheduledStartTime: string | null;
  /** False until the hospital has chosen its consent form. */
  formReady: boolean;
  consent: OtConsentSummary | null;
}

const portalKey = ['patient', 'ot-consents'] as const;

export function usePortalConsents(profileId?: string | null) {
  return useQuery({
    queryKey: [...portalKey, 'list', profileId ?? null],
    queryFn: async () =>
      (await apiGet<PortalConsentItem[]>('/patient-portal/ot-consents', { params: profileId ? { profileId } : {} }))
        .data ?? [],
  });
}

/** The portal and the OT desk reach the same records through their own routes. */
const consentUrl = (otRequestId: string, portal: boolean) =>
  portal ? `/patient-portal/ot-consents/${otRequestId}` : `/compliance/ot-requests/${otRequestId}/consent`;

export function useOtConsent(otRequestId: string, portal = false) {
  return useQuery({
    queryKey: portal
      ? [...portalKey, 'detail', otRequestId]
      : [...otKeys.requests.detail(otRequestId), 'consent'],
    queryFn: async () => (await apiGet<OtConsentData>(consentUrl(otRequestId, portal))).data,
    // The patient is reading it: do not swap the form under them mid-signature.
    refetchOnWindowFocus: false,
    // But never open on a form cached before the admin published a new version.
    staleTime: 0,
    gcTime: 0,
  });
}

export interface RecordOtConsentInput {
  formId: string;
  formVersion: number;
  decision: 'agreed' | 'refused';
  refusalReason?: string;
  signedByName: string;
  signedByRelation: string;
  data: Record<string, unknown>;
}

export function useRecordOtConsent(otRequestId: string, portal = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: RecordOtConsentInput) =>
      apiPost(consentUrl(otRequestId, portal), body),
    onSuccess: () => {
      if (portal) {
        queryClient.invalidateQueries({ queryKey: portalKey });
        return;
      }
      queryClient.invalidateQueries({ queryKey: otKeys.requests.all });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
    },
  });
}
