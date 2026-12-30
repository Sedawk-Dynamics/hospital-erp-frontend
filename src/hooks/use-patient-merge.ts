'use client';

// Merging two registered records of one patient (gap 031). Hospital Admin only;
// the server checks the role as well.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api';
import type { Patient } from '@/types';

export type MergeSide = 'keep' | 'merge';

export interface MergeRecordSide {
  id: string;
  mrn: string;
  name: string;
  photoUrl: string | null;
  registeredAt: string;
  lastVisitAt: string | null;
  records: Array<{ label: string; count: number }>;
  totalRecords: number;
}

export interface MergeField {
  key: string;
  label: string;
  keep: string | null;
  merge: string | null;
  same: boolean;
  suggested: MergeSide;
}

export interface MergePreview {
  keep: MergeRecordSide;
  merge: MergeRecordSide;
  fields: MergeField[];
  matchReasons: string[];
  warnings: string[];
  blockers: string[];
}

export interface MergeResult {
  kept: { id: string; mrn: string; name: string };
  retired: { id: string; mrn: string; name: string };
  moved: Array<{ label: string; count: number }>;
  movedTotal: number;
  openVisitsToReview: number;
}

export interface PossibleDuplicate {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  phone: string | null;
  photoUrl: string | null;
  registeredAt: string;
  lastVisitAt: string | null;
  reasons: string[];
}

export const mergeKeys = {
  all: ['patient-merge'] as const,
  patient: (id: string) => ['patient-merge', 'patient', id] as const,
  search: (term: string) => ['patient-merge', 'search', term] as const,
  duplicates: (id: string) => ['patient-merge', 'duplicates', id] as const,
  preview: (keepId: string, mergeId: string) => ['patient-merge', 'preview', keepId, mergeId] as const,
};

/** One patient, for a record picked by link (?keep=…). */
export function useMergeCandidate(id: string | null) {
  return useQuery({
    queryKey: mergeKeys.patient(id ?? ''),
    queryFn: async () => (await apiGet<Patient>(`/patients/${id}`)).data ?? null,
    enabled: !!id,
  });
}

/** The quick search, best match first, with why each matched. */
export function useMergePatientSearch(term: string) {
  return useQuery({
    queryKey: mergeKeys.search(term),
    queryFn: async () => (await apiGet<Patient[]>('/patients/search', { params: { search: term } })).data ?? [],
    enabled: term.trim().length >= 2,
    staleTime: 30_000,
  });
}

export function usePossibleDuplicates(patientId: string | null) {
  return useQuery({
    queryKey: mergeKeys.duplicates(patientId ?? ''),
    queryFn: async () =>
      (await apiGet<PossibleDuplicate[]>(`/patients/${patientId}/possible-duplicates`)).data ?? [],
    enabled: !!patientId,
  });
}

export function useMergePreview(keepId: string | null, mergeId: string | null) {
  return useQuery({
    queryKey: mergeKeys.preview(keepId ?? '', mergeId ?? ''),
    queryFn: async () =>
      (await apiGet<MergePreview>(`/patients/${keepId}/duplicate-merge/preview`, { params: { mergeId } })).data!,
    enabled: !!keepId && !!mergeId && keepId !== mergeId,
    retry: false,
  });
}

export function useMergePatients() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { keepId: string; mergeId: string; reason: string; choices: Record<string, MergeSide> }) =>
      (
        await apiPost<MergeResult>(`/patients/${vars.keepId}/duplicate-merge`, {
          mergeId: vars.mergeId,
          reason: vars.reason,
          choices: vars.choices,
        })
      ).data!,
    // Every list that could show either record is now out of date.
    onSuccess: () => {
      for (const key of [['hospital'], ['patients'], ['global-search'], ['patient-file'], ['front-desk'], mergeKeys.all]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}
