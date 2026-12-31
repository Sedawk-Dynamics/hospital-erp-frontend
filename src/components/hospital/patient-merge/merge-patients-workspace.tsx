'use client';

// Merge duplicate patients (gap 031). A Hospital Admin picks the record to keep
// and the duplicate, sees them side by side, chooses which details to keep,
// says why, and confirms. Everything on the duplicate moves to the kept record;
// the duplicate is deactivated (never deleted) and its MRN then opens the kept
// record. The audit log records who merged them and why.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  GitMerge,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { formatDate } from '@/lib/date-utils';
import { patientFacts } from '@/lib/patient-match';
import { useDebounce } from '@/hooks/use-debounce';
import { usePermissions } from '@/hooks/use-permissions';
import {
  useMergeCandidate,
  useMergePatients,
  useMergePatientSearch,
  useMergePreview,
  usePossibleDuplicates,
  type MergePreview,
  type MergeResult,
  type MergeSide,
} from '@/hooks/use-patient-merge';
import { isTemporaryPatient } from '@/components/hospital/temp-patient-actions';
import { PatientMatchBadge, PatientPhoto } from '@/components/hospital/patient-match-badge';
import type { Patient } from '@/types';

/** The server asks for at least this much. */
export const MIN_REASON_LENGTH = 10;

