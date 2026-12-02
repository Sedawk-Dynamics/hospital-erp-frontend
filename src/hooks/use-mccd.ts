import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import type { MccdFormInput } from '@/lib/schema/mccd-form-schema';

// ============================================================
// Types
// ============================================================

export interface MccdCertificateRecord {
  id: string;
  tenantId: string;
  patientId: string;
  visitId: string | null;
  admissionId: string | null;

  deceasedName: string;
  age: number | null;
  gender: string | null;
  uhid: string | null;
  ipdAdmissionNo: string | null;
  dateOfDeath: string | null;
  timeOfDeath: string | null;

  immediateCause: string | null;
  immediateCauseInterval: string | null;
  antecedentCause: string | null;
  antecedentCauseInterval: string | null;
  underlyingCause: string | null;
  underlyingCauseInterval: string | null;

  otherContributingConditions: string | null;

  mlcRegistered: boolean;
  policeIntimationSent: boolean;
  maternalDeath: boolean;

  certifyingPractitioner: string | null;
  doctorRegistrationNo: string | null;
  hospitalSeal: string | null;

  certifiedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

// Payload sent to create/update — the form fields plus the links.
export interface MccdPayload extends MccdFormInput {
  patientId: string;
  visitId?: string;
  admissionId?: string;
}

export const mccdKeys = {
  all: ['mccd'] as const,
  byPatient: (patientId: string) => ['mccd', patientId] as const,
};

// ============================================================
// Queries
// ============================================================

/** Fetch the latest MCCD certificate for a patient. */
export function useMccdCertificate(patientId: string | null) {
  return useQuery({
    queryKey: mccdKeys.byPatient(patientId ?? ''),
    queryFn: async () => {
      const res = await apiGet<MccdCertificateRecord | null>('/mccd', {
        params: { patientId },
      });
      return res.data;
    },
    enabled: !!patientId,
  });
}

// ============================================================
// Mutations
// ============================================================

/** Create a new MCCD certificate. */
export function useAddMccd() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: MccdPayload) => {
      const res = await apiPost<MccdCertificateRecord>('/mccd', data);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: mccdKeys.byPatient(created.patientId) });
    },
  });
}

/** Update an existing MCCD certificate by id. */
export function useUpdateMccd() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: MccdPayload }) => {
      const res = await apiPut<MccdCertificateRecord>(`/mccd/${id}`, data);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: mccdKeys.byPatient(updated.patientId) });
    },
  });
}
