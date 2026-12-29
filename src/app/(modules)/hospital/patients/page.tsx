'use client';

import { useState, useCallback } from 'react';
import Link from 'next/link';
import { Users, Search, Loader2, Link2, ClipboardCheck, Eye, UserRound, BadgeCheck, Clock, Building2, FolderOpen, GitMerge, UserPlus, ShieldPlus, RotateCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatDate, formatAge } from '@/lib/date-utils';
import { usePatientDirectory, type PatientCategory } from '@/hooks/use-hospital';
import { usePermissions } from '@/hooks/use-permissions';
import { PatientMatchBadge, PatientPhoto } from '@/components/hospital/patient-match-badge';
import { REGISTER_NEW_PATIENT_HREF } from '@/lib/patient-match';
import {
  RegisterInPlaceDialog,
  MergeDialog,
  isTemporaryPatient,
} from '@/components/hospital/temp-patient-actions';
import { PatientDetailDialog } from '@/components/hospital/patient-detail-dialog';
import { PatientGlobalHistoryDialog } from '@/components/hospital/patient-global-history-dialog';
import type { Patient } from '@/types';
import { useConsentStatus, useDataRequestStatus, useGenerateAbhaToken } from '@/hooks/use-abdm';
import { LinkCareContextDialog } from '@/components/hospital/abha/link-care-context';
import { FetchFromAbhaDialog } from '@/components/hospital/abha/fetch-from-abha-dialog';
import { RequestDataDialog } from '@/components/hospital/abha/request-data-dialog';
import { fetchData } from 'pdfjs-dist/types/src/display/node_utils';
import { setRequestMeta } from 'next/dist/server/request-meta';

const TABS: { key: PatientCategory; label: string; hint: string }[] = [
  { key: 'all', label: 'All', hint: 'Everyone who has visited the hospital' },
  { key: 'registered', label: 'Registered', hint: 'Patients with a permanent record' },
  { key: 'temporary', label: 'Temporary', hint: 'Provisional — register or connect later' },
];

