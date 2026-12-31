import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from '@/lib/api';

// Item 106: staff notices. The Hospital Admin posts them in Settings → Staff
// Notices; staff see them as a banner after login.

export type NoticeState = 'scheduled' | 'showing' | 'ended' | 'withdrawn';

export interface StaffNotice {
  id: string;
  title: string;
  message: string;
  targetRoles: string[];
  targetDepartmentIds: string[];
  startDate: string;
  endDate: string;
  mustAcknowledge: boolean;
  state: NoticeState;
  withdrawnReason: string | null;
  reach: number;
  read: number;
  acknowledged: number;
  createdAt: string;
}

export interface NoticeInput {
  title: string;
  message: string;
  targetRoles: string[];
  targetDepartmentIds: string[];
  startDate: string;
  endDate: string;
  mustAcknowledge: boolean;
}

export interface NoticeTargets {
  roles: { name: string; label: string }[];
  departments: { id: string; name: string }[];
}

export interface NoticeReportPerson {
  userId: string;
  name: string;
  roles: string[];
  departments: string[];
  readAt: string | null;
  acknowledgedAt: string | null;
  done: boolean;
}

export interface MyNotice {
  id: string;
  title: string;
  message: string;
  startDate: string;
  endDate: string;
  mustAcknowledge: boolean;
  readAt: string | null;
  acknowledgedAt: string | null;
}

const keys = {
  all: ['staff-notices'] as const,
  list: () => ['staff-notices', 'list'] as const,
  targets: () => ['staff-notices', 'targets'] as const,
  report: (id: string) => ['staff-notices', 'report', id] as const,
  mine: () => ['staff-notices', 'mine'] as const,
};

export function useStaffNotices() {
  return useQuery({ queryKey: keys.list(), queryFn: async () => (await apiGet<StaffNotice[]>('/staff-notices')).data });
}

export function useNoticeTargets() {
  return useQuery({ queryKey: keys.targets(), queryFn: async () => (await apiGet<NoticeTargets>('/staff-notices/targets')).data });
}

export function useNoticeReport(id: string | null) {
  return useQuery({
    queryKey: keys.report(id ?? ''),
    queryFn: async () => (await apiGet<{ notice: StaffNotice; people: NoticeReportPerson[] }>(`/staff-notices/${id}/report`)).data,
    enabled: !!id,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.all });
}

export function useSaveNotice() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: NoticeInput }) =>
      (id ? await apiPut<StaffNotice>(`/staff-notices/${id}`, data) : await apiPost<StaffNotice>('/staff-notices', data)).data,
    onSuccess: invalidate,
  });
}

export function useWithdrawNotice() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, withdraw, reason }: { id: string; withdraw: boolean; reason?: string }) =>
      (withdraw ? await apiPost<StaffNotice>(`/staff-notices/${id}/withdraw`, { reason }) : await apiPost<StaffNotice>(`/staff-notices/${id}/restore`, {})).data,
    onSuccess: invalidate,
  });
}

/** The banner: this person's notices showing today. Checked again every few minutes. */
export function useMyNotices(enabled = true) {
  return useQuery({
    queryKey: keys.mine(),
    queryFn: async () => (await apiGet<MyNotice[]>('/staff-notices/mine')).data,
    enabled,
    refetchInterval: 5 * 60 * 1000,
    staleTime: 60 * 1000,
  });
}

export function useMarkNoticeRead() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: async (id: string) => (await apiPost(`/staff-notices/${id}/read`, {})).data, onSuccess: invalidate });
}

export function useAcknowledgeNotice() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: async (id: string) => (await apiPost(`/staff-notices/${id}/acknowledge`, {})).data, onSuccess: invalidate });
}
