'use client';

import { createContext, useContext, useState, useMemo, useCallback, type ReactNode } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { z } from 'zod/v4';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  formatDate as formatDateUtil,
  formatTime as formatTimeUtil,
  formatTime24,
  getCurrentISTDate,
  toInputDateStr,
} from '@/lib/date-utils';
import { cn, getApiErrorMessage } from '@/lib/utils';
import {
  Search,
  Plus,
  CheckCircle2,
  CalendarClock,
  CalendarDays,
  Eye,
  Loader2,
  Stethoscope,
  ChevronLeft,
  ChevronRight,
  Ban,
  Clock3,
  AlertTriangle,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import {
  useOTRequests,
  useCreateOTRequest,
  useApproveOTRequest,
  useScheduleOT,
  useUpdateOTRequest,
  useOperatingTheaters,
  useOTRequest,
  otConflictsFromError,
  type OTRequest,
  type OtConflictInfo,
} from '@/hooks/use-ot';
import { useDoctorsList } from '@/hooks/use-hospital';
import { useAdmissions } from '@/hooks/use-clinical';
import { AdmissionTypeBadge } from '@/components/shared/admission-type-badge';
import { fullName } from '@/lib/person-name';
import { useAuthStore } from '@/stores/auth-store';
import { usePermissions } from '@/hooks/use-permissions';
import { AnaesthesiaStatus } from '@/components/ot/anaesthesia-status';
import { EmergencyOtButton } from '@/components/ot/emergency-ot-dialog';
import { ChangeToEmergencyButton, OtPriorityChoice } from '@/components/ot/ot-priority';
import { StartSurgeryDialog } from '@/components/ot/start-surgery-dialog';
import { OtRoomCalendar, RoomDaySummary } from '@/components/ot/ot-room-calendar';
import { OtConsentBadge, OtConsentButton, OtConsentDialog } from '@/components/ot/ot-consent-dialog';

// ============================================================
// Constants
// ============================================================

// Status keys match the backend OtRequestStatus enum. We surface
// `requested` as "Pending" in the UI to align with the EmedHub vocabulary
// the OT team uses verbally.
const STAT_ITEMS = [
  { key: 'all', label: 'All', color: 'text-foreground' },
  { key: 'requested', label: 'Pending', color: 'text-amber-600' },
  { key: 'scheduled', label: 'Scheduled', color: 'text-blue-600' },
  { key: 'in_progress', label: 'In Progress', color: 'text-purple-600' },
  { key: 'completed', label: 'Completed', color: 'text-teal-600' },
  { key: 'cancelled', label: 'Cancelled', color: 'text-red-600' },
];

const STATUS_BADGE_CLASSES: Record<string, string> = {
  requested: 'bg-amber-100 text-amber-700 border-amber-300',
  scheduled: 'bg-blue-100 text-blue-700 border-blue-300',
  in_progress: 'bg-purple-100 text-purple-700 border-purple-300',
  completed: 'bg-teal-100 text-teal-700 border-teal-300',
  cancelled: 'bg-red-100 text-red-700 border-red-300',
};

const THEATER_STATUS_COLOR: Record<string, string> = {
  available: 'bg-emerald-100 text-emerald-700 border-emerald-300',
  in_use: 'bg-blue-100 text-blue-700 border-blue-300',
  maintenance: 'bg-amber-100 text-amber-700 border-amber-300',
};

// Planned or emergency is asked on its own (OtPriorityChoice).
const SURGERY_TYPES = ['Major', 'Minor', 'Day Case'];
const SPECIALITIES = [
  'General Surgery',
  'Orthopaedics',
  'Gynaecology',
  'ENT',
  'Ophthalmology',
  'Urology',
  'Neurosurgery',
  'Cardiothoracic',
  'Plastic Surgery',
  'Paediatric Surgery',
];

// ============================================================
// Zod Schemas
// ============================================================

// Gap 350: the theatre is required and comes from the theatre master.
const createOTSchema = z.object({
  patientId: z.string().min(1, 'Patient is required'),
  otId: z.string().min(1, 'Select an operating theater'),
  surgeryName: z.string().min(1, 'Surgery name is required'),
  surgeryType: z.string().optional(),
  speciality: z.string().optional(),
  surgeonId: z.string().optional(),
  anaesthetistId: z.string().optional(),
  scheduledDate: z.string().optional(),
  scheduledStartTime: z.string().optional(),
  scheduledEndTime: z.string().optional(),
  estimatedDuration: z.string().optional(),
  priority: z.string().min(1, 'Choose Planned, Urgent or Emergency'),
  preOpDiagnosis: z.string().optional(),
  notes: z.string().optional(),
}).refine((v) => !v.scheduledDate || !!v.scheduledStartTime, {
  // The clash check (gap 351) needs a start time to compare slots.
  message: 'Start time is required when a date is booked',
  path: ['scheduledStartTime'],
});

type CreateOTFormValues = z.infer<typeof createOTSchema>;

const scheduleSchema = z.object({
  scheduledDate: z.string().min(1, 'Date is required'),
  scheduledStartTime: z.string().min(1, 'Start time is required'),
  scheduledEndTime: z.string().optional(),
  otId: z.string().min(1, 'Select an operating theater'),
  surgeonId: z.string().optional(),
  anaesthetistId: z.string().optional(),
  // Required (enforced below + server-side) when the booked slot differs from
  // what the doctor asked for — they are notified with this reason and have to
  // accept it before the surgery can start.
  rescheduleReason: z.string().optional(),
});

type ScheduleFormValues = z.infer<typeof scheduleSchema>;

// ============================================================
// Helpers
// ============================================================

function formatPatientName(req: OTRequest): string {
  if (req.patient) {
    return fullName(req.patient);
  }
  return req.patientId;
}

function formatDoctorName(doctor?: { user?: { firstName: string; lastName: string } } | null): string {
  if (!doctor?.user) return '-';
  return `Dr. ${fullName(doctor.user)}`.trim();
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    return formatDateUtil(dateStr);
  } catch {
    return dateStr;
  }
}

function formatTime(timeStr?: string): string {
  if (!timeStr) return '';
  if (timeStr.includes('T')) {
    try {
      return formatTimeUtil(timeStr);
    } catch {
      return timeStr;
    }
  }
  // HH:mm format - convert to 12hr
  const [h, m] = timeStr.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 || 12;
  return `${hr}:${String(m).padStart(2, '0')} ${ampm}`;
}

