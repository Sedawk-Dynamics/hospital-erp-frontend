'use client';

import { useMemo, useState } from 'react';
import { FileSignature, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FormRenderer } from '@/components/forms/form-renderer';
import { FormSubmissionView } from '@/components/forms/form-submission-view';
import { formatDate, formatTime } from '@/lib/date-utils';
import { fullName } from '@/lib/person-name';
import { cn, getApiErrorMessage } from '@/lib/utils';
import type { PatientAutofillContext } from '@/hooks/use-forms';
import {
  useOtConsent,
  useRecordOtConsent,
  type OtConsentData,
  type OtConsentRecord,
  type OtConsentSummary,
} from '@/hooks/use-ot-consent';

const RELATIONS = ['Self', 'Spouse', 'Parent', 'Son / Daughter', 'Brother / Sister', 'Legal guardian', 'Other'];

function ageFrom(dob: string | null): number | null {
  if (!dob) return null;
  const [y, m, d] = dob.slice(0, 10).split('-').map(Number);
  const now = new Date();
  const hadBirthday = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d);
  const age = now.getFullYear() - y - (hadBirthday ? 0 : 1);
  return Number.isFinite(age) && age >= 0 ? age : null;
}

/** "Consent signed" / "Consent refused" / "Consent pending" on an OT row. */
export function OtConsentBadge({
  consent,
  status,
  urgency,
}: {
  consent?: OtConsentSummary | null;
  status: string;
  urgency?: string;
}) {
  if (!consent) {
    // Nobody is asked for consent in an emergency, so nothing is pending.
    if (urgency === 'emergency') return null;
    if (status !== 'requested' && status !== 'scheduled') return null;
    return (
      <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] text-amber-800">
        Consent pending
      </Badge>
    );
  }
  const agreed = consent.decision === 'agreed';
  return (
    <Badge
      variant="outline"
      title={agreed ? `Signed by ${consent.signedByName}` : `Reason: ${consent.refusalReason ?? ''}`}
      className={cn(
        'text-[10px]',
        agreed ? 'border-emerald-300 bg-emerald-100 text-emerald-800' : 'border-red-300 bg-red-100 text-red-800',
      )}
    >
      {agreed ? 'Consent signed' : 'Consent refused'}
    </Badge>
  );
}

/** Opens the consent screen: "Get consent" until it is signed, then "Consent". */
export function OtConsentButton({
  consent,
  status,
  onClick,
}: {
  consent?: OtConsentSummary | null;
  status: string;
  onClick: () => void;
}) {
  const open = status === 'requested' || status === 'scheduled';
  if (!open && !consent) return null;
  return (
    <Button size="sm" variant="ghost" className="text-primary hover:bg-primary/10" onClick={onClick}>
      <FileSignature className="mr-1 h-3.5 w-3.5" />
      {consent ? 'Consent' : 'Get consent'}
    </Button>
  );
}

