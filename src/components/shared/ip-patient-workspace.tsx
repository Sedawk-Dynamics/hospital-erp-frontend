'use client';


import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  Siren,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clipboard,
  ClipboardList,
  Clock,
  Droplets,
  FileText,
  FlaskConical,
  Heart,
  HeartPulse,
  ImageIcon,
  Loader2,
  Pill,
  PillBottle,
  Plus,
  Search,
  Stethoscope,
  Thermometer,
  User,
  Wind,
  X,
  FolderOpen,
  ListOrdered,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { RecordVitalsDialog } from '@/components/shared/record-vitals-dialog';
import { PatientSafetyBanner } from '@/components/shared/patient-safety-banner';
import { PatientDocumentsPanel } from '@/components/shared/patient-documents-panel';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type LinkButtonProps = React.ComponentProps<typeof Button> & { href: string };
function LinkButton({ href, children, ...props }: LinkButtonProps) {
  return (
    <Button nativeButton={false} render={<Link href={href} />} {...props}>
      {children}
    </Button>
  );
}
import { formatDate, formatDateTime, formatTime } from '@/lib/date-utils';

import { useAdmissionDetail, usePatientVitals, useLatestVitals, useActivePrescriptions, useNursingNotes } from '@/hooks/use-nurse';
import { useEmergencyRegistration } from '@/hooks/use-hospital';
import {
  useEmarSchedules,
  useNdpsPrescriptionItemContext,
  useTriggerPrn,
  type EmarSchedule,
} from '@/hooks/use-emar';
import {
  EMPTY_NDPS_FORM,
  NdpsDoseFields,
  buildNdpsPatientDose,
} from '@/components/emar/ndps-dose-fields';
import { PrnDoseHistoryCard, latestAdministeredPrnByItem } from '@/components/emar/prn-dose-history';
import { useProgressNotes, useLabOrders, useImagingRequests, usePatientDetail, usePatientVitals as usePatientVitalsForNotes, type ProgressNote, type Vital as DoctorVital } from '@/hooks/use-doctor';
import { LabOrderDetailDialog } from '@/components/shared/lab-order-detail-dialog';
import { IpPrescriptionDialog } from '@/components/doctor/ip-prescription-dialog';
import { LabOrderDialog } from '@/components/doctor/lab-order-dialog';
import { ImagingRequestDialog } from '@/components/doctor/imaging-request-dialog';
import { IpLedgerPanel, IpActivityLog } from '@/components/shared/ip-ledger-panel';
import { IpProgressNoteComposer } from '@/components/doctor/ip-progress-note-composer';
import { ProgressionView } from '@/components/doctor/progress-notes/progression-view';
import { ClubbedByDayView } from '@/components/doctor/progress-notes/clubbed-by-day-view';
import { useAuthStore } from '@/stores/auth-store';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';

import type { NurseAdmission, NursingNote, Prescription, Vital } from '@/hooks/use-nurse';
import { AssignBedDialog } from '@/components/hospital/ip/assign-bed-dialog';
import { StayActionsMenu } from '@/components/hospital/ip/in-patient-list';
import type { Admission } from '@/types';
import { AdmissionTypeBadge } from '@/components/shared/admission-type-badge';
import { AdmissionDoctorControl } from '@/components/shared/admission-doctor-control';
import { AdmissionTypeConvertButton } from '@/components/shared/admission-type-control';
import { isValueAbnormal } from '@/lib/vitals-ranges';
import { PatientHistoryPanel } from '@/components/shared/patient-history-panel';
import { PatientFormsPanel } from '@/components/shared/patient-forms-panel';
import { VitalValue } from '@/components/shared/vital-value';
import { formatTemperature, temperatureIn, temperatureUnitLabel, temperatureValue } from '@/lib/vitals-temperature';
import { useTemperatureUnit } from '@/stores/temperature-unit-store';
import { fullName } from '@/lib/person-name';
import FastTrackPanel, { CODE_META as FAST_TRACK_META } from './fast-track-panel';
import IcuDetailPanel from './icu-detail-panel';
import MedicoLegalPanel from './medico-legal-panel';
import IntoxicationExamPanel from './intoxication-exam-panel';
import { useFastTrackCodes } from '@/hooks/use-fast-track';
import ImagingOrderDetailDialog from './imaging-order-detail-dialog';
import AbhaRecordsPanel from '../hospital/abha/abha-records-panel';

// Hooks here return raw `ApiResponse<T>` — pull out the inner payload safely.
function unwrapList<T>(value: unknown): T[] {
  if (!value) return [];
  if (Array.isArray(value)) return value as T[];
  const inner = (value as { data?: unknown }).data;
  if (Array.isArray(inner)) return inner as T[];
  return [];
}
function unwrapOne<T>(value: unknown): T | undefined {
  if (!value) return undefined;
  const inner = (value as { data?: unknown }).data;
  if (inner !== undefined && inner !== null) return inner as T;
  return value as T;
}

// ── Roles ──────────────────────────────────────────────────────────────────

export type WorkspaceRole = 'doctor' | 'nurse' | 'admin';
const COUNTER_ROLES = new Set(['front_desk', 'cashier']);

/** Tabs a counter role keeps. Everything absent from this list is clinical. */
const COUNTER_TABS = new Set([
  'overview',
  'history',
  'forms',
  'ledger',
  'activity',
  'patient',
]);


export function visibleWorkspaceTabs(roles: string[]): Set<string> | null {
  if (roles.some((r) => r === 'admin' || r === 'hospital_manager' || r === 'super_admin' || r === 'doctor')) return null;
  if (!roles.some((r) => COUNTER_ROLES.has(r))) return null;
  return COUNTER_TABS;
}


