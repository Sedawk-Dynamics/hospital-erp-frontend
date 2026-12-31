'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import { FIXED_PATIENT_CODE } from '@/lib/patient-auth';
import type { FieldMode, FieldSettings, SelfRegFieldKey } from '@/hooks/use-self-registration';

// Item 025: the form a patient fills in from the hospital's QR code. The same
// component renders the phone-sized preview in Settings (mode="preview"), where
// nothing is sent.

export interface PublicFormConfig {
  hospitalName: string;
  logoUrl?: string | null;
  fields: FieldSettings;
  consentText: string;
  idProofTypes?: readonly string[];
}

export const ID_PROOF_LABELS: Record<string, string> = {
  aadhaar: 'Aadhaar',
  pan: 'PAN card',
  passport: 'Passport',
  voter_id: 'Voter ID',
  driving_licence: 'Driving licence',
  other: 'Other ID',
};

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const DEFAULT_ID_TYPES = ['aadhaar', 'pan', 'passport', 'voter_id', 'driving_licence'];

export interface Answers {
  firstName: string;
  lastName: string;
  gender: string;
  phone: string;
  dateOfBirth: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  bloodGroup: string;
  idProofType: string;
  idProofNumber: string;
  abhaNumber: string;
  consent: boolean;
  insuranceCompany: string;
  insurancePolicyNumber: string;
}

const EMPTY: Answers = {
  firstName: '', lastName: '', gender: '', phone: '', dateOfBirth: '', email: '', address: '', city: '',
  state: '', zipCode: '', bloodGroup: '', idProofType: '', idProofNumber: '', abhaNumber: '', consent: false,
  insuranceCompany: '', insurancePolicyNumber: '',
};

/** The same checks the server makes, so the patient hears about a gap before asking for a code. */
export function missingAnswers(fields: FieldSettings, a: Answers): Record<string, string> {
  const e: Record<string, string> = {};
  const need = (k: SelfRegFieldKey) => fields[k] === 'required';
  if (!a.firstName.trim()) e.firstName = 'Enter your first name';
  if (!a.lastName.trim()) e.lastName = 'Enter your last name';
  if (!a.gender) e.gender = 'Choose your gender';
  if (a.phone.replace(/\D/g, '').length < 10) e.phone = 'Enter your 10-digit mobile number';
  if (need('dateOfBirth') && !a.dateOfBirth) e.dateOfBirth = 'Enter your date of birth';
  if (need('email') && !a.email.trim()) e.email = 'Enter your email';
  if (need('address') && (!a.address.trim() || !a.city.trim())) e.address = 'Enter your address and city';
  if (need('bloodGroup') && !a.bloodGroup) e.bloodGroup = 'Choose your blood group';
  if (need('idProof') && (!a.idProofType || !a.idProofNumber.trim())) e.idProof = 'Choose your ID proof and enter its number';
  if (need('abhaNumber') && !a.abhaNumber.trim()) e.abhaNumber = 'Enter your ABHA number';
  if (need('consent') && !a.consent) e.consent = 'Tick the box to give your consent';
  if (need('insurance') && (!a.insuranceCompany.trim() || !a.insurancePolicyNumber.trim())) {
    e.insurance = 'Enter your insurance company and policy number';
  }
  return e;
}

/** What is sent: only the fields the hospital shows. */
function payload(fields: FieldSettings, a: Answers, otp: string) {
  const shown = (k: SelfRegFieldKey) => fields[k] !== 'hidden';
  const t = (v: string) => (v.trim() ? v.trim() : undefined);
  return {
    phone: a.phone,
    otp,
    firstName: a.firstName.trim(),
    lastName: a.lastName.trim(),
    gender: a.gender,
    ...(shown('dateOfBirth') && { dateOfBirth: t(a.dateOfBirth) }),
    ...(shown('email') && { email: t(a.email) }),
    ...(shown('address') && { address: t(a.address), city: t(a.city), state: t(a.state), zipCode: t(a.zipCode) }),
    ...(shown('bloodGroup') && { bloodGroup: t(a.bloodGroup) }),
    ...(shown('idProof') && { idProofType: t(a.idProofType), idProofNumber: t(a.idProofNumber) }),
    ...(shown('abhaNumber') && { abhaNumber: t(a.abhaNumber) }),
    ...(shown('consent') && { consent: a.consent }),
    ...(shown('insurance') && { insuranceCompany: t(a.insuranceCompany), insurancePolicyNumber: t(a.insurancePolicyNumber) }),
  };
}

const apiBase = () => process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.message || 'Something went wrong. Please try again.') as Error & {
      code?: string;
      fields?: Record<string, string>;
    };
    err.code = json?.code ?? json?.error?.code;
    err.fields = json?.details?.fields ?? json?.error?.details?.fields;
    throw err;
  }
  return json.data as T;
}

