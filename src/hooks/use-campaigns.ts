import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

// Item 096: campaigns and offer codes. The Hospital Admin creates them in
// Settings → Promo Campaigns; the billing counter applies a code to a bill.

export type CampaignState = 'scheduled' | 'running' | 'ended' | 'used_up' | 'switched_off';

export interface CampaignService {
  id: string;
  name: string;
  code: string | null;
  price: number;
  isActive: boolean;
}

export interface Campaign {
  id: string;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxUses: number | null;
  isActive: boolean;
  deactivatedReason: string | null;
  state: CampaignState;
  services: CampaignService[];
  uses: number;
  usesLeft: number | null;
  revenue: number;
  discountGiven: number;
  createdAt: string;
}

export interface CampaignInput {
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxUses: number | null;
  serviceIds: string[];
}

export interface CampaignUse {
  id: string;
  usedAt: string;
  billId: string;
  billNumber: string;
  billStatus: string;
  patientName: string;
  mrn: string | null;
  eligibleAmount: number;
  discountAmount: number;
  billTotal: number;
  counted: boolean;
  note: string | null;
}

export interface CampaignReport {
  campaign: Campaign;
  uses: CampaignUse[];
}

export interface BillPromo {
  code: string;
  campaignName: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  eligibleAmount: number;
  discountAmount: number;
  appliedAt: string;
  billTotal?: number;
}

const keys = {
  all: ['campaigns'] as const,
  list: () => ['campaigns', 'list'] as const,
  report: (id: string) => ['campaigns', 'report', id] as const,
  billPromo: (billId: string) => ['campaigns', 'bill', billId] as const,
};

export function useCampaigns() {
  return useQuery({
    queryKey: keys.list(),
    queryFn: async () => (await apiGet<Campaign[]>('/campaigns')).data,
  });
}

export function useCampaignReport(id: string | null) {
  return useQuery({
    queryKey: keys.report(id ?? ''),
    queryFn: async () => (await apiGet<CampaignReport>(`/campaigns/${id}/report`)).data,
    enabled: !!id,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.all });
}

export function useSaveCampaign() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: CampaignInput }) =>
      (id ? await apiPut<Campaign>(`/campaigns/${id}`, data) : await apiPost<Campaign>('/campaigns', data)).data,
    onSuccess: invalidate,
  });
}

export function useSetCampaignActive() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, active, reason }: { id: string; active: boolean; reason?: string }) =>
      (active ? await apiPost<Campaign>(`/campaigns/${id}/reactivate`, {}) : await apiPost<Campaign>(`/campaigns/${id}/deactivate`, { reason })).data,
    onSuccess: invalidate,
  });
}

export function useBillPromo(billId: string | null | undefined) {
  return useQuery({
    queryKey: keys.billPromo(billId ?? ''),
    queryFn: async () => (await apiGet<BillPromo | null>(`/campaigns/bills/${billId}/promo`)).data,
    enabled: !!billId,
  });
}

/** Applying or removing a code changes the bill's total, so the bill queries refresh too. */
function useBillChanged() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.all });
    qc.invalidateQueries({ queryKey: ['billing'] });
    qc.invalidateQueries({ queryKey: ['bills'] });
    qc.invalidateQueries({ queryKey: ['hospital'] });
  };
}

export function useApplyPromoCode() {
  const changed = useBillChanged();
  return useMutation({
    mutationFn: async ({ billId, code }: { billId: string; code: string }) => (await apiPost<BillPromo>(`/campaigns/bills/${billId}/promo`, { code })).data,
    onSuccess: changed,
  });
}

export function useRemovePromoCode() {
  const changed = useBillChanged();
  return useMutation({
    mutationFn: async (billId: string) => (await apiDelete<{ billTotal: number }>(`/campaigns/bills/${billId}/promo`)).data,
    onSuccess: changed,
  });
}
