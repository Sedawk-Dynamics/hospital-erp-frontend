'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  BellRing,
  CheckCircle2,
  Clock,
  DoorOpen,
  History,
  Loader2,
  PhoneCall,
  RefreshCw,
  SkipForward,
  Stethoscope,
  Undo2,
  UserX,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { formatTime } from '@/lib/date-utils';
import {
  useCallNext,
  useNoShowToken,
  useQueueBoard,
  useQueueSettings,
  useRecallToken,
  useSkipToken,
  useTokenHistory,
  type QueueTokenView,
} from '@/hooks/use-opd-queue';
import { useUpdateAppointmentStatus } from '@/hooks/use-doctor';
import { CHECK_IN_STEPS } from '@/hooks/use-front-desk';
import { TOKEN_STATUS_LABEL, tokenStatusClass } from './token-status-badge';

// Item 024: the OPD token line for one doctor, today. The front desk picks the
// doctor; a doctor sees their own line. No TV or lobby display (owner decision,
// 12 Nov 2026); the patient-app alerts are a later step.

const ACTION_WORDS: Record<string, string> = {
  issued: 'Token issued',
  called: 'Called to the room',
  skipped: 'Skipped',
  recalled: 'Recalled to the front',
  requeued: 'Back in line (rebooked)',
  no_show: 'Marked no-show',
  started: 'Consultation started',
  completed: 'Consultation done',
  cancelled: 'Cancelled',
};

/** "3" reads "Room 3"; a room already typed as "Room 002" is left as it is. */
export function roomLabel(room: string): string {
  return /^room\b/i.test(room.trim()) ? room.trim() : `Room ${room.trim()}`;
}

function patientName(t: QueueTokenView): string {
  return t.patient ? [t.patient.firstName, t.patient.lastName].filter(Boolean).join(' ') : 'Patient';
}

interface OpdQueuePanelProps {
  /** A doctor's own line. Leave out to let the desk choose the doctor. */
  doctorId?: string;
  /** The doctor's screen also starts and finishes the consultation. */
  mode?: 'desk' | 'doctor';
}