interface Receipt {
  channel: 'sms' | 'whatsapp' | 'email' | 'fixed';
  sentTo: string;
  expiresInSeconds: number;
}

interface Registered {
  mrn: string;
  name: string;
  hospitalName: string;
}

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100';

function Field({
  label,
  mode = 'required',
  error,
  children,
}: {
  label: string;
  mode?: FieldMode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-slate-700">
        {label}
        {mode === 'required' ? <span className="text-red-600"> *</span> : <span className="font-normal text-slate-400"> (optional)</span>}
      </span>
      {children}
      {error && (
        <span role="alert" className="block text-xs text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}

export function SelfRegistrationForm({
  config,
  slug,
  mode = 'live',
}: {
  config: PublicFormConfig;
  slug?: string;
  mode?: 'live' | 'preview';
}) {
  const preview = mode === 'preview';
  const { fields } = config;
  const shown = (k: SelfRegFieldKey) => fields[k] !== 'hidden';
  const [a, setA] = useState<Answers>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<'details' | 'code' | 'done'>('details');
  const [otp, setOtp] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<Registered | null>(null);

  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA((prev) => ({ ...prev, [k]: v }));

  const sendCode = async () => {
    setProblem(null);
    const missing = missingAnswers(fields, a);
    setErrors(missing);
    if (Object.keys(missing).length > 0 || preview || !slug) return;
    setBusy(true);
    try {
      setReceipt(await post<Receipt>(`/self-registration/public/${encodeURIComponent(slug)}/code`, { phone: a.phone }));
      setOtp('');
      setStep('code');
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const register = async () => {
    if (!slug) return;
    setProblem(null);
    if (!/^\d{4,8}$/.test(otp)) {
      setProblem('Enter the code');
      return;
    }
    setBusy(true);
    try {
      setDone(await post<Registered>(`/self-registration/public/${encodeURIComponent(slug)}/register`, payload(fields, a, otp)));
      setStep('done');
    } catch (err) {
      const e = err as Error & { code?: string; fields?: Record<string, string> };
      if (e.fields) {
        setErrors(e.fields);
        setStep('details');
      }
      setProblem(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done' && done) {
    return (
      <div className="space-y-4 text-center" data-testid="self-reg-done">
        <CheckCircle2 className="mx-auto h-12 w-12 text-teal-600" />
        <div>
          <h2 className="text-lg font-bold text-slate-900">You are registered</h2>
          <p className="text-sm text-slate-600">
            Welcome, {done.name}. {done.hospitalName} has your details.
          </p>
        </div>
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">Your UHID</p>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-900" data-testid="self-reg-uhid">
            {done.mrn}
          </p>
          <p className="mt-2 text-xs text-teal-800">Show this number at the front desk, or keep a screenshot of it.</p>
        </div>
        <a
          href="/login"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Smartphone className="h-4 w-4" /> Download the patient app
        </a>
        <p className="text-xs text-slate-500">Sign in to the app with this mobile number to see your visits and reports.</p>
      </div>
    );
  }

  if (step === 'code') {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
          <span>
            {receipt?.channel === 'fixed' ? (
              <>
                Use code <b>{FIXED_PATIENT_CODE}</b> to confirm your mobile number.
              </>
            ) : (
              <>
                We sent a code to <b>{receipt?.sentTo}</b>. It expires in {Math.round((receipt?.expiresInSeconds ?? 300) / 60)}{' '}
                minutes.
              </>
            )}
          </span>
        </div>
        <Field label="Verification code" error={problem ?? undefined}>
          <input
            className={`${inputCls} tracking-[0.3em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Verification code"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
            onKeyDown={(e) => e.key === 'Enter' && void register()}
          />
        </Field>
        <button
          type="button"
          onClick={() => void register()}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Confirm and register
        </button>
        <button type="button" onClick={() => setStep('details')} className="w-full text-xs text-slate-500 underline">
          Change my details
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="First name" error={errors.firstName}>
          <input className={inputCls} aria-label="First name" value={a.firstName} onChange={(e) => set('firstName', e.target.value)} />
        </Field>
        <Field label="Last name" error={errors.lastName}>
          <input className={inputCls} aria-label="Last name" value={a.lastName} onChange={(e) => set('lastName', e.target.value)} />
        </Field>
      </div>
      <Field label="Gender" error={errors.gender}>
        <select className={inputCls} aria-label="Gender" value={a.gender} onChange={(e) => set('gender', e.target.value)}>
          <option value="">Choose</option>
          <option value="female">Female</option>
          <option value="male">Male</option>
          <option value="other">Other</option>
          <option value="prefer_not_to_say">Prefer not to say</option>
        </select>
      </Field>
      <Field label="Mobile number" error={errors.phone}>
        <input
          className={inputCls}
          aria-label="Mobile number"
          inputMode="tel"
          placeholder="10-digit mobile number"
          value={a.phone}
          onChange={(e) => set('phone', e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 16))}
        />
      </Field>

      {shown('dateOfBirth') && (
        <Field label="Date of birth" mode={fields.dateOfBirth} error={errors.dateOfBirth}>
          <input type="date" className={inputCls} aria-label="Date of birth" value={a.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} />
        </Field>
      )}
      {shown('email') && (
        <Field label="Email" mode={fields.email} error={errors.email}>
          <input type="email" className={inputCls} aria-label="Email" value={a.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
      )}
      {shown('address') && (
        <Field label="Address" mode={fields.address} error={errors.address}>
          <div className="space-y-2">
            <input className={inputCls} aria-label="Street address" placeholder="House, street, area" value={a.address} onChange={(e) => set('address', e.target.value)} />
            <div className="grid grid-cols-3 gap-2">
              <input className={inputCls} aria-label="City" placeholder="City" value={a.city} onChange={(e) => set('city', e.target.value)} />
              <input className={inputCls} aria-label="State" placeholder="State" value={a.state} onChange={(e) => set('state', e.target.value)} />
              <input className={inputCls} aria-label="PIN code" placeholder="PIN" inputMode="numeric" value={a.zipCode} onChange={(e) => set('zipCode', e.target.value)} />
            </div>
          </div>
        </Field>
      )}
      {shown('bloodGroup') && (
        <Field label="Blood group" mode={fields.bloodGroup} error={errors.bloodGroup}>
          <select className={inputCls} aria-label="Blood group" value={a.bloodGroup} onChange={(e) => set('bloodGroup', e.target.value)}>
            <option value="">Choose</option>
            {BLOOD_GROUPS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </Field>
      )}
      {shown('idProof') && (
        <Field label="ID proof" mode={fields.idProof} error={errors.idProof}>
          <div className="grid grid-cols-5 gap-2">
            <select className={`${inputCls} col-span-2`} aria-label="ID proof type" value={a.idProofType} onChange={(e) => set('idProofType', e.target.value)}>
              <option value="">Type</option>
              {(config.idProofTypes ?? DEFAULT_ID_TYPES).map((t) => (
                <option key={t} value={t}>
                  {ID_PROOF_LABELS[t] ?? t}
                </option>
              ))}
            </select>
            <input className={`${inputCls} col-span-3`} aria-label="ID proof number" placeholder="Number" value={a.idProofNumber} onChange={(e) => set('idProofNumber', e.target.value)} />
          </div>
        </Field>
      )}
      {shown('abhaNumber') && (
        <Field label="ABHA number" mode={fields.abhaNumber} error={errors.abhaNumber}>
          <input className={inputCls} aria-label="ABHA number" placeholder="14 digits" inputMode="numeric" value={a.abhaNumber} onChange={(e) => set('abhaNumber', e.target.value)} />
        </Field>
      )}
      {shown('insurance') && (
        <Field label="Insurance" mode={fields.insurance} error={errors.insurance}>
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} aria-label="Insurance company" placeholder="Company" value={a.insuranceCompany} onChange={(e) => set('insuranceCompany', e.target.value)} />
            <input className={inputCls} aria-label="Policy number" placeholder="Policy number" value={a.insurancePolicyNumber} onChange={(e) => set('insurancePolicyNumber', e.target.value)} />
          </div>
        </Field>
      )}
      {shown('consent') && (
        <div className="space-y-1">
          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input type="checkbox" className="mt-0.5" aria-label="I give my consent" checked={a.consent} onChange={(e) => set('consent', e.target.checked)} />
            <span>
              {config.consentText}
              {fields.consent === 'required' && <span className="text-red-600"> *</span>}
            </span>
          </label>
          {errors.consent && (
            <span role="alert" className="block text-xs text-red-600">
              {errors.consent}
            </span>
          )}
        </div>
      )}

      {problem && (
        <p role="alert" className="rounded-lg bg-red-50 p-2 text-xs text-red-700">
          {problem}
        </p>
      )}
      <button
        type="button"
        onClick={() => void sendCode()}
        disabled={busy || preview}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send code to my phone
      </button>
      <p className="text-center text-[11px] text-slate-500">
        {preview ? 'Preview: nothing is sent from here.' : 'This only registers you. To book a visit, call or come to the front desk.'}
      </p>
    </div>
  );
}