export function OtConsentDialog({
  otRequestId,
  onClose,
  portal = false,
}: {
  otRequestId: string;
  onClose: () => void;
  /** Opened by the patient in the patient portal. */
  portal?: boolean;
}) {
  const { data, isError, error } = useOtConsent(otRequestId, portal);
  const [retaking, setRetaking] = useState(false);
  const latest = data?.records[0];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[min(calc(100vw-2rem),56rem)] max-w-none overflow-y-auto sm:max-w-none">
        <DialogHeader>
          <DialogTitle>Surgery consent</DialogTitle>
        </DialogHeader>

        {isError ? (
          <p role="alert" className="text-sm text-red-700">
            {getApiErrorMessage(error, 'Could not load the consent form')}
          </p>
        ) : !data ? (
          <Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-primary" />
        ) : (
          <div className="space-y-4">
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
              <b>{fullName(data.request.patient)}</b>
              {data.request.patient.mrn && ` · ${data.request.patient.mrn}`} · {data.request.procedureName}
              {data.request.surgeonName && ` · ${data.request.surgeonName}`}
            </p>

            {latest && !retaking ? (
              <>
                {data.records.map((r, i) => (
                  <ConsentRecord key={r.id} record={r} older={i > 0} />
                ))}
                <div className="flex justify-end gap-2">
                  {data.canRecord && data.form && (
                    <Button variant="outline" onClick={() => setRetaking(true)}>
                      {portal ? 'Change my decision' : 'Patient changed their decision'}
                    </Button>
                  )}
                  <Button onClick={onClose}>Close</Button>
                </div>
              </>
            ) : !data.canRecord ? (
              <p className="text-sm text-muted-foreground">No consent was recorded for this surgery.</p>
            ) : !data.form ? (
              <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {portal
                  ? 'The hospital has not added its consent form yet. Please ask the hospital staff.'
                  : 'No OT consent form is set. Choose one in Settings → Patient Forms: open the form\'s menu and pick "Use as OT consent form".'}
              </p>
            ) : (
              <ConsentForm data={data} form={data.form} onDone={onClose} portal={portal} />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ConsentRecord({ record: r, older }: { record: OtConsentRecord; older: boolean }) {
  const agreed = r.decision === 'agreed';
  const summary = (
    <>
      <b>{agreed ? 'Agreed' : 'Refused'}</b> by {r.signedByName} ({r.signedByRelation}) on {formatDate(r.createdAt)} at{' '}
      {formatTime(r.createdAt)}
      {r.recordedBy && ` · taken by ${fullName(r.recordedBy)}`}
    </>
  );
  const body = (
    <>
      {r.refusalReason && <p className="mt-1 text-sm">Reason: {r.refusalReason}</p>}
      <div className="mt-3 rounded-lg border bg-card p-4">
        <p className="mb-2 text-xs text-muted-foreground">
          {r.form?.name} · version {r.formVersion} · for {r.procedureName}
        </p>
        <FormSubmissionView schema={r.formSnapshot} data={r.data} />
      </div>
    </>
  );
  if (older) {
    return (
      <details className="rounded-lg border px-3 py-2 text-sm">
        <summary className="cursor-pointer">Earlier: {summary}</summary>
        {body}
      </details>
    );
  }
  return (
    <section
      className={cn(
        'rounded-lg border px-3 py-2 text-sm',
        agreed ? 'border-emerald-300 bg-emerald-50' : 'border-red-300 bg-red-50',
      )}
    >
      <p>{summary}</p>
      {body}
    </section>
  );
}

function ConsentForm({
  data,
  form,
  onDone,
  portal,
}: {
  data: OtConsentData;
  form: NonNullable<OtConsentData['form']>;
  onDone: () => void;
  portal: boolean;
}) {
  const { patient } = data.request;
  const [decision, setDecision] = useState<'agreed' | 'refused' | null>(null);
  const [relation, setRelation] = useState('Self');
  const [signer, setSigner] = useState(fullName(patient));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const record = useRecordOtConsent(data.request.id, portal);

  const patientContext = useMemo<PatientAutofillContext>(
    () => ({
      patient_name: fullName(patient),
      mrn: patient.mrn,
      age: ageFrom(patient.dateOfBirth),
      gender: patient.gender,
      date_of_birth: patient.dateOfBirth,
      phone: patient.phone,
      consultant: data.request.surgeonName,
    }),
    [patient, data.request.surgeonName],
  );

  const changeRelation = (next: string) => {
    setRelation(next);
    if (next === 'Self') setSigner(fullName(patient));
    else if (relation === 'Self') setSigner('');
  };

  const submit = (answers: Record<string, unknown>) => {
    if (!decision) return setError('Choose Agree or Refuse');
    if (!signer.trim()) return setError('Enter the name of the person signing');
    if (decision === 'refused' && reason.trim().length < 3) return setError('Enter the reason for refusing');
    setError(null);
    record.mutate(
      {
        formId: form.id,
        formVersion: form.version,
        decision,
        refusalReason: decision === 'refused' ? reason.trim() : undefined,
        signedByName: signer.trim(),
        signedByRelation: relation,
        data: answers,
      },
      {
        onSuccess: () => {
          toast.success(decision === 'agreed' ? 'Consent signed' : 'Refusal saved. The surgery cannot start.');
          onDone();
        },
        onError: (e: unknown) => setError(getApiErrorMessage(e, 'Failed to save the consent')),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold">{form.name}</h3>
        {form.description && <p className="whitespace-pre-line text-sm text-muted-foreground">{form.description}</p>}
      </div>
      <FormRenderer
        schema={form.schema}
        patientContext={patientContext}
        onSubmit={submit}
        onCancel={onDone}
        isSubmitting={record.isPending}
        // Agreeing needs every required answer and tick; refusing needs none.
        requirement={decision === 'refused' ? 'none' : 'strict'}
        submitLabel={decision === 'refused' ? 'Save refusal' : 'Save consent'}
      >
        <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="consent-relation">Who is signing?</Label>
              <select
                id="consent-relation"
                value={relation}
                onChange={(e) => changeRelation(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {RELATIONS.map((r) => (
                  <option key={r} value={r}>
                    {r === 'Self' ? 'The patient' : r}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="consent-signer">Name of the person signing</Label>
              <Input
                id="consent-signer"
                value={signer}
                maxLength={150}
                onChange={(e) => setSigner(e.target.value)}
                className="h-10"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3" role="group" aria-label="Decision">
            <button
              type="button"
              aria-pressed={decision === 'agreed'}
              onClick={() => setDecision('agreed')}
              className={cn(
                'h-12 rounded-lg border-2 font-semibold',
                decision === 'agreed'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-emerald-300 bg-background text-emerald-700',
              )}
            >
              I agree
            </button>
            <button
              type="button"
              aria-pressed={decision === 'refused'}
              onClick={() => setDecision('refused')}
              className={cn(
                'h-12 rounded-lg border-2 font-semibold',
                decision === 'refused'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-red-300 bg-background text-red-700',
              )}
            >
              I refuse
            </button>
          </div>
          {decision === 'refused' && (
            <div className="space-y-1.5">
              <Label htmlFor="consent-reason">Reason for refusing *</Label>
              <Textarea
                id="consent-reason"
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {portal
                  ? 'Your doctor will be told. You can change your decision before the surgery.'
                  : 'Ask them to sign above. If they will not sign, leave it empty and save.'}
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </div>
      </FormRenderer>
    </div>
  );
}
