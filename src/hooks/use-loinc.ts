// React Query hook for LOINC lab tests.
//   • useLoincLabTests(page, limit, q) → GET /loinc
//     Paginated lab tests from the LOINC master table. Optional `q` searches
//     the full master table server-side (empty = plain list).

import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';

// A lab-test row from the LOINC master table (loinc_master).
export interface LoincLabTest {
  id: string;
  loincNum: string;
  longCommonName: string | null;
  consumerName:string | null;
  shortName: string | null;
  system: string | null;
  class: string | null;
  status?: string | null;
  displayName?: string | null;
  component?: string | null;
  exampleUnits?: string | null;
  exampleUcumUnits?: string | null;
  relatedNames2:string | null
} 

const keys = {
  all: ['loinc'] as const,
  labTests: (page: number, limit: number, q: string) => [...keys.all, 'lab-tests', page, limit, q] as const,
  detail: (loincNum: string) => [...keys.all, 'detail', loincNum] as const,
};

// GET /loinc — paginated lab tests from the LOINC master table.
// Returns { data, meta } so the caller can read page/total.
export function useLoincLabTests(page = 1, limit = 50, q = '') {
  return useQuery({
    queryKey: keys.labTests(page, limit, q),
    queryFn: async () => {
      const res = await apiGet<LoincLabTest[]>('/loinc', { params: { page, limit, q } });
      return { data: res.data, meta: res.meta };
    },
  });
}

// GET /loinc/:loincNum — a single lab test from the LOINC master table.
export function useLoincLabTest(loincNum: string | null) {
  return useQuery({
    queryKey: keys.detail(loincNum ?? ''),
    queryFn: async () => {
      const res = await apiGet<LoincLabTest>(`/loinc/${loincNum}`);
      return res.data;
    },
    enabled: !!loincNum,
  });
}