function statusLabel(status: string): string {
  // `requested` is shown to the OT team as "Pending" to keep the EmedHub wording.
  if (status === 'requested') return 'Pending';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** "12/08/2026 · 09:30 AM", or null when there is no date. */
function slotText(date?: string | null, time?: string | null): string | null {
  if (!date) return null;
  const t = time ? formatTime(time) : '';
  return `${formatDate(date)}${t ? ` · ${t}` : ''}`;
}

/** The doctor's requested slot, as stated on the OT request. */
function preferredSlotText(r: OTRequest): string | null {
  return slotText(r.preferredDate, r.preferredTime);
}

/** True when the booked slot is exactly what the doctor asked for. */
function honoursPreference(r: OTRequest): boolean {
  if (!r.preferredDate || !r.scheduledDate) return false;
  const day = (v: string) => {
    try {
      return toInputDateStr(v);
    } catch {
      return v.slice(0, 10);
    }
  };
  const hhmm = (v?: string | null) => (v ? (v.match(/(\d{2}):(\d{2})/)?.[0] ?? null) : null);
  return (
    day(r.preferredDate) === day(r.scheduledDate) &&
    hhmm(r.preferredTime) === hhmm(r.scheduledStartTime)
  );
}

const AWAITING_DOCTOR = 'awaiting_doctor';

/** Theatre name from the master, or null when the booking has none (gap 350). */
function theatreName(r: OTRequest): string | null {
  return r.ot?.name ?? null;
}

/** Only the hospital admin can add theatres; doctors are told to ask instead. */
const CanManageTheatresContext = createContext(true);

/** Shown wherever a booking needs a theatre but the master is empty (gap 350). */
function NoTheatreNotice() {
  const canManageTheatres = useContext(CanManageTheatresContext);
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      {canManageTheatres ? (
        <p>
          No operating theaters are configured. Add a theater first in{' '}
          <Link href="/ot/settings" className="font-medium underline">
            OT Settings
          </Link>
          , then book the surgery.
        </p>
      ) : (
        <p>
          No operating theaters are configured. Ask the hospital admin to add one in OT Settings,
          then book the surgery.
        </p>
      )}
    </div>
  );
}

/**
 * The clashes the server found (gap 351). Planned surgery has to move to a free
 * slot. Only a warning, or an emergency with a reason, can go ahead.
 */