const nameOf = (p: { firstName?: string | null; lastName?: string | null }) =>
  `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim() || '—';

/** Which value the kept record ends up with for each detail. */
export function effectiveChoices(preview: MergePreview, chosen: Record<string, MergeSide>): Record<string, MergeSide> {
  return Object.fromEntries(preview.fields.map((f) => [f.key, chosen[f.key] ?? f.suggested]));
}

export function MergePatientsWorkspace({
  initialKeepId,
  initialMergeId,
}: {
  initialKeepId: string | null;
  initialMergeId: string | null;
}) {
  const { keepsRecords } = usePermissions();
  const [keepId, setKeepId] = useState<string | null>(initialKeepId);
  const [mergeId, setMergeId] = useState<string | null>(initialMergeId);
  const [done, setDone] = useState<MergeResult | null>(null);

  // Keep the address shareable: ?keep=…&merge=… reopens the same comparison.
  useEffect(() => {
    const params = new URLSearchParams();
    if (keepId) params.set('keep', keepId);
    if (mergeId) params.set('merge', mergeId);
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [keepId, mergeId]);

  if (!keepsRecords()) {
    return (
      <div className="mx-auto max-w-lg space-y-3 py-16 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-on-surface-variant/50" />
        <p className="text-sm text-on-surface-variant">
          Only a Hospital Admin or Medical Records (MRD) can merge patient records. If you think two records are the
          same person, tell them which MRNs they are.
        </p>
        <BackToPatients />
      </div>
    );
  }

  const reset = () => {
    setKeepId(null);
    setMergeId(null);
    setDone(null);
  };

  return (
    <div className="space-y-5 animate-fade-in-up">
      <div className="flex items-start gap-3">
        <Button
          size="icon"
          variant="ghost"
          className="mt-0.5 h-8 w-8"
          nativeButton={false}
          render={<Link href="/hospital/patients" aria-label="Back to patients" />}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="flex items-center gap-2 font-headline text-xl font-bold text-on-surface">
            <GitMerge className="h-5 w-5 text-primary" /> Merge duplicate patients
          </h1>
          <p className="font-label text-sm text-on-surface-variant">
            Combine two records of the same person. Everything on the duplicate moves to the record you keep; the
            duplicate is deactivated, and its MRN will open the kept record.
          </p>
        </div>
      </div>

      {done ? (
        <MergeDone result={done} onAnother={reset} />
      ) : (
        <>
          <div className="grid items-start gap-3 md:grid-cols-[1fr_auto_1fr]">
            <RecordSlot
              title="Record to keep"
              hint="Usually the older record, or the one with more visits."
              patientId={keepId}
              otherId={mergeId}
              onPick={setKeepId}
              onClear={() => setKeepId(null)}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="mx-auto md:mt-10"
              disabled={!keepId && !mergeId}
              onClick={() => {
                setKeepId(mergeId);
                setMergeId(keepId);
              }}
              title="Keep the other record instead"
              aria-label="Swap which record is kept"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </Button>
            <RecordSlot
              title="Duplicate to merge in"
              hint="This record is deactivated after the merge."
              patientId={mergeId}
              otherId={keepId}
              onPick={setMergeId}
              onClear={() => setMergeId(null)}
            />
          </div>

          {keepId && !mergeId && <PossibleDuplicates keepId={keepId} onPick={setMergeId} />}
          {!keepId && (
            <p className="rounded-xl border border-dashed p-4 text-center text-sm text-on-surface-variant">
              Start with the record to keep. Then pick the duplicate, or choose one of the likely duplicates we find.
            </p>
          )}
          {keepId && mergeId && (
            <MergeReview key={`${keepId}:${mergeId}`} keepId={keepId} mergeId={mergeId} onMerged={setDone} />
          )}
        </>
      )}
    </div>
  );
}

function BackToPatients() {
  return (
    <Button variant="outline" nativeButton={false} render={<Link href="/hospital/patients" />}>
      <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to patients
    </Button>
  );
}

// ── Picking a record ────────────────────────────────────────────────────────

function RecordSlot({
  title,
  hint,
  patientId,
  otherId,
  onPick,
  onClear,
}: {
  title: string;
  hint: string;
  patientId: string | null;
  otherId: string | null;
  onPick: (id: string) => void;
  onClear: () => void;
}) {
  const { data: patient, isLoading, isError } = useMergeCandidate(patientId);
  return (
    <section className="space-y-2 rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary" aria-label={title}>
      <div>
        <h2 className="font-label text-sm font-bold text-on-surface">{title}</h2>
        <p className="font-label text-xs text-on-surface-variant">{hint}</p>
      </div>
      {!patientId ? (
        <PatientPicker excludeId={otherId} onPick={onPick} />
      ) : isLoading ? (
        <p className="flex items-center gap-2 py-3 text-sm text-on-surface-variant">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading the record…
        </p>
      ) : isError || !patient ? (
        <div className="space-y-2 py-2 text-sm text-on-surface-variant">
          <p>That record could not be found at this hospital.</p>
          <Button size="sm" variant="outline" onClick={onClear}>
            Pick another
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-lg border p-3" data-testid="picked-record">
          <PatientPhoto patient={patient} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-label font-semibold">{nameOf(patient)}</p>
            <p className="truncate text-xs text-on-surface-variant">
              {[patient.mrn, patientFacts(patient, { lastVisit: false })].filter(Boolean).join(' · ')}
            </p>
          </div>
          <Button size="sm" variant="ghost" onClick={onClear} aria-label={`Change ${title.toLowerCase()}`}>
            <X className="h-3.5 w-3.5" /> Change
          </Button>
        </div>
      )}
    </section>
  );
}

function PatientPicker({ excludeId, onPick }: { excludeId: string | null; onPick: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const term = useDebounce(query.trim(), 250);
  const { data, isFetching } = useMergePatientSearch(term);
  const all = data ?? [];
  const temporary = all.filter((p) => isTemporaryPatient(p));
  const results = all.filter((p) => p.id !== excludeId && !isTemporaryPatient(p));
  const settled = term.length >= 2 && term === query.trim() && !isFetching;

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name, MRN, phone or ABHA"
          aria-label="Search for a patient record"
          className="pl-9"
        />
        {isFetching && (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-on-surface-variant" />
        )}
      </div>
      {query.trim().length < 2 ? (
        <p className="text-xs text-on-surface-variant">Type at least two letters or digits.</p>
      ) : !settled && results.length === 0 ? (
        <p className="text-xs text-on-surface-variant">Searching…</p>
      ) : results.length === 0 ? (
        <p className="text-xs text-on-surface-variant">
          No registered patient matches “{query.trim()}”. Check the spelling, or try the phone number, MRN or ABHA
          number.
          {temporary.length > 0 && ' Temporary records are joined with Connect on the Patients page.'}
        </p>
      ) : (
        <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border" aria-label="Matching patients">
          {results.map((p: Patient) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPick(p.id)}
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-container-low"
              >
                <PatientPhoto patient={p} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate font-label text-sm font-semibold">{nameOf(p)}</span>
                    <PatientMatchBadge matchedBy={p.matchedBy} oldMrn={p.matchedOldMrn} />
                  </span>
                  <span className="block truncate text-xs text-on-surface-variant">
                    {[p.mrn, patientFacts(p)].join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PossibleDuplicates({ keepId, onPick }: { keepId: string; onPick: (id: string) => void }) {
  const { data, isLoading, isError, refetch } = usePossibleDuplicates(keepId);
  return (
    <section className="space-y-2 rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
      <h2 className="font-label text-sm font-bold text-on-surface">Likely duplicates of this record</h2>
      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-on-surface-variant">
          <Loader2 className="h-4 w-4 animate-spin" /> Looking for records that may be the same person…
        </p>
      ) : isError ? (
        <p className="text-sm text-on-surface-variant">
          Could not look for duplicates.{' '}
          <button type="button" className="font-semibold text-primary underline" onClick={() => void refetch()}>
            Try again
          </button>{' '}
          or search for the duplicate above.
        </p>
      ) : !data?.length ? (
        <p className="text-sm text-on-surface-variant">
          No other record has a similar name with the same date of birth, phone or ABHA. If you know of a duplicate,
          search for it above.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {data.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <PatientPhoto patient={d} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-label text-sm font-semibold">{nameOf(d)}</p>
                <p className="truncate text-xs text-on-surface-variant">{[d.mrn, patientFacts(d)].join(' · ')}</p>
                <p className="mt-0.5 flex flex-wrap gap-1">
                  {d.reasons.map((r) => (
                    <span key={r} className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                      {r}
                    </span>
                  ))}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => onPick(d.id)}>
                Compare
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Comparing and merging ───────────────────────────────────────────────────

function MergeReview({
  keepId,
  mergeId,
  onMerged,
}: {
  keepId: string;
  mergeId: string;
  onMerged: (result: MergeResult) => void;
}) {
  const { data: preview, isLoading, isError, error, refetch } = useMergePreview(keepId, mergeId);
  const merge = useMergePatients();
  const [chosen, setChosen] = useState<Record<string, MergeSide>>({});
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const choices = useMemo(() => (preview ? effectiveChoices(preview, chosen) : {}), [preview, chosen]);

  if (isLoading) {
    return (
      <p className="flex items-center justify-center gap-2 rounded-xl bg-surface-container-lowest p-6 text-sm text-on-surface-variant shadow-sanctuary">
        <Loader2 className="h-4 w-4 animate-spin" /> Comparing the two records…
      </p>
    );
  }
  if (isError || !preview) {
    return (
      <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm" role="alert">
        <p>{getApiErrorMessage(error, 'Could not compare these records.')}</p>
        <Button size="sm" variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const blocked = preview.blockers.length > 0;
  const reasonOk = reason.trim().length >= MIN_REASON_LENGTH;
  const canMerge = !blocked && reasonOk && checked && !merge.isPending;
  const rows = preview.fields.filter((f) => f.keep !== null || f.merge !== null);

  const submit = () =>
    merge.mutate(
      { keepId, mergeId, reason: reason.trim(), choices },
      {
        onSuccess: (result) => {
          setConfirmOpen(false);
          toast.success(`Merged ${result.retired.mrn} into ${result.kept.mrn}.`);
          onMerged(result);
        },
        onError: (err) => toast.error(getApiErrorMessage(err, 'Could not merge the records.')),
      },
    );

  return (
    <div className="space-y-4">
      {preview.matchReasons.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5 text-sm text-on-surface-variant">
          Why these look like one person:
          {preview.matchReasons.map((r) => (
            <span key={r} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              {r}
            </span>
          ))}
        </p>
      )}

      {blocked && (
        <div className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm" role="alert">
          {preview.blockers.map((b) => (
            <p key={b} className="flex gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" /> {b}
            </p>
          ))}
        </div>
      )}
      {preview.warnings.length > 0 && (
        <div className="space-y-1 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" data-testid="merge-warnings">
          {preview.warnings.map((w) => (
            <p key={w} className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {w}
            </p>
          ))}
        </div>
      )}

      <section className="overflow-hidden rounded-xl bg-surface-container-lowest shadow-sanctuary">
        <p className="border-b px-4 py-3 text-xs text-on-surface-variant">
          Choose which value the kept record should have. Where the kept record is blank, the duplicate’s value is
          chosen for you.
        </p>
        <table className="w-full text-sm">
          <thead className="border-b">
            <tr className="text-left font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
              <th className="px-4 py-2">Detail</th>
              <SideHeader label="Keep" side={preview.keep} />
              <SideHeader label="Merge in" side={preview.merge} />
            </tr>
          </thead>
          <tbody>
            {rows.map((f) =>
              f.same ? (
                <tr key={f.key} className="border-b last:border-0">
                  <td className="px-4 py-2 text-on-surface-variant">{f.label}</td>
                  <td className="px-4 py-2" colSpan={2}>
                    {f.keep} <span className="ml-1 text-xs text-on-surface-variant">Same on both</span>
                  </td>
                </tr>
              ) : (
                <tr key={f.key} className="border-b last:border-0">
                  <td className="px-4 py-2 text-on-surface-variant">{f.label}</td>
                  {(['keep', 'merge'] as const).map((side) => (
                    <td key={side} className="px-4 py-2">
                      <label
                        className={cn(
                          'flex cursor-pointer items-start gap-2 rounded-md px-2 py-1',
                          choices[f.key] === side && 'bg-primary/10 ring-1 ring-primary/30',
                        )}
                      >
                        <input
                          type="radio"
                          name={`field-${f.key}`}
                          className="mt-1 accent-[var(--color-primary)]"
                          checked={choices[f.key] === side}
                          onChange={() => setChosen((c) => ({ ...c, [f.key]: side }))}
                          aria-label={`${f.label}: use ${side === 'keep' ? preview.keep.mrn : preview.merge.mrn}`}
                        />
                        <span className={cn(!f[side] && 'italic text-on-surface-variant')}>{f[side] ?? 'Blank'}</span>
                      </label>
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </section>

      <section className="space-y-1 rounded-xl bg-surface-container-lowest p-4 text-sm shadow-sanctuary">
        <h2 className="font-label font-bold">What moves</h2>
        {preview.merge.totalRecords > 0 ? (
          <>
            <p className="text-on-surface-variant">
              All {preview.merge.totalRecords} records on {preview.merge.mrn} move to {preview.keep.mrn}:
            </p>
            <p className="flex flex-wrap gap-1.5">
              {preview.merge.records.map((r) => (
                <span key={r.label} className="rounded-full bg-surface-container-high px-2 py-0.5 text-xs">
                  {r.label} {r.count}
                </span>
              ))}
            </p>
          </>
        ) : (
          <p className="text-on-surface-variant">
            {preview.merge.mrn} has no visits, bills or reports. Only its details are combined.
          </p>
        )}
        <p className="text-xs text-on-surface-variant">
          {preview.merge.mrn} is deactivated, not deleted. Searching for it will find {preview.keep.mrn}.
        </p>
      </section>

      <section className="space-y-3 rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
        <div className="space-y-1.5">
          <Label htmlFor="merge-reason">Why are these the same patient?</Label>
          <Textarea
            id="merge-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="e.g. Registered twice: same phone and date of birth, surname misspelt at the desk"
          />
          <p className="text-xs text-on-surface-variant">
            Saved in the audit log with your name.
            {!reasonOk && reason.length > 0 && ` At least ${MIN_REASON_LENGTH} characters.`}
          </p>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1 accent-[var(--color-primary)]"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          I have checked these two records are the same person. A merge cannot be undone from this screen.
        </label>
        <div className="flex justify-end">
          <Button disabled={!canMerge} onClick={() => setConfirmOpen(true)}>
            <GitMerge className="h-4 w-4" /> Merge {preview.merge.mrn} into {preview.keep.mrn}
          </Button>
        </div>
      </section>

      <Dialog open={confirmOpen} onOpenChange={(o) => !merge.isPending && setConfirmOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Merge these records?</DialogTitle>
            <DialogDescription>
              {preview.merge.name} ({preview.merge.mrn}) will be merged into {preview.keep.name} ({preview.keep.mrn}).{' '}
              {preview.merge.totalRecords > 0 && `${preview.merge.totalRecords} records move. `}
              This cannot be undone from this screen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={merge.isPending} onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button disabled={merge.isPending} onClick={submit}>
              {merge.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitMerge className="h-4 w-4" />}
              Merge records
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SideHeader({ label, side }: { label: string; side: MergePreview['keep'] }) {
  return (
    <th className="px-4 py-2 align-top normal-case tracking-normal">
      <span className="block font-label text-[11px] uppercase tracking-wider">{label}</span>
      <span className="block font-label text-sm font-semibold text-on-surface">
        {side.name} · {side.mrn}
      </span>
      <span className="block text-xs font-normal">
        Registered {formatDate(side.registeredAt)} ·{' '}
        {side.lastVisitAt ? `last visit ${formatDate(side.lastVisitAt)}` : 'no visits'} · {side.totalRecords} records
      </span>
    </th>
  );
}

function MergeDone({ result, onAnother }: { result: MergeResult; onAnother: () => void }) {
  return (
    <section className="space-y-3 rounded-xl bg-surface-container-lowest p-6 shadow-sanctuary" role="status">
      <p className="flex items-center gap-2 font-label text-base font-bold text-on-surface">
        <CheckCircle2 className="h-5 w-5 text-emerald-600" /> Merged. {result.retired.mrn} now opens {result.kept.mrn}.
      </p>
      <p className="text-sm text-on-surface-variant">
        {result.movedTotal > 0
          ? `${result.movedTotal} records moved to ${result.kept.name}: ${result.moved.map((m) => `${m.label} ${m.count}`).join(', ')}.`
          : `${result.retired.mrn} had no visits, bills or reports to move.`}
      </p>
      {result.openVisitsToReview > 0 && (
        <p className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {result.openVisitsToReview} open visits both have care recorded on them. Check with the doctor which one this
          attendance belongs to.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button nativeButton={false} render={<Link href={`/hospital/patients/${result.kept.id}`} />}>
          Open {result.kept.name}’s file
        </Button>
        <Button variant="outline" onClick={onAnother}>
          Merge another pair
        </Button>
      </div>
    </section>
  );
}
