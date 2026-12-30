'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarCheck, Footprints, IndianRupee, Loader2, Printer, Ticket, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { usePermissions, type PermissionAction } from '@/hooks/use-permissions';
import { DESK_SHORTCUTS, useDeskShortcuts, type DeskAction } from '@/hooks/use-desk-shortcuts';
import {
  deskKeys,
  deskTodayQuery,
  doctorLabel,
  isLiveAppointment,
  needsToken,
  tokenOf,
  useIssueToken,
  type DeskAppointment,
  type DeskPatient,
} from '@/hooks/use-front-desk';
import { FrontDeskRegisterDialog } from '@/components/hospital/frontdesk-register-dialog';
import { CreateAppointmentDialog } from '@/components/hospital/create-appointment-dialog';
import { BillGeneratorDialog } from '@/components/hospital/billing/bill-generator-dialog';
import { PatientDetailDialog } from '@/components/hospital/patient-detail-dialog';
import type { Patient } from '@/types';
import { DeskPatientSearch } from './desk-patient-search';
import { DeskPatientHeader } from './desk-patient-header';
import { DeskTodayPanel } from './desk-today-panel';
import { DeskBillPanel } from './desk-bill-panel';
import { DeskPrintPanel } from './desk-print-panel';
import { printSlipFor, useDeskHospitalName } from './desk-print';
import { Kbd } from './kbd';

// Item 028 — one desk. Find the patient once; book, give a token, bill and
// print from side panels while their dues, last visit and today's booking stay
// on screen. Every action reuses the screen that already did it elsewhere.

type Panel = 'newPatient' | 'book' | 'walkIn' | 'today' | 'bill' | 'print';

type PatientLike = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  mrn?: string | null;
  phone?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
};

export function toDeskPatient(p: PatientLike): DeskPatient {
  return {
    id: p.id,
    firstName: p.firstName ?? '',
    lastName: p.lastName ?? null,
    mrn: p.mrn ?? null,
    phone: p.phone ?? null,
    gender: p.gender ?? null,
    dateOfBirth: p.dateOfBirth ?? null,
  };
}

interface ActionDef {
  key: DeskAction;
  label: string;
  icon: ComponentType<{ className?: string }>;
  show: boolean;
  needsPatient: boolean;
  run: () => void;
  busy?: boolean;
  primary?: boolean;
}

