'use client';

// Merge duplicate patients (gap 031). ?keep=<id>&merge=<id> opens a comparison
// directly — the Patients page links here with the record to keep chosen.

import { use } from 'react';
import { MergePatientsWorkspace } from '@/components/hospital/patient-merge/merge-patients-workspace';

export default function MergePatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ keep?: string; merge?: string }>;
}) {
  const { keep, merge } = use(searchParams);
  return <MergePatientsWorkspace initialKeepId={keep ?? null} initialMergeId={merge ?? null} />;
}
