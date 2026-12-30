'use client';

import { useState } from 'react';
import { Ban, ChevronLeft, ChevronRight, Clock3, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { formatDate, toInputDateStr } from '@/lib/date-utils';
import { useOperatingTheaters } from '@/hooks/use-ot';
import {
  useCreateOtBlock,
  useOtRoomCalendar,
  useRemoveOtBlock,
  useSetOtRoomHours,
  type OtRoomBlock,
  type OtRoomBooking,
  type OtRoomCalendarData,
  type RoomDayHours,
} from '@/hooks/use-ot-calendar';

// ── Dates — "YYYY-MM-DD" keys throughout, so no timezone can shift a day ─────

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Monday first, as on the doctor's calendar. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(key: string): number {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

/** The Monday of the week holding `key`. */
export function weekStart(key: string): string {
  return addDays(key, -((weekdayOf(key) + 6) % 7));
}

function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

const onDay = (b: OtRoomBlock, day: string) => b.startDate <= day && b.endDate >= day;

// ── Busy times for one day, shown inside the booking dialogs ─────────────────

/** "Busy 10:00–11:00 …" for the chosen room and day, before the user submits. */
export function RoomDaySummary({
  otId,
  date,
  excludeId,
}: {
  otId?: string;
  date?: string;
  /** The booking being moved — its own slot is not "busy". */
  excludeId?: string;
}) {
  const { data } = useOtRoomCalendar(otId, date ?? '', date ?? '');
  if (!otId || !date || !data) return null;

  const hours = data.weeklyHours?.find((h) => h.day === weekdayOf(date));
  const busy = [
    ...data.blocks.map((b) => ({
      id: b.id,
      start: b.startTime ?? '00:00',
      text: b.startTime ? `${b.startTime}–${b.endTime} blocked: ${b.reason}` : `All day blocked: ${b.reason}`,
    })),
    ...data.bookings
      .filter((b) => b.id !== excludeId && b.status !== 'completed')
      .map((b) => ({
        id: b.id,
        start: b.startTime ?? '00:00',
        text: `${b.startTime ? `${b.startTime}–${b.endTime}` : 'All day'} ${b.procedureName}`,
      })),
  ].sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className="rounded-md border bg-muted/40 p-2.5 text-xs" data-testid="room-day-summary">
      <p className="font-medium">
        {data.room.name} on {formatDate(date)}
        {hours && (hours.open ? ` · open ${hours.start}–${hours.end}` : ' · closed')}
      </p>
      {busy.length > 0 ? (
        <ul className="mt-1 space-y-0.5 text-red-700">
          {busy.map((b) => (
            <li key={b.id}>Busy {b.text}</li>
          ))}
        </ul>
      ) : (
        hours?.open !== false && <p className="mt-1 text-emerald-700">No surgeries booked</p>
      )}
    </div>
  );
}

// ── Calendar ─────────────────────────────────────────────────────────────────

const HOUR_PX = 48;

const BOOKING_STYLE: Record<OtRoomBooking['status'], string> = {
  scheduled: 'border-blue-300 bg-blue-100 text-blue-900',
  in_progress: 'border-purple-300 bg-purple-100 text-purple-900',
  completed: 'border-teal-300 bg-teal-50 text-teal-900',
};

/** First and last hour to draw: normally 8–20, stretched to fit hours and cases. */
export function visibleHours(data: OtRoomCalendarData): { from: number; to: number } {
  const starts = [8 * 60];
  const ends = [20 * 60];
  for (const h of data.weeklyHours ?? []) {
    if (h.open) {
      starts.push(toMin(h.start));
      ends.push(toMin(h.end));
    }
  }
  for (const item of [...data.bookings, ...data.blocks]) {
    if (item.startTime && item.endTime) {
      starts.push(toMin(item.startTime));
      ends.push(toMin(item.endTime));
    }
  }
  return { from: Math.floor(Math.min(...starts) / 60), to: Math.ceil(Math.max(...ends) / 60) };
}