export function OpdQueuePanel({ doctorId: fixedDoctorId, mode = 'desk' }: OpdQueuePanelProps) {
  const settings = useQueueSettings(!fixedDoctorId);
  const doctors = useMemo(() => settings.data?.doctors ?? [], [settings.data]);
  const [pickedDoctor, setPickedDoctor] = useState<string>('');
  // The desk starts on the first doctor in the list.
  const doctorId = fixedDoctorId ?? (pickedDoctor || doctors[0]?.doctorId || '');

  const board = useQueueBoard(doctorId || null);
  const callNext = useCallNext();
  const skip = useSkipToken();
  const recall = useRecallToken();
  const noShow = useNoShowToken();
  const status = useUpdateAppointmentStatus();
  const [historyFor, setHistoryFor] = useState<QueueTokenView | null>(null);
  const [busyToken, setBusyToken] = useState<string | null>(null);

  const run = async (tokenId: string, action: () => Promise<unknown>, done: string) => {
    setBusyToken(tokenId);
    try {
      await action();
      toast.success(done);
      void board.refetch();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'That did not work. Refresh and try again.'));
    } finally {
      setBusyToken(null);
    }
  };

  // A walk-in paid at the counter is often still "confirmed", never checked
  // in; the appointment must be checked in before the consultation can start.
  const startConsultation = async (t: QueueTokenView) => {
    const steps = [...(CHECK_IN_STEPS[t.appointmentStatus ?? ''] ?? []), 'in_consultation'];
    for (const next of steps) await status.mutateAsync({ id: t.appointmentId!, status: next });
  };

  const onCallNext = async () => {
    if (!doctorId) return;
    try {
      const res = (await callNext.mutateAsync({ doctorId })) as { data?: QueueTokenView };
      const t = res?.data;
      toast.success(t ? `Token ${t.tokenNumber} called: ${patientName(t)}` : 'Next token called');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not call the next token'));
    }
  };

  const data = board.data;
  const serving = data ? [data.nowServing, ...data.alsoServing].filter((t): t is QueueTokenView => !!t) : [];
  const calledNotIn = serving.find((t) => t.status === 'called');

  return (
    <div className="space-y-4">
      {/* Header: doctor, room, counts */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          {!fixedDoctorId ? (
            <label className="block text-xs font-medium text-muted-foreground">
              Doctor
              <select
                aria-label="Doctor"
                className="mt-1 block w-64 rounded-md border bg-background px-3 py-2 text-sm text-foreground"
                value={doctorId}
                onChange={(e) => setPickedDoctor(e.target.value)}
                disabled={settings.isLoading || doctors.length === 0}
              >
                {doctors.length === 0 && <option value="">No doctors</option>}
                {doctors.map((d) => (
                  <option key={d.doctorId} value={d.doctorId}>
                    {d.name}
                    {d.opdRoom ? ` · ${roomLabel(d.opdRoom)}` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="text-sm font-semibold">{data?.doctor.name ?? 'Your queue'}</p>
          )}
          {data && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <DoorOpen className="h-3.5 w-3.5" />
              {data.doctor.opdRoom ? roomLabel(data.doctor.opdRoom) : 'No room set (Hospital Admin sets it in Token settings)'}
              <span aria-hidden>·</span>
              Today
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {data && (
            <div className="hidden gap-1.5 text-xs sm:flex" aria-label="Queue counts">
              <Badge variant="outline">Issued {data.counts.issued}</Badge>
              <Badge variant="outline">Waiting {data.counts.waiting}</Badge>
              <Badge variant="outline">Skipped {data.counts.skipped}</Badge>
              <Badge variant="outline">Done {data.counts.done}</Badge>
              <Badge variant="outline">No-show {data.counts.noShow}</Badge>
            </div>
          )}
          <Button variant="ghost" size="icon" aria-label="Refresh queue" onClick={() => board.refetch()} disabled={!doctorId}>
            <RefreshCw className={cn('h-4 w-4', board.isFetching && 'animate-spin')} />
          </Button>
          <Button
            onClick={onCallNext}
            disabled={!doctorId || callNext.isPending || !data || data.waiting.length === 0 || !!calledNotIn}
            title={
              calledNotIn
                ? `Token ${calledNotIn.tokenNumber} is called and not in yet`
                : data && data.waiting.length === 0
                  ? 'Nobody is waiting'
                  : undefined
            }
          >
            {callNext.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
            Call next
          </Button>
        </div>
      </div>

      {board.isLoading || (settings.isLoading && !fixedDoctorId) ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : board.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          {getApiErrorMessage(board.error, 'Could not load the queue')}
        </div>
      ) : !doctorId ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          No doctors found in this hospital.
        </div>
      ) : data ? (
        <>
          {/* Now serving */}
          <section aria-label="Now serving" className="rounded-xl border bg-card p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Stethoscope className="h-4 w-4 text-primary" /> Now serving
            </h3>
            {serving.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nobody yet. {data.waiting.length ? 'Press Call next to call the first token.' : 'Tokens appear here when patients check in.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {serving.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/5 p-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-2xl font-bold text-primary" data-testid="serving-token">
                        {t.tokenNumber}
                      </span>
                      <div>
                        <p className="text-sm font-medium">{patientName(t)}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.patient?.mrn}
                          {t.calledAt && ` · called ${formatTime(t.calledAt)}`}
                          {t.consultationStartTime && ` · started ${formatTime(t.consultationStartTime)}`}
                        </p>
                      </div>
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', tokenStatusClass(t.status))}>
                        {TOKEN_STATUS_LABEL[t.status]}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mode === 'doctor' && t.appointmentId && t.status === 'called' && (
                        <Button
                          size="sm"
                          disabled={busyToken === t.id}
                          onClick={() => run(t.id, () => startConsultation(t), `Consultation started for ${t.tokenNumber}`)}
                        >
                          <PhoneCall className="h-4 w-4" /> Start consultation
                        </Button>
                      )}
                      {mode === 'doctor' && t.appointmentId && t.status === 'in_consultation' && (
                        <Button
                          size="sm"
                          disabled={busyToken === t.id}
                          onClick={() =>
                            run(t.id, () => status.mutateAsync({ id: t.appointmentId!, status: 'completed' }), `Token ${t.tokenNumber} done`)
                          }
                        >
                          <CheckCircle2 className="h-4 w-4" /> Mark done
                        </Button>
                      )}
                      {t.status === 'called' && (
                        <>
                          <Button size="sm" variant="outline" disabled={busyToken === t.id} onClick={() => run(t.id, () => skip.mutateAsync(t.id), `Token ${t.tokenNumber} skipped`)}>
                            <SkipForward className="h-4 w-4" /> Skip
                          </Button>
                          <Button size="sm" variant="outline" disabled={busyToken === t.id} onClick={() => run(t.id, () => noShow.mutateAsync(t.id), `Token ${t.tokenNumber} marked no-show`)}>
                            <UserX className="h-4 w-4" /> No-show
                          </Button>
                        </>
                      )}
                      <Button size="sm" variant="ghost" aria-label={`History of token ${t.tokenNumber}`} onClick={() => setHistoryFor(t)}>
                        <History className="h-4 w-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Waiting */}
            <section aria-label="Waiting" className="rounded-xl border bg-card p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Users className="h-4 w-4" /> Waiting ({data.waiting.length})
              </h3>
              {data.waiting.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nobody is waiting.</p>
              ) : (
                <ol className="divide-y">
                  {data.waiting.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="flex items-center gap-3">
                        <span className="w-16 font-mono text-base font-semibold">{t.tokenNumber}</span>
                        <div>
                          <p className="text-sm">{patientName(t)}</p>
                          <p className="text-xs text-muted-foreground">
                            {t.peopleAhead === 0 ? 'Next' : `${t.peopleAhead} ahead`}
                            {` · in at ${formatTime(t.issuedAt)}`}
                            {t.recallCount > 0 && ' · recalled'}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="outline" disabled={busyToken === t.id} onClick={() => run(t.id, () => skip.mutateAsync(t.id), `Token ${t.tokenNumber} skipped`)}>
                          <SkipForward className="h-4 w-4" /> Skip
                        </Button>
                        <Button size="sm" variant="outline" disabled={busyToken === t.id} onClick={() => run(t.id, () => noShow.mutateAsync(t.id), `Token ${t.tokenNumber} marked no-show`)}>
                          <UserX className="h-4 w-4" /> No-show
                        </Button>
                        <Button size="sm" variant="ghost" aria-label={`History of token ${t.tokenNumber}`} onClick={() => setHistoryFor(t)}>
                          <History className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Skipped */}
            <section aria-label="Skipped" className="rounded-xl border bg-card p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <SkipForward className="h-4 w-4" /> Skipped ({data.skipped.length})
              </h3>
              {data.skipped.length === 0 ? (
                <p className="text-sm text-muted-foreground">No skipped tokens. A recalled token is called next.</p>
              ) : (
                <ul className="divide-y">
                  {data.skipped.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="flex items-center gap-3">
                        <span className="w-16 font-mono text-base font-semibold">{t.tokenNumber}</span>
                        <div>
                          <p className="text-sm">{patientName(t)}</p>
                          <p className="text-xs text-muted-foreground">Skipped at {formatTime(t.skippedAt)}</p>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <Button size="sm" disabled={busyToken === t.id} onClick={() => run(t.id, () => recall.mutateAsync(t.id), `Token ${t.tokenNumber} recalled: called next`)}>
                          <Undo2 className="h-4 w-4" /> Recall
                        </Button>
                        <Button size="sm" variant="outline" disabled={busyToken === t.id} onClick={() => run(t.id, () => noShow.mutateAsync(t.id), `Token ${t.tokenNumber} marked no-show`)}>
                          <UserX className="h-4 w-4" /> No-show
                        </Button>
                        <Button size="sm" variant="ghost" aria-label={`History of token ${t.tokenNumber}`} onClick={() => setHistoryFor(t)}>
                          <History className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Done and no-show */}
          {(data.done.length > 0 || data.noShow.length > 0) && (
            <section aria-label="Finished" className="rounded-xl border bg-card p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Clock className="h-4 w-4" /> Finished today
              </h3>
              <div className="flex flex-wrap gap-2">
                {[...data.done, ...data.noShow].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHistoryFor(t)}
                    className={cn('rounded-full px-2.5 py-1 font-mono text-xs', tokenStatusClass(t.status))}
                    title={`${patientName(t)}: ${TOKEN_STATUS_LABEL[t.status]}`}
                  >
                    {t.tokenNumber} · {TOKEN_STATUS_LABEL[t.status]}
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      ) : null}

      <TokenHistoryDialog token={historyFor} onClose={() => setHistoryFor(null)} />
    </div>
  );
}

function TokenHistoryDialog({ token, onClose }: { token: QueueTokenView | null; onClose: () => void }) {
  const history = useTokenHistory(token?.id ?? null);
  return (
    <Dialog open={!!token} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Token {token?.tokenNumber}</DialogTitle>
          <DialogDescription>{token ? patientName(token) : ''}: every step with its time and who did it.</DialogDescription>
        </DialogHeader>
        {history.isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : history.isError ? (
          <p className="text-sm text-destructive">{getApiErrorMessage(history.error, 'Could not load the history')}</p>
        ) : (
          <ol className="space-y-2">
            {(history.data?.events ?? []).map((e, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 text-sm">
                <span>{ACTION_WORDS[e.action] ?? e.action}</span>
                <span className="text-xs text-muted-foreground">
                  {formatTime(e.at)}
                  {e.by ? ` · ${e.by}` : ''}
                </span>
              </li>
            ))}
            {(history.data?.events ?? []).length === 0 && <li className="text-sm text-muted-foreground">No steps recorded.</li>}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
