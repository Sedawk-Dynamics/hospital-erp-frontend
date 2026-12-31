'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from '@/lib/api';

// Item 024: the OPD token queue (hospital web only). The line is per doctor
// per day; the board refreshes every 10 seconds so two desks and the doctor
// see the same order.

export type QueueTokenStatus =
  | 'waiting'
  | 'checked_in'
  | 'called'
  | 'in_consultation'
  | 'skipped'
  | 'completed'
  | 'no_show'
  | 'cancelled';

export interface QueueTokenView {
  id: string;
  tokenNumber: string;
  status: QueueTokenStatus;
  patient: { id: string; mrn: string; firstName: string; lastName: string | null; phone: string | null } | null;
  appointmentId: string | null;
  appointmentStatus: string | null;
  appointmentType: string | null;
  issuedAt: string;
  calledAt: string | null;
  skippedAt: string | null;
  noShowAt: string | null;
  consultationStartTime: string | null;
  consultationEndTime: string | null;
  recallCount: number;
  peopleAhead: number | null;
}

export interface QueueBoard {
  date: string;
  doctor: { id: string; name: string; opdRoom: string | null };
  nowServing: QueueTokenView | null;
  alsoServing: QueueTokenView[];
  waiting: QueueTokenView[];
  skipped: QueueTokenView[];
  done: QueueTokenView[];
  noShow: QueueTokenView[];
  counts: { issued: number; waiting: number; skipped: number; done: number; noShow: number; cancelled: number };
}

export interface QueueSettings {
  tokenPrefix: string;
  issueAtCheckIn: boolean;
  updatedAt: string | null;
  doctors: { doctorId: string; name: string; opdRoom: string; tokenPrefix?: string }[];
}

export interface QueueSettingsInput {
  tokenPrefix?: string;
  issueAtCheckIn?: boolean;
  /** Per doctor: room, and an own token prefix (empty = the hospital's). */
  rooms?: { doctorId: string; opdRoom?: string; tokenPrefix?: string }[];
}

export interface QueueTokenHistory {
  token: QueueTokenView;
  events: { action: string; at: string; by: string | null }[];
}

const BASE = '/appointments/opd-queue';

export const opdQueueKeys = {
  all: ['opd-queue'] as const,
  board: (doctorId: string, date?: string) => ['opd-queue', 'board', doctorId, date ?? 'today'] as const,
  settings: ['opd-queue', 'settings'] as const,
  history: (tokenId: string) => ['opd-queue', 'history', tokenId] as const,
};

export function useQueueBoard(doctorId: string | null | undefined, date?: string) {
  return useQuery({
    queryKey: opdQueueKeys.board(doctorId ?? '', date),
    queryFn: async () => {
      const res = await apiGet<QueueBoard>(`${BASE}/doctors/${doctorId}`, { params: date ? { date } : undefined });
      return res.data;
    },
    enabled: !!doctorId,
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
  });
}

export function useQueueSettings(enabled = true) {
  return useQuery({
    queryKey: opdQueueKeys.settings,
    queryFn: async () => (await apiGet<QueueSettings>(`${BASE}/settings`)).data,
    enabled,
  });
}

export function useSaveQueueSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: QueueSettingsInput) => (await apiPut<QueueSettings>(`${BASE}/settings`, input)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: opdQueueKeys.all }),
  });
}

export function useTokenHistory(tokenId: string | null) {
  return useQuery({
    queryKey: opdQueueKeys.history(tokenId ?? ''),
    queryFn: async () => (await apiGet<QueueTokenHistory>(`${BASE}/tokens/${tokenId}/history`)).data,
    enabled: !!tokenId,
  });
}

/** Every queue action also changes appointment lists (status, token column). */
function useQueueAction<TVars>(run: (vars: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: opdQueueKeys.all });
      qc.invalidateQueries({ queryKey: ['hospital'] });
      qc.invalidateQueries({ queryKey: ['doctor', 'appointments'] });
    },
  });
}

export function useCallNext() {
  return useQueueAction(({ doctorId, date }: { doctorId: string; date?: string }) =>
    apiPost(`${BASE}/doctors/${doctorId}/call-next`, undefined, { params: date ? { date } : undefined }),
  );
}

export function useSkipToken() {
  return useQueueAction((tokenId: string) => apiPost(`${BASE}/tokens/${tokenId}/skip`));
}

export function useRecallToken() {
  return useQueueAction((tokenId: string) => apiPost(`${BASE}/tokens/${tokenId}/recall`));
}

export function useNoShowToken() {
  return useQueueAction((tokenId: string) => apiPost(`${BASE}/tokens/${tokenId}/no-show`));
}
