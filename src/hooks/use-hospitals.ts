import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import type { CreateHospitalData, MyHospital, SwitchHospitalResponse } from '@/types';

// ============================================================
// Query Keys
// ============================================================

export const hospitalKeys = {
  all: ['my-hospitals'] as const,
  list: () => ['my-hospitals', 'list'] as const,
  detail: (id: string) => ['my-hospitals', 'detail', id] as const,
};

// ============================================================
// Hooks
// ============================================================

/** Fetch all hospitals owned by the current user */
export function useMyHospitals() {
  return useQuery<MyHospital[]>({
    queryKey: hospitalKeys.list(),
    queryFn: async () => {
      const response = await apiGet<MyHospital[]>('/hospitals/my');
      return response.data;
    },
  });
}

/** Fetch a single hospital by ID */
export function useMyHospital(id: string) {
  return useQuery<MyHospital>({
    queryKey: hospitalKeys.detail(id),
    queryFn: async () => {
      const response = await apiGet<MyHospital>(`/hospitals/my/${id}`);
      return response.data;
    },
    enabled: !!id,
  });
}

// ============================================================
// Types
// ============================================================

export interface HospitalLimit {
  current: number;
  /** The plan's hospital limit; null means no limit. */
  max: number | null;
  canCreate: boolean;
  /**
   * Why canCreate is false: not_owner (the first hospital comes from the
   * platform team), no_plan (the plan has lapsed) or limit (the plan is full).
   */
  reason?: 'not_owner' | 'no_plan' | 'limit' | null;
}

/** Fetch the user's hospital creation limit info */
export function useHospitalLimit() {
  return useQuery<HospitalLimit>({
    queryKey: [...hospitalKeys.all, 'limit'] as const,
    queryFn: async () => {
      const response = await apiGet<HospitalLimit>('/hospitals/my/limit');
      return response.data;
    },
  });
}

/** Create a new hospital */
export function useCreateHospital() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateHospitalData) => {
      const response = await apiPost<MyHospital>('/hospitals', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
      queryClient.invalidateQueries({ queryKey: [...hospitalKeys.all, 'limit'] });
    },
  });
}

/** Switch into a hospital — returns new JWT tokens scoped to that tenant */
export function useSwitchHospital() {
  return useMutation({
    mutationFn: async (tenantId: string) => {
      const response = await apiPost<SwitchHospitalResponse>(`/hospitals/switch/${tenantId}`);
      return response.data;
    },
  });
}

// ============================================================
// Combined KPIs across the hospitals I own (gap #002)
// ============================================================

export type KpiPeriod = 'today' | 'week' | 'month';

export interface KpiBeds {
  total: number;
  occupied: number;
  /** Null when the hospital has no beds set up. */
  occupancyPercent: number | null;
}

export interface KpiFigures {
  /** Money received on real bills in the period — the dashboard's revenue. */
  collections: number;
  /** Advances / deposits received in the period: held money, not revenue. */
  advances: number;
  opdVisits: number;
  /** In a bed right now, whatever the period. */
  admittedNow: number;
  /** Admissions that began in the period. */
  newAdmissions: number;
  beds: KpiBeds;
}

export interface HospitalKpis extends KpiFigures {
  id: string;
  name: string;
  slug: string;
  hospitalCode: string | null;
  city: string | null;
  isActive: boolean;
}

export interface GroupKpis {
  period: KpiPeriod;
  from: string;
  to: string;
  totals: KpiFigures & { hospitals: number };
  hospitals: HospitalKpis[];
}

export function useGroupKpis(period: KpiPeriod) {
  return useQuery<GroupKpis>({
    queryKey: [...hospitalKeys.all, 'kpis', period] as const,
    queryFn: async () => {
      const response = await apiGet<GroupKpis>(`/hospitals/my/kpis?period=${period}`);
      return response.data;
    },
  });
}

// ─── Copy masters (gap #002, Group Settings) ────────────────────────────

export type MasterKind = 'services' | 'tariffs' | 'rooms' | 'roles';
export type CopyAction = 'add' | 'overwrite' | 'same' | 'skip';

export interface CopyMastersRequest {
  sourceTenantId: string;
  targetTenantId: string;
  masters: MasterKind[];
}

export interface CopyFieldChange {
  field: string;
  label: string;
  from: string | number | boolean | null;
  to: string | number | boolean | null;
}

export interface CopyItem {
  type: 'service' | 'tariff' | 'floor' | 'ward' | 'beds' | 'role';
  action: CopyAction;
  name: string;
  detail?: string | null;
  /** How many rows the line stands for (a ward's beds); 1 when absent. */
  count?: number;
  changes?: CopyFieldChange[];
  note?: string | null;
}

export interface CopySection {
  master: MasterKind;
  counts: Record<CopyAction, number>;
  items: CopyItem[];
}

export interface CopyHospitalRef {
  id: string;
  name: string;
  hospitalCode: string | null;
}

export interface CopyPreview {
  source: CopyHospitalRef;
  target: CopyHospitalRef;
  masters: MasterKind[];
  sections: CopySection[];
  totals: Record<CopyAction, number>;
  /** Hands the run exactly this preview; the server refuses if it changed. */
  fingerprint: string;
}

export interface CopyResult extends Omit<CopyPreview, 'fingerprint'> {
  copyId: string;
}

/** What a copy would add and overwrite. Changes nothing. */
export function usePreviewCopyMasters() {
  return useMutation({
    mutationFn: async (data: CopyMastersRequest) => {
      const response = await apiPost<CopyPreview>('/hospitals/copy-masters/preview', data);
      return response.data;
    },
  });
}

/** Copy exactly what the preview showed. */
export function useRunCopyMasters() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CopyMastersRequest & { fingerprint: string }) => {
      const response = await apiPost<CopyResult>('/hospitals/copy-masters/run', data);
      return response.data;
    },
    onSuccess: () => {
      // Beds feed the combined occupancy figures.
      queryClient.invalidateQueries({ queryKey: [...hospitalKeys.all, 'kpis'] });
    },
  });
}

/** Update an existing hospital */
export function useUpdateHospital() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Partial<CreateHospitalData>) => {
      const response = await apiPut<MyHospital>(`/hospitals/my/${id}`, data);
      return response.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
      queryClient.invalidateQueries({ queryKey: hospitalKeys.detail(variables.id) });
    },
  });
}
