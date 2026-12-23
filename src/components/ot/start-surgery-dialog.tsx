'use client';

import { useState } from 'react';
import { CheckCircle2, CircleAlert, Loader2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { ChangeToEmergencyButton } from '@/components/ot/ot-priority';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useDoctorsList } from '@/hooks/use-hospital';
import { useOtStartCheck, useUpdateOTRequest, type OTRequest, type OtStartItem } from '@/hooks/use-ot';
import { formatDate } from '@/lib/date-utils';
import { fullName } from '@/lib/person-name';
import { cn, getApiErrorMessage } from '@/lib/utils';

const TITLES: Record<OtStartItem['key'], string> = {
  booking: 'OT room and time',
  consent: 'Consent',
  anaesthesia: 'Anaesthesia check',
  labs: 'Lab tests',
};
const LOOK = {
  ok: { Icon: CheckCircle2, className: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
  warn: { Icon: CircleAlert, className: 'border-amber-300 bg-amber-50 text-amber-900' },
  reason: { Icon: CircleAlert, className: 'border-amber-300 bg-amber-50 text-amber-900' },
  blocked: { Icon: XCircle, className: 'border-red-300 bg-red-50 text-red-900' },
};

/**
 * Shows what is ready and what is missing before a surgery starts. The server
 * applies the same rules again when Start is pressed.
 */
export function StartSurgeryDialog({ request, onClose }: { request: OTRequest; onClose: () => void }) {
  const { data, isError, error: loadError, refetch } = useOtStartCheck(request.id);
  const update = useUpdateOTRequest();
  const [early, setEarly] = useState(false);
  const [consentReason, setConsentReason] = useState('');
  const [doctors, setDoctors] = useState<[string, string]>(['', '']);
  const [notFitReason, setNotFitReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const needs = (key: OtStartItem['key']) => !!data?.items.some((i) => i.key === key && i.state === 'reason');
  const blocked = !!data?.items.some((i) => i.state === 'blocked');

  const start = () => {
    if (!data) return;
    if (needs('consent')) {
      if (consentReason.trim().length < 3) return setError('Write why this is an emergency');
      if (!doctors[0] || !doctors[1] || doctors[0] === doctors[1]) return setError('Choose two different doctors');
    }
    if (needs('anaesthesia') && notFitReason.trim().length < 3) return setError('Write why you are going ahead');
    if (data.early && !early) return setError('Tick the box to start before the scheduled date');
    setError(null);
    update.mutate(
      {
        id: request.id,
        status: 'in_progress',
        actualStartTime: new Date().toISOString(),
        confirmEarly: data.early || undefined,
        startOverride:
          needs('consent') || needs('anaesthesia')
            ? {
                ...(needs('consent') && { consentReason: consentReason.trim(), consentDoctorIds: doctors }),
                ...(needs('anaesthesia') && { notFitReason: notFitReason.trim() }),
              }
            : undefined,
      },
      {
        onSuccess: () => {
          toast.success('Surgery started');
          onClose();
        },
        onError: (e: unknown) => {
          setError(getApiErrorMessage(e, 'Failed to start the surgery'));
          // Something may have changed since this was opened.
          void refetch();
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Start surgery</DialogTitle>
        </DialogHeader>
        <p className="text-sm">
          <b>{request.surgeryName}</b> · {fullName(request.patient)}
          {request.ot?.name && ` · ${request.ot.name}`}
        </p>

        {isError ? (
          <p role="alert" className="text-sm text-red-700">
            {getApiErrorMessage(loadError, 'Could not check this surgery')}
          </p>
        ) : !data ? (
          <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-primary" />
        ) : (
          <div className="space-y-3">
            {data.items.map((item) => {
              const { Icon, className } = LOOK[item.state];
              return (
                <section key={item.key} className={cn('space-y-3 rounded-lg border p-3 text-sm', className)}>
                  <div className="flex gap-2">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-semibold">{item.key === 'consent' && item.state === 'reason' ? 'Emergency approval' : TITLES[item.key]}</p>
                      <p>{item.message}</p>
                    </div>
                  </div>
                  {item.state === 'blocked' && item.key === 'consent' && !data.emergency && request.consent?.decision !== 'refused' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span>Is this an emergency? Then consent is not needed.</span>
                      <ChangeToEmergencyButton request={request} className="border border-red-300 bg-background" />
                    </div>
                  )}
                  {item.state === 'reason' && !blocked && item.key === 'consent' && (
                    <>
                      <Reason
                        id="no-consent-reason"
                        label="Why is this an emergency? *"
                        value={consentReason}
                        onChange={setConsentReason}
                      />
                      <TwoDoctors value={doctors} onChange={setDoctors} />
                    </>
                  )}
                  {item.state === 'reason' && !blocked && item.key === 'anaesthesia' && (
                    <Reason
                      id="not-fit-reason"
                      label="Why are you going ahead? *"
                      value={notFitReason}
                      onChange={setNotFitReason}
                    />
                  )}
                </section>
              );
            })}

            {data.early && !blocked && (
              <label className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <input type="checkbox" className="mt-0.5" checked={early} onChange={(e) => setEarly(e.target.checked)} />
                This surgery is scheduled for {formatDate(request.scheduledDate)}. Start it before that date.
              </label>
            )}
            {blocked ? (
              <p className="text-sm font-medium text-red-700">The surgery cannot start until the red items are done.</p>
            ) : (
              (needs('consent') || needs('anaesthesia')) && (
                <p className="text-xs text-muted-foreground">
                  Your name, the time and these reasons are saved. The hospital admin can read them.
                </p>
              )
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
          <Button onClick={start} disabled={!data || blocked || update.isPending}>
            {update.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Start surgery
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Reason({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} rows={2} maxLength={500} value={value} onChange={(e) => onChange(e.target.value)} className="bg-background" />
    </div>
  );
}

/** The two doctors who agree that the emergency cannot wait for consent. */
function TwoDoctors({ value, onChange }: { value: [string, string]; onChange: (v: [string, string]) => void }) {
  const { data } = useDoctorsList();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {([0, 1] as const).map((i) => (
        <div key={i} className="space-y-1.5">
          <Label htmlFor={`consent-doctor-${i}`}>{i === 0 ? 'First doctor *' : 'Second doctor *'}</Label>
          <select
            id={`consent-doctor-${i}`}
            value={value[i]}
            onChange={(e) => onChange(i === 0 ? [e.target.value, value[1]] : [value[0], e.target.value])}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Choose</option>
            {(data ?? [])
              .filter((d) => d.id !== value[i === 0 ? 1 : 0])
              .map((d) => (
                <option key={d.id} value={d.id}>
                  Dr. {fullName(d.user)}
                </option>
              ))}
          </select>
        </div>
      ))}
    </div>
  );
}