export function FrontDeskWorkspace({
  patient,
  onPatientChange,
  onChanged,
}: {
  patient: DeskPatient | null;
  onPatientChange: (patient: DeskPatient | null) => void;
  /** Something was booked, collected or issued — the host refreshes its own lists. */
  onChanged?: () => void;
}) {
  const queryClient = useQueryClient();
  const perms = usePermissions();
  // The Hospital Manager has no row in the permission table but runs the place.
  const can = (module: string, action: PermissionAction) => perms.runsHospital() || perms.canAccess(module, action);
  const canRegister = can('patients', 'create');
  const canBook = can('appointments', 'create');
  const canSeeAppointments = can('appointments', 'read');
  const canToken = can('appointments', 'update') && canSeeAppointments;
  const canBill = can('billing', 'read');
  const canCollect = can('payments', 'create');
  const canCreateBill = can('billing', 'create');

  const searchRef = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [billGenerator, setBillGenerator] = useState<{ billId: string | null } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [issuingId, setIssuingId] = useState<string | null>(null);
  const issue = useIssueToken();
  const hospitalName = useDeskHospitalName();

  // Gap 031: "Register a new patient" from a search that found nobody lands
  // here with ?register=1 — open the form, then drop the flag so a refresh
  // does not open it again.
  useEffect(() => {
    if (!canRegister) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('register') !== '1') return;
    setPanel('newPatient');
    params.delete('register');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
  }, [canRegister]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: deskKeys.all });
    queryClient.invalidateQueries({ queryKey: ['hospital'] });
    onChanged?.();
  };

  const focusSearch = () => {
    searchRef.current?.focus();
    searchRef.current?.select();
  };

  const select = (p: PatientLike) => onPatientChange(toDeskPatient(p));

  const clearPatient = () => {
    setPanel(null);
    onPatientChange(null);
    setTimeout(focusSearch, 0);
  };

  const closePanel = (open: boolean) => {
    if (!open) setPanel(null);
  };

  const printSlip = (apt: DeskAppointment, tokenNumber?: string | null) => {
    if (patient) printSlipFor(apt, patient, hospitalName, tokenNumber);
  };

  const runIssue = async (apt: DeskAppointment) => {
    setIssuingId(apt.id);
    try {
      const r = await issue.mutateAsync(apt);
      const label = r.tokenNumber ? `Token #${r.tokenNumber}` : 'Token';
      if (r.checkInError) {
        toast.warning(
          `${label} issued for ${doctorLabel(apt)}, but the check-in failed: ${getApiErrorMessage(r.checkInError, 'check them in from the queue')}`,
          { duration: 12000 },
        );
      } else {
        toast.success(`${label} — ${doctorLabel(apt)}${r.checkedIn ? ' · checked in' : ''}`, {
          duration: 10000,
          action: r.tokenNumber ? { label: 'Print slip', onClick: () => printSlip(apt, r.tokenNumber) } : undefined,
        });
      }
      onChanged?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not issue the token'));
    } finally {
      setIssuingId(null);
    }
  };

  /**
   * One booking today waiting for its token: issue it. More than one: show
   * them. None: a token comes with a booking, so offer the walk-in.
   */
  const handleToken = async () => {
    if (!patient) return;
    let list: DeskAppointment[];
    try {
      list = await queryClient.fetchQuery({ ...deskTodayQuery(patient.id), staleTime: 0 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not read today’s visits'));
      return;
    }
    const live = list.filter(isLiveAppointment);
    const waiting = live.filter(needsToken);
    if (live.length === 0) {
      if (canBook) {
        toast.info('Nothing booked today — book a walk-in to give a token');
        setPanel('walkIn');
      } else {
        toast.info('Nothing is booked for this patient today');
      }
      return;
    }
    if (waiting.length === 0) {
      const apt = live[0];
      toast.info(`Already has Token #${tokenOf(apt)} — ${doctorLabel(apt)}`, {
        action: { label: 'Print slip', onClick: () => printSlip(apt) },
      });
      return;
    }
    if (waiting.length > 1) {
      setPanel('today');
      return;
    }
    await runIssue(waiting[0]);
  };

  const actions: ActionDef[] = [
    { key: 'book', label: 'Book appointment', icon: CalendarCheck, show: canBook, needsPatient: false, run: () => setPanel('book') },
    { key: 'walkIn', label: 'Walk-in', icon: Footprints, show: canBook, needsPatient: false, run: () => setPanel('walkIn'), primary: true },
    { key: 'token', label: 'Issue token', icon: Ticket, show: canToken, needsPatient: true, run: () => void handleToken(), busy: issue.isPending },
    { key: 'bill', label: 'Bill & collect', icon: IndianRupee, show: canBill, needsPatient: true, run: () => setPanel('bill') },
    { key: 'print', label: 'Print', icon: Printer, show: canBill || canSeeAppointments, needsPatient: true, run: () => setPanel('print') },
  ];

  const trigger = (a: ActionDef) => () => {
    if (a.needsPatient && !patient) {
      toast.info('Find the patient first');
      focusSearch();
      return;
    }
    a.run();
  };

  const shortcutFor = (key: DeskAction) => {
    const a = actions.find((x) => x.key === key);
    return a?.show ? trigger(a) : undefined;
  };

  useDeskShortcuts({
    search: focusSearch,
    newPatient: canRegister ? () => setPanel('newPatient') : undefined,
    book: shortcutFor('book'),
    walkIn: shortcutFor('walkIn'),
    token: shortcutFor('token'),
    bill: shortcutFor('bill'),
    print: shortcutFor('print'),
    clear: patient ? clearPatient : undefined,
  });

  const visible = actions.filter((a) => a.show);

  return (
    <section aria-label="Front desk workspace" className="space-y-4 rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <DeskPatientSearch
          inputRef={searchRef}
          onSelect={select}
          onRegisterNew={canRegister ? () => setPanel('newPatient') : undefined}
          autoFocus={!patient}
        />
        {canRegister && (
          <Button variant="outline" className="h-11 gap-2" onClick={() => setPanel('newPatient')}>
            <UserPlus className="h-4 w-4" />
            New patient
            <Kbd>{DESK_SHORTCUTS.newPatient.keys}</Kbd>
          </Button>
        )}
      </div>

      {patient ? (
        <DeskPatientHeader
          patient={patient}
          showDues={canBill}
          showToday={canSeeAppointments}
          onOpenBill={() => setPanel('bill')}
          onOpenToday={() => setPanel('today')}
          onViewDetails={() => setDetailsOpen(true)}
          onClear={clearPatient}
        />
      ) : (
        <p className="rounded-lg border border-dashed px-4 py-3 font-label text-sm text-on-surface-variant">
          Find the patient first. Their dues, last visit and today’s token show here and stay while you book, bill and
          print.{canSeeAppointments ? ' You can also pick a name from the queue below.' : ''}
        </p>
      )}

      {visible.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {visible.map((a) => {
            const blocked = a.needsPatient && !patient;
            return (
              <Button
                key={a.key}
                variant={a.primary ? 'default' : 'outline'}
                className={cn('gap-2', blocked && 'opacity-60')}
                onClick={trigger(a)}
                disabled={a.busy}
                aria-keyshortcuts={DESK_SHORTCUTS[a.key].keys}
                title={blocked ? 'Find the patient first' : `${a.label} (${DESK_SHORTCUTS[a.key].keys})`}
              >
                {a.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <a.icon className="h-4 w-4" />}
                {a.label}
                <Kbd>{DESK_SHORTCUTS[a.key].keys}</Kbd>
              </Button>
            );
          })}
        </div>
      )}

      <p className="hidden font-label text-[11px] text-on-surface-variant md:block">
        Keyboard: <Kbd className="ml-0">/</Kbd> or <Kbd className="ml-0">Alt+S</Kbd> search ·{' '}
        <Kbd className="ml-0">Alt+X</Kbd> change patient · <Kbd className="ml-0">Esc</Kbd> closes a panel
      </p>

      {/* ── Panels. Each opens from the right; the header above stays in view. ── */}
      <FrontDeskRegisterDialog
        open={panel === 'newPatient'}
        onOpenChange={closePanel}
        initialMode="new"
        presentation="sheet"
        onRegistered={select}
        onBooked={select}
        onSuccess={refresh}
      />
      <FrontDeskRegisterDialog
        open={panel === 'walkIn'}
        onOpenChange={closePanel}
        initialMode="existing"
        initialPatient={patient as unknown as Patient | null}
        presentation="sheet"
        onRegistered={select}
        onBooked={select}
        onSuccess={refresh}
      />
      <CreateAppointmentDialog
        open={panel === 'book'}
        onOpenChange={closePanel}
        initialPatient={
          patient ? { id: patient.id, firstName: patient.firstName, lastName: patient.lastName ?? '', mrn: patient.mrn ?? '' } : null
        }
        presentation="sheet"
        onBooked={(p) => {
          select(p);
          refresh();
        }}
      />

      {patient && (
        <>
          <DeskTodayPanel
            open={panel === 'today'}
            onOpenChange={closePanel}
            patient={patient}
            canIssueToken={canToken}
            issuingId={issuingId}
            onIssueToken={(apt) => void runIssue(apt)}
            onPrintSlip={(apt) => printSlip(apt)}
            onChanged={refresh}
            onWalkIn={canBook ? () => setPanel('walkIn') : undefined}
          />
          <DeskBillPanel
            open={panel === 'bill'}
            onOpenChange={closePanel}
            patient={patient}
            showToday={canSeeAppointments}
            canCollect={canCollect}
            canCreateBill={canCreateBill}
            onNewBill={() => {
              setPanel(null);
              setBillGenerator({ billId: null });
            }}
            onContinueDraft={(billId) => {
              setPanel(null);
              setBillGenerator({ billId });
            }}
            onChanged={refresh}
          />
          <DeskPrintPanel
            open={panel === 'print'}
            onOpenChange={closePanel}
            patient={patient}
            showToday={canSeeAppointments}
            onPrintSlip={(apt) => printSlip(apt)}
          />
          <BillGeneratorDialog
            open={!!billGenerator}
            onOpenChange={(open) => {
              if (!open) {
                setBillGenerator(null);
                refresh();
              }
            }}
            initialPatient={{
              id: patient.id,
              firstName: patient.firstName,
              lastName: patient.lastName ?? '',
              mrn: patient.mrn,
            }}
            initialBillId={billGenerator?.billId ?? null}
            onBillFinalized={refresh}
          />
          <PatientDetailDialog
            open={detailsOpen}
            onOpenChange={setDetailsOpen}
            patientId={detailsOpen ? patient.id : null}
          />
        </>
      )}
    </section>
  );
}