export function OtRoomCalendar({ canManage }: { canManage: boolean }) {
  const { data: rooms } = useOperatingTheaters();
  const [pickedRoom, setPickedRoom] = useState<string | null>(null);
  const today = toInputDateStr();
  const [monday, setMonday] = useState(() => weekStart(today));
  const [dialog, setDialog] = useState<'hours' | 'block' | null>(null);

  const roomId = pickedRoom ?? rooms?.[0]?.id ?? null;
  const { data, isError, refetch } = useOtRoomCalendar(roomId, monday, addDays(monday, 6));
  const remove = useRemoveOtBlock();

  // With no rooms, the board above already says what to do.
  if (!rooms || rooms.length === 0) return null;

  const unblock = (b: OtRoomBlock) => {
    if (!roomId || !window.confirm(`Remove this block (${b.reason})? The room can be booked again.`)) return;
    remove.mutate(
      { otId: roomId, blockId: b.id },
      {
        onSuccess: () => toast.success('Time unblocked'),
        onError: (e: unknown) => toast.error(getApiErrorMessage(e, 'Failed to unblock')),
      },
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="OT room"
          value={roomId ?? ''}
          onChange={(e) => setPickedRoom(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <Button variant="outline" size="icon" aria-label="Previous week" onClick={() => setMonday(addDays(monday, -7))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" onClick={() => setMonday(weekStart(today))}>
          This week
        </Button>
        <Button variant="outline" size="icon" aria-label="Next week" onClick={() => setMonday(addDays(monday, 7))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium">
          {formatDate(monday)} – {formatDate(addDays(monday, 6))}
        </span>
        {canManage && data && (
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setDialog('hours')}>
              <Clock3 className="mr-1.5 h-4 w-4" />
              Working hours
            </Button>
            <Button variant="outline" size="sm" onClick={() => setDialog('block')}>
              <Ban className="mr-1.5 h-4 w-4" />
              Block time
            </Button>
          </div>
        )}
      </div>

      {isError ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Could not load the OT calendar.{' '}
          <button type="button" className="font-medium underline" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          {data.room.status === 'maintenance' && (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {data.room.name} is under maintenance and cannot be booked.
            </p>
          )}
          {!data.weeklyHours && (
            <p className="text-xs text-muted-foreground">
              No working hours are set for {data.room.name}, so it can be booked at any time.
              {canManage ? ' Use Working hours to set them.' : ''}
            </p>
          )}
          <WeekGrid data={data} monday={monday} today={today} onUnblock={canManage ? unblock : undefined} />
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <Legend className="bg-blue-100 border-blue-300" label="Booked" />
            <Legend className="bg-purple-100 border-purple-300" label="In progress" />
            <Legend className="bg-teal-50 border-teal-300" label="Completed" />
            <Legend className="bg-amber-100 border-amber-300" label="Blocked" />
            <Legend className="bg-muted border-border" label="Closed" />
          </div>
        </>
      )}

      {dialog === 'hours' && roomId && data && (
        <HoursDialog otId={roomId} roomName={data.room.name} current={data.weeklyHours} onClose={() => setDialog(null)} />
      )}
      {dialog === 'block' && roomId && data && (
        <BlockDialog otId={roomId} roomName={data.room.name} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('h-3 w-3 rounded-sm border', className)} />
      {label}
    </span>
  );
}

function WeekGrid({
  data,
  monday,
  today,
  onUnblock,
}: {
  data: OtRoomCalendarData;
  monday: string;
  today: string;
  onUnblock?: (b: OtRoomBlock) => void;
}) {
  const { from, to } = visibleHours(data);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const height = hours.length * HOUR_PX;
  const y = (hhmm: string) => ((toMin(hhmm) - from * 60) / 60) * HOUR_PX;
  const box = (start: string | null, end: string | null) =>
    start && end ? { top: y(start), height: Math.max(y(end) - y(start), 20) } : { top: 0, height };

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <div className="grid min-w-[900px] grid-cols-[56px_repeat(7,minmax(0,1fr))]">
        <div className="border-b" />
        {WEEK_ORDER.map((wd, i) => {
          const day = addDays(monday, i);
          return (
            <div
              key={day}
              className={cn('border-b border-l px-2 py-2 text-center text-xs', day === today && 'bg-primary/10 font-semibold')}
            >
              <div>{DAY_NAMES[wd].slice(0, 3)}</div>
              <div className="text-muted-foreground">{formatDate(day).slice(0, 5)}</div>
            </div>
          );
        })}

        <div className="relative" style={{ height }}>
          {hours.map((h, i) => (
            <span key={h} className="absolute right-2 text-[10px] text-muted-foreground" style={{ top: i * HOUR_PX + 2 }}>
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>

        {WEEK_ORDER.map((wd, i) => {
          const day = addDays(monday, i);
          const open = data.weeklyHours?.find((h) => h.day === wd);
          return (
            <div key={day} className="relative border-l" style={{ height }} data-testid={`ot-day-${day}`}>
              {hours.map((h, row) => (
                <div key={h} className="absolute inset-x-0 border-t border-border/50" style={{ top: row * HOUR_PX }} />
              ))}

              {/* Closed time is shaded, so free time is what is left white. */}
              {open && !open.open && (
                <div className="absolute inset-0 flex items-center justify-center bg-muted text-xs text-muted-foreground">
                  Closed
                </div>
              )}
              {open?.open && (
                <>
                  <div className="absolute inset-x-0 top-0 bg-muted" style={{ height: Math.max(y(open.start), 0) }} />
                  {open.end !== '23:59' && <div className="absolute inset-x-0 bottom-0 bg-muted" style={{ top: y(open.end) }} />}
                </>
              )}

              {data.blocks.filter((b) => onDay(b, day)).map((b) => (
                <div
                  key={b.id}
                  className="absolute inset-x-1 overflow-hidden rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-900"
                  style={box(b.startTime, b.endTime)}
                  title={`Blocked: ${b.reason}`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-medium">{b.startTime ? `${b.startTime}–${b.endTime}` : 'All day'}</span>
                    {onUnblock && (
                      <button type="button" aria-label={`Remove block: ${b.reason}`} onClick={() => onUnblock(b)}>
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="truncate">{b.reason}</div>
                </div>
              ))}

              {data.bookings.filter((b) => b.date === day).map((b) => (
                <div
                  key={b.id}
                  className={cn(
                    'absolute inset-x-1 overflow-hidden rounded border px-1.5 py-0.5 text-[11px]',
                    BOOKING_STYLE[b.status],
                    b.urgency === 'emergency' && 'border-l-4 border-l-red-600',
                  )}
                  style={box(b.startTime, b.endTime)}
                  title={[
                    b.startTime ? `${b.startTime}–${b.endTime}` : 'No start time',
                    b.procedureName,
                    b.patientName,
                    b.surgeonName,
                    b.urgency === 'emergency' ? 'Emergency' : null,
                  ].filter(Boolean).join(' · ')}
                >
                  <div className="font-medium">{b.startTime ? `${b.startTime}–${b.endTime}` : 'No start time'}</div>
                  <div className="truncate">{b.procedureName}</div>
                  <div className="truncate">{[b.patientName, b.surgeonName].filter(Boolean).join(' · ')}</div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Admin dialogs ────────────────────────────────────────────────────────────

const DEFAULT_HOURS: RoomDayHours[] = DAY_NAMES.map((_, day) => ({ day, open: day !== 0, start: '08:00', end: '20:00' }));

function HoursDialog({
  otId,
  roomName,
  current,
  onClose,
}: {
  otId: string;
  roomName: string;
  current: RoomDayHours[] | null;
  onClose: () => void;
}) {
  const [hours, setHours] = useState<RoomDayHours[]>(current ?? DEFAULT_HOURS);
  const save = useSetOtRoomHours();

  const change = (day: number, patch: Partial<RoomDayHours>) =>
    setHours((list) => list.map((h) => (h.day === day ? { ...h, ...patch } : h)));

  const submit = (weeklyHours: RoomDayHours[] | null) => {
    const wrong = weeklyHours?.find((h) => h.open && (!h.start || !h.end || h.end <= h.start));
    if (wrong) {
      toast.error(`${DAY_NAMES[wrong.day]}: closing time must be after opening time`);
      return;
    }
    save.mutate(
      { otId, weeklyHours },
      {
        onSuccess: () => {
          toast.success('Working hours saved');
          onClose();
        },
        onError: (e: unknown) => toast.error(getApiErrorMessage(e, 'Failed to save working hours')),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Working hours · {roomName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          {WEEK_ORDER.map((day) => {
            const h = hours.find((x) => x.day === day)!;
            return (
              <div key={day} className="grid grid-cols-[120px_1fr_1fr] items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={h.open} onChange={(e) => change(day, { open: e.target.checked })} />
                  {DAY_NAMES[day]}
                </label>
                {h.open ? (
                  <>
                    <Input type="time" aria-label={`${DAY_NAMES[day]} opens`} value={h.start} onChange={(e) => change(day, { start: e.target.value })} />
                    <Input type="time" aria-label={`${DAY_NAMES[day]} closes`} value={h.end} onChange={(e) => change(day, { end: e.target.value })} />
                  </>
                ) : (
                  <span className="col-span-2 text-sm text-muted-foreground">Closed</span>
                )}
              </div>
            );
          })}
          <p className="text-xs text-muted-foreground">
            For a room open 24 hours, use 00:00 to 23:59. Surgeries already booked are not changed.
          </p>
        </div>
        <DialogFooter>
          {current && (
            <Button variant="ghost" onClick={() => submit(null)} disabled={save.isPending}>
              Clear hours
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => submit(hours)} disabled={save.isPending}>
            {save.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BlockDialog({ otId, roomName, onClose }: { otId: string; roomName: string; onClose: () => void }) {
  const today = toInputDateStr();
  const [form, setForm] = useState({ startDate: today, endDate: today, allDay: false, startTime: '', endTime: '', reason: '' });
  const [error, setError] = useState<string | null>(null);
  const create = useCreateOtBlock();
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setError(null);
  };

  const submit = () => {
    if (!form.startDate || !form.endDate || form.endDate < form.startDate) {
      setError('The end date must be on or after the start date');
      return;
    }
    if (!form.allDay && (!form.startTime || !form.endTime || form.endTime <= form.startTime)) {
      setError('Give a start time and a later end time, or tick Whole day');
      return;
    }
    if (form.reason.trim().length < 3) {
      setError('Give a reason, such as cleaning or repair');
      return;
    }
    create.mutate(
      {
        otId,
        startDate: form.startDate,
        endDate: form.endDate,
        startTime: form.allDay ? undefined : form.startTime,
        endTime: form.allDay ? undefined : form.endTime,
        reason: form.reason.trim(),
      },
      {
        onSuccess: () => {
          toast.success('Time blocked');
          onClose();
        },
        onError: (e: unknown) => setError(getApiErrorMessage(e, 'Failed to block the time')),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Block time · {roomName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="block-from">From date</Label>
              <Input
                id="block-from"
                type="date"
                value={form.startDate}
                onChange={(e) =>
                  set({ startDate: e.target.value, endDate: form.endDate < e.target.value ? e.target.value : form.endDate })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="block-to">To date</Label>
              <Input id="block-to" type="date" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.allDay} onChange={(e) => set({ allDay: e.target.checked })} />
            Whole day
          </label>
          {!form.allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="block-start">Start time</Label>
                <Input id="block-start" type="time" value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="block-end">End time</Label>
                <Input id="block-end" type="time" value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} />
              </div>
            </div>
          )}
          {form.startDate !== form.endDate && !form.allDay && (
            <p className="text-xs text-muted-foreground">These hours are blocked on every day in the range.</p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="block-reason">Reason *</Label>
            <Input
              id="block-reason"
              value={form.reason}
              maxLength={255}
              placeholder="e.g. cleaning, repair, public holiday"
              onChange={(e) => set({ reason: e.target.value })}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={create.isPending}>
            {create.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Block time
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
