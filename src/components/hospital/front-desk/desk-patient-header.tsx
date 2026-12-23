'use client';

import type { ReactNode } from 'react';
import { CalendarClock, Eye, History, IndianRupee, Loader2, Ticket, X } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatAge, formatDate } from '@/lib/date-utils';
import { rupees } from '@/lib/follow-up-fee';
import { usePatient } from '@/hooks/use-hospital';
import { usePatientVisitStatus } from '@/hooks/use-registration-fee';
import {
  doctorLabel,
  isLiveAppointment,
  shortTime,
  tokenOf,
  useDeskPatientBills,
  useDeskTodayAppointments,
  type DeskPatient,
} from '@/hooks/use-front-desk';
import { isTemporaryPatient } from '@/components/hospital/temp-patient-actions';
import { DESK_SHORTCUTS } from '@/hooks/use-desk-shortcuts';
import { Kbd } from './kbd';

// Who the desk is serving, what they owe and when they were last here — on
// screen the moment they are picked, and kept there while the panels open.

const STATUS_LABEL: Record<string, string> = {
  pending_payment: 'Awaiting payment',
  booked: 'Booked',
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  in_consultation: 'With doctor',
  completed: 'Seen',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};

/** "today", "1 day ago", "12 days ago". Empty for a date in the future. */
export function daysAgo(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const days = Math.floor((now.getTime() - then) / 86_400_000);
  if (days < 0) return '';
  if (days === 0) return 'today';
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

function Tile({
  icon: Icon,
  label,
  onClick,
  tone = 'neutral',
  children,
  title,
}: {
  icon: typeof IndianRupee;
  label: string;
  onClick?: () => void;
  tone?: 'neutral' | 'due' | 'clear';
  children: ReactNode;
  title?: string;
}) {
  const body = (
    <>
      <span className="flex items-center gap-1.5 font-label text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </span>
      <span className="mt-1 block min-w-0">{children}</span>
    </>
  );
  const className = cn(
    'min-w-0 rounded-lg border px-3 py-2.5 text-left',
    tone === 'due' && 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40',
    tone === 'clear' && 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30',
    tone === 'neutral' && 'border-surface-container bg-surface-container-low',
  );
  return onClick ? (
    <button type="button" onClick={onClick} title={title} className={cn(className, 'transition-colors hover:border-primary/50')}>
      {body}
    </button>
  ) : (
    <div className={className} title={title}>
      {body}
    </div>
  );
}

export function DeskPatientHeader({
  patient: picked,
  showDues,
  showToday,
  onOpenBill,
  onOpenToday,
  onViewDetails,
  onClear,
}: {
  patient: DeskPatient;
  showDues: boolean;
  showToday: boolean;
  onOpenBill: () => void;
  onOpenToday: () => void;
  onViewDetails: () => void;
  onClear: () => void;
}) {
  const { data: full } = usePatient(picked.id);
  const visit = usePatientVisitStatus(picked.id);
  const bills = useDeskPatientBills(picked.id, showDues);
  const today = useDeskTodayAppointments(picked.id, showToday);

  // What the search knew, filled in by the full record once it loads.
  const p = { ...picked, ...(full ?? {}) } as DeskPatient & { isActive?: boolean };
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unnamed patient';
  const initials = `${p.firstName?.[0] ?? ''}${p.lastName?.[0] ?? ''}`.toUpperCase() || '?';
  const age = p.dateOfBirth ? formatAge(p.dateOfBirth) : null;
  const facts = [
    p.mrn,
    age && age !== '—' ? age : null,
    p.gender ? p.gender[0].toUpperCase() + p.gender.slice(1) : null,
    p.phone,
  ].filter(Boolean);

  // Older servers send only lastVisitAt, which counts a booking for today.
  const v = visit.data;
  const hasPrevious = v ? v.previousVisitAt !== undefined : false;
  const lastAt = v ? (hasPrevious ? v.previousVisitAt : v.lastVisitAt) ?? null : null;
  const lastDoctor = hasPrevious ? v?.previousVisitDoctor : null;

  const live = (today.data ?? []).filter(isLiveAppointment);
  const next = live[0];

  return (
    <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/[0.03] p-4">
      <div className="flex flex-wrap items-start gap-3">
        <Avatar className="h-11 w-11 rounded-xl">
          <AvatarFallback className="rounded-xl bg-primary/10 text-sm font-bold text-primary">{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-headline text-lg font-bold leading-tight">
            <span className="truncate" data-testid="desk-patient-name">{name}</span>
            {isTemporaryPatient(p) && <Badge variant="secondary" className="uppercase">Temporary</Badge>}
            {p.isActive === false && <Badge variant="destructive">Inactive</Badge>}
          </p>
          <p className="mt-0.5 font-label text-xs text-on-surface-variant">{facts.join(' · ')}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onViewDetails}>
            <Eye className="h-3.5 w-3.5" />
            Details
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5"
            onClick={onClear}
            title={`${DESK_SHORTCUTS.clear.label} (${DESK_SHORTCUTS.clear.keys})`}
          >
            <X className="h-3.5 w-3.5" />
            Change patient
            <Kbd>{DESK_SHORTCUTS.clear.keys}</Kbd>
          </Button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {showDues && (
          <Tile
            icon={IndianRupee}
            label="Dues"
            onClick={onOpenBill}
            title="Open bills and collect"
            tone={bills.data ? (bills.data.outstanding > 0 ? 'due' : 'clear') : 'neutral'}
          >
            {bills.isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-on-surface-variant" />
            ) : bills.isError ? (
              <span className="text-sm text-on-surface-variant">Could not load bills</span>
            ) : bills.data && bills.data.outstanding > 0 ? (
              <>
                <span className="block font-headline text-lg font-extrabold text-red-700 dark:text-red-400" data-testid="desk-dues">
                  {rupees(bills.data.outstanding)}
                </span>
                <span className="block text-xs text-on-surface-variant">
                  on {bills.data.unpaid.length} unpaid bill{bills.data.unpaid.length === 1 ? '' : 's'}
                </span>
              </>
            ) : (
              <>
                <span className="block font-headline text-lg font-extrabold text-emerald-700 dark:text-emerald-400" data-testid="desk-dues">
                  No dues
                </span>
                <span className="block text-xs text-on-surface-variant">
                  {bills.data?.drafts.length
                    ? `${bills.data.drafts.length} draft bill${bills.data.drafts.length === 1 ? '' : 's'} not issued yet`
                    : 'All bills settled'}
                </span>
              </>
            )}
          </Tile>
        )}

        <Tile icon={History} label="Last visit">
          {visit.isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-on-surface-variant" />
          ) : !v ? (
            <span className="text-sm text-on-surface-variant">Not available</span>
          ) : lastAt ? (
            <>
              <span className="block font-headline text-base font-bold" data-testid="desk-last-visit">
                {formatDate(lastAt)}
                {daysAgo(lastAt) && (
                  <span className="ml-1 font-label text-xs font-normal text-on-surface-variant">({daysAgo(lastAt)})</span>
                )}
              </span>
              <span className="block truncate text-xs text-on-surface-variant">
                {[lastDoctor, v.priorEncounters > 0 ? `${v.priorEncounters} visit${v.priorEncounters === 1 ? '' : 's'} here` : null]
                  .filter(Boolean)
                  .join(' · ') || ' '}
              </span>
            </>
          ) : (
            <>
              <span className="block font-headline text-base font-bold" data-testid="desk-last-visit">
                {v.isFirstVisit ? 'First visit here' : 'No earlier visit'}
              </span>
              <span className="block text-xs text-on-surface-variant">
                {v.isFirstVisit ? 'Not seen at this hospital before' : 'Only today’s booking is on file'}
              </span>
            </>
          )}
        </Tile>

        {showToday && (
          <Tile icon={next ? Ticket : CalendarClock} label="Today" onClick={onOpenToday} title="Today’s visits and tokens">
            {today.isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-on-surface-variant" />
            ) : next ? (
              <>
                <span className="block truncate font-headline text-base font-bold" data-testid="desk-today">
                  {tokenOf(next) ? `Token #${tokenOf(next)}` : 'No token yet'}
                  <span className="ml-1 font-label text-xs font-normal text-on-surface-variant">
                    · {STATUS_LABEL[next.status] ?? next.status}
                  </span>
                </span>
                <span className="block truncate text-xs text-on-surface-variant">
                  {doctorLabel(next)} · {shortTime(next.startTime)}
                  {live.length > 1 ? ` · +${live.length - 1} more` : ''}
                </span>
              </>
            ) : (
              <>
                <span className="block font-headline text-base font-bold" data-testid="desk-today">
                  Nothing booked
                </span>
                <span className="block text-xs text-on-surface-variant">Book a walk-in to give a token</span>
              </>
            )}
          </Tile>
        )}
      </div>
    </div>
  );
}
