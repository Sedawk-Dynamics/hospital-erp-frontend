'use client';

import { CalendarClock, Loader2, Printer, Ticket } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { rupees } from '@/lib/follow-up-fee';
import { PANEL_WIDTH } from '@/components/shared/panel-shell';
import {
  AppointmentRowActions,
  type AppointmentRowLike,
} from '@/components/hospital/appointment-row-actions';
import { StatusProgression } from '@/components/hospital/status-progression';
import {
  doctorLabel,
  isLiveAppointment,
  needsToken,
  shortTime,
  tokenOf,
  useDeskTodayAppointments,
  type DeskAppointment,
  type DeskPatient,
} from '@/hooks/use-front-desk';

// Today's visits for the selected patient: the token, the doctor, the fee, and
// everything the queue row offers (collect, confirm, check in, reschedule…).

export function DeskTodayPanel({
  open,
  onOpenChange,
  patient,
  canIssueToken,
  issuingId,
  onIssueToken,
  onPrintSlip,
  onChanged,
  onWalkIn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient: DeskPatient;
  canIssueToken: boolean;
  /** The appointment a token is being issued for right now. */
  issuingId: string | null;
  onIssueToken: (apt: DeskAppointment) => void;
  onPrintSlip: (apt: DeskAppointment) => void;
  onChanged: () => void;
  /** Offered when nothing is booked today. */
  onWalkIn?: () => void;
}) {
  const { data = [], isLoading, isError, refetch } = useDeskTodayAppointments(patient.id, open);
  const live = data.filter(isLiveAppointment);
  const closed = data.filter((a) => !isLiveAppointment(a));
  const name = [patient.firstName, patient.lastName].filter(Boolean).join(' ');

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={cn(PANEL_WIDTH.lg, 'gap-0 overflow-y-auto p-0')}>
        <SheetHeader className="border-b px-6 py-4 pr-14">
          <SheetTitle className="flex items-center gap-2 font-headline text-lg font-bold">
            <Ticket className="h-5 w-5 text-primary" />
            Today’s visits
          </SheetTitle>
          <SheetDescription>
            {name}
            {patient.mrn ? ` · ${patient.mrn}` : ''} — issue the queue token and check them in.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-3 px-6 py-5">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading today’s visits…
            </div>
          ) : isError ? (
            <div className="space-y-2 text-sm">
              <p>Today’s visits could not be loaded.</p>
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          ) : live.length === 0 ? (
            <div className="rounded-xl border border-dashed p-6 text-center">
              <CalendarClock className="mx-auto mb-2 h-8 w-8 text-muted-foreground/60" />
              <p className="font-label text-sm font-semibold">Nothing booked for today</p>
              <p className="mt-1 text-xs text-muted-foreground">A token is given with a booking.</p>
              {onWalkIn && (
                <Button size="sm" className="mt-3" onClick={onWalkIn}>
                  Book a walk-in
                </Button>
              )}
            </div>
          ) : (
            live.map((apt) => (
              <TodayRow
                key={apt.id}
                apt={apt}
                canIssueToken={canIssueToken}
                issuing={issuingId === apt.id}
                onIssueToken={() => onIssueToken(apt)}
                onPrintSlip={() => onPrintSlip(apt)}
                onChanged={onChanged}
              />
            ))
          )}

          {closed.length > 0 && (
            <div className="pt-2">
              <p className="mb-2 font-label text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Earlier today
              </p>
              {closed.map((apt) => (
                <p key={apt.id} className="text-xs text-muted-foreground">
                  {shortTime(apt.startTime)} · {doctorLabel(apt)} · {apt.status.replace('_', ' ')}
                  {tokenOf(apt) ? ` · Token #${tokenOf(apt)}` : ''}
                </p>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function TodayRow({
  apt,
  canIssueToken,
  issuing,
  onIssueToken,
  onPrintSlip,
  onChanged,
}: {
  apt: DeskAppointment;
  canIssueToken: boolean;
  issuing: boolean;
  onIssueToken: () => void;
  onPrintSlip: () => void;
  onChanged: () => void;
}) {
  const token = tokenOf(apt);
  const due = apt.paymentInfo?.balanceDue ?? 0;
  return (
    <div className="space-y-3 rounded-xl border bg-surface-container-lowest p-4" data-testid="desk-today-row">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'inline-flex h-12 min-w-12 items-center justify-center rounded-lg px-2 font-headline text-lg font-extrabold',
            token ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
          )}
        >
          {token ? `#${token}` : '—'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-label text-sm font-bold">{doctorLabel(apt)}</p>
          <p className="font-label text-xs text-on-surface-variant">
            {shortTime(apt.startTime)}
            {apt.endTime ? `–${shortTime(apt.endTime)}` : ''}
            {' · '}
            {(apt.consultationType || apt.type || 'consultation').replace('_', ' ')}
          </p>
          <p className="mt-0.5 font-label text-xs">
            {apt.paymentInfo
              ? due > 0
                ? <span className="font-semibold text-amber-700">{rupees(due)} to collect</span>
                : <span className="text-emerald-700">Fee settled</span>
              : <span className="text-on-surface-variant">No bill yet</span>}
          </p>
        </div>
        <StatusProgression status={apt.status} />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {/* With a token already, Confirm / Check In come from the row actions. */}
        {canIssueToken && !token && needsToken(apt) && (
          <Button
            size="sm"
            className="gap-1.5"
            onClick={onIssueToken}
            disabled={issuing}
            title="Give today’s queue token and check the patient in"
          >
            {issuing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ticket className="h-3.5 w-3.5" />}
            Issue token
          </Button>
        )}
        {token && (
          <Button size="sm" variant="outline" className="gap-1.5" onClick={onPrintSlip}>
            <Printer className="h-3.5 w-3.5" />
            Print slip
          </Button>
        )}
        <AppointmentRowActions
          appointment={apt as unknown as AppointmentRowLike}
          onChanged={onChanged}
        />
      </div>
    </div>
  );
}
