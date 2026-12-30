'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { useClinicStore } from '@/stores/clinic-store';
import { hospitalKeys } from '@/hooks/use-hospitals';
import type { Tenant } from '@/types';

/**
 * Switch an owner's login into one of their hospitals and open a page there —
 * the same switch "My Hospitals" makes, for screens that link straight into a
 * hospital (the combined KPIs, gap #002).
 */
export function useEnterHospital() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const switchHospital = useAuthStore((s) => s.switchHospital);
  const selectClinic = useClinicStore((s) => s.selectClinic);
  const [enteringId, setEnteringId] = useState<string | null>(null);
  const busy = useRef(false);

  const enter = useCallback(
    async (tenantId: string, path: string) => {
      if (busy.current) return;
      busy.current = true;
      setEnteringId(tenantId);
      try {
        const { tenant } = await switchHospital(tenantId);
        selectClinic({
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
          hospitalCode: tenant.hospitalCode,
          logo: tenant.logo,
          address: tenant.address,
          phone: tenant.phone,
          email: tenant.email,
          isActive: tenant.isActive,
          createdAt: tenant.createdAt,
          updatedAt: tenant.updatedAt,
        } as Tenant);
        // Hospital screens cache their data under keys that do not name the
        // hospital (the dashboard is ['hospital', 'dashboard-stats']). Drop them
        // so the hospital opened now never shows the last one's figures. The
        // owner-level lists stay.
        queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== hospitalKeys.all[0] });
        router.push(path);
      } catch (error: unknown) {
        busy.current = false;
        setEnteringId(null);
        const message =
          (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Could not open this hospital. Please try again.';
        if (message === 'SUBSCRIPTION_EXPIRED') {
          router.replace('/subscription-expired');
          return;
        }
        toast.error(message);
      }
    },
    [switchHospital, selectClinic, queryClient, router],
  );

  return { enter, enteringId };
}