function fullName(p: Pick<Patient, 'firstName' | 'lastName'>): string {
  return `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim() || '—';
}

// Years, or months/days for an infant (gap 329) — "—" only when there is no DOB.
const ageFromDob = (dob?: string | null): string => formatAge(dob);

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value: number | undefined;
  tone: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
      <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tone)}>
        <Icon className="size-5" />
      </div>
      <div className="min-w-0">
        <p className="font-headline text-xl font-bold text-on-surface">{value ?? '—'}</p>
        <p className="font-label text-xs text-on-surface-variant">{label}</p>
      </div>
    </div>
  );
}

export default function HospitalPatientsPage() {
  const [category, setCategory] = useState<PatientCategory>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [fetchTarget, setFetchTarget] = useState<Patient | null>(null);

  const [registerTarget, setRegisterTarget] = useState<Patient | null>(null);
  const [mergeTarget, setMergeTarget] = useState<Patient | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [historyTarget, setHistoryTarget] = useState<Patient | null>(null);
  const [linkTarget, setLinkTarget] = useState<Patient | null>(null);
  const [requestData, setRequestData] = useState<Patient | null>(null);

  const { runsHospital, canAccess } = usePermissions();
  // Merging moves a person's whole record: the Hospital Admin's job (gap 031).
  const canMerge = runsHospital();
  const canRegister = runsHospital() || canAccess('patients', 'create');
  const searching = search.trim().length > 0;

  const { data, isLoading, isFetching } = usePatientDirectory({
    category,
    search: search.trim() || undefined,
    page,
    limit: 20,
  });

  // Hospital-wide counts for the stat cards (search-independent).
  const allCount = usePatientDirectory({ category: 'all', limit: 1 }).data?.total;
  const regCount = usePatientDirectory({ category: 'registered', limit: 1 }).data?.total;
  const tempCount = usePatientDirectory({ category: 'temporary', limit: 1 }).data?.total;

  const patients = data?.patients ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  const countFor = (key: PatientCategory) =>
    key === 'all' ? allCount : key === 'registered' ? regCount : tempCount;

  const switchTab = useCallback((key: PatientCategory) => {
    setCategory(key);
    setPage(1);
  }, []);

  const generateToken = useGenerateAbhaToken();
  const [tokenLoadingId, setTokenLoadingId] = useState<string | null>(null);
  const linkAbha = async (p: Patient) => {
    setTokenLoadingId(p.id);
    try {
      const res = await generateToken.mutateAsync({
        abhaNumber: Number(String(p.abhaNumber ?? "").replace(/\D/g, '')),
        abhaAddress: p.abhaAddress ?? '',
        name: [p.firstName, p.lastName].filter(Boolean).join(' '),
        gender: (p.gender?.[0]?.toUpperCase() ?? 'O'),                      // male→M, female→F
        yearOfBirth: p.dateOfBirth ? new Date(p.dateOfBirth).getFullYear() : 0,
        hipId: (p as any).hipId ?? 'IN2410002937',
      })
      if (res) {
        setLinkTarget(p)
      }
    } catch (error) {
    } finally {
      setTokenLoadingId(null);
    }
  }

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Users className="size-5" />
          </div>
          <div>
            <h1 className="font-headline text-xl font-bold text-on-surface">Patients</h1>
            <p className="font-label text-sm text-on-surface-variant">
              Every patient the hospital has seen — registered and temporary.
            </p>
          </div>
        </div>
        {canMerge && (
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/hospital/patients/merge" />}
            title="Combine two records of the same patient"
          >
            <GitMerge className="size-4" />
            Merge duplicates
          </Button>
        )}
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="All patients" value={allCount} tone="bg-primary/10 text-primary" />
        <StatCard icon={BadgeCheck} label="Registered" value={regCount} tone="bg-emerald-500/10 text-emerald-600" />
        <StatCard icon={Clock} label="Temporary" value={tempCount} tone="bg-amber-500/10 text-amber-600" />
      </div>

      {/* Toolbar: tabs + search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-lowest p-3 shadow-sanctuary">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => {
            const c = countFor(t.key);
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => switchTab(t.key)}
                title={t.hint}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 font-label text-sm font-semibold transition-all',
                  category === t.key
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container-high',
                )}
              >
                {t.label}
                {c != null && (
                  <span
                    className={cn(
                      'ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      category === t.key ? 'bg-white/20 text-on-primary' : 'bg-surface-container-high text-on-surface-variant',
                    )}
                  >
                    {c}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, MRN, phone or ABHA…"
            className="h-9 pl-9"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl bg-surface-container-lowest shadow-sanctuary">
        <table className="w-full text-sm">
          <thead className="border-b border-surface-container">
            <tr className="font-label text-[10px] uppercase tracking-wider text-on-surface-variant">
              <th className="px-4 py-3 text-left">Patient</th>
              <th className="px-4 py-3 text-left">MRN</th>
              <th className="px-4 py-3 text-left">Gender</th>
              <th className="px-4 py-3 text-left">Age</th>
              <th className="px-4 py-3 text-left">Phone</th>
              <th className="px-4 py-3 text-left">Last visit</th>
              <th className="px-4 py-3 text-left">Registered</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8} className="h-40 text-center">
                  <Loader2 className="mx-auto size-6 animate-spin text-primary" />
                  <p className="mt-2 font-label text-xs text-on-surface-variant">
                    {searching ? 'Searching patients…' : 'Loading patients…'}
                  </p>
                </td>
              </tr>
            ) : patients.length === 0 ? (
              <tr>
                <td colSpan={8} className="h-40 text-center">
                  <UserRound className="mx-auto mb-2 size-8 text-on-surface-variant/40" />
                  {searching ? (
                    <>
                      <p className="font-label text-sm text-on-surface-variant">No patient matches “{search.trim()}”.</p>
                      <p className="mt-1 font-label text-xs text-on-surface-variant">
                        Check the spelling, or search by phone, MRN or ABHA number.
                        {category !== 'all' && ' Or look under All.'}
                      </p>
                    </>
                  ) : (
                    <p className="font-label text-sm text-on-surface-variant">
                      {category === 'temporary' ? 'No temporary patients.' : 'No patients registered yet.'}
                    </p>
                  )}
                  {canRegister && category !== 'temporary' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      nativeButton={false}
                      render={<Link href={REGISTER_NEW_PATIENT_HREF} />}
                    >
                      <UserPlus className="size-3.5" />
                      Register a new patient
                    </Button>
                  )}
                </td>
              </tr>
            ) : (
              patients.map((p) => {
                const temp = isTemporaryPatient(p);
                return (
                  <tr
                    key={p.id}
                    className="border-b border-surface-container/60 transition-colors last:border-0 hover:bg-surface-container-low/60"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <PatientPhoto patient={p} />
                        <div className="flex items-center gap-2">
                          {/* The name opens the full file; "Details" still opens
                              the quick edit dialog for a one-field correction. */}
                          <Link
                            href={`/hospital/patients/${p.id}`}
                            className="truncate font-label font-semibold text-on-surface hover:text-primary hover:underline"
                          >
                            {fullName(p)}
                          </Link>
                          {temp && (
                            <Badge className="border-amber-500/20 bg-amber-500/10 uppercase text-amber-700">Temp</Badge>
                          )}
                          <PatientMatchBadge matchedBy={p.matchedBy} oldMrn={p.matchedOldMrn} />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-on-surface-variant">{p.mrn}</td>
                    <td className="px-4 py-2.5 capitalize text-on-surface-variant">{p.gender ?? '—'}</td>
                    <td className="px-4 py-2.5 text-on-surface-variant">{ageFromDob(p.dateOfBirth)}</td>
                    <td className="px-4 py-2.5 text-on-surface-variant">{p.phone || '—'}</td>
                    <td className="px-4 py-2.5 text-xs text-on-surface-variant">
                      {p.lastVisitAt ? formatDate(p.lastVisitAt) : 'No visits yet'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-on-surface-variant">{formatDate(p.createdAt)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">


                        <Button
                          size="sm"
                          variant="outline"
                          nativeButton={false}
                          render={<Link href={`/hospital/patients/${p.id}`} />}
                          title="Everything this hospital holds on this patient"
                        >
                          <FolderOpen className="size-3.5" />
                          File
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setDetailId(p.id)} title="Edit demographics">
                          <Eye className="size-3.5" />
                          Details
                        </Button>


                        <Button size="sm" variant="ghost" onClick={() => setHistoryTarget(p)} title="History across all hospitals">
                          <Building2 className="size-3.5" />
                          History
                        </Button>

                        {p.abhaNumber &&
                          <Button size="sm" onClick={() => linkAbha(p)} disabled={tokenLoadingId === p.id} variant="outline" className="bg-sky-500/15 hover:bg-sky-500/30 text-sky-700 dark:text-sky-300 border-sky-400/40" title="Share this hospital's records to the patient's ABHA">
                            {tokenLoadingId === p.id
                              ? <Loader2 className="size-3.5 animate-spin" />
                              : <ShieldPlus className="size-3.5" />}
                            <span className="text-xs">{tokenLoadingId === p.id ? 'Preparing…' : 'Share to ABHA'}</span>
                          </Button>
                        }

                        {p.abhaNumber &&
                          <AbhaFetchCell patient={p} onRequest={() => setFetchTarget(p)} onFetch={() => setRequestData(p)} />
                        }
                        {canMerge && !temp && (
                          <Button
                            size="sm"
                            variant="ghost"
                            nativeButton={false}
                            render={<Link href={`/hospital/patients/merge?keep=${p.id}`} />}
                            title="Merge a duplicate record of this patient into this one"
                          >
                            <GitMerge className="size-3.5" />
                            Merge
                          </Button>
                        )}
                        {temp && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => setRegisterTarget(p)}>
                              <ClipboardCheck className="size-3.5" />
                              Register
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setMergeTarget(p)}>
                              <Link2 className="size-3.5" />
                              Connect
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        <LinkCareContextDialog
          patient={linkTarget}
          open={!!linkTarget}
          onOpenChange={(o: any) => !o && setLinkTarget(null)}
        />

        <FetchFromAbhaDialog
          patient={fetchTarget}
          open={!!fetchTarget}
          onOpenChange={(o) => !o && setFetchTarget(null)}
        />

        <RequestDataDialog
          patient={requestData}
          open={!!requestData}
          onOpenChange={(o) => !o && setRequestData(null)}

        />


        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-surface-container px-4 py-3">
            <span className="font-label text-xs text-on-surface-variant">
              {total} patient{total === 1 ? '' : 's'}
              {isFetching && <Loader2 className="ml-2 inline size-3 animate-spin" />}
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>
                Previous
              </Button>
              <span className="font-label text-xs text-on-surface-variant">
                {page} / {totalPages}
              </span>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((v) => v + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <PatientDetailDialog open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)} patientId={detailId} />
      <PatientGlobalHistoryDialog
        open={!!historyTarget}
        onOpenChange={(o) => !o && setHistoryTarget(null)}
        patientId={historyTarget?.id ?? null}
        patientName={historyTarget ? `${historyTarget.firstName ?? ''} ${historyTarget.lastName ?? ''}`.trim() : undefined}
      />
      <RegisterInPlaceDialog patient={registerTarget} onClose={() => setRegisterTarget(null)} />
      <MergeDialog patient={mergeTarget} onClose={() => setMergeTarget(null)} />
    </div>


  );


}

// Per-row ABHA fetch cell: reads the patient's consent status and shows the right control.
// null → "Fetch from ABHA" (request) · REQUESTED → pill · GRANTED → "Fetch Records"
function AbhaFetchCell({ patient, onRequest, onFetch, onView }: { patient: Patient; onRequest: () => void; onFetch?: () => void; onView?: () => void }) {
  const { data, isLoading } = useConsentStatus(patient.id);
  const status = data?.status ?? null;
  // only track the data-request once consent is granted
  const { data: fetchStatus } = useDataRequestStatus(patient.id, status === 'GRANTED');

  if (isLoading) {
    return <Loader2 className="size-3.5 animate-spin text-muted-foreground" />;
  }

  if (status === 'REQUESTED') {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-400" title="Waiting for the patient to approve in their PHR app">
          <Clock className="size-3" />
          Consent requested
        </span>
        <Button size="icon" variant="ghost" onClick={onRequest} title="Send another consent request" className="size-6 text-muted-foreground">
          <RotateCw className="size-3.5" />
        </Button>
      </span>
    );
  }

  if (status === 'GRANTED') {
    // records already pushed by the HIP and stored locally
    if (fetchStatus?.received) {
      return (
        <span className="inline-flex items-center gap-1.5">
          <Button size="sm" variant="outline" onClick={() => onView?.()} title="View the health records fetched from ABHA" className="bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-700 dark:text-indigo-300 border-indigo-400/40">
            <Eye className="size-3.5" />
            <span className="text-xs">View ABHA Records</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => onFetch?.()} title="Request the latest records from ABHA again" className="bg-amber-500/15 hover:bg-amber-500/30 text-amber-700 dark:text-amber-400 border-amber-400/40">
            <RotateCw className="size-3.5" />
            <span className="text-xs">Refresh</span>
          </Button>
        </span>
      );
    }
    // consent granted, waiting on / ready to pull the data
    return (
      <Button size="sm" onClick={() => onFetch?.()} variant="outline" className="bg-violet-500/15 hover:bg-violet-500/30 text-violet-700 dark:text-violet-300 border-violet-400/40" title="Consent granted — pull the records it covers">
        {fetchStatus?.status === 'REQUESTED' ? <Loader2 className="size-3.5 animate-spin" /> : <BadgeCheck className="size-3.5" />}
        <span className="text-xs">{fetchStatus?.status === 'REQUESTED' ? 'Fetching…' : 'Fetch Records'}</span>
      </Button>
    );
  }

  // DENIED / EXPIRED / REVOKED / REJECTED → show the status + allow re-request
  if (status) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-1 text-xs font-medium text-red-700 dark:text-red-400" title="The consent request did not succeed — you can send a new one">
          <Clock className="size-3" />
          Consent {status.toLowerCase()}
        </span>
        <Button size="icon" variant="ghost" onClick={onRequest} title="Send another consent request" className="size-6 text-muted-foreground">
          <RotateCw className="size-3.5" />
        </Button>
      </span>
    );
  }

  return (
    <Button size="sm" onClick={onRequest} variant="outline" className="bg-green-400/15 hover:bg-green-400/40" title="Request records from ABHA">
      <ShieldPlus className="size-3.5" />
      <span className="text-xs">Fetch from ABHA</span>
    </Button>
  );
}































































































































































































































