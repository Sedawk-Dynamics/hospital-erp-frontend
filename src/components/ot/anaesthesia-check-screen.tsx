'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { FormRenderer } from '@/components/forms/form-renderer';
import { FormSubmissionView } from '@/components/forms/form-submission-view';
import { DECISIONS, DecisionBadge, UrgencyBadge, slotLine } from '@/components/ot/anaesthesia-case-list';
import { OtConsentBadge } from '@/components/ot/ot-consent-dialog';
import {
  useAnaesthesiaCheck,
  useAnaesthesiaReport,
  useSaveAnaesthesiaDraft,
  useSubmitAnaesthesiaCheck,
  type AnaesthesiaCase,
  type AnaesthesiaCheck,
  type AnaesthesiaCheckData,
  type AnaesthesiaDecision,
} from '@/hooks/use-ot-anaesthesia';
import { formatAge, formatDate, formatTime } from '@/lib/date-utils';
import { fullName } from '@/lib/person-name';
import { cn, getApiErrorMessage } from '@/lib/utils';

/** Readings that must be taken again, never copied from an earlier check. */
const FRESH_KEYS = ['bp_systolic', 'bp_diastolic', 'pulse', 'spo2', 'resp_rate', 'temperature'];

const FORM_NAME = { full: 'Pre-anaesthesia check (PAC)', short: 'Emergency anaesthesia check' };

export function AnaesthesiaCheckScreen({ otRequestId }: { otRequestId: string }) {
  const { data, isError, error } = useAnaesthesiaCheck(otRequestId);
  const [checkingAgain, setCheckingAgain] = useState(false);

  if (isError) return <LoadError error={error} back={<BackLink />} />;
  if (!data) return <Skeleton className="h-96 w-full" />;

  const { request: r, checks } = data;
  const showForm = r.canCheck && (checks.length === 0 || checkingAgain || !!data.draft);

  return (
    <div className="animate-fade-in-up space-y-4">
      <BackLink />
      <CaseHeader request={r} />

      <PatientRecord record={data.record} />

      {showForm ? (
        <CheckForm data={data} onSubmitted={() => setCheckingAgain(false)} />
      ) : checks.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          No check was submitted before this surgery.
        </p>
      ) : null}

      {checks.map((c, i) => (
        <SubmittedCheck key={c.id} check={c} older={i > 0 || showForm} />
      ))}

      {!showForm && r.canCheck && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => setCheckingAgain(true)}>
            Check the patient again
          </Button>
        </div>
      )}
    </div>
  );
}

/** The surgeon's view: the submitted report, read only. */
export function AnaesthesiaReportScreen({ otRequestId }: { otRequestId: string }) {
  const { data, isError, error } = useAnaesthesiaReport(otRequestId);
  const back = <BackLink href="/doctor/ot-list" label="OT List" />;
  if (isError) return <LoadError error={error} back={back} />;
  if (!data) return <Skeleton className="h-96 w-full" />;
  return (
    <div className="animate-fade-in-up space-y-4">
      {back}
      <CaseHeader request={data.request} />
      {data.checks.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          The anaesthetist has not submitted a report yet.
        </p>
      ) : (
        data.checks.map((c, i) => <SubmittedCheck key={c.id} check={c} older={i > 0} />)
      )}
    </div>
  );
}

function LoadError({ error, back }: { error: unknown; back: ReactNode }) {
  return (
    <div className="space-y-4">
      {back}
      <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {getApiErrorMessage(error, 'Could not load this report')}
      </p>
    </div>
  );
}

