'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2, Siren } from 'lucide-react';
import { AdmissionTypeBadge } from '@/components/shared/admission-type-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAdmissions, type Admission } from '@/hooks/use-clinical';
import { useDoctorsList } from '@/hooks/use-hospital';
import { useBookEmergencyOt, useEmergencyRooms, type EmergencyRoom, type OTRequest } from '@/hooks/use-ot';
import { fullName } from '@/lib/person-name';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

const ROOM_LABEL: Record<EmergencyRoom['state'], { text: string; className: string }> = {
  free: { text: 'Free now', className: 'border-emerald-300 bg-emerald-100 text-emerald-800' },
  reason: { text: 'Busy, needs a reason', className: 'border-amber-300 bg-amber-100 text-amber-800' },
  unavailable: { text: 'Cannot be used', className: 'border-red-300 bg-red-100 text-red-800' },
};

export function EmergencyOtButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="destructive" className="gap-1.5" onClick={() => setOpen(true)}>
        <Siren className="h-4 w-4" />
        Emergency OT
      </Button>
      {open && <EmergencyOtDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Books an admitted patient into an OT room right now, with the doctor as surgeon. */
export function EmergencyOtDialog({ onClose }: { onClose: () => void }) {
  const myUserId = useAuthStore((s) => s.user?.id);
  const [patient, setPatient] = useState<Admission | null>(null);
  const [surgeryName, setSurgeryName] = useState('');
  const [anaesthetistId, setAnaesthetistId] = useState('');
  const [minutes, setMinutes] = useState('');
  const [pickedRoom, setPickedRoom] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<OTRequest | null>(null);

  const { data: doctors } = useDoctorsList();
  const durationMinutes = Number(minutes) >= 1 && Number(minutes) <= 1440 ? Math.floor(Number(minutes)) : undefined;
  const { data, isError, error: loadError, refetch } = useEmergencyRooms({
    patientId: patient?.patientId,
    anaesthetistId: anaesthetistId || undefined,
    durationMinutes,
  });
  const book = useBookEmergencyOt();

  const rooms = data?.rooms ?? [];
  // The first free room is chosen until the doctor picks another.
  const room =
    rooms.find((r) => r.id === pickedRoom && r.state !== 'unavailable') ?? rooms.find((r) => r.state === 'free');
  const people = data?.people ?? [];
  const blocked = people.some((p) => p.blocked);
  const needsReason = !blocked && (room?.state === 'reason' || people.length > 0);

  const submit = () => {
    if (!patient) return setError('Choose the patient');
    if (!surgeryName.trim()) return setError('Write the surgery name');
    if (!anaesthetistId) return setError('Choose the anaesthetist');
    if (!room) return setError('Choose an OT room');
    if (needsReason && reason.trim().length < 3) return setError('Write why this booking cannot wait');
    setError(null);
    book.mutate(
      {
        patientId: patient.patientId,
        surgeryName: surgeryName.trim(),
        anaesthetistId,
        otId: room.id,
        durationMinutes,
        reason: needsReason ? reason.trim() : undefined,
      },
      {
        onSuccess: (r) => setBooked(r ?? null),
        onError: (e: unknown) => {
          setError(getApiErrorMessage(e, 'Could not book the emergency surgery'));
          // Somebody may have taken the room meanwhile.
          void refetch();
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{booked ? 'Emergency surgery booked' : 'Emergency OT'}</DialogTitle>
        </DialogHeader>

        {booked ? (
          <BookedSummary booked={booked} />
        ) : (
          <div className="space-y-4">
            <PatientPicker value={patient} onChange={setPatient} />

            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <div className="space-y-1.5">
                <Label htmlFor="em-surgery">Surgery *</Label>
                <Input
                  id="em-surgery"
                  maxLength={255}
                  value={surgeryName}
                  onChange={(e) => setSurgeryName(e.target.value)}
                  placeholder="e.g. Appendectomy"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="em-minutes">Minutes</Label>
                <Input
                  id="em-minutes"
                  type="number"
                  min={1}
                  max={1440}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  placeholder={String(data?.durationMinutes ?? 60)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="em-anaesthetist">Anaesthetist *</Label>
              <select
                id="em-anaesthetist"
                value={anaesthetistId}
                onChange={(e) => setAnaesthetistId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Choose</option>
                {(doctors ?? [])
                  // You are the surgeon, so you cannot be the anaesthetist.
                  .filter((d) => (d.user?.id ?? d.userId) !== myUserId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      Dr. {fullName(d.user)}
                      {d.specialization ? ` (${d.specialization})` : ''}
                    </option>
                  ))}
              </select>
            </div>

            <fieldset className="space-y-2">
              <legend className="mb-1.5 text-sm font-medium">OT room *</legend>
              {isError ? (
                <p role="alert" className="text-sm text-red-700">
                  {getApiErrorMessage(loadError, 'Could not check the OT rooms')}
                </p>
              ) : !data ? (
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
              ) : rooms.length === 0 ? (
                <p className="text-sm text-amber-800">No OT room exists yet. Ask the hospital admin to add one.</p>
              ) : (
                rooms.map((r) => (
                  <label
                    key={r.id}
                    className={cn(
                      'flex items-start gap-3 rounded-lg border p-3 text-sm',
                      room?.id === r.id && 'border-primary bg-primary/5',
                      r.state === 'unavailable' ? 'opacity-70' : 'cursor-pointer',
                    )}
                  >
                    <input
                      type="radio"
                      name="em-room"
                      className="mt-1"
                      checked={room?.id === r.id}
                      disabled={r.state === 'unavailable'}
                      onChange={() => setPickedRoom(r.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{r.name}</span>
                        <Badge variant="outline" className={ROOM_LABEL[r.state].className}>
                          {ROOM_LABEL[r.state].text}
                        </Badge>
                      </span>
                      {r.problems.map((p) => (
                        <span key={p} className="mt-1 block text-xs text-muted-foreground">
                          {p}
                        </span>
                      ))}
                    </span>
                  </label>
                ))
              )}
              {rooms.length > 0 && !rooms.some((r) => r.state === 'free') && (
                <p className="text-sm font-medium text-amber-800">
                  {rooms.some((r) => r.state === 'reason')
                    ? 'No room is free now. You can take a busy one with a reason.'
                    : 'No room can be used now. Wait for an operation to finish.'}
                </p>
              )}
            </fieldset>

            {people.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                {people.map((p) => (
                  <li key={p.message}>{p.message}</li>
                ))}
              </ul>
            )}

            {needsReason && (
              <div className="space-y-1.5">
                <Label htmlFor="em-reason">Why can this not wait? *</Label>
                <Textarea
                  id="em-reason"
                  rows={2}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  If this takes another surgery&apos;s time, its surgeon is told the reason and asked to pick a new time.
                </p>
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {!booked && (
            <Button variant="destructive" onClick={submit} disabled={!data || blocked || book.isPending}>
              {book.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Book now
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BookedSummary({ booked }: { booked: OTRequest }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-emerald-900">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <b>{booked.procedureName}</b> for {fullName(booked.patient)} in <b>{booked.ot?.name}</b> at{' '}
          {booked.scheduledStartTime}.
        </span>
      </p>
      <p className="font-medium">What happens next</p>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>The anaesthetist has an urgent alert to fill the short check.</li>
        <li>
          Press <b>Start</b> on OT Scheduling when the check is done. Family consent is not needed: you write the reason
          and the names of two doctors.
        </li>
      </ol>
    </div>
  );
}

/** Admitted patients only, emergency admissions first. */
function PatientPicker({ value, onChange }: { value: Admission | null; onChange: (a: Admission | null) => void }) {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useAdmissions({ status: 'admitted', search: search.trim() || undefined, limit: 50 });
  const isEmergency = (a: Admission) => Number(a.admissionType === 'emergency');
  const list = [...(data?.data ?? [])].sort((a, b) => isEmergency(b) - isEmergency(a));

  if (value) {
    return (
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Patient *</p>
        <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2">
          <PatientLine admission={value} />
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
            Change
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor="em-patient">Patient *</Label>
      <Input
        id="em-patient"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search admitted patients by name or MRN"
      />
      <div className="max-h-44 overflow-y-auto rounded-md border">
        {isLoading ? (
          <Loader2 className="mx-auto my-3 h-4 w-4 animate-spin text-primary" />
        ) : list.length === 0 ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">No admitted patient found. Admit the patient first.</p>
        ) : (
          list.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onChange(a)}
              className="w-full border-b px-3 py-2 text-left last:border-b-0 hover:bg-muted"
            >
              <PatientLine admission={a} />
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function PatientLine({ admission: a }: { admission: Admission }) {
  return (
    <span className="block text-sm">
      <span className="flex items-center gap-1.5">
        <span className="font-medium">{fullName(a.patient)}</span>
        <AdmissionTypeBadge type={a.admissionType} />
      </span>
      <span className="text-xs text-muted-foreground">
        {[(a.patient as { mrn?: string } | undefined)?.mrn, a.ward?.name, a.bed?.bedNumber && `Bed ${a.bed.bedNumber}`]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </span>
  );
}