interface IPPatientWorkspaceProps {
  admissionId: string;
  role: WorkspaceRole;
  /** Where the back button should go (defaults to the IP home for the role). */
  backHref?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function calcAge(dob?: string | null): string | null {
  if (!dob) return null;
  try {
    const birth = new Date(dob);
    const years = Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    return `${years}y`;
  } catch {
    return null;
  }
}

function todayInputDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nowTimeInput(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function localDateTimeIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00`).toISOString();
}

function bpAbnormal(s?: number, d?: number) {
  return (
    isValueAbnormal('bloodPressureSystolic', s) ||
    isValueAbnormal('bloodPressureDiastolic', d)
  );
}

function defaultBackHref(role: WorkspaceRole): string {
  if (role === 'doctor') return '/doctor/ip';
  if (role === 'nurse') return '/nurse';
  return '/hospital/ip';
}







// ── Sub-panels ─────────────────────────────────────────────────────────────

// ESI triage priority → label + colour for the emergency-registration badge.
const TRIAGE_META: Record<string, { label: string; className: string }> = {
  resuscitation: { label: 'P1 · Resuscitation', className: 'border-red-500 bg-red-500/10 text-red-600' },
  emergent: { label: 'P2 · Emergent', className: 'border-orange-500 bg-orange-500/10 text-orange-600' },
  urgent: { label: 'P3 · Urgent', className: 'border-yellow-500 bg-yellow-500/10 text-yellow-700' },
  non_urgent: { label: 'P4 · Non-urgent', className: 'border-green-500 bg-green-500/10 text-green-600' },
};

function HeaderStrip({
  admission,
  role,
  backHref,
  onNewRx,
}: {
  admission: NurseAdmission;
  role: WorkspaceRole;
  backHref: string;
  onNewRx?: () => void;
}) {

  const patient = admission.patient;
  const age = calcAge(patient?.dateOfBirth);
  const initials = `${patient?.firstName?.[0] ?? ''}${patient?.lastName?.[0] ?? ''}`.toUpperCase();
  const [assignBedOpen, setAssignBedOpen] = useState(false);
  const { data: emergency } = useEmergencyRegistration(admission.patientId);
  const triage = emergency?.priority ? TRIAGE_META[emergency.priority] : undefined;
  const { data: fastTrack } = useFastTrackCodes(admission.id);
  const fastTrackCode = fastTrack?.[0]?.code ?? null;
  const fastTrackMeta = fastTrackCode ? FAST_TRACK_META[fastTrackCode] : undefined;
  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <div className="flex items-start gap-3">
        <Link href={backHref} className="rounded-md p-1 hover:bg-surface-container">
          <ArrowLeft className="h-4 w-4" />
        </Link>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
          {initials || <User className="h-5 w-5" />}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="flex items-center gap-2 text-lg font-bold text-foreground">
              {patient?.firstName} {patient?.lastName}
            </h1>
            
            <span className="text-xs text-muted-foreground">
              {patient?.mrn ? `MRN ${patient.mrn}` : ''}
              {patient?.gender ? ` · ${patient.gender.toUpperCase()}` : ''}
              {age ? ` · ${age}` : ''}
              {patient?.phone ? ` · ${patient.phone}` : ''}
              {patient?.bloodGroup ? ` · ${patient.bloodGroup}` : ''}
            </span>

            {triage && (
              <span className="inline-flex items-center gap-1.5">
                <Badge
                  variant="outline"
                  className={`font-semibold ${triage.className}`}
                  title={emergency?.chiefComplaint ? `Emergency: ${emergency.chiefComplaint}` : 'Emergency triage priority'}
                >
                  Intake Code - {triage.label}
                </Badge>
              </span>
            )}
            {fastTrackMeta && (
              <span className="inline-flex items-center gap-1.5">
                <Badge
                  variant="outline"
                  className={`font-semibold ${fastTrackMeta.badge}`}
                  title="Active fast-track emergency protocol"
                >
                  {fastTrackMeta.emoji} Fast Track Code - {fastTrackMeta.label}
                </Badge>
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className="font-mono">
              IP {admission.ipNumber || admission.id.slice(0, 8).toUpperCase()}
            </Badge>
            <AdmissionTypeBadge type={(admission as { admissionType?: string }).admissionType} />
            <span className="inline-flex items-center gap-1">
              <BedDouble className="h-3.5 w-3.5" />
              {admission.ward?.name ?? '—'} / Bed {admission.bed?.bedNumber ?? '—'}
              {role === 'admin' && admission.status === 'admitted' && (
                <button
                  type="button"
                  onClick={() => setAssignBedOpen(true)}
                  className="ml-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10"
                  title="Assign or change bed"
                >
                  {admission.bed?.bedNumber ? 'Change' : 'Assign bed'}
                </button>
              )}
            </span>
            <span className="inline-flex items-center gap-1">
              <Stethoscope className="h-3.5 w-3.5" />
              <AdmissionDoctorControl
                admissionId={admission.id}
                doctor={admission.doctor}
                editable={admission.status !== 'discharged' && (role === 'doctor' || role === 'admin')}
              />
            </span>
            {(() => {
              const na = (admission as unknown as { nurseAssignments?: Array<{ nurse?: { firstName?: string; lastName?: string }; shiftType?: string }> }).nurseAssignments?.[0];
              if (!na?.nurse) return null;
              return (
                <span className="inline-flex items-center gap-1" title="Assigned nurse">
                  <HeartPulse className="h-3.5 w-3.5" />
                  {`Nurse ${na.nurse.firstName ?? ''} ${na.nurse.lastName ?? ''}`.trim()}{na.shiftType ? ` · ${na.shiftType}` : ''}
                </span>
              );
            })()}
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Admitted {formatDate(admission.admissionDate)}
            </span>
            <Badge
              className={cn(
                'capitalize',
                admission.status === 'admitted' && 'bg-blue-100 text-blue-700 hover:bg-blue-100',
                admission.status === 'discharged' && 'bg-green-100 text-green-700 hover:bg-green-100',
                admission.status === 'transferred' && 'bg-cyan-100 text-cyan-700 hover:bg-cyan-100',
                admission.status === 'absconded' && 'bg-red-100 text-red-700 hover:bg-red-100',
              )}
              variant="outline"
            >
              {admission.status}
            </Badge>
          </div>
          {admission.admissionReason && (
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground/70">Admitting reason:</span>{' '}
              {admission.admissionReason}
            </p>
          )}
        </div>

        {/* Role-aware quick actions */}
        <div className="hidden md:flex items-center gap-1.5">
          {admission.status === 'admitted' && (
            <AdmissionTypeConvertButton
              admissionId={admission.id}
              type={(admission as { admissionType?: string }).admissionType}
            />
          )}
          {role === 'doctor' && (
            <>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={onNewRx}>
                <Pill className="h-3.5 w-3.5" />
                Prescribe
              </Button>
              <LinkButton variant="outline" size="sm" className="gap-1.5" href={`/doctor/discharge-summary?admissionId=${admission.id}`}>
                <FileText className="h-3.5 w-3.5" />
                Discharge Summary
              </LinkButton>
            </>
          )}
          {role === 'nurse' && (
            <>
              <LinkButton variant="outline" size="sm" className="gap-1.5" href={`/nurse/charting?admissionId=${admission.id}&patientId=${admission.patientId}`}>
                <ClipboardList className="h-3.5 w-3.5" />
                Open Charting
              </LinkButton>
              <LinkButton variant="outline" size="sm" className="gap-1.5" href={`/nurse/emar?admissionId=${admission.id}`}>
                <PillBottle className="h-3.5 w-3.5" />
                Open eMAR
              </LinkButton>
            </>
          )}
          {/* The stay's real actions — collect advance, generate bill,
              transfer, discharge. "Manage IP" only navigated back to the
              list (gap item 343). */}
          {role === 'admin' && (
            <StayActionsMenu admission={admission as unknown as Admission} />
          )}
        </div>
      </div>

      {role === 'admin' && (
        <AssignBedDialog
          admissionId={admission.id}
          currentBedId={admission.bed?.id ?? admission.bedId ?? null}
          currentWardName={admission.ward?.name ?? null}
          currentBedNumber={admission.bed?.bedNumber ?? null}
          open={assignBedOpen}
          onOpenChange={setAssignBedOpen}
        />
      )}
    </div>
  );
}

// ── Latest vitals strip ────────────────────────────────────────────────────

function LatestVitalsStrip({ patientId, role, admissionId }: { patientId: string; role: WorkspaceRole; admissionId: string }) {
  const [tempUnit] = useTemperatureUnit();
  const { data, isLoading } = useLatestVitals(patientId);
  const latest = useMemo(() => unwrapOne<Vital>(data), [data]);
  const [recordOpen, setRecordOpen] = useState(false);

  const cards = [
    { label: 'BP', value: latest?.bloodPressureSystolic ? `${latest.bloodPressureSystolic}/${latest.bloodPressureDiastolic ?? '-'}` : null, unit: 'mmHg', icon: Activity, abnormal: bpAbnormal(latest?.bloodPressureSystolic, latest?.bloodPressureDiastolic) },
    // Stored Celsius, read in the clinician's own unit. The abnormal test stays on the Celsius value.
    { label: 'Temp', value: temperatureIn(latest?.temperature, tempUnit), unit: temperatureUnitLabel(tempUnit), icon: Thermometer, abnormal: isValueAbnormal('temperature', latest?.temperature) },
    { label: 'Pulse', value: latest?.pulseRate ?? latest?.heartRate ?? null, unit: 'bpm', icon: Heart, abnormal: isValueAbnormal('pulseRate', latest?.pulseRate ?? latest?.heartRate) },
    { label: 'RR', value: latest?.respiratoryRate ?? null, unit: '/min', icon: Wind, abnormal: isValueAbnormal('respiratoryRate', latest?.respiratoryRate) },
    { label: 'SpO₂', value: latest?.oxygenSaturation ?? null, unit: '%', icon: Droplets, abnormal: isValueAbnormal('oxygenSaturation', latest?.oxygenSaturation) },
    { label: 'Weight', value: latest?.weightKg ?? latest?.weight ?? null, unit: 'kg', icon: HeartPulse, abnormal: false },
  ];

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <RecordVitalsDialog
        open={recordOpen}
        onOpenChange={setRecordOpen}
        patientId={patientId}
        admissionId={admissionId}
      />
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Latest Vitals</h2>
        <div className="flex items-center gap-2">
          {latest && (
            <span className="text-[10px] text-muted-foreground">
              recorded {formatDateTime(latest.createdAt)}
            </span>
          )}
          {role === 'nurse' ? (
            <LinkButton size="sm" variant="ghost" className="h-7 gap-1 text-xs" href={`/nurse/vitals?patientId=${patientId}&kind=ipd`}>
              <Plus className="h-3 w-3" />
              Record
            </LinkButton>
          ) : role === 'doctor' ? (
            // The treating doctor examines at the bedside too — capture the
            // reading against this admission without leaving the workspace.
            <Button
              size="sm"
              variant="ghost"
              className="h-7 gap-1 text-xs"
              onClick={() => setRecordOpen(true)}
            >
              <Plus className="h-3 w-3" />
              Record
            </Button>
          ) : null}
          <LinkButton size="sm" variant="ghost" className="h-7 gap-1 text-xs" href={`/nurse/charting?admissionId=${admissionId}&patientId=${patientId}`}>
            View trends
          </LinkButton>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Loading...
        </div>
      ) : !latest ? (
        <p className="text-xs text-muted-foreground">No vitals recorded yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
          {cards.map(({ label, value, unit, icon: Icon, abnormal }) => (
            <div
              key={label}
              className={cn(
                'rounded-lg px-3 py-2 text-center ring-1',
                abnormal ? 'bg-red-50 ring-red-300' : 'bg-surface-container-low ring-transparent',
              )}
            >
              <p className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                <Icon className="h-3 w-3" /> {label}
              </p>
              <p className={cn('text-lg font-semibold', abnormal ? 'text-red-600' : 'text-foreground')}>
                {value ?? '–'}
              </p>
              <p className="text-[10px] text-muted-foreground">{unit}</p>
            </div>
          ))}
        </div>
      )}

      {latest?.notes && (
        <div className="mt-2 rounded-lg bg-surface-container-low px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Nurse&rsquo;s note
          </p>
          <p className="mt-0.5 whitespace-pre-wrap text-xs text-foreground">{latest.notes}</p>
        </div>
      )}
    </div>
  );
}

// ── eMAR today panel ───────────────────────────────────────────────────────

function EmarTodayPanel({ admissionId, role }: { admissionId: string; role: WorkspaceRole }) {
  const today = new Date();
  const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
  const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59).toISOString();

  const { data, isLoading } = useEmarSchedules({
    admissionId,
    fromDate: startOfDay,
    toDate: endOfDay,
    limit: 200,
  });

  const schedules = useMemo(() => unwrapList<EmarSchedule>(data), [data]);

  const counts = useMemo(() => {
    let pending = 0, given = 0, missed = 0, due = 0, overdue = 0;
    for (const s of schedules) {
      if (s.status === 'cancelled') continue;
      if (s.status === 'pending') pending++;
      else if (s.status === 'given' || s.status === 'given_late') given++;
      else if (s.status === 'missed') missed++;
      else if (s.status === 'due') due++;
      else if (s.status === 'overdue') overdue++;
    }
    return { pending, given, missed, due, overdue, total: schedules.length };
  }, [schedules]);

  const upcoming = useMemo(() => {
    return [...schedules]
      .filter((s) => s.status === 'pending' || s.status === 'due' || s.status === 'overdue')
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
      .slice(0, 6);
  }, [schedules]);

  const recent = useMemo(() => {
    return [...schedules]
      .filter((s) => s.actionedAt)
      .sort((a, b) => new Date(b.actionedAt!).getTime() - new Date(a.actionedAt!).getTime())
      .slice(0, 6);
  }, [schedules]);

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <PillBottle className="h-4 w-4 text-primary" />
          eMAR — Today ({formatDate(today)})
        </h2>
        <LinkButton size="sm" variant="outline" className="h-7 gap-1 text-xs" href={`/nurse/emar?admissionId=${admissionId}`}>
          {role === 'nurse' ? 'Administer doses' : 'Open eMAR board'}
        </LinkButton>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Loading schedule...
        </div>
      ) : counts.total === 0 ? (
        <p className="text-xs text-muted-foreground">
          No medication doses scheduled for today.
          {role === 'doctor' && ' Add an IP prescription to populate the eMAR board.'}
        </p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-5 gap-2 text-center text-xs">
            <Stat label="Pending" value={counts.pending} className="bg-gray-100 text-gray-700" />
            <Stat label="Due" value={counts.due} className="bg-blue-100 text-blue-700" />
            <Stat label="Overdue" value={counts.overdue} className="bg-yellow-100 text-yellow-800" />
            <Stat label="Given" value={counts.given} className="bg-green-100 text-green-700" />
            <Stat label="Missed" value={counts.missed} className="bg-red-100 text-red-700" />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <DoseList title="Next due" items={upcoming} emptyText="Nothing due." />
            <DoseList title="Recently actioned" items={recent} showTimestamp emptyText="No doses logged today." />
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className={cn('rounded-md px-2 py-1.5', className)}>
      <p className="text-[10px] uppercase tracking-wide opacity-70">{label}</p>
      <p className="text-base font-bold leading-tight">{value}</p>
    </div>
  );
}

function DoseList({
  title,
  items,
  showTimestamp,
  emptyText,
}: {
  title: string;
  items: Array<{
    id: string;
    drugName: string;
    dosage: string;
    route: string;
    scheduledAt: string;
    status: string;
    actionedAt: string | null;
  }>;
  showTimestamp?: boolean;
  emptyText: string;
}) {
  return (
    <div className="rounded-md border bg-card p-2">
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        {title}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="space-y-1">
          {items.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-surface-container-low/50">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">
                  {s.drugName} <span className="text-muted-foreground">{s.dosage}{s.route ? ` · ${s.route}` : ''}</span>
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {showTimestamp && s.actionedAt ? `actioned ${formatTime(s.actionedAt)}` : `scheduled ${formatTime(s.scheduledAt)}`}
                </p>
              </div>
              <Badge variant="outline" className="text-[10px] capitalize">
                {s.status.replace('_', ' ')}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Active prescriptions panel ─────────────────────────────────────────────


function PrescriptionsPanel({ admissionId, patientId, role, onNewRx }: { admissionId: string; patientId: string; role: WorkspaceRole; onNewRx?: () => void }) {
  const { data, isLoading } = useActivePrescriptions({
    admissionId,
    prescriptionType: 'ip',
    status: 'active',
  });

  const prescriptions = useMemo(() => unwrapList<Prescription>(data), [data]);
  const { data: prnHistoryData } = useEmarSchedules({
    admissionId,
    includePrn: true,
    limit: 500,
  });
  const latestPrnByItem = useMemo(
    () => latestAdministeredPrnByItem(unwrapList<EmarSchedule>(prnHistoryData)),
    [prnHistoryData],
  );
  const triggerPrn = useTriggerPrn();
  const [prnDialog, setPrnDialog] = useState<{
    open: boolean;
    itemId: string;
    drugName: string;
    dosage: string;
    frequency: string;
    route?: string;
    instructions?: string;
  }>({ open: false, itemId: '', drugName: '', dosage: '', frequency: '' });
  const [prnTime, setPrnTime] = useState(nowTimeInput());
  const [prnNotes, setPrnNotes] = useState('');
  const [ndpsForm, setNdpsForm] = useState(EMPTY_NDPS_FORM);
  const { data: ndpsContext, isLoading: ndpsContextLoading } = useNdpsPrescriptionItemContext(
    prnDialog.open ? prnDialog.itemId : null,
  );
  const latestPrnDose = prnDialog.itemId ? latestPrnByItem.get(prnDialog.itemId) : undefined;

  const closePrnDialog = () => {
    setPrnDialog({ open: false, itemId: '', drugName: '', dosage: '', frequency: '' });
    setPrnNotes('');
    setNdpsForm(EMPTY_NDPS_FORM);
  };

  const submitPrnDose = async () => {
    if (!prnDialog.itemId) return;
    try {
      const ndps = buildNdpsPatientDose(ndpsContext, ndpsForm);
      await triggerPrn.mutateAsync({
        prescriptionItemId: prnDialog.itemId,
        actualGivenTime: localDateTimeIso(todayInputDate(), prnTime),
        notes: prnNotes.trim() || undefined,
        ndps,
      });
      toast.success(`${prnDialog.drugName} PRN dose recorded`);
      closePrnDialog();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? err?.message ?? 'PRN dose could not be recorded');
    }
  };

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Pill className="h-4 w-4 text-primary" />
          Active IP Prescriptions
        </h2>
        <div className="flex items-center gap-2">
          {role === 'doctor' && (
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={onNewRx}>
              <Plus className="h-3 w-3" /> New Rx
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : prescriptions.length === 0 ? (
        <p className="text-xs text-muted-foreground">No active IP prescriptions.</p>
      ) : (
        <div className="space-y-2">
          {prescriptions.flatMap((rx) =>
            rx.items.map((item, idx) => {
              const lastPrn = item.id ? latestPrnByItem.get(item.id) : undefined;
              return (
              <div
                key={`${rx.id}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-md border bg-card px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">
                    {item.drugName} <span className="font-normal text-muted-foreground">{item.dosage}</span>
                    {item.isPrn && (
                      <Badge variant="outline" className="ml-2 text-[9px] uppercase">PRN</Badge>
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    {item.frequency}{item.route ? ` · ${item.route}` : ''}{item.duration ? ` · ${item.duration}` : ''}
                  </p>
                  {item.instructions && (
                    <p className="mt-0.5 italic text-muted-foreground">{item.instructions}</p>
                  )}
                  {lastPrn && (
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Last given {formatDateTime(lastPrn.actualGivenTime ?? lastPrn.actionedAt)}
                      {lastPrn.givenBy ? ` by ${lastPrn.givenBy.firstName} ${lastPrn.givenBy.lastName ?? ''}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2 text-right text-[10px] text-muted-foreground">
                  {idx === 0 && rx.doctor?.user && (
                    <p>Dr. {rx.doctor.user.firstName} {rx.doctor.user.lastName}</p>
                  )}
                  {idx === 0 && <p>{formatDate(rx.createdAt)}</p>}
                  {role === 'doctor' && item.isPrn && item.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 text-xs"
                      onClick={() => {
                        setPrnDialog({
                          open: true,
                          itemId: item.id ?? '',
                          drugName: item.drugName,
                          dosage: item.dosage,
                          frequency: item.frequency,
                          route: item.route,
                          instructions: item.instructions,
                        });
                        setPrnTime(nowTimeInput());
                        setPrnNotes('');
                        setNdpsForm(EMPTY_NDPS_FORM);
                      }}
                    >
                      <Plus className="h-3 w-3" />
                      Record dose
                    </Button>
                  )}
                </div>
              </div>
              );
            }),
          )}
        </div>
      )}

      <Dialog open={prnDialog.open} onOpenChange={(open) => !open && closePrnDialog()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              Record PRN Dose
            </DialogTitle>
            <DialogDescription>
              Record a doctor-administered PRN medicine directly to this patient&apos;s eMAR.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="rounded-lg border bg-surface-container-low p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{prnDialog.drugName}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {[prnDialog.dosage, prnDialog.frequency, prnDialog.route].filter(Boolean).join(' - ')}
                  </p>
                </div>
                <Badge variant="outline" className="text-[10px] uppercase">PRN</Badge>
              </div>
              {prnDialog.instructions && (
                <p className="mt-2 text-xs italic text-muted-foreground">{prnDialog.instructions}</p>
              )}
            </div>

            {latestPrnDose && <PrnDoseHistoryCard dose={latestPrnDose} />}

            <PatientSafetyBanner patientId={patientId} />

            <div>
              <Label className="mb-1.5 block text-xs font-medium">Time given</Label>
              <Input type="time" value={prnTime} onChange={(e) => setPrnTime(e.target.value)} className="w-40" />
            </div>

            {ndpsContextLoading && (
              <div className="flex items-center gap-2 rounded-lg border p-3 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Checking controlled-drug requirements...
              </div>
            )}

            {ndpsContext?.isNdps && (
              <NdpsDoseFields context={ndpsContext} value={ndpsForm} onChange={setNdpsForm} />
            )}

            <div>
              <Label className="mb-1.5 block text-xs font-medium">Notes</Label>
              <Textarea
                rows={3}
                value={prnNotes}
                onChange={(e) => setPrnNotes(e.target.value)}
                placeholder="Indication, patient complaint, response, or bedside note"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={closePrnDialog}>Cancel</Button>
            <Button size="sm" onClick={submitPrnDose} disabled={triggerPrn.isPending || ndpsContextLoading} className="gap-1.5">
              {triggerPrn.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

// ── Progress notes panel ───────────────────────────────────────────────────

const drLabel = (n: ProgressNote): string =>
  n.doctor?.user ? `Dr. ${fullName(n.doctor.user)}`.trim() : 'Doctor';

// Local yyyy-mm-dd key for date comparisons (IST/local).
const dayKey = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// IP round notes are composed as "[Progress: <status>]\nS (Subjective): …\n
// O (Objective): …\nA (Assessment): …\nP (Plan): …" (see IpProgressNoteComposer).
// Parse that back into a progress status + SOAP sections so it renders as clean
// labelled blocks instead of raw markers. Free-text notes fall back verbatim.
const PROGRESS_TONE: Record<string, string> = {
  improving: 'bg-emerald-100 text-emerald-700',
  stable: 'bg-sky-100 text-sky-700',
  unchanged: 'bg-slate-100 text-slate-700',
  deteriorating: 'bg-amber-100 text-amber-700',
  critical: 'bg-red-100 text-red-700',
};
const SOAP_MARKERS = [
  { key: 'S', label: 'Subjective', token: 'S (Subjective):' },
  { key: 'O', label: 'Objective', token: 'O (Objective):' },
  { key: 'A', label: 'Assessment', token: 'A (Assessment):' },
  { key: 'P', label: 'Plan', token: 'P (Plan):' },
];
interface ParsedNote {
  progress: string | null;
  tone: string;
  sections: Array<{ key: string; label: string; text: string }>;
  fallback: string | null;
}
function parseProgressNote(content: string): ParsedNote {
  const text = content ?? '';
  const pm = text.match(/\[Progress:\s*([^\]]+)\]/i);
  const progress = pm ? pm[1].trim() : null;
  const tone = PROGRESS_TONE[(progress ?? '').toLowerCase()] ?? 'bg-primary/10 text-primary';

  const found = SOAP_MARKERS
    .map((mk) => ({ ...mk, idx: text.indexOf(mk.token) }))
    .filter((mk) => mk.idx !== -1)
    .sort((a, b) => a.idx - b.idx);
  const sections = found.map((f, i) => {
    const start = f.idx + f.token.length;
    const end = i + 1 < found.length ? found[i + 1].idx : text.length;
    return { key: f.key, label: f.label, text: text.slice(start, end).trim() };
  });

  // Nothing structured → show the raw content (legacy / free-text notes).
  const fallback = !progress && sections.length === 0 ? text.trim() : null;
  return { progress, tone, sections, fallback };
}
const noteSnippet = (p: ParsedNote): string =>
  p.fallback ?? p.sections.map((s) => `${s.key}: ${s.text}`).join('   ·   ');

function ProgressNotesPanel({ admissionId, visitId, patientId, role, admissionDate }: { admissionId: string; visitId?: string; patientId: string; role: WorkspaceRole; admissionDate?: string }) {
  const { data, isLoading, refetch } = useProgressNotes(
    visitId ? { visitId, limit: 100 } : { admissionId, limit: 100 },
  );
  const ipNotes = useMemo<ProgressNote[]>(() => data?.data ?? [], [data]);
  const { data: patientVitals } = usePatientVitalsForNotes(patientId);
  const vitalsByNote = useMemo(() => {
    const map = new Map<string, DoctorVital>();
    for (const v of patientVitals ?? []) {
      if (v.progressNoteId) map.set(v.progressNoteId, v);
    }
    return map;
  }, [patientVitals]);
  const [composerOpen, setComposerOpen] = useState(false);
  // How the notes are laid out: a flat chronological list, or grouped by day.
  const [view, setView] = useState<'progression' | 'byDay'>('progression');
  const [openNote, setOpenNote] = useState<ProgressNote | null>(null);

  // ── Filters (scoped to this panel only) ─────────────────────
  const [search, setSearch] = useState('');
  const [doctorId, setDoctorId] = useState<string>('all');
  const [dateMode, setDateMode] = useState<'all' | 'day' | 'range'>('all');
  const [day, setDay] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Distinct doctors present in this admission's notes, for the doctor filter.
  const doctorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of ipNotes) if (n.doctorId) map.set(n.doctorId, drLabel(n));
    return Array.from(map, ([id, name]) => ({ id, name }));
  }, [ipNotes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ipNotes.filter((n) => {
      if (doctorId !== 'all' && n.doctorId !== doctorId) return false;
      if (q) {
        const hay = `${n.content ?? ''} ${drLabel(n)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (dateMode === 'day' && day) {
        if (dayKey(n.createdAt) !== day) return false;
      } else if (dateMode === 'range') {
        const k = dayKey(n.createdAt);
        if (fromDate && k < fromDate) return false;
        if (toDate && k > toDate) return false;
      }
      return true;
    });
  }, [ipNotes, search, doctorId, dateMode, day, fromDate, toDate]);

  const hasActiveFilter = !!search || doctorId !== 'all' || dateMode !== 'all';
  const clearFilters = () => {
    setSearch(''); setDoctorId('all'); setDateMode('all'); setDay(''); setFromDate(''); setToDate('');
  };

  // ── Group notes by admission day (Day 1 = admission date) ──
  const admissionDayKey = admissionDate ? dayKey(admissionDate) : null;
  const groupedDays = useMemo(() => {
    const byDay = new Map<string, ProgressNote[]>();
    for (const n of filtered) {
      const k = dayKey(n.createdAt);
      const arr = byDay.get(k);
      if (arr) arr.push(n); else byDay.set(k, [n]);
    }
    return Array.from(byDay.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1)) // most recent day first
      .map(([key, notes]) => {
        let dayNumber: number | null = null;
        if (admissionDayKey) {
          const diff = Math.round((new Date(key + 'T00:00:00').getTime() - new Date(admissionDayKey + 'T00:00:00').getTime()) / 86_400_000);
          dayNumber = diff + 1;
        }
        return { key, notes, dayNumber: dayNumber && dayNumber >= 1 ? dayNumber : null, date: notes[0].createdAt };
      });
  }, [filtered, admissionDayKey]);

  // Collapsible day sections — default: only the most recent day open. While a
  // filter is active, force every day open so matches are never hidden.
  const [openDays, setOpenDays] = useState<Set<string>>(new Set());
  const seeded = useRef(false);
  useEffect(() => {
    if (!seeded.current && groupedDays.length) {
      setOpenDays(new Set([groupedDays[0].key]));
      seeded.current = true;
    }
  }, [groupedDays]);
  const isDayOpen = (key: string) => hasActiveFilter || openDays.has(key);
  const toggleDay = (key: string) =>
    setOpenDays((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <FileText className="h-4 w-4 text-primary" />
            IP Progress Notes
          </h2>
          <p className="text-[11px] text-muted-foreground">Running clinical log for the whole admission — a note per visit / round.</p>
        </div>
        {ipNotes.length > 0 && (
          <div className="flex shrink-0 items-center gap-1.5">
            {/* View toggle: flat chronological list vs grouped by day. */}
            <div className="flex items-center gap-0.5 rounded-lg border border-outline-variant/40 bg-surface-container-low/40 p-0.5">
              <Button
                size="sm"
                variant={view === 'progression' ? 'default' : 'ghost'}
                className="h-6 gap-1 px-2 text-[11px]"
                onClick={() => setView('progression')}
              >
                <ListOrdered className="h-3 w-3" /> Progression view
              </Button>
              <Button
                size="sm"
                variant={view === 'byDay' ? 'default' : 'ghost'}
                className="h-6 gap-1 px-2 text-[11px]"
                onClick={() => setView('byDay')}
              >
                <CalendarDays className="h-3 w-3" /> Clubbed by day
              </Button>
            </div>
            {role === 'doctor' && (
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setComposerOpen(true)}>
                <Plus className="h-3 w-3" /> Add visit note
              </Button>
            )}
          </div>
        )}
      </div>

      {/* ── Search + filters (progress notes only) ── */}
      {ipNotes.length > 0 && (
        <div className="mb-3 space-y-2 rounded-lg border border-outline-variant/40 bg-surface-container-low/40 p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes or doctor name…"
              className="h-8 pl-8 pr-8 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Doctor filter */}
            <Select value={doctorId} onValueChange={(v) => setDoctorId(v ?? 'all')}>
              <SelectTrigger className="h-8 w-auto min-w-[130px] gap-1 text-xs">
                <Stethoscope className="h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue placeholder="All doctors" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All doctors</SelectItem>
                {doctorOptions.map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Date mode */}
            <Select value={dateMode} onValueChange={(v) => setDateMode((v as 'all' | 'day' | 'range') ?? 'all')}>
              <SelectTrigger className="h-8 w-auto min-w-[120px] gap-1 text-xs">
                <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All dates</SelectItem>
                <SelectItem value="day">Specific day</SelectItem>
                <SelectItem value="range">Date range</SelectItem>
              </SelectContent>
            </Select>

            {dateMode === 'day' && (
              <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="h-8 w-auto text-xs" />
            )}
            {dateMode === 'range' && (
              <div className="flex items-center gap-1">
                <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 w-auto text-xs" aria-label="From date" />
                <span className="text-xs text-muted-foreground">–</span>
                <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 w-auto text-xs" aria-label="To date" />
              </div>
            )}

            {hasActiveFilter && (
              <Button size="sm" variant="ghost" className="h-8 gap-1 px-2 text-xs" onClick={clearFilters}>
                <X className="h-3 w-3" /> Clear
              </Button>
            )}
            <span className="ml-auto text-[10px] text-muted-foreground">
              {filtered.length} of {ipNotes.length} note{ipNotes.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
      )}

      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : ipNotes.length === 0 ? (
        <div className="rounded-md border border-dashed py-6 text-center">
          <p className="text-xs text-muted-foreground">No progress notes yet for this admission.</p>
          {role === 'doctor' && (
            <Button size="sm" variant="outline" className="mt-2 h-7 gap-1 text-xs" onClick={() => setComposerOpen(true)}>
              <Plus className="h-3 w-3" /> Write the first visit note
            </Button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-md border border-dashed py-6 text-center">
          <p className="text-xs text-muted-foreground">No notes match these filters.</p>
          <Button size="sm" variant="ghost" className="mt-1 h-7 gap-1 text-xs" onClick={clearFilters}>
            <X className="h-3 w-3" /> Clear filters
          </Button>
        </div>
      ) : view === 'progression' ? (
        <ProgressionView notes={filtered} vitalsByNote={vitalsByNote} admissionDate={admissionDate} />
      ) : (
        <ClubbedByDayView notes={filtered} vitalsByNote={vitalsByNote} />
      )}

      <ProgressNoteDetailDialog note={openNote} onClose={() => setOpenNote(null)} />

      {role === 'doctor' && (
        <IpProgressNoteComposer
          open={composerOpen}
          onOpenChange={setComposerOpen}
          patientId={patientId}
          admissionId={admissionId}
          onCreated={() => refetch()}
        />
      )}
    </div>
  );
}

// Read a single progress note in full (opened from the running-log list).
function ProgressNoteDetailDialog({ note, onClose }: { note: ProgressNote | null; onClose: () => void }) {
  return (
    <Dialog open={!!note} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        {note && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-primary" />
                Progress Note
                {note.status === 'finalized' && <Badge variant="secondary" className="h-4 px-1.5 text-[9px]">Signed</Badge>}
              </DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                <span className="inline-flex items-center gap-1"><Stethoscope className="h-3 w-3" />{drLabel(note)}</span>
                <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{formatDateTime(note.createdAt)}</span>
                {note.noteType && <span className="capitalize">{note.noteType.replace(/_/g, ' ')}</span>}
              </DialogDescription>
            </DialogHeader>

            {(() => {
              const parsed = parseProgressNote(note.content ?? '');
              if (parsed.fallback !== null) {
                return (
                  <div className="rounded-lg border bg-surface-container-low/40 p-3">
                    <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-foreground">
                      {parsed.fallback || 'No content recorded.'}
                    </p>
                  </div>
                );
              }
              return (
                <div className="space-y-2.5">
                  {parsed.progress && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Progress</span>
                      <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', parsed.tone)}>{parsed.progress}</span>
                    </div>
                  )}
                  {parsed.sections.map((s) => (
                    <div key={s.key} className="rounded-lg border bg-surface-container-low/40 p-3">
                      <div className="mb-1 flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-[10px] font-bold text-primary">{s.key}</span>
                        <span className="text-[12px] font-semibold text-foreground">{s.label}</span>
                      </div>
                      <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-foreground">{s.text || '—'}</p>
                    </div>
                  ))}
                </div>
              );
            })()}

            {(note.impressions || note.discussions || note.conclusions) && (
              <div className="space-y-2 text-[12px]">
                {note.impressions && (<div><p className="font-semibold text-foreground">Impressions</p><p className="whitespace-pre-wrap text-muted-foreground">{note.impressions}</p></div>)}
                {note.discussions && (<div><p className="font-semibold text-foreground">Discussion</p><p className="whitespace-pre-wrap text-muted-foreground">{note.discussions}</p></div>)}
                {note.conclusions && (<div><p className="font-semibold text-foreground">Conclusion</p><p className="whitespace-pre-wrap text-muted-foreground">{note.conclusions}</p></div>)}
              </div>
            )}

            {note.amendments && note.amendments.length > 0 && (
              <div className="text-[11px]">
                <p className="mb-1 font-semibold text-foreground">Amendments ({note.amendments.length})</p>
                <ul className="space-y-1">
                  {note.amendments.map((a) => (
                    <li key={a.id} className="rounded border bg-card px-2 py-1 text-muted-foreground">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium capitalize text-foreground">{a.fieldName.replace(/_/g, ' ')}</span>
                        <span className="text-[10px]">{formatDateTime(a.createdAt)}</span>
                      </div>
                      {a.reason && <p className="whitespace-pre-wrap">Reason: {a.reason}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <DialogFooter>
              <Button size="sm" variant="outline" onClick={onClose}>Close</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Nursing notes panel (for doctor view: see nurse-led observations) ─────

function NursingNotesPanel({ patientId, admissionId }: { patientId: string; admissionId: string }) {
  const { data, isLoading } = useNursingNotes({ patientId, limit: 10 });
  const notes = useMemo(() => unwrapList<NursingNote>(data), [data]);

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Clipboard className="h-4 w-4 text-primary" />
          Nursing Notes
        </h2>
        <LinkButton size="sm" variant="outline" className="h-7 gap-1 text-xs" href={`/nurse/charting?admissionId=${admissionId}&patientId=${patientId}`}>
          Open charting
        </LinkButton>
      </div>

      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : notes.length === 0 ? (
        <p className="text-xs text-muted-foreground">No nursing notes recorded.</p>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.id} className="rounded-md border bg-card px-3 py-2 text-xs">
              <div className="mb-0.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <Badge variant="outline" className="text-[9px] capitalize">
                    {n.noteType.replace('_', ' ')}
                  </Badge>
                  {n.createdBy && (
                    <span className="text-muted-foreground">
                      {n.createdBy.firstName} {n.createdBy.lastName}
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {formatDateTime(n.createdAt)}
                </span>
              </div>
              <p className="line-clamp-2 whitespace-pre-wrap text-muted-foreground">
                {n.content}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Orders panel ───────────────────────────────────────────────────────────

function OrdersPanel({ admissionId, patientId, role }: { admissionId: string; patientId: string; role: WorkspaceRole }) {
  const { data: labData, isLoading: labLoading } = useLabOrders({ patientId, limit: 10 });
  const { data: imagingData, isLoading: imgLoading } = useImagingRequests({ patientId, limit: 10 });

  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const [openImagingId, setOpenImagingId] = useState<string|null>(null);
  const [labOpen, setLabOpen] = useState(false);
  const [imgOpen, setImgOpen] = useState(false);
  const canOrder = role === 'doctor';

  const { data: visitData } = useQuery({
    queryKey: ['ipws-active-visit', patientId],
    queryFn: async () => (await apiGet<Array<{ id: string; visitType: string }>>('/clinical/visits', { params: { patientId, status: 'active', limit: 5 } })).data ?? [],
    enabled: canOrder && !!patientId,
  });
  const visitId = (visitData?.find((v) => v.visitType === 'ip') ?? visitData?.[0])?.id ?? '';

  const labs = labData?.data ?? [];
  const imaging = imagingData?.data ?? [];

  const attachmentCount = (o: any): number =>
    typeof o?._count?.attachments === 'number'
      ? o._count.attachments
      : Array.isArray(o?.attachments)
        ? o.attachments.length
        : 0;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <FlaskConical className="h-4 w-4 text-primary" />
            Lab Orders
          </h2>
          {canOrder && (
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setLabOpen(true)} disabled={!visitId} title={visitId ? 'Order labs' : 'No active visit'}>
              <Plus className="h-3 w-3" /> Order
            </Button>
          )}
        </div>

        {labLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : labs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No lab orders.</p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {labs.slice(0, 8).map((o) => {
              const att = attachmentCount(o);
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setOpenOrderId(o.id)}
                    className="flex w-full items-center justify-between rounded border bg-card px-2 py-1.5 text-left hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {o.tests?.map((t) => t.name).join(', ')
                          || o.labOrderItems?.map((it) => it.test?.testName).filter(Boolean).join(', ')
                          || o.orderNumber || '—'}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatDate(o.createdAt)}
                        {att > 0 && (
                          <span className="ml-1 inline-flex items-center gap-0.5 text-primary">
                            · {att} file{att > 1 ? 's' : ''}
                          </span>
                        )}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px] capitalize">{o.status}</Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <LabOrderDetailDialog
          orderId={openOrderId}
          onOpenChange={(open) => !open && setOpenOrderId(null)}
        />
      </div>

      <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <ImageIcon className="h-4 w-4 text-primary" />
            Imaging Requests
          </h2>
          {canOrder && (
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setImgOpen(true)} disabled={!visitId} title={visitId ? 'Request imaging' : 'No active visit'}>
              <Plus className="h-3 w-3" /> Request
            </Button>
          )}
        </div>

        {imgLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : imaging.length === 0 ? (
          <p className="text-xs text-muted-foreground">No imaging requests.</p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {imaging.slice(0, 8).map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setOpenImagingId(r.id)}
                  className="flex w-full items-center justify-between gap-2 rounded border bg-card px-2 py-1.5 text-left hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {r.imagingType || '—'}{r.bodyPart ? ` · ${r.bodyPart}` : ''}
                    </p>
                    <p className="text-[10px] text-muted-foreground">{formatDate(r.createdAt)}</p>
                  </div>
                  <Badge variant="outline" className="text-[10px] capitalize">{r.status}</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
        <ImagingOrderDetailDialog
          orderId={openImagingId ?? ''}
          setOpen={(open) => !open && setOpenImagingId(null)}
        />
      </div>

      {canOrder && (
        <>
          <LabOrderDialog open={labOpen} onOpenChange={setLabOpen} patientId={patientId} visitId={visitId} />
          <ImagingRequestDialog open={imgOpen} onOpenChange={setImgOpen} patientId={patientId} visitId={visitId} />
        </>
      )}
    </div>
  );
}

// ── Vitals trend / history (mini) ──────────────────────────────────────────

function VitalsHistoryPanel({ patientId, admissionId }: { patientId: string; admissionId: string }) {
  const [tempUnit] = useTemperatureUnit();
  const { data, isLoading } = usePatientVitals(patientId, { limit: 10 });
  const vitals = useMemo(() => unwrapList<Vital>(data), [data]);

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Activity className="h-4 w-4 text-primary" />
          Recent Vitals
        </h2>
        <LinkButton size="sm" variant="outline" className="h-7 gap-1 text-xs" href={`/nurse/charting?admissionId=${admissionId}&patientId=${patientId}`}>
          Charting view
        </LinkButton>
      </div>

      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : vitals.length === 0 ? (
        <p className="text-xs text-muted-foreground">No vitals recorded.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-[10px] uppercase tracking-widest text-muted-foreground">
                <th className="pb-2 pr-2">Time</th>
                <th className="pb-2 pr-2">BP</th>
                <th className="pb-2 pr-2">Temp</th>
                <th className="pb-2 pr-2">Pulse</th>
                <th className="pb-2 pr-2">RR</th>
                <th className="pb-2 pr-2">SpO₂</th>
                <th className="pb-2 pr-2">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {vitals.map((v) => (
                <tr key={v.id} className="text-foreground">
                  <td className="py-1.5 pr-2 whitespace-nowrap">{formatDateTime(v.createdAt)}</td>
                  <td className="py-1.5 pr-2">
                    {v.bloodPressureSystolic != null ? (
                      <span className="inline-flex items-baseline gap-0.5">
                        <VitalValue vitalKey="bloodPressureSystolic" value={v.bloodPressureSystolic} fallback="–" />
                        <span className="text-muted-foreground">/</span>
                        <VitalValue vitalKey="bloodPressureDiastolic" value={v.bloodPressureDiastolic} fallback="-" />
                      </span>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td className="py-1.5 pr-2"><VitalValue vitalKey="temperature" value={v.temperature} fallback="–" /></td>
                  <td className="py-1.5 pr-2"><VitalValue vitalKey="pulseRate" value={v.pulseRate ?? v.heartRate} fallback="–" /></td>
                  <td className="py-1.5 pr-2"><VitalValue vitalKey="respiratoryRate" value={v.respiratoryRate} fallback="–" /></td>
                  <td className="py-1.5 pr-2"><VitalValue vitalKey="oxygenSaturation" value={v.oxygenSaturation} fallback="–" /></td>
                  <td className="py-1.5 pr-2 max-w-[200px] truncate text-muted-foreground">{v.notes || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Patient demographics panel ─────────────────────────────────────────────

function PatientRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{value || '–'}</span>
    </div>
  );
}

function PatientPanel({ patientId }: { patientId: string }) {
  const { data: patient, isLoading } = usePatientDetail(patientId);

  if (isLoading || !patient) {
    return (
      <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        <User className="h-4 w-4 text-primary" />
        Patient Information
      </h2>
      <Separator className="mb-2" />
      <PatientRow label="Full name" value={fullName(patient, '—')} />
      <PatientRow label="MRN" value={patient.mrn} />
      <PatientRow label="Date of birth" value={patient.dateOfBirth ? formatDate(patient.dateOfBirth) : '–'} />
      <PatientRow label="Gender" value={patient.gender} />
      <PatientRow label="Phone" value={patient.phone} />
      <PatientRow label="Email" value={patient.email} />
      <PatientRow label="Blood group" value={patient.bloodGroup} />
      {/* The patient record stores the address in parts (addressLine1, city, …);
          `address` is only a form field, so this row was always blank (gap 341). */}
      <PatientRow
        label="Address"
        value={
          [patient.address ?? patient.addressLine1, patient.addressLine2, patient.city, patient.state, patient.postalCode]
            .map((part) => (part ?? '').trim())
            .filter(Boolean)
            .join(', ') || 'No address on file'
        }
      />
      {patient.allergies && patient.allergies.length > 0 && (
        <div className="mt-2">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Allergies</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {patient.allergies.map((a) => (
              <Badge key={a.id} variant="destructive" className="text-[10px]">
                {a.allergen}{a.severity ? ` (${a.severity})` : ''}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Humanise an enum-style value, e.g. "cat_108" → "Cat 108". */
function humanise(value?: string | null) {
  if (!value) return '—';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Emergency-registration details — only renders if the patient has a record. */
function EmergencyDetailsSection({ patientId }: { patientId: string }) {
  const { data: emergency } = useEmergencyRegistration(patientId);
  if (!emergency) return null;

  const triage = emergency.priority ? TRIAGE_META[emergency.priority] : undefined;

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Siren className="h-4 w-4 text-primary" />
        Emergency Details
      </h2>
      <Separator className="mb-2" />
      <div className="flex items-center justify-between py-1.5 text-xs">
        <span className="text-muted-foreground">Intake Code</span>
        {triage ? (
          <Badge variant="outline" className={`font-semibold ${triage.className}`}>
            {triage.label}
          </Badge>
        ) : (
          <span className="text-right font-medium text-foreground">{humanise(emergency.priority)}</span>
        )}
      </div>
      <PatientRow label="Chief complaint" value={emergency.chiefComplaint} />
      <PatientRow label="Brought by" value={humanise(emergency.broughtBy)} />
      <PatientRow label="Informant / escort" value={emergency.informantName} />
      <PatientRow label="Contact phone" value={emergency.contactPhone} />
      <PatientRow label="Relationship" value={emergency.relationship} />
      <PatientRow label="Ambulance number" value={emergency.ambulanceNumber} />
      <PatientRow label="Police badge / station" value={emergency.policeBadgeStation} />
    </div>
  );
}

















// ── Main ───────────────────────────────────────────────────────────────────

export default function IPPatientWorkspace({ admissionId, role, backHref }: IPPatientWorkspaceProps) {
  const back = backHref ?? defaultBackHref(role);
  // ?tab=ledger: the "add the surgery cost" links open straight on the ledger.
  const openTab = useSearchParams()?.get('tab');
  const { user } = useAuthStore();
  const userRoles = user?.roles ?? (user?.role?.name ? [user.role.name] : []);
  const allowedTabs = useMemo(() => visibleWorkspaceTabs(userRoles), [userRoles]);
  const canSee = (tab: string) => !allowedTabs || allowedTabs.has(tab);
  const [rxOpen, setRxOpen] = useState(false);
  const { data: admissionResp, isLoading, error } = useAdmissionDetail(admissionId);

  const admission = useMemo(
    () => unwrapOne<NurseAdmission>(admissionResp),
    [admissionResp],
  );

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }
  if (error || !admission) {
    return (
      <div className="rounded-xl bg-surface-container-lowest p-6 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-error" />
        <p className="mt-2 text-sm text-foreground">Could not load admission.</p>
        <LinkButton variant="outline" size="sm" className="mt-3" href={back}>
          <ArrowLeft className="mr-1 h-3 w-3" />
          Back
        </LinkButton>
      </div>
    );
  }

  const patientId = admission.patientId;
  const onNewRx = role === 'doctor' ? () => setRxOpen(true) : undefined;
  const rxPatientName = `${admission.patient?.firstName ?? ''} ${admission.patient?.lastName ?? ''}`.trim() || 'Patient';

  return (
    <div className="space-y-4 animate-fade-in-up">
      {role === 'doctor' && (
        <IpPrescriptionDialog
          open={rxOpen}
          onOpenChange={setRxOpen}
          patientId={patientId}
          patientName={rxPatientName}
          mrn={admission.patient?.mrn}
          doctorUserId={user?.id ?? ''}
        />
      )}
      <HeaderStrip admission={admission} role={role} backHref={back} onNewRx={onNewRx} />
      <PatientSafetyBanner patientId={patientId} />
      <LatestVitalsStrip patientId={patientId} role={role} admissionId={admissionId} />

      <Tabs defaultValue={openTab === 'ledger' ? openTab : 'overview'} className="w-full">
        <TabsList variant="line" className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          
          <TabsTrigger value="abha">Abha Records</TabsTrigger>
          {canSee('emar') && <TabsTrigger value="emar">eMAR</TabsTrigger>}
          {canSee('prescriptions') && (
            <TabsTrigger value="prescriptions">Prescriptions</TabsTrigger>
          )}
          {canSee('vitals') && <TabsTrigger value="vitals">Vitals</TabsTrigger>}
          {canSee('charting') && (
            <TabsTrigger value="charting">Nursing Charting</TabsTrigger>
          )}
          {canSee('icuDetails') && (
            <TabsTrigger value="icu_details">ICU Details</TabsTrigger>
          )}
          {canSee('fastTrack') && (
            <TabsTrigger value="fastTrack">Fast Track Codes</TabsTrigger>
          )}
          {canSee('medicoLegal') && (
            <TabsTrigger value="medicoLegal">Medico Legal & Injury Canvas</TabsTrigger>
          )}
          {canSee('intoxicationExam') && (
            <TabsTrigger value="intoxicationExam">Intoxication Exam (Form 39)</TabsTrigger>
          )}
          {canSee('progress') && (
            <TabsTrigger value="progress">Progress Notes</TabsTrigger>
          )}
          {canSee('orders') && <TabsTrigger value="orders">Orders</TabsTrigger>}
          {canSee('forms') && <TabsTrigger value="forms">Forms</TabsTrigger>}
          {canSee('history') && <TabsTrigger value="history">History</TabsTrigger>}
          <TabsTrigger value="ledger">Billing / Ledger</TabsTrigger>
          <TabsTrigger value="activity">Activity Log</TabsTrigger>
          <TabsTrigger value="patient">Patient Info</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4 pt-4 ">
          {canSee('emar') && <EmarTodayPanel admissionId={admissionId} role={role} />}
          {(canSee('prescriptions') || canSee('progress')) && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-1">
              {canSee('prescriptions') && (
                <PrescriptionsPanel admissionId={admissionId} patientId={patientId} role={role} onNewRx={onNewRx} />
              )}
              {canSee('progress') && (
                <ProgressNotesPanel admissionId={admissionId} visitId={admission.visitId} patientId={patientId} role={role} admissionDate={admission.admissionDate} />
              )}
            </div>
          )}
          
          {allowedTabs && (
            <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
              This patient&rsquo;s clinical record is with the ward. Use{' '}
              <span className="font-medium text-foreground">Billing / Ledger</span> for charges and
              deposits, and <span className="font-medium text-foreground">Patient Info</span> for
              their details.
            </div>
          )}
        </TabsContent>

        {canSee('emar') && (
          <TabsContent value="emar" className="pt-4">
            <EmarTodayPanel admissionId={admissionId} role={role} />
          </TabsContent>
        )}

        {canSee('abha') && (
          <TabsContent value="abha" className="pt-4">
             <AbhaRecordsPanel patientId={patientId}/>
          </TabsContent>
        )}

        {canSee('prescriptions') && (
          <TabsContent value="prescriptions" className="pt-4">
            <PrescriptionsPanel admissionId={admissionId} patientId={patientId} role={role} onNewRx={onNewRx} />
          </TabsContent>
        )}

        {canSee('vitals') && (
          <TabsContent value="vitals" className="pt-4">
            <VitalsHistoryPanel patientId={patientId} admissionId={admissionId} />
          </TabsContent>
        )}

        {canSee('charting') && (
          <TabsContent value="charting" className="pt-4">
            <NursingNotesPanel patientId={patientId} admissionId={admissionId} />
          </TabsContent>
        )}

        {canSee('progress') && (
        <TabsContent value="progress" className="pt-4 space-y-4">
          <ProgressNotesPanel admissionId={admissionId} visitId={admission.visitId} patientId={patientId} role={role} admissionDate={admission.admissionDate} />
          <div className="rounded-xl bg-surface-container-lowest shadow-sanctuary p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
              <FolderOpen className="h-4 w-4 text-primary" /> Miscellaneous Files
            </h3>
            <PatientDocumentsPanel patientId={patientId} />
          </div>
        </TabsContent>
        )}

        {canSee('orders') && (
          <TabsContent value="orders" className="pt-4">
            <OrdersPanel admissionId={admissionId} patientId={patientId} role={role} />
          </TabsContent>
        )}
        <TabsContent value="forms" className="pt-4">
          <PatientFormsPanel
            patientId={patientId}
            ctx={{ admissionId, visitId: admission.visitId }}
            readOnly={role === 'doctor'}
          />
        </TabsContent>

        {/* Personal / family / medical-surgical history + allergies — the same
            panel the doctor sees in an OP consultation, so an admitted or
            emergency patient's history is not invisible at the bedside. */}
        <TabsContent value="history" className="pt-4">
          <div className="rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
            <PatientHistoryPanel patientId={patientId} />
          </div>
        </TabsContent>

        <TabsContent value="ledger" className="pt-4">
          <IpLedgerPanel admissionId={admissionId} patientId={patientId} role={role} />
        </TabsContent>

        <TabsContent value="icu_details" className="pt-4">
          <IcuDetailPanel admissionId={admissionId} visitId={admission.visitId} patientId={patientId} role={role} />
        </TabsContent>

        <TabsContent value="fastTrack" className="pt-4">
          <FastTrackPanel admissionId={admissionId} visitId={admission.visitId} patientId={patientId} role={role} />
        </TabsContent>

        <TabsContent value="medicoLegal" className="pt-4">
          <MedicoLegalPanel admissionId={admissionId} visitId={admission.visitId} patientId={patientId} />
        </TabsContent>

        <TabsContent value="intoxicationExam" className="pt-4">
          <IntoxicationExamPanel admissionId={admissionId} visitId={admission.visitId} patientId={patientId} />
        </TabsContent>


        <TabsContent value="activity" className="pt-4">
          <IpActivityLog admissionId={admissionId} />
        </TabsContent>

        <TabsContent value="patient" className="pt-4">
          <div className="space-y-4">
            <PatientPanel patientId={patientId} />
            <EmergencyDetailsSection patientId={patientId} />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
