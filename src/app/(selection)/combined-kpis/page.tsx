'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, BedDouble, Building2, Stethoscope, UserPlus, Wallet } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useGroupKpis, type KpiPeriod } from '@/hooks/use-hospitals';
import { useEnterHospital } from '@/hooks/use-enter-hospital';
import { formatINR } from '@/lib/money';
import { cn } from '@/lib/utils';

// Combined KPIs (gap #002, step 3): the owner's hospitals side by side, with
// their totals. Each hospital opens its own dashboard.

const PERIODS: Array<{ value: KpiPeriod; label: string; phrase: string }> = [
  { value: 'today', label: 'Today', phrase: 'today' },
  { value: 'week', label: 'Last 7 days', phrase: 'in the last 7 days' },
  { value: 'month', label: 'This month', phrase: 'this month' },
];

/** '2026-12-04' → '4 Dec', read as a calendar day (no time-zone shift). */
function dayLabel(ymd: string, withYear = false): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

const percent = (p: number | null) => (p === null ? '—' : `${p}%`);

export default function CombinedKpisPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [period, setPeriod] = useState<KpiPeriod>('today');
  const { data, isLoading, isError, refetch } = useGroupKpis(period);
  const { enter, enteringId } = useEnterHospital();

  const roleSlug = user?.role?.slug || user?.roles?.[0];
  const roleName = user?.role?.name || '';
  const isOwner = roleSlug === 'admin' || roleName === 'admin';

  // The combined view is the owner's; staff go to their hospital list.
  useEffect(() => {
    if (user && !isOwner) router.replace('/select-hospital');
  }, [user, isOwner, router]);

  const phrase = PERIODS.find((p) => p.value === period)!.phrase;
  const range = data
    ? data.from === data.to
      ? dayLabel(data.to, true)
      : `${dayLabel(data.from)} – ${dayLabel(data.to, true)}`
    : '';
  const totals = data?.totals;

  const tiles = totals
    ? [
        {
          label: 'Collections',
          icon: Wallet,
          value: formatINR(totals.collections),
          note: totals.advances > 0
            ? `Received on bills ${phrase}, plus ${formatINR(totals.advances)} in advances held`
            : `Received on bills ${phrase}`,
        },
        {
          label: 'Occupancy',
          icon: BedDouble,
          value: percent(totals.beds.occupancyPercent),
          note: totals.beds.total > 0
            ? `${totals.beds.occupied} of ${totals.beds.total} beds occupied now`
            : 'No beds set up yet',
        },
        {
          label: 'OPD Visits',
          icon: Stethoscope,
          value: totals.opdVisits.toLocaleString('en-IN'),
          note: `Outpatient visits ${phrase}`,
        },
        {
          label: 'Admissions',
          icon: UserPlus,
          value: totals.admittedNow.toLocaleString('en-IN'),
          note: `Admitted now · ${totals.newAdmissions} new ${phrase}`,
        },
      ]
    : [];

  return (
    <div className="mx-auto max-w-6xl">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-8 animate-fade-in-up">
        <div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/owner-home')}
              aria-label="Back"
              className="p-2 rounded-lg hover:bg-surface-container-low transition-colors"
            >
              <ArrowLeft className="h-5 w-5 text-on-surface-variant" />
            </button>
            <h1 className="font-headline text-2xl font-extrabold">Combined KPIs</h1>
          </div>
          <p className="mt-1 font-label text-sm text-on-surface-variant">
            {data
              ? `${data.totals.hospitals} hospital${data.totals.hospitals === 1 ? '' : 's'} · ${range}`
              : 'All your hospitals together'}
          </p>
        </div>

        <div role="group" aria-label="Period" className="inline-flex self-start rounded-xl bg-surface-container-low p-1">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              aria-pressed={period === p.value}
              className={cn(
                'px-4 py-1.5 rounded-lg font-label text-sm font-semibold transition-colors',
                period === p.value
                  ? 'bg-surface-container-lowest text-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading && (
        <div className="flex justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      )}

      {isError && !isLoading && (
        <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-10 text-center">
          <p className="font-label text-sm text-on-surface-variant mb-4">Could not load the figures.</p>
          <button
            onClick={() => refetch()}
            className="bg-primary text-on-primary font-label font-bold text-sm px-5 py-2 rounded-xl"
          >
            Try again
          </button>
        </div>
      )}

      {data && data.hospitals.length === 0 && (
        <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-12 text-center">
          <Building2 className="mx-auto h-8 w-8 text-on-surface-variant mb-3" />
          <p className="font-label text-sm text-on-surface-variant">You don&apos;t own any hospitals yet.</p>
        </div>
      )}

      {data && data.hospitals.length > 0 && (
        <>
          {/* Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
            {tiles.map(({ label, icon: Icon, value, note }) => (
              <div
                key={label}
                className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-5 border-l-4 border-primary animate-fade-in-up"
              >
                <div className="flex items-center justify-between mb-3">
                  <p className="font-label text-xs font-semibold uppercase tracking-widest text-on-surface-variant">{label}</p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="font-headline text-2xl font-bold tabular-nums">{value}</p>
                <p className="mt-1 font-label text-xs text-on-surface-variant">{note}</p>
              </div>
            ))}
          </div>

          {/* By hospital */}
          <h2 className="font-headline text-lg font-bold mb-1">By hospital</h2>
          <p className="font-label text-sm text-on-surface-variant mb-4">Open a hospital to see its own dashboard.</p>

          <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-x-auto">
            <table className="w-full min-w-[760px] font-label text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-on-surface-variant border-b border-surface-container">
                  <th className="px-5 py-3 font-semibold">Hospital</th>
                  <th className="px-5 py-3 font-semibold text-right">Collections</th>
                  <th className="px-5 py-3 font-semibold text-right">Occupancy</th>
                  <th className="px-5 py-3 font-semibold text-right">OPD visits</th>
                  <th className="px-5 py-3 font-semibold text-right">Admitted now</th>
                  <th className="px-5 py-3 font-semibold text-right">New admissions</th>
                  <th className="px-5 py-3"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {data.hospitals.map((h) => {
                  const opening = enteringId === h.id;
                  return (
                    <tr key={h.id} className="border-b border-surface-container last:border-0 hover:bg-surface-container-low/50">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold">{h.name}</span>
                          {h.hospitalCode && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 bg-primary/10 text-primary rounded-full font-mono tracking-wider">
                              {h.hospitalCode}
                            </span>
                          )}
                          {!h.isActive && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-error-container text-on-error-container">
                              Inactive
                            </span>
                          )}
                        </div>
                        {h.city && <p className="text-xs text-on-surface-variant">{h.city}</p>}
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums">
                        {formatINR(h.collections)}
                        {h.advances > 0 && (
                          <p className="text-xs text-on-surface-variant">+ {formatINR(h.advances)} advances</p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums">
                        {percent(h.beds.occupancyPercent)}
                        {h.beds.total > 0 && (
                          <p className="text-xs text-on-surface-variant">{h.beds.occupied}/{h.beds.total} beds</p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums">{h.opdVisits.toLocaleString('en-IN')}</td>
                      <td className="px-5 py-4 text-right tabular-nums">{h.admittedNow.toLocaleString('en-IN')}</td>
                      <td className="px-5 py-4 text-right tabular-nums">{h.newAdmissions.toLocaleString('en-IN')}</td>
                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => enter(h.id, '/hospital/dashboard')}
                          disabled={!h.isActive || enteringId !== null}
                          aria-label={`Open ${h.name} dashboard`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1.5 font-bold text-primary transition-colors hover:bg-primary hover:text-on-primary disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap"
                        >
                          {opening ? 'Opening…' : 'Dashboard'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
