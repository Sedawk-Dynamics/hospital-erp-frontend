'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ClipboardCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { OtConsentBadge } from '@/components/ot/ot-consent-dialog';
import {
  useAnaesthesiaCases,
  type AnaesthesiaCase,
  type AnaesthesiaCaseRow,
  type AnaesthesiaDecision,
} from '@/hooks/use-ot-anaesthesia';
import { formatDate } from '@/lib/date-utils';
import { fullName } from '@/lib/person-name';
import { cn, getApiErrorMessage } from '@/lib/utils';

export const DECISIONS: Record<AnaesthesiaDecision, { label: string; badge: string }> = {
  fit: { label: 'Fit', badge: 'border-emerald-300 bg-emerald-100 text-emerald-800' },
  fit_high_risk: { label: 'Fit with high risk', badge: 'border-amber-300 bg-amber-100 text-amber-900' },
  not_fit: { label: 'Not fit', badge: 'border-red-300 bg-red-100 text-red-800' },
};

export function DecisionBadge({ decision }: { decision: AnaesthesiaDecision }) {
  return (
    <Badge variant="outline" className={DECISIONS[decision].badge}>
      {DECISIONS[decision].label}
    </Badge>
  );
}

export function UrgencyBadge({ urgency }: { urgency: AnaesthesiaCase['urgency'] }) {
  if (urgency === 'elective') return null;
  return (
    <Badge
      variant="outline"
      className={
        urgency === 'emergency'
          ? 'border-red-600 bg-red-600 text-white'
          : 'border-orange-300 bg-orange-100 text-orange-800'
      }
    >
      {urgency === 'emergency' ? 'Emergency' : 'Urgent'}
    </Badge>
  );
}

/** "20/12/2026 · 10:00–11:00 · OT-1", or what is still missing. */
export function slotLine(c: AnaesthesiaCase): string {
  if (!c.scheduledDate) {
    return c.preferredDate ? `Not scheduled yet · asked for ${formatDate(c.preferredDate)}` : 'Not scheduled yet';
  }
  const time = c.scheduledStartTime
    ? c.scheduledStartTime + (c.scheduledEndTime ? `–${c.scheduledEndTime}` : '')
    : null;
  return [formatDate(c.scheduledDate), time, c.room].filter(Boolean).join(' · ');
}

const TABS = [
  { key: 'todo', label: 'To check', empty: 'No patients are waiting for your check.' },
  { key: 'checked', label: 'Checked', empty: 'No checked patients are waiting for surgery.' },
  { key: 'past', label: 'Past', empty: 'No started, finished or cancelled surgeries yet.' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

function tabOf(c: AnaesthesiaCaseRow): TabKey {
  if (!c.canCheck) return 'past';
  return c.check ? 'checked' : 'todo';
}

/** Emergencies first, then the nearest surgery. Unscheduled ones go last. */
export function byUrgency(a: AnaesthesiaCaseRow, b: AnaesthesiaCaseRow): number {
  const emergency = Number(b.urgency === 'emergency') - Number(a.urgency === 'emergency');
  if (emergency) return emergency;
  const when = (c: AnaesthesiaCaseRow) => `${c.scheduledDate ?? '9999-12-31'} ${c.scheduledStartTime ?? '99:99'}`;
  return when(a).localeCompare(when(b));
}

export function AnaesthesiaCaseList() {
  const [tab, setTab] = useState<TabKey>('todo');
  const { data, isLoading, isError, error, refetch } = useAnaesthesiaCases();
  const groups: Record<TabKey, AnaesthesiaCaseRow[]> = { todo: [], checked: [], past: [] };
  for (const c of data ?? []) groups[tabOf(c)].push(c);
  groups.todo.sort(byUrgency);
  groups.checked.sort(byUrgency);
  const rows = groups[tab];

  return (
    <div className="animate-fade-in-up space-y-4">
      <div>
        <h1 className="font-headline text-xl font-bold">My Anaesthesia Cases</h1>
        <p className="text-sm text-muted-foreground">Surgeries where you are the anaesthetist.</p>
      </div>

      <div className="flex gap-1 border-b" role="tablist" aria-label="Cases">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
              tab === t.key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label} ({groups[t.key].length})
          </button>
        ))}
      </div>

      {isError ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {getApiErrorMessage(error, 'Could not load your cases.')}{' '}
          <button type="button" className="font-medium underline" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : rows.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
          {TABS.find((t) => t.key === tab)!.empty}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((c) => (
            <CaseCard key={c.id} item={c} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CaseCard({ item: c }: { item: AnaesthesiaCaseRow }) {
  const todo = c.canCheck && !c.check;
  // A past surgery that was never checked has nothing to open.
  const action = todo ? (c.hasDraft ? 'Continue check' : 'Start check') : c.check ? 'View check' : null;
  return (
    <li
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4',
        c.urgency === 'emergency' && todo && 'border-l-4 border-l-red-600',
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{c.procedureName}</span>
          <UrgencyBadge urgency={c.urgency} />
          {c.check && <DecisionBadge decision={c.check.decision} />}
          {todo && c.hasDraft && <Badge variant="outline">Draft saved</Badge>}
          <OtConsentBadge consent={c.consent} status={c.status} urgency={c.urgency} />
          {!c.canCheck && (
            <Badge variant="outline" className="capitalize">
              {c.status.replace('_', ' ')}
            </Badge>
          )}
        </div>
        <p className="text-sm">
          {fullName(c.patient)}
          {c.patient.mrn && <span className="text-muted-foreground"> · {c.patient.mrn}</span>}
        </p>
        <p className="text-xs text-muted-foreground">
          {slotLine(c)}
          {c.surgeonName && ` · ${c.surgeonName}`}
        </p>
      </div>
      {action && (
        <Link
          href={`/doctor/anaesthesia/${c.id}`}
          className={buttonVariants({ variant: todo ? 'default' : 'outline', size: 'sm' })}
        >
          <ClipboardCheck className="mr-1.5 h-4 w-4" />
          {action}
        </Link>
      )}
    </li>
  );
}