function CaseHeader({ request: r }: { request: AnaesthesiaCase }) {
  return (
    <header className="space-y-1 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-headline text-xl font-bold">{r.procedureName}</h1>
        <UrgencyBadge urgency={r.urgency} />
        <OtConsentBadge consent={r.consent} status={r.status} urgency={r.urgency} />
      </div>
      <p className="text-sm">
        <b>{fullName(r.patient)}</b>
        {[
          r.patient.mrn,
          r.patient.dateOfBirth && formatAge(r.patient.dateOfBirth),
          r.patient.gender,
          r.patient.bloodGroup && `Blood group ${r.patient.bloodGroup}`,
        ]
          .filter(Boolean)
          .map((part) => ` · ${part}`)
          .join('')}
      </p>
      <p className="text-sm text-muted-foreground">
        {slotLine(r)}
        {r.surgeonName && ` · ${r.surgeonName}`}
      </p>
      {r.preOpDiagnosis && <p className="text-sm">Diagnosis: {r.preOpDiagnosis}</p>}
      {r.notes && <p className="text-sm">Notes: {r.notes}</p>}
    </header>
  );
}

function BackLink({ href = '/doctor/anaesthesia', label = 'My Anaesthesia Cases' }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      {label}
    </Link>
  );
}

/** What the hospital already has on file, for reference while filling the form. */
function PatientRecord({ record }: { record: AnaesthesiaCheckData['record'] }) {
  const { vital: v, allergies, labs, pendingLabs } = record;
  const readings = v
    ? [
        v.bloodPressureSystolic != null && `BP ${v.bloodPressureSystolic}/${v.bloodPressureDiastolic ?? '–'} mmHg`,
        v.pulseRate != null && `Pulse ${v.pulseRate}/min`,
        v.oxygenSaturation != null && `SpO₂ ${Number(v.oxygenSaturation)}%`,
        v.respiratoryRate != null && `Resp. rate ${v.respiratoryRate}/min`,
        v.temperature != null && `Temp ${Number(v.temperature)}°C`,
        v.bloodSugar != null && `Blood sugar ${Number(v.bloodSugar)} mg/dL`,
      ].filter(Boolean)
    : [];
  return (
    <section className="space-y-3 rounded-xl border bg-muted/30 p-4 text-sm" aria-label="Already on record">
      <h2 className="font-semibold">Already on record</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Allergies</p>
          {allergies.length ? (
            <p className="font-medium text-red-700">
              {allergies
                .map((a) => a.allergen + ([a.severity, a.reaction].some(Boolean) ? ` (${[a.severity, a.reaction].filter(Boolean).join(', ')})` : ''))
                .join(' · ')}
            </p>
          ) : (
            <p>None on record. Please ask the patient.</p>
          )}
        </div>
        <div>
          <p className="text-xs text-muted-foreground">
            Last vitals{v && ` · ${formatDate(v.recordedAt)} ${formatTime(v.recordedAt)}`}
          </p>
          <p>{readings.length ? readings.join(' · ') : 'None on record'}</p>
        </div>
      </div>
      {pendingLabs.length > 0 && (
        <p className="text-amber-800">
          Lab results pending: {pendingLabs.map((p) => `${p.name}${p.sampleTaken ? '' : ' (sample not taken)'}`).join(', ')}
        </p>
      )}
      {labs.length > 0 ? (
        <details>
          <summary className="cursor-pointer font-medium">
            Lab results of this stay ({labs.length})
            {labs.some((l) => l.isAbnormal) && (
              <span className="text-red-700"> · {labs.filter((l) => l.isAbnormal).length} abnormal</span>
            )}
          </summary>
          <div className="mt-2 max-h-72 overflow-auto rounded-lg border bg-card">
            <table className="w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  {['Test', 'Result', 'Normal', 'Date'].map((h) => (
                    <th key={h} className="px-3 py-2 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {labs.map((l) => (
                  <tr key={l.parameterName} className="border-t">
                    <td className="px-3 py-1.5">{l.parameterName}</td>
                    <td className={cn('px-3 py-1.5', l.isAbnormal && 'font-semibold text-red-700')}>
                      {l.value} {l.unit}
                      {l.status !== 'approved' && <span className="font-normal text-muted-foreground"> (not verified)</span>}
                    </td>
                    <td className="px-3 py-1.5">{l.normalRange ?? '–'}</td>
                    <td className="px-3 py-1.5">{formatDate(l.enteredAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : (
        pendingLabs.length === 0 && <p className="text-muted-foreground">No lab tests in this stay.</p>
      )}
    </section>
  );
}

function SubmittedCheck({ check: c, older }: { check: AnaesthesiaCheck; older: boolean }) {
  const heading = (
    <>
      <DecisionBadge decision={c.decision} /> Submitted by Dr. {fullName(c.checkedBy)} on {formatDate(c.submittedAt)} at{' '}
      {formatTime(c.submittedAt)}
    </>
  );
  const body = (
    <>
      {c.remarks && <p className="mt-3 whitespace-pre-line text-sm">Remarks: {c.remarks}</p>}
      <p className="mt-3 text-xs text-muted-foreground">
        {FORM_NAME[c.formType]} · for {c.procedureName}
      </p>
      <FormSubmissionView schema={c.formSnapshot} data={c.data} />
    </>
  );
  if (older) {
    return (
      <details className="rounded-xl border bg-card p-4 text-sm">
        <summary className="cursor-pointer">Earlier check: {heading}</summary>
        {body}
      </details>
    );
  }
  return (
    <section className="rounded-xl border bg-card p-4 text-sm">
      <p>{heading}</p>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5" /> Locked. A submitted check cannot be changed.
      </p>
      {body}
    </section>
  );
}

/** What each decision is called on the sign-off. */
const CLEARANCE: Record<AnaesthesiaDecision, string> = {
  fit: 'Fully cleared for surgery',
  fit_high_risk: 'Cleared with high-risk consent',
  not_fit: 'Fitness deferred',
};

/** A value that comes from the system and is not typed here. */
function Shown({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <p className="flex min-h-10 items-center rounded-md border bg-muted/40 px-3 py-2 text-sm">{value || '–'}</p>
    </div>
  );
}

const URGENCY = { elective: 'Planned', urgent: 'Urgent', emergency: 'Emergency' };

function BookedCase({ request: r, decision }: { request: AnaesthesiaCase; decision: AnaesthesiaDecision | null }) {
  return (
    <div className="mb-4 grid gap-4 sm:grid-cols-3">
      <Shown label="Surgical procedure" value={r.procedureName} />
      <Shown label="Surgical urgency" value={URGENCY[r.urgency]} />
      <Shown label="PAC clearance status" value={decision ? `${CLEARANCE[decision]} (not signed)` : 'Pending'} />
    </div>
  );
}

/** The key answers, updated while the form is filled. */
function SummaryBar({ answers }: { answers: Record<string, unknown> }) {
  const show = (key: string, unit = '') => (answers[key] == null || answers[key] === '' ? '–' : `${answers[key]}${unit}`);
  const items = [
    ['ASA', `${show('asa_status').replace('ASA ', '')}${answers.asa_status && answers.asa_emergency ? ' E' : ''}`],
    ['Mallampati', show('mallampati')],
    ...('fasting_clear' in answers
      ? [['NPO', `${show('fasting_clear', 'h')} fluid / ${show('fasting_solid', 'h')} solid`]]
      : [['Last meal', show('last_food')]]),
    ['SpO₂', show('spo2', '%')],
  ];
  return (
    <dl className="sticky top-16 z-10 flex flex-wrap gap-x-6 gap-y-1 rounded-xl border bg-card px-4 py-2.5 text-sm shadow-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex gap-1.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CheckForm({ data, onSubmitted }: { data: AnaesthesiaCheckData; onSubmitted: () => void }) {
  const { request, form, draft, prefill, checks } = data;
  const last = checks[0];
  const [decision, setDecision] = useState<AnaesthesiaDecision | null>(draft?.decision ?? null);
  const [remarks, setRemarks] = useState(draft?.remarks ?? '');
  const [error, setError] = useState<string | null>(null);
  const saveDraft = useSaveAnaesthesiaDraft(request.id);
  const submit = useSubmitAnaesthesiaCheck(request.id);

  // A draft wins. Checking again starts from the last answers, minus the vitals.
  const initial = useMemo(() => {
    if (draft) return draft.data;
    if (!last) return prefill;
    return Object.fromEntries(Object.entries(last.data).filter(([key]) => !FRESH_KEYS.includes(key)));
  }, [draft, last, prefill]);

  const onDraft = (answers: Record<string, unknown>) => {
    setError(null);
    saveDraft.mutate(
      { data: answers, decision, remarks: remarks.trim() || null },
      {
        onSuccess: () => toast.success('Draft saved. Only you can see it.'),
        onError: (e: unknown) => setError(getApiErrorMessage(e, 'Failed to save the draft')),
      },
    );
  };

  const onSubmit = (answers: Record<string, unknown>) => {
    if (!decision) return setError('Choose the clearance decision');
    if (decision !== 'fit' && remarks.trim().length < 3) {
      return setError(decision === 'not_fit' ? 'Write why the patient is not fit' : 'Write what the risk is');
    }
    setError(null);
    if (!window.confirm(`Sign this check as "${CLEARANCE[decision]}"? It cannot be changed after this.`)) return;
    submit.mutate(
      { data: answers, decision, remarks: remarks.trim() || null, previousCheckId: last?.id ?? null },
      {
        onSuccess: () => {
          toast.success('Anaesthesia check signed and sent to the surgeon');
          onSubmitted();
        },
        onError: (e: unknown) => setError(getApiErrorMessage(e, 'Failed to submit the check')),
      },
    );
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{FORM_NAME[request.formType]}</h2>
        <p className="text-sm text-muted-foreground">
          {draft
            ? `Draft saved on ${formatDate(draft.updatedAt)} at ${formatTime(draft.updatedAt)}. `
            : last
              ? 'Filled from the last check. Take the vitals again. '
              : ''}
          Fields marked * are needed to submit.
        </p>
      </div>
      <FormRenderer
        schema={form}
        defaultValues={initial}
        onSubmit={onSubmit}
        onSaveDraft={onDraft}
        isSubmitting={submit.isPending || saveDraft.isPending}
        submitLabel="Sign & authorize"
        boxedSections
        sectionIntro={{ s_status: <BookedCase request={request} decision={decision} /> }}
        summary={(answers) => <SummaryBar answers={answers} />}
      >
        <div className="space-y-4 rounded-xl border-2 border-primary/40 bg-card p-4 shadow-sm">
          <div>
            <p className="font-semibold">PAC sign-off and clearance</p>
            <p className="text-xs text-muted-foreground">The surgeon gets this decision as soon as you sign.</p>
          </div>
          <p className="text-sm font-medium">Final anaesthesia clearance decision *</p>
          <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Decision">
            {(Object.keys(DECISIONS) as AnaesthesiaDecision[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={decision === key}
                onClick={() => setDecision(key)}
                className={cn(
                  'min-h-16 rounded-lg border-2 bg-background px-3 py-2 text-left font-semibold',
                  decision === key && DECISIONS[key].badge,
                  decision === key && 'ring-2 ring-current',
                )}
              >
                {CLEARANCE[key]}{' '}
                <span className="block text-xs font-normal opacity-80">{DECISIONS[key].label}</span>
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="anaesthesia-remarks">
              {decision === 'not_fit' ? 'Why is the patient not fit? *' : decision === 'fit_high_risk' ? 'What is the risk? *' : 'Remarks'}
            </Label>
            <Textarea
              id="anaesthesia-remarks"
              rows={2}
              maxLength={2000}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Shown label="Anaesthesiologist" value={request.anaesthetist?.name} />
            <Shown
              label="Medical council reg. no."
              value={request.anaesthetist?.registrationNumber || 'Not in your doctor profile'}
            />
            <Shown label="Status" value="Not signed yet" />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </div>
      </FormRenderer>
    </section>
  );
}
