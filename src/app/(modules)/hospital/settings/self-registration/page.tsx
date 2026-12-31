'use client';

// Item 025: Settings → Mobile App → Registration Form. The Hospital Admin or MRD
// chooses which fields the QR self-registration form shows and which are
// required, writes the consent text, previews it on a phone-sized screen and
// prints the QR code that opens it.

import Link from 'next/link';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { toPng } from 'html-to-image';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Download, ExternalLink, Loader2, QrCode, Save, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { getApiErrorMessage } from '@/lib/utils';
import { formatDateTime } from '@/lib/date-utils';
import { usePermissions } from '@/hooks/use-permissions';
import {
  selfRegistrationUrl,
  useSaveSelfRegistrationForm,
  useSelfRegistrationForm,
  type FieldMode,
  type SelfRegForm,
} from '@/hooks/use-self-registration';
import { SelfRegistrationForm } from '@/components/self-registration/self-registration-form';

const MODES: { value: FieldMode; label: string }[] = [
  { value: 'hidden', label: 'Hidden' },
  { value: 'optional', label: 'Optional' },
  { value: 'required', label: 'Required' },
];

export default function SelfRegistrationSettingsPage() {
  const { keepsRecords } = usePermissions();
  const allowed = keepsRecords();
  const { data, isLoading, error } = useSelfRegistrationForm();

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg space-y-3 py-16 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-on-surface-variant/50" />
        <p className="text-sm text-on-surface-variant">Only a Hospital Admin or Medical Records (MRD) can change the registration form.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      {isLoading && <p className="text-sm text-on-surface-variant">Loading…</p>}
      {error && <p className="text-sm text-destructive">{getApiErrorMessage(error, 'Could not load the form')}</p>}
      {/* Keyed on the saved version, so the editor starts again from what was saved. */}
      {data && <FormEditor key={data.updatedAt ?? 'new'} data={data} />}
    </div>
  );
}

function FormEditor({ data }: { data: SelfRegForm }) {
  const save = useSaveSelfRegistrationForm();
  const [enabled, setEnabled] = useState(data.enabled);
  const [fields, setFields] = useState(data.fields);
  const [consentText, setConsentText] = useState(data.consentText);
  const qrRef = useRef<HTMLDivElement>(null);

  const dirty =
    (enabled !== data.enabled || consentText !== data.consentText || JSON.stringify(fields) !== JSON.stringify(data.fields));
  const url = selfRegistrationUrl(data.slug);

  const onSave = async () => {
    if (fields.consent !== 'hidden' && !consentText.trim()) {
      toast.error('Write the consent text, or hide the consent tick box');
      return;
    }
    try {
      await save.mutateAsync({ enabled, fields, consentText });
      toast.success(enabled ? 'Saved. Patients can register from the QR code.' : 'Saved. The QR form is switched off.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save the form'));
    }
  };

  const downloadQr = async () => {
    if (!qrRef.current) return;
    try {
      const png = await toPng(qrRef.current, { cacheBust: true, backgroundColor: '#ffffff' });
      const link = document.createElement('a');
      link.download = `registration-qr-${data.slug}.png`;
      link.href = png;
      link.click();
    } catch {
      toast.error('Could not download the QR code');
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" nativeButton={false} render={<Link href="/hospital/settings" />} aria-label="Back to settings">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="font-headline text-xl font-bold">Registration Form (QR)</h1>
            <p className="font-label text-sm text-on-surface-variant">
              New patients scan the QR code, fill this in and confirm their mobile number with a code. They get their UHID; there is no booking.
            </p>
          </div>
        </div>
        <Button onClick={() => void onSave()} disabled={!dirty || save.isPending}>
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <section className="rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
              <label className="flex items-center justify-between gap-4">
                <span>
                  <span className="block font-headline font-bold">Take registrations from the QR code</span>
                  <span className="block text-sm text-on-surface-variant">
                    {enabled ? 'On: the QR code opens the form below.' : 'Off: the QR code says to register at the front desk.'}
                  </span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Take registrations from the QR code"
                  className="h-5 w-9 accent-primary"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
              </label>
            </section>

            <section className="rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
              <h2 className="font-headline font-bold">Fields</h2>
              <p className="mb-3 text-sm text-on-surface-variant">
                First and last name, gender and the mobile number are always asked. The mobile number is confirmed with a code.
              </p>
              <div className="divide-y divide-surface-container">
                {data.fieldList.map((f) => (
                  <div key={f.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <p className="text-sm font-medium">{f.label}</p>
                      <p className="text-xs text-on-surface-variant">{f.group}</p>
                    </div>
                    <div role="radiogroup" aria-label={f.label} className="flex overflow-hidden rounded-lg border border-surface-container">
                      {MODES.map((m) => (
                        <button
                          key={m.value}
                          type="button"
                          role="radio"
                          aria-checked={fields[f.key] === m.value}
                          onClick={() => setFields({ ...fields, [f.key]: m.value })}
                          className={`px-3 py-1 text-xs ${
                            fields[f.key] === m.value ? 'bg-primary text-on-primary' : 'bg-transparent text-on-surface-variant hover:bg-surface-container-low'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-2 rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
              <Label htmlFor="consent-text" className="font-headline font-bold">
                Consent text
              </Label>
              <p className="text-sm text-on-surface-variant">Shown next to the consent tick box. It is saved with each patient who ticks it.</p>
              <Textarea
                id="consent-text"
                rows={4}
                maxLength={3000}
                value={consentText}
                disabled={fields.consent === 'hidden'}
                onChange={(e) => setConsentText(e.target.value)}
              />
            </section>

            <section className="rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
              <h2 className="flex items-center gap-2 font-headline font-bold">
                <QrCode className="h-4 w-4" /> QR code
              </h2>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <div ref={qrRef} className="rounded-xl border border-surface-container bg-white p-3">
                  <QRCodeSVG value={url} size={160} level="H" />
                  <p className="mt-2 max-w-[160px] text-center text-[11px] font-semibold text-slate-700">Scan to register at {data.hospitalName}</p>
                </div>
                <div className="space-y-2">
                  <p className="break-all font-mono text-xs text-on-surface-variant">{url}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => void downloadQr()}>
                      <Download className="h-4 w-4" /> Download PNG
                    </Button>
                    <Button size="sm" variant="outline" nativeButton={false} render={<a href={url} target="_blank" rel="noreferrer" />}>
                      <ExternalLink className="h-4 w-4" /> Open the form
                    </Button>
                  </div>
                  {!data.enabled && <p className="text-xs text-amber-700">The form is off, so the QR code shows &ldquo;register at the front desk&rdquo; until you switch it on and save.</p>}
                </div>
              </div>
            </section>

            {data.updatedAt && (
              <p className="text-xs text-on-surface-variant">
                Last saved {formatDateTime(data.updatedAt)}
                {data.updatedByName ? ` by ${data.updatedByName}` : ''}.
              </p>
            )}
          </div>

          <div>
            <p className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Phone preview</p>
            <div className="mx-auto w-[360px] rounded-[2.5rem] border-[10px] border-slate-800 bg-slate-100 shadow-xl" data-testid="phone-preview">
              <div className="h-[640px] overflow-y-auto rounded-[1.8rem] bg-white p-5">
                <div className="mb-4 text-center">
                  <p className="font-bold text-slate-900">{data.hospitalName}</p>
                  <p className="text-xs text-slate-600">New patient registration</p>
                </div>
                <SelfRegistrationForm config={{ hospitalName: data.hospitalName, fields, consentText }} mode="preview" />
              </div>
            </div>
          </div>
        </div>
    </>
  );
}