function ConflictPanel({
  info,
  onOverride,
  pending,
}: {
  info: OtConflictInfo;
  onOverride: (reason?: string) => void;
  pending: boolean;
}) {
  const [reason, setReason] = useState('');
  const { conflicts, canOverride, reasonRequired } = info;
  return (
    <div role="alert" className="space-y-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
      <p className="flex items-center gap-1.5 font-semibold">
        <AlertTriangle className="h-4 w-4" />
        {canOverride && !reasonRequired ? 'Please check before booking' : 'This time is busy'}
      </p>
      <ul className="list-disc space-y-1 pl-5">
        {conflicts.map((c, i) => (
          <li key={`${c.kind}-${c.otRequestId ?? i}`}>{c.message}</li>
        ))}
      </ul>
      {!canOverride ? (
        <p className="text-xs">Pick another time, theater or doctor.</p>
      ) : (
        <>
          {reasonRequired && (
            <div className="space-y-1">
              <Label htmlFor="ot-override-reason">Reason for taking this slot for an emergency *</Label>
              <Input
                id="ot-override-reason"
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. ruptured appendix, no other theater free"
              />
              <p className="text-xs">The other surgeon will be told to pick a new time.</p>
            </div>
          )}
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => onOverride(reason.trim() || undefined)}
              disabled={pending || (reasonRequired && !reason.trim())}
            >
              {pending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              {reasonRequired ? 'Book as emergency' : 'Book anyway'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// Scheduling board — shared by /ot (OT desk) and /doctor/ot-schedule (doctors)
// ============================================================

export function OtScheduleBoard({
  title,
  canManageTheatres = true,
  forDoctor = false,
}: {
  title: string;
  canManageTheatres?: boolean;
  /** Only the operating doctor can book an emergency in one step. */
  forDoctor?: boolean;
}) {
  return (
    <CanManageTheatresContext.Provider value={canManageTheatres}>
      <ScheduleBoard title={title} forDoctor={forDoctor} />
    </CanManageTheatresContext.Provider>
  );
}

function ScheduleBoard({ title, forDoctor }: { title: string; forDoctor: boolean }) {
  const { runsHospital } = usePermissions();
  const [view, setView] = useState<'cases' | 'calendar'>('cases');
  const [consentFor, setConsentFor] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(1);

  // Dialogs
  const [bookDialogOpen, setBookDialogOpen] = useState(false);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [scheduleTarget, setScheduleTarget] = useState<OTRequest | null>(null);
  const [viewTarget, setViewTarget] = useState<OTRequest | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OTRequest | null>(null);
  const [completeTarget, setCompleteTarget] = useState<OTRequest | null>(null);
  const [startTarget, setStartTarget] = useState<OTRequest | null>(null);

  const statusFilter = activeFilter === 'all' ? undefined : activeFilter;

  // Fetch OT requests (filtered)
  const { data, isLoading, isError } = useOTRequests({
    page,
    limit: 20,
    status: statusFilter,
    search: search.trim() || undefined,
    date: dateFilter || undefined,
  });

  const requests = data?.data ?? [];
  const meta = data?.meta;

  // Fetch all to compute stat counts
  const { data: allData } = useOTRequests({ limit: 1000 });
  const allRequests = allData?.data ?? [];

  const statCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allRequests.length };
    for (const req of allRequests) {
      const s = (req.status ?? 'unknown').toLowerCase();
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [allRequests]);

  // Theater availability strip: theater status + how many (non-cancelled)
  // surgeries each theater has booked for today.
  const { data: theaters } = useOperatingTheaters();
  const today = toInputDateStr();
  const todayByTheater = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of allRequests) {
      if (r.status === 'cancelled' || !r.scheduledDate || !r.otId) continue;
      let d = '';
      try { d = toInputDateStr(r.scheduledDate); } catch { d = ''; }
      if (d === today) m[r.otId] = (m[r.otId] ?? 0) + 1;
    }
    return m;
  }, [allRequests, today]);

  // Mutations
  const approveMutation = useApproveOTRequest();

  const openScheduleDialog = useCallback((req: OTRequest) => {
    setScheduleTarget(req);
    setScheduleDialogOpen(true);
  }, []);

  const handleApprove = useCallback(
    (req: OTRequest) => {
      approveMutation.mutate(req.id, {
        onSuccess: () => toast.success('OT request approved'),
        onError: (err: unknown) => {
          toast.error(getApiErrorMessage(err, 'Failed to approve'));
          // Schedule can pick another time, or go ahead when it is only a warning.
          if (otConflictsFromError(err)) openScheduleDialog(req);
        },
      });
    },
    [approveMutation, openScheduleDialog]
  );

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="font-headline text-xl font-bold">{title}</h1>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {forDoctor && <EmergencyOtButton />}
          <Button onClick={() => setBookDialogOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Book OT
          </Button>
        </div>
      </div>

      {/* Stat pills */}
      <div className="flex gap-2 overflow-x-auto pb-3">
        {STAT_ITEMS.map((item) => (
          <button
            key={item.key}
            onClick={() => {
              setActiveFilter(item.key);
              setPage(1);
            }}
            className={cn(
              'flex flex-col items-center rounded-lg border-2 px-3 py-2 min-w-[80px] shadow-sm hover:-translate-y-0.5 transition-all duration-150',
              activeFilter === item.key
                ? 'border-primary bg-primary/10 shadow-md'
                : 'border-transparent bg-card hover:border-border'
            )}
          >
            <span className={cn('text-lg font-bold', item.color)}>
              {isLoading ? '-' : (statCounts[item.key] ?? 0)}
            </span>
            <span className="text-xs text-muted-foreground mt-0.5 whitespace-nowrap">
              {item.label}
            </span>
          </button>
        ))}
      </div>

      {/* Gap 350: bookings cannot be saved until a theater exists. */}
      {theaters && theaters.length === 0 && <NoTheatreNotice />}

      {/* Theater availability — status + today's bookings */}
      {theaters && theaters.length > 0 && (
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-1.5">Theater availability · today</p>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {theaters.map((t) => (
              <div key={t.id} className="min-w-[170px] rounded-lg border bg-card p-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sm truncate">{t.name}</span>
                  <Badge variant="outline" className={cn('text-[10px] shrink-0', THEATER_STATUS_COLOR[t.status] ?? '')}>
                    {t.status.replace('_', ' ')}
                  </Badge>
                </div>
                {t.location && <p className="text-xs text-muted-foreground truncate">{t.location}</p>}
                <p className="text-xs text-muted-foreground mt-1">
                  {todayByTheater[t.id] ?? 0} booked today
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-1 border-b" role="tablist" aria-label="OT view">
        {([['cases', 'Surgeries'], ['calendar', 'OT Calendar']] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={cn(
              '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
              view === key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'calendar' && <OtRoomCalendar canManage={runsHospital()} />}

      {view === 'cases' && (
      <>
      {/* Search + Date filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search patient, surgery..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <div className="relative w-full sm:w-auto">
          <CalendarDays className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            className="pl-9 w-full sm:w-[180px]"
          />
        </div>
        {dateFilter && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDateFilter('');
              setPage(1);
            }}
            className="text-muted-foreground"
          >
            Clear date
          </Button>
        )}
      </div>

      {/* Error state */}
      {isError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Failed to load OT requests. Please try again.
        </div>
      )}

      {/* Data table */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-container">
                <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">
                  Patient Details
                </th>
                <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">OT Name</th>
                {/* The doctor states a preferred slot when raising the request;
                    it used to be stored but never shown, so the OT desk was
                    scheduling blind. */}
                <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">
                  Doctor&apos;s Preferred / Scheduled
                </th>
                <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">
                  Surgery / Speciality
                </th>
                <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Surgeon</th>
                <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">
                  Anaesthetist
                </th>
                <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Status</th>
                <th className="px-4 pb-4 pt-5 text-center font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
                    <p className="mt-2 text-sm text-muted-foreground">Loading OT requests...</p>
                  </td>
                </tr>
              ) : !isError && requests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <Stethoscope className="mx-auto h-8 w-8 text-muted-foreground/40" />
                    <p className="mt-2 text-sm text-muted-foreground">
                      No OT requests found
                      {activeFilter !== 'all'
                        ? ` with "${statusLabel(activeFilter)}" status`
                        : ''}
                      .
                    </p>
                  </td>
                </tr>
              ) : (
                requests.map((req) => (
                  <tr
                    key={req.id}
                    className="border-b last:border-b-0 hover:bg-muted/30 transition-colors"
                  >
                    {/* Patient Details */}
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{formatPatientName(req)}</div>
                      {(req.patient?.uhid || req.patient?.mrn) && (
                        <div className="text-xs text-muted-foreground">
                          UHID: {req.patient.uhid ?? req.patient.mrn}
                        </div>
                      )}
                      {req.scheduledDate && (
                        <div className="text-xs text-muted-foreground">
                          {formatDate(req.scheduledDate)}
                          {req.scheduledStartTime &&
                            ` | ${formatTime(req.scheduledStartTime)}`}
                          {req.scheduledEndTime &&
                            ` - ${formatTime(req.scheduledEndTime)}`}
                        </div>
                      )}
                    </td>

                    {/* OT Name — from the theatre master (gap 350) */}
                    <td className="px-4 py-3 text-muted-foreground">
                      {theatreName(req) ?? (
                        <span className="text-xs font-medium text-amber-700">No theater assigned</span>
                      )}
                    </td>

                    {/* Doctor's preferred slot vs what is actually booked */}
                    <td className="px-4 py-3">
                      <PreferredScheduleCell req={req} />
                    </td>

                    {/* Surgery / Speciality */}
                    <td className="px-4 py-3">
                      <div className="font-medium">{req.surgeryName}</div>
                      {(req.surgeryType || req.speciality) && (
                        <div className="text-xs text-muted-foreground">
                          {[req.surgeryType, req.speciality].filter(Boolean).join(' | ')}
                        </div>
                      )}
                    </td>

                    {/* Surgeon */}
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDoctorName(req.surgeon)}
                    </td>

                    {/* Anaesthetist */}
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDoctorName(req.anaesthetist)}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-xs font-medium',
                          STATUS_BADGE_CLASSES[req.status?.toLowerCase()] ??
                            'bg-gray-100 text-gray-700 border-gray-300'
                        )}
                      >
                        {statusLabel(req.status)}
                      </Badge>
                      {req.priority && req.priority !== 'routine' && (
                        <Badge
                          variant="outline"
                          className={cn(
                            'ml-1 text-xs',
                            req.priority === 'emergency'
                              ? 'bg-red-100 text-red-700 border-red-300'
                              : 'bg-orange-100 text-orange-700 border-orange-300'
                          )}
                        >
                          {req.priority}
                        </Badge>
                      )}
                      <div className="mt-1 empty:hidden">
                        <OtConsentBadge consent={req.consent} status={req.status} urgency={req.urgency} />
                      </div>
                      <div className="mt-1 empty:hidden">
                        <AnaesthesiaStatus
                          otRequestId={req.id}
                          anaesthesia={req.anaesthesia}
                          status={req.status}
                          hasAnaesthetist={!!req.anaesthetistId}
                        />
                      </div>
                      {/* A rescheduled surgery is only a proposal until the
                          doctor signs off — surface that, and block Start. */}
                      {req.scheduleState === AWAITING_DOCTOR && (
                        <div className="mt-1">
                          <Badge
                            variant="outline"
                            className="border-amber-300 bg-amber-100 text-[10px] text-amber-800"
                          >
                            <Clock3 className="mr-1 h-3 w-3" />
                            Awaiting doctor
                          </Badge>
                        </div>
                      )}
                      {req.doctorResponse === 'accepted' && req.scheduleState === 'confirmed' && (
                        <div className="mt-1">
                          <Badge
                            variant="outline"
                            className="border-emerald-300 bg-emerald-100 text-[10px] text-emerald-800"
                          >
                            Doctor accepted
                          </Badge>
                        </div>
                      )}
                    </td>

                    {/* Action */}
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {/* Patients sign in their portal. Only the hospital
                            admin can take it here, for those who cannot. */}
                        {runsHospital() && (
                          <OtConsentButton
                            consent={req.consent}
                            status={req.status}
                            onClick={() => setConsentFor(req.id)}
                          />
                        )}
                        {req.status === 'requested' && (
                          <>
                            {/* Approving books the doctor's preferred slot, so
                                it needs a theater, date and time; otherwise
                                schedule instead. */}
                            {req.otId && req.preferredDate && req.preferredTime && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-green-600 hover:text-green-700 hover:bg-green-50"
                              onClick={() => handleApprove(req)}
                              disabled={approveMutation.isPending}
                            >
                              {approveMutation.isPending ? (
                                <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                              )}
                              Approve
                            </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                              onClick={() => openScheduleDialog(req)}
                            >
                              <CalendarClock className="mr-1 h-3.5 w-3.5" />
                              {/* The doctor already named a slot, so booking
                                  anything else is a reschedule they must be
                                  told about — label it honestly. */}
                              {req.preferredDate ? 'Reschedule' : 'Schedule'}
                            </Button>
                          </>
                        )}
                        {req.status === 'scheduled' && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-purple-600 hover:text-purple-700 hover:bg-purple-50"
                              onClick={() => setStartTarget(req)}
                              disabled={
                                req.scheduleState === AWAITING_DOCTOR ||
                                req.consent?.decision === 'refused'
                              }
                              title={
                                req.consent?.decision === 'refused'
                                  ? 'The patient refused consent'
                                  : req.scheduleState === AWAITING_DOCTOR
                                  ? 'Waiting for the doctor to accept the rescheduled time'
                                  : undefined
                              }
                            >
                              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                              Start
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                              onClick={() => openScheduleDialog(req)}
                            >
                              <CalendarClock className="mr-1 h-3.5 w-3.5" />
                              Reschedule
                            </Button>
                          </>
                        )}
                        {req.status === 'in_progress' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-teal-600 hover:text-teal-700 hover:bg-teal-50"
                            onClick={() => setCompleteTarget(req)}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Complete
                          </Button>
                        )}
                        <ChangeToEmergencyButton request={req} />
                        {(req.status === 'requested' || req.status === 'scheduled') && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            onClick={() => setCancelTarget(req)}
                          >
                            <Ban className="mr-1 h-3.5 w-3.5" />
                            Cancel
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          title="View details"
                          onClick={() => setViewTarget(req)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {meta && meta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
            <span>
              Showing {(meta.page - 1) * meta.limit + 1}-
              {Math.min(meta.page * meta.limit, meta.total)} of {meta.total}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                Previous
              </Button>
              <span className="text-sm">
                Page {page} of {meta.totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {/* Book OT Dialog */}
      <CreateOTDialog
        open={bookDialogOpen}
        onOpenChange={setBookDialogOpen}
      />

      {/* Schedule OT Dialog */}
      {scheduleTarget && (
        <ScheduleOTDialog
          request={scheduleTarget}
          open={scheduleDialogOpen}
          onOpenChange={(open) => {
            setScheduleDialogOpen(open);
            if (!open) setScheduleTarget(null);
          }}
        />
      )}

      {consentFor && <OtConsentDialog otRequestId={consentFor} onClose={() => setConsentFor(null)} />}

      {/* Surgery details */}
      {viewTarget && (
        <SurgeryDetailsDialog request={viewTarget} onClose={() => setViewTarget(null)} />
      )}

      {/* Cancel surgery */}
      {cancelTarget && (
        <CancelSurgeryDialog request={cancelTarget} onClose={() => setCancelTarget(null)} />
      )}

      {startTarget && <StartSurgeryDialog request={startTarget} onClose={() => setStartTarget(null)} />}

      {/* Complete surgery — end time, early-completion check, billing preview */}
      {completeTarget && (
        <CompleteSurgeryDialog request={completeTarget} onClose={() => setCompleteTarget(null)} />
      )}
    </div>
  );
}

// ============================================================
// Surgery Details (read-only) + Cancel
// ============================================================

/**
 * What the doctor asked for, and what the theatre actually booked. Shows both
 * whenever they differ so the OT desk can see at a glance that a request has
 * been moved off the surgeon's preference.
 */
function PreferredScheduleCell({ req }: { req: OTRequest }) {
  const preferred = preferredSlotText(req);
  const scheduled = slotText(req.scheduledDate, req.scheduledStartTime ?? req.scheduledTime);
  const moved = !!preferred && !!scheduled && !honoursPreference(req);

  if (!preferred && !scheduled) {
    return <span className="text-xs text-muted-foreground">No time requested</span>;
  }

  return (
    <div className="space-y-0.5 text-xs">
      {preferred && (
        <div className={cn(moved && 'text-muted-foreground line-through')}>
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Preferred:{' '}
          </span>
          {preferred}
        </div>
      )}
      {scheduled ? (
        <div className={cn('font-medium', moved && 'text-amber-700')}>
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Booked:{' '}
          </span>
          {scheduled}
          {req.scheduledEndTime ? ` – ${formatTime(req.scheduledEndTime)}` : ''}
        </div>
      ) : (
        <div className="italic text-muted-foreground">Not scheduled yet</div>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value?: ReactNode }) {
  if (value === undefined || value === null || value === '' || value === '-') return null;
  return (
    <div className="flex justify-between gap-4 py-1.5 border-b last:border-b-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right">{value}</span>
    </div>
  );
}

/** Shown inside a details section that has nothing recorded yet (gap 354). */
function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="py-1.5 text-xs italic text-muted-foreground">{children}</p>;
}

function rupees(n: number): string {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function SurgeryDetailsDialog({ request, onClose }: { request: OTRequest; onClose: () => void }) {
  // The list row is a snapshot without charge data; the detail call adds what
  // will be billed and what has been posted (gaps 352/354).
  const { data: fresh } = useOTRequest(request.id);
  const r = fresh ?? request;
  const sched = r.scheduledDate
    ? `${formatDate(r.scheduledDate)}${r.scheduledStartTime ? ` · ${formatTime(r.scheduledStartTime)}` : ''}${r.scheduledEndTime ? ` – ${formatTime(r.scheduledEndTime)}` : ''}`
    : '-';
  const actual = r.actualStartTime
    ? `${formatDate(r.actualStartTime)} · ${formatTime(r.actualStartTime)}${r.actualEndTime ? ` – ${formatTime(r.actualEndTime)}` : ' (in progress)'}`
    : '-';
  const hasClinical = !!(r.preOpDiagnosis || r.postOpDiagnosis || r.notes);
  const posted = r.postedCharges ?? [];
  const started = r.surgeryRecord?.started;

  return (
    <Dialog open={true} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {r.surgeryName}
            <Badge
              variant="outline"
              className={cn('text-xs', STATUS_BADGE_CLASSES[r.status?.toLowerCase()] ?? 'bg-gray-100 text-gray-700 border-gray-300')}
            >
              {statusLabel(r.status)}
            </Badge>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Patient</h4>
            <DetailRow label="Name" value={formatPatientName(r)} />
            <DetailRow label="UHID / MRN" value={r.patient?.uhid ?? r.patient?.mrn} />
            <DetailRow label="Phone" value={r.patient?.phone} />
          </section>
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Surgery</h4>
            <DetailRow label="Type" value={r.surgeryType} />
            <DetailRow label="Speciality" value={r.speciality} />
            <DetailRow label="Priority" value={r.priority && <span className="capitalize">{r.priority}</span>} />
            <DetailRow
              label="Theater"
              value={theatreName(r) ?? <span className="text-amber-700">No theater assigned</span>}
            />
            <DetailRow label="Surgeon" value={formatDoctorName(r.surgeon)} />
            <DetailRow label="Anaesthetist" value={formatDoctorName(r.anaesthetist)} />
          </section>
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Timing</h4>
            <DetailRow label="Doctor's preferred" value={preferredSlotText(r) ?? undefined} />
            <DetailRow label="Scheduled" value={sched} />
            <DetailRow label="Actual" value={actual} />
            <DetailRow label="Started by" value={r.surgeryRecord?.started?.by} />
            <DetailRow label="Completed by" value={r.surgeryRecord?.completed?.by} />
            <DetailRow label="Duration" value={r.durationMinutes ? `${r.durationMinutes} min` : (r.estimatedDuration ? `${r.estimatedDuration} min (est.)` : undefined)} />
          </section>

          {r.consent && (
            <section>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Consent</h4>
              <DetailRow label="Decision" value={r.consent.decision === 'agreed' ? 'Agreed' : 'Refused'} />
              <DetailRow label="Signed by" value={`${r.consent.signedByName} (${r.consent.signedByRelation})`} />
              <DetailRow label="Reason" value={r.consent.refusalReason ?? undefined} />
            </section>
          )}

          {r.anaesthesia && (
            <section>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Anaesthesia check
              </h4>
              <AnaesthesiaStatus
                otRequestId={r.id}
                anaesthesia={r.anaesthesia}
                status={r.status}
                hasAnaesthetist={!!r.anaesthetistId}
              />
            </section>
          )}

          {(started?.withoutConsent || started?.notFitOverruled || started?.labsPending || started?.samplesNotSent) && (
            <section>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-red-600">Started as an emergency</h4>
              <DetailRow label="Emergency reason" value={started.withoutConsent?.reason} />
              <DetailRow label="Agreed by" value={started.withoutConsent?.doctors.join(', ')} />
              <DetailRow label="Started although not cleared" value={started.notFitOverruled?.reason} />
              <DetailRow label="Lab results pending at start" value={started.labsPending?.join(', ')} />
              <DetailRow label="Lab samples" value={started.samplesNotSent ? 'Not sent before start' : undefined} />
            </section>
          )}

          {/* Reschedule trail — why the surgery moved and what the doctor said. */}
          {(r.rescheduleReason || r.doctorResponse || r.scheduleState === AWAITING_DOCTOR) && (
            <section>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Rescheduling
              </h4>
              <DetailRow
                label="Moved from"
                value={slotText(r.previousScheduledDate, r.previousScheduledTime) ?? undefined}
              />
              <DetailRow label="Reason" value={r.rescheduleReason ?? undefined} />
              <DetailRow
                label="Times moved"
                value={r.rescheduleCount ? String(r.rescheduleCount) : undefined}
              />
              <DetailRow
                label="Doctor"
                value={
                  r.scheduleState === AWAITING_DOCTOR ? (
                    <span className="text-amber-700">Awaiting confirmation</span>
                  ) : r.doctorResponse === 'accepted' ? (
                    <span className="text-emerald-700">Accepted</span>
                  ) : r.doctorResponse === 'rejected' ? (
                    <span className="text-red-700">Asked for a change</span>
                  ) : undefined
                }
              />
              <DetailRow label="Doctor's remark" value={r.doctorResponseNote ?? undefined} />
            </section>
          )}
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Clinical</h4>
            <DetailRow label="Pre-op diagnosis" value={r.preOpDiagnosis} />
            <DetailRow label="Post-op diagnosis" value={r.postOpDiagnosis} />
            <DetailRow label="Notes" value={r.notes} />
            {!hasClinical && <EmptyLine>No diagnosis or notes recorded for this surgery.</EmptyLine>}
          </section>
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Billing</h4>
            {posted.length > 0 ? (
              posted.map((b) => (
                <div key={b.billId}>
                  <DetailRow
                    label={`Posted to bill ${b.billNumber ?? ''}`.trim()}
                    value={
                      <>
                        {rupees(b.amount)}{' '}
                        <span className="text-xs capitalize text-muted-foreground">({b.status.replace('_', ' ')})</span>
                      </>
                    }
                  />
                  {/* Gap 352: each posted line — theatre, surgeon, anaesthesia, or ₹0 no charge. */}
                  {(b.lines ?? []).length > 1 || (b.lines ?? []).some((l) => l.amount === 0)
                    ? (b.lines ?? []).map((l, i) => (
                        <DetailRow key={i} label={`· ${l.description}`} value={rupees(l.amount)} />
                      ))
                    : null}
                </div>
              ))
            ) : r.status === 'cancelled' ? (
              <EmptyLine>Cancelled — nothing billed.</EmptyLine>
            ) : r.chargePreview ? (
              <>
                <DetailRow
                  label={r.status === 'completed' ? 'Not yet posted' : 'Will be posted on Complete'}
                  value={`${rupees(r.chargePreview.amount)} · ${r.chargePreview.label}`}
                />
                {(r.chargePreview.lines ?? []).length > 1 &&
                  (r.chargePreview.lines ?? []).map((l, i) => (
                    <DetailRow key={i} label={`· ${l.label}`} value={rupees(l.amount)} />
                  ))}
              </>
            ) : fresh ? (
              <EmptyLine>{r.chargePreviewMessage ?? 'No OT charge is configured — nothing will be billed.'}</EmptyLine>
            ) : (
              <EmptyLine>Loading charges…</EmptyLine>
            )}
          </section>
          {r.status === 'cancelled' && r.cancellationReason && (
            <section>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-red-600 mb-1">Cancellation</h4>
              <p className="text-sm">{r.cancellationReason}</p>
            </section>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelSurgeryDialog({ request, onClose }: { request: OTRequest; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const update = useUpdateOTRequest();

  const handleCancel = () => {
    if (!reason.trim()) {
      toast.error('A cancellation reason is required');
      return;
    }
    update.mutate(
      { id: request.id, status: 'cancelled', cancellationReason: reason.trim() },
      {
        onSuccess: () => { toast.success('Surgery cancelled'); onClose(); },
        onError: (e: unknown) => toast.error(getApiErrorMessage(e, 'Failed to cancel surgery')),
      },
    );
  };

  return (
    <Dialog open={true} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel Surgery</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Cancel <b>{request.surgeryName}</b> for {formatPatientName(request)}? This frees the slot and marks the request cancelled.
          </p>
          <div>
            <Label>Reason *</Label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="e.g. patient deferred, pre-op fitness not cleared..."
              className="mt-1 flex min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Keep</Button>
          <Button variant="destructive" onClick={handleCancel} disabled={update.isPending}>
            {update.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Cancel Surgery
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Complete a surgery (gaps 352/354). The end time defaults to the actual start
 * plus the planned duration and can be edited; completing before the
 * scheduled day needs an explicit tick; and the desk sees up front whether a
 * charge will be posted to the stay or nothing will be billed.
 */
function CompleteSurgeryDialog({ request, onClose }: { request: OTRequest; onClose: () => void }) {
  const update = useUpdateOTRequest();
  const { data: fresh } = useOTRequest(request.id);
  const r = fresh ?? request;

  const start = r.actualStartTime ? new Date(r.actualStartTime) : null;
  const plannedMinutes = useMemo(() => {
    if (r.durationMinutes && r.durationMinutes > 0) return r.durationMinutes;
    const toMin = (v?: string | null) => {
      const m = v?.match(/(\d{2}):(\d{2})/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const s = toMin(r.scheduledStartTime);
    const e = toMin(r.scheduledEndTime);
    return s != null && e != null && e > s ? e - s : 60;
  }, [r.durationMinutes, r.scheduledStartTime, r.scheduledEndTime]);
  const defaultEnd = start ? new Date(start.getTime() + plannedMinutes * 60_000) : null;

  const [endDate, setEndDate] = useState(defaultEnd ? toInputDateStr(defaultEnd) : getCurrentISTDate());
  const [endTime, setEndTime] = useState(defaultEnd ? formatTime24(defaultEnd) : '');
  const [confirmEarly, setConfirmEarly] = useState(false);

  const scheduledDay = r.scheduledDate ? toInputDateStr(r.scheduledDate) : null;
  const isEarly = !!scheduledDay && getCurrentISTDate() < scheduledDay;

  const submit = () => {
    if (!start) {
      toast.error('Start the surgery before completing it.');
      return;
    }
    if (!endDate || !endTime) {
      toast.error('Enter the end time');
      return;
    }
    const end = new Date(`${endDate}T${endTime}:00+05:30`);
    if (isNaN(end.getTime()) || end <= start) {
      toast.error('The end time must be after the start time');
      return;
    }
    if (isEarly && !confirmEarly) {
      toast.error('Confirm completing before the scheduled date');
      return;
    }
    update.mutate(
      { id: r.id, status: 'completed', actualEndTime: end.toISOString(), confirmEarly: isEarly ? true : undefined },
      {
        onSuccess: (res) => {
          const billing = res?.billing;
          toast.success(billing ? `Surgery completed. ${billing.message}` : 'Surgery completed');
          onClose();
        },
        onError: (e: unknown) => toast.error(getApiErrorMessage(e, 'Failed to complete surgery')),
      },
    );
  };

  return (
    <Dialog open={true} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Complete Surgery</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            <b>{r.surgeryName}</b> for {formatPatientName(r)}
            {theatreName(r) ? ` · ${theatreName(r)}` : ''}
          </p>
          <div className="rounded-md bg-muted/40 p-3">
            <span className="font-medium">Started:</span>{' '}
            {start ? `${formatDate(r.actualStartTime ?? undefined)} · ${formatTime(r.actualStartTime ?? undefined)}` : 'Not started'}
            <span className="text-muted-foreground"> · planned {plannedMinutes} min</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>End date</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>End time</Label>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Defaults to the start time plus the planned duration — change it if the surgery ran shorter or longer.
          </p>

          {isEarly && (
            <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-800">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={confirmEarly}
                onChange={(e) => setConfirmEarly(e.target.checked)}
              />
              <span>
                This surgery is scheduled for {formatDate(r.scheduledDate ?? undefined)}. Tick to confirm it is being
                completed before its scheduled date.
              </span>
            </label>
          )}

          {!fresh ? (
            <p className="text-xs text-muted-foreground">Checking the OT charge…</p>
          ) : (r.postedCharges ?? []).length > 0 ? (
            <p className="rounded-md border p-3 text-xs">
              {rupees(r.postedAmount ?? 0)} is already posted to the patient&apos;s bill.
            </p>
          ) : (
            <p className="rounded-md border p-3 text-xs">
              The front desk or hospital admin adds the cost to the patient&apos;s bill after this.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Back</Button>
          <Button onClick={submit} disabled={update.isPending || !start || (isEarly && !confirmEarly)}>
            {update.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Complete Surgery
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Create OT Dialog (React Hook Form + Zod)
// ============================================================

function CreateOTDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [patientQuery, setPatientQuery] = useState('');
  const [patientListOpen, setPatientListOpen] = useState(false);
  // Only admitted patients (IP / Emergency / Day Care — all admissions carry one
  // of these care types) can be booked into OT, so the surgery charge routes
  // straight onto their running in-patient bill (ledger). OP/walk-in excluded.
  const { data: admissionsData, isLoading: patientsLoading } = useAdmissions({
    status: 'admitted',
    search: patientQuery || undefined,
    limit: 50,
  });
  const admissions = admissionsData?.data ?? [];
  const { data: doctorsRaw } = useDoctorsList();
  const { data: theaters, isLoading: theatersLoading } = useOperatingTheaters();
  const noTheatres = !theatersLoading && (theaters ?? []).length === 0;
  const createMutation = useCreateOTRequest();
  const [conflicts, setConflicts] = useState<OtConflictInfo | null>(null);

  const doctors = useMemo(
    () =>
      (doctorsRaw || []).map((d) => ({
        id: d.id || d.userId,
        name: `Dr. ${d.user?.firstName || ''} ${d.user?.lastName || ''}`.trim(),
      })),
    [doctorsRaw]
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateOTFormValues>({
    resolver: zodResolver(createOTSchema),
    defaultValues: {
      patientId: '',
      otId: '',
      surgeryName: '',
      surgeryType: '',
      speciality: '',
      surgeonId: '',
      anaesthetistId: '',
      scheduledDate: '',
      scheduledStartTime: '',
      scheduledEndTime: '',
      estimatedDuration: '',
      priority: '',
      preOpDiagnosis: '',
      notes: '',
    },
  });

  const selectedPatientId = watch('patientId');

  const selectedAdmission = useMemo(() => {
    if (!selectedPatientId) return null;
    return admissions.find((a) => a.patientId === selectedPatientId) ?? null;
  }, [selectedPatientId, admissions]);

  const handleClose = useCallback(() => {
    onOpenChange(false);
    reset();
    setPatientQuery('');
    setConflicts(null);
  }, [onOpenChange, reset]);

  const submitBooking = (values: CreateOTFormValues, overrideConflicts = false, overrideReason?: string) => {
    createMutation.mutate(
      {
        patientId: values.patientId,
        otId: values.otId,
        overrideConflicts: overrideConflicts || undefined,
        overrideReason,
        surgeryName: values.surgeryName,
        surgeryType: values.surgeryType || undefined,
        speciality: values.speciality || undefined,
        surgeonId: values.surgeonId || undefined,
        anaesthetistId: values.anaesthetistId || undefined,
        scheduledDate: values.scheduledDate || undefined,
        scheduledStartTime: values.scheduledStartTime || undefined,
        scheduledEndTime: values.scheduledEndTime || undefined,
        estimatedDuration: values.estimatedDuration
          ? Number(values.estimatedDuration)
          : undefined,
        priority: values.priority,
        preOpDiagnosis: values.preOpDiagnosis || undefined,
        notes: values.notes || undefined,
      },
      {
        onSuccess: () => {
          toast.success('OT request created successfully');
          handleClose();
        },
        onError: (err: unknown) => {
          // Gap 351: show what makes this time busy.
          const found = otConflictsFromError(err);
          if (found) {
            setConflicts(found);
            return;
          }
          toast.error(getApiErrorMessage(err, 'Failed to create OT request'));
        },
      }
    );
  };

  const onSubmit = (values: CreateOTFormValues) => {
    setConflicts(null);
    submitBooking(values);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : handleClose())}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Book OT Appointment</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <OtPriorityChoice
              value={watch('priority')}
              onChange={(v) => {
                setValue('priority', v, { shouldValidate: true });
                // An emergency may take a busy slot, a planned surgery may not.
                setConflicts(null);
              }}
            />
            {errors.priority && <p className="text-xs text-red-500">{errors.priority.message}</p>}
          </div>

          {/* Patient — admitted (IP / Emergency / Day Care) only */}
          <div className="space-y-1.5">
            <Label>Patient *</Label>
            {selectedAdmission ? (
              <div className="flex items-center justify-between rounded-md border px-3 py-2 bg-muted/30">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium truncate">
                      {selectedAdmission.patient?.firstName} {selectedAdmission.patient?.lastName}
                    </span>
                    <AdmissionTypeBadge type={(selectedAdmission as { admissionType?: string }).admissionType} />
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {(selectedAdmission.patient as { mrn?: string } | undefined)?.mrn ?? selectedAdmission.patient?.uhid ?? ''}
                    {selectedAdmission.ward?.name ? ` · ${selectedAdmission.ward.name}` : ''}
                    {selectedAdmission.bed?.bedNumber ? ` / Bed ${selectedAdmission.bed.bedNumber}` : ''}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setValue('patientId', '');
                    setPatientQuery('');
                  }}
                >
                  Change
                </Button>
              </div>
            ) : (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search admitted patient by name or MRN..."
                  value={patientQuery}
                  onChange={(e) => setPatientQuery(e.target.value)}
                  onFocus={() => setPatientListOpen(true)}
                  // Delay so a click on a result registers before the list closes.
                  onBlur={() => setTimeout(() => setPatientListOpen(false), 150)}
                  className="pl-9"
                />
                {patientListOpen && (
                <div className="absolute z-20 mt-1 w-full rounded-md border bg-popover max-h-56 overflow-y-auto shadow-md">
                  {patientsLoading ? (
                    <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Searching...
                    </div>
                  ) : admissions.length > 0 ? (
                    admissions.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setValue('patientId', a.patientId, { shouldValidate: true });
                          setPatientListOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors border-b last:border-b-0"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium">
                            {a.patient?.firstName} {a.patient?.lastName}
                          </span>
                          <AdmissionTypeBadge type={(a as { admissionType?: string }).admissionType} />
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {(a.patient as { mrn?: string } | undefined)?.mrn ?? a.patient?.uhid ?? ''}
                          {a.ward?.name ? ` · ${a.ward.name}` : ''}
                          {a.bed?.bedNumber ? ` / Bed ${a.bed.bedNumber}` : ''}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-sm text-muted-foreground">
                      No admitted patients found. Only IP / Emergency / Day Care patients can be booked for OT.
                    </div>
                  )}
                </div>
                )}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">
              Only admitted patients (IP / Emergency / Day Care) can be scheduled — the OT charge is added to their in-patient bill (ledger).
            </p>
            {errors.patientId && (
              <p className="text-xs text-red-500">{errors.patientId.message}</p>
            )}
          </div>

          {/* Theater — required, from the theatre master (gap 350) */}
          <div className="space-y-1.5">
            <Label>Operating Theater *</Label>
            {noTheatres ? (
              <NoTheatreNotice />
            ) : (
              <Select
                value={watch('otId') || undefined}
                onValueChange={(v: string | null) => {
                  setValue('otId', v ?? '', { shouldValidate: true });
                  setConflicts(null);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={theatersLoading ? 'Loading theaters…' : 'Select theater'} />
                </SelectTrigger>
                <SelectContent>
                  {(theaters ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}{t.location ? ` · ${t.location}` : ''}
                      {t.status !== 'available' ? ` (${t.status.replace('_', ' ')})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {errors.otId && !noTheatres && <p className="text-xs text-red-500">{errors.otId.message}</p>}
          </div>

          {/* Surgery Name + Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Surgery Name *</Label>
              <Input {...register('surgeryName')} placeholder="e.g., Appendectomy" />
              {errors.surgeryName && (
                <p className="text-xs text-red-500">{errors.surgeryName.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Surgery Type</Label>
              <Select
                onValueChange={(v: string | null) => setValue('surgeryType', v ?? '')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {SURGERY_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Speciality */}
          <div className="space-y-1.5">
            <Label>Speciality</Label>
            <Select
              onValueChange={(v: string | null) => setValue('speciality', v ?? '')}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select speciality" />
              </SelectTrigger>
              <SelectContent>
                {SPECIALITIES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Surgeon + Anaesthetist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Surgeon</Label>
              <Select
                onValueChange={(v: string | null) => setValue('surgeonId', v ?? '')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select surgeon" />
                </SelectTrigger>
                <SelectContent>
                  {doctors.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                  {doctors.length === 0 && (
                    <div className="px-3 py-2 text-sm text-muted-foreground">No doctors found</div>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Anaesthetist</Label>
              <Select
                onValueChange={(v: string | null) => setValue('anaesthetistId', v ?? '')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select anaesthetist" />
                </SelectTrigger>
                <SelectContent>
                  {doctors.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                  {doctors.length === 0 && (
                    <div className="px-3 py-2 text-sm text-muted-foreground">No doctors found</div>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Date + Time */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Scheduled Date</Label>
              <Input type="date" {...register('scheduledDate')} />
            </div>
            <div className="space-y-1.5">
              <Label>Start Time</Label>
              <Input type="time" {...register('scheduledStartTime')} />
              {errors.scheduledStartTime && (
                <p className="text-xs text-red-500">{errors.scheduledStartTime.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>End Time</Label>
              <Input type="time" {...register('scheduledEndTime')} />
            </div>
          </div>
          <RoomDaySummary otId={watch('otId')} date={watch('scheduledDate')} />

          {/* Duration + Pre-Op Diagnosis */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Estimated Duration (min)</Label>
              <Input type="number" placeholder="e.g., 60" {...register('estimatedDuration')} />
            </div>
            <div className="space-y-1.5">
              <Label>Pre-Op Diagnosis</Label>
              <Input {...register('preOpDiagnosis')} placeholder="Diagnosis" />
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <textarea
              {...register('notes')}
              placeholder="Additional notes..."
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          {conflicts && (
            <ConflictPanel
              info={conflicts}
              pending={createMutation.isPending}
              onOverride={(reason) => void handleSubmit((v) => submitBooking(v, true, reason))()}
            />
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending || noTheatres}>
              {createMutation.isPending && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Book OT
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Schedule OT Dialog (React Hook Form + Zod)
// ============================================================

function ScheduleOTDialog({
  request,
  open,
  onOpenChange,
}: {
  request: OTRequest;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const scheduleMutation = useScheduleOT();
  const { data: theaters, isLoading: theatersLoading } = useOperatingTheaters();
  const noTheatres = !theatersLoading && (theaters ?? []).length === 0;
  const [conflicts, setConflicts] = useState<OtConflictInfo | null>(null);
  const { data: doctorsRaw } = useDoctorsList();
  const doctors = useMemo(
    () => (doctorsRaw || []).map((d) => ({
      id: d.id || d.userId,
      name: `Dr. ${d.user?.firstName || ''} ${d.user?.lastName || ''}`.trim(),
    })),
    [doctorsRaw],
  );

  const toDateInput = (v?: string | null) => {
    if (!v) return '';
    try {
      return toInputDateStr(v);
    } catch {
      return '';
    }
  };
  const toTimeInput = (v?: string | null) => (v ? (v.match(/\d{2}:\d{2}/)?.[0] ?? '') : '');

  const preferredDateInput = toDateInput(request.preferredDate);
  const preferredTimeInput = toTimeInput(request.preferredTime);
  const preferredLabel = preferredSlotText(request);
  // Anything already booked is being *moved*; anything the doctor asked for is
  // being *answered*. Either way this dialog is a reschedule, not a blank slate.
  const isMove = !!request.scheduledDate;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleSchema),
    defaultValues: {
      // Start from the doctor's preference when nothing is booked yet — the OT
      // desk should be nudged towards honouring it, not typing from scratch.
      scheduledDate: toDateInput(request.scheduledDate) || preferredDateInput,
      scheduledStartTime: request.scheduledStartTime ?? preferredTimeInput,
      scheduledEndTime: request.scheduledEndTime ?? '',
      otId: request.otId ?? '',
      surgeonId: request.surgeonId ?? '',
      anaesthetistId: request.anaesthetistId ?? '',
      rescheduleReason: '',
    },
  });

  const chosenDate = watch('scheduledDate');
  const chosenTime = watch('scheduledStartTime');

  // Mirrors the server rule: a reason is required unless the doctor gets
  // exactly the slot they asked for and nothing is being moved.
  const matchesPreference =
    !!preferredDateInput &&
    chosenDate === preferredDateInput &&
    (preferredTimeInput ? chosenTime === preferredTimeInput : !chosenTime);
  const movesExisting =
    isMove &&
    (chosenDate !== toDateInput(request.scheduledDate) ||
      chosenTime !== (request.scheduledStartTime ?? ''));
  const isReschedule = movesExisting || (!!request.preferredDate && !matchesPreference);
  // A doctor scheduling their own case has nobody to ask: the server confirms
  // it at once and the reason is optional.
  const currentUserId = useAuthStore((s) => s.user?.id);
  const isOwnCase =
    !!currentUserId &&
    (request.doctor?.user?.id === currentUserId || request.surgeon?.user?.id === currentUserId);
  const reasonRequired = isReschedule && !isOwnCase;

  const useDoctorsSlot = () => {
    setValue('scheduledDate', preferredDateInput, { shouldValidate: true });
    setValue('scheduledStartTime', preferredTimeInput, { shouldValidate: true });
  };

  const submitSchedule = (values: ScheduleFormValues, overrideConflicts = false, overrideReason?: string) => {
    const reason = values.rescheduleReason?.trim();
    if (reasonRequired && !reason) {
      toast.error('Tell the doctor why the surgery is not at the time they asked for');
      return;
    }
    scheduleMutation.mutate(
      {
        id: request.id,
        scheduledDate: values.scheduledDate,
        scheduledStartTime: values.scheduledStartTime,
        scheduledEndTime: values.scheduledEndTime || undefined,
        otId: values.otId,
        overrideConflicts: overrideConflicts || undefined,
        overrideReason,
        surgeonId: values.surgeonId || undefined,
        anaesthetistId: values.anaesthetistId || undefined,
        rescheduleReason: reason || undefined,
      },
      {
        onSuccess: () => {
          toast.success(
            reasonRequired
              ? 'Rescheduled — the doctor has been notified to confirm'
              : 'OT scheduled successfully',
          );
          onOpenChange(false);
        },
        onError: (err: unknown) => {
          // Gap 351: same clash rules when a booking is moved.
          const found = otConflictsFromError(err);
          if (found) {
            setConflicts(found);
            return;
          }
          toast.error(getApiErrorMessage(err, 'Failed to schedule OT'));
        },
      }
    );
  };

  const onSubmit = (values: ScheduleFormValues) => {
    setConflicts(null);
    submitSchedule(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isMove || preferredLabel ? 'Reschedule Surgery' : 'Schedule OT'}</DialogTitle>
        </DialogHeader>

        {/* Request summary */}
        <div className="rounded-md bg-muted/50 p-3 text-sm space-y-1">
          <p>
            <span className="font-medium">Patient:</span> {formatPatientName(request)}
          </p>
          <p>
            <span className="font-medium">Surgery:</span> {request.surgeryName}
          </p>
          {request.speciality && (
            <p>
              <span className="font-medium">Speciality:</span> {request.speciality}
            </p>
          )}
          <p>
            <span className="font-medium">Requested by:</span>{' '}
            {formatDoctorName(request.doctor)}
          </p>
        </div>

        {/* The doctor's preferred slot — the whole point of the request. */}
        {preferredLabel ? (
          <div className="flex items-start justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-3">
            <div className="min-w-0 text-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Doctor&apos;s preferred time
              </p>
              <p className="font-semibold">{preferredLabel}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={useDoctorsSlot}
              disabled={matchesPreference}
            >
              {matchesPreference ? 'Using it' : 'Use this slot'}
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            The doctor did not state a preferred time for this request.
          </p>
        )}

        {request.rescheduleCount ? (
          <p className="text-[11px] text-muted-foreground">
            Moved {request.rescheduleCount} time{request.rescheduleCount === 1 ? '' : 's'} already
            {request.rescheduleReason ? ` · last reason: ${request.rescheduleReason}` : ''}
          </p>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Gap 350: theatre from the master only — a typed name was never saved. */}
          <div className="space-y-1.5">
            <Label>Operating Theater *</Label>
            {noTheatres ? (
              <NoTheatreNotice />
            ) : (
              <Select
                value={watch('otId') || undefined}
                onValueChange={(v: string | null) => {
                  setValue('otId', v ?? '', { shouldValidate: true });
                  setConflicts(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={theatersLoading ? 'Loading theaters…' : 'Select OT room'} />
                </SelectTrigger>
                <SelectContent>
                  {(theaters ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}{t.location ? ` · ${t.location}` : ''}
                      {t.status !== 'available' ? ` (${t.status.replace('_', ' ')})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {errors.otId && !noTheatres && <p className="text-xs text-red-500">{errors.otId.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Surgeon</Label>
              <Select
                value={watch('surgeonId') || 'none'}
                onValueChange={(v) => setValue('surgeonId', v === 'none' ? '' : (v ?? ''))}
              >
                <SelectTrigger><SelectValue placeholder="Pick surgeon" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Unassigned —</SelectItem>
                  {doctors.map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Anaesthetist</Label>
              <Select
                value={watch('anaesthetistId') || 'none'}
                onValueChange={(v) => setValue('anaesthetistId', v === 'none' ? '' : (v ?? ''))}
              >
                <SelectTrigger><SelectValue placeholder="Pick anaesthetist" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Unassigned —</SelectItem>
                  {doctors.map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Date *</Label>
            <Input type="date" {...register('scheduledDate')} />
            {errors.scheduledDate && (
              <p className="text-xs text-red-500">{errors.scheduledDate.message}</p>
            )}
          </div>
          <RoomDaySummary otId={watch('otId')} date={watch('scheduledDate')} excludeId={request.id} />

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Start Time *</Label>
              <Input type="time" {...register('scheduledStartTime')} />
              {errors.scheduledStartTime && (
                <p className="text-xs text-red-500">{errors.scheduledStartTime.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>End Time</Label>
              <Input type="time" {...register('scheduledEndTime')} />
            </div>
          </div>

          {/* Reason — mandatory whenever the doctor does not get their slot.
              It is sent to them in the notification, and they have to accept
              the new time before the surgery can start. */}
          <div className="space-y-1.5">
            <Label>
              Reason for rescheduling {reasonRequired && <span className="text-red-500">*</span>}
            </Label>
            <textarea
              {...register('rescheduleReason')}
              rows={3}
              placeholder="e.g. OT-2 is occupied until 1 PM, anaesthetist unavailable at the requested hour…"
              className="flex min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {reasonRequired ? (
              <p className="text-[11px] text-amber-700">
                This slot is not what the doctor asked for. They will be notified with this reason
                and must confirm it before the surgery can start.
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                {isOwnCase
                  ? 'This is your own case — it is confirmed as soon as you save.'
                  : <>This is the doctor&apos;s preferred slot — no confirmation needed.</>}
              </p>
            )}
          </div>

          {conflicts && (
            <ConflictPanel
              info={conflicts}
              pending={scheduleMutation.isPending}
              onOverride={(reason) => void handleSubmit((v) => submitSchedule(v, true, reason))()}
            />
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={scheduleMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={scheduleMutation.isPending || noTheatres}>
              {scheduleMutation.isPending && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              {reasonRequired ? 'Reschedule & notify doctor' : 'Confirm schedule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
