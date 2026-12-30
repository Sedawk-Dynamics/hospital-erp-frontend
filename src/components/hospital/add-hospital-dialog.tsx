'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useCreateHospital } from '@/hooks/use-hospitals';
import type { CreateHospitalData, MyHospital } from '@/types';

// Gap #002: an owner adds a hospital on their own, up to their plan's limit,
// with no super admin approval. The new hospital is live at once.

type Field = keyof Required<CreateHospitalData>;

const FIELDS: Array<{ key: Field; label: string; placeholder?: string; max: number; type?: string; wide?: boolean }> = [
  { key: 'name', label: 'Hospital name *', placeholder: 'City General Hospital', max: 255, wide: true },
  { key: 'address', label: 'Address', max: 500, wide: true },
  { key: 'city', label: 'City', max: 100 },
  { key: 'state', label: 'State', max: 100 },
  { key: 'country', label: 'Country', max: 100 },
  { key: 'phone', label: 'Phone', placeholder: '+91 98765 43210', max: 20, type: 'tel' },
  { key: 'email', label: 'Email', placeholder: 'admin@hospital.com', max: 255, type: 'email', wide: true },
  { key: 'licenseNumber', label: 'Licence number', max: 100 },
  { key: 'hfrId', label: 'HFR ID', placeholder: 'ABDM facility ID', max: 50 },
];

const EMPTY: Record<string, string> = { country: 'India' };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function problem(values: Record<string, string>): string | null {
  const name = (values.name ?? '').trim();
  if (name.length < 2) return 'Enter the hospital name (at least 2 characters).';
  const email = (values.email ?? '').trim();
  if (email && !EMAIL.test(email)) return 'Enter a valid email address, or leave it empty.';
  return null;
}

/** Only what was filled in, trimmed: an empty email would fail the server's check. */
function payload(values: Record<string, string>): CreateHospitalData {
  const out: Record<string, string> = {};
  for (const { key } of FIELDS) {
    const v = (values[key] ?? '').trim();
    if (v) out[key] = v;
  }
  return out as unknown as CreateHospitalData;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** How many the owner has and may have, for the line under the title. */
  current?: number;
  max?: number | null;
  onCreated: (hospital: MyHospital) => void;
}

export function AddHospitalDialog({ open, onOpenChange, current, max, onCreated }: Props) {
  const create = useCreateHospital();
  const [values, setValues] = useState<Record<string, string>>(EMPTY);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  const close = (next: boolean) => {
    if (create.isPending) return;
    if (!next) {
      setValues(EMPTY);
      setError(null);
    }
    onOpenChange(next);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid = problem(values);
    if (invalid) {
      setError({ message: invalid });
      return;
    }
    setError(null);
    try {
      const hospital = await create.mutateAsync(payload(values));
      setValues(EMPTY);
      onCreated(hospital);
      onOpenChange(false);
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { message?: string; code?: string } } })?.response?.data;
      setError({ message: data?.message || 'Could not add the hospital. Please try again.', code: data?.code });
    }
  };

  const usage =
    current !== undefined && max !== undefined && max !== null
      ? ` This will be hospital ${current + 1} of the ${max} your plan allows.`
      : '';

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle className="font-headline text-lg font-bold">Add a hospital</DialogTitle>
            <DialogDescription className="font-label text-sm text-on-surface-variant">
              It is ready to use as soon as you add it; no approval is needed.{usage}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4">
            {FIELDS.map(({ key, label, placeholder, max: maxLength, type, wide }) => (
              <div key={key} className={wide ? 'space-y-2 sm:col-span-2' : 'space-y-2'}>
                <Label
                  htmlFor={`add-hospital-${key}`}
                  className="font-label text-xs font-semibold text-on-surface-variant uppercase tracking-widest"
                >
                  {label}
                </Label>
                <Input
                  id={`add-hospital-${key}`}
                  type={type ?? 'text'}
                  maxLength={maxLength}
                  placeholder={placeholder}
                  value={values[key] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                  className="bg-surface-container-low border-none rounded-xl px-4 py-2.5 w-full font-label text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </div>
            ))}
          </div>

          {error && (
            <div role="alert" className="mb-4 rounded-xl bg-error-container px-4 py-3 font-label text-sm text-on-error-container">
              {error.message}
              {error.code === 'HOSPITAL_LIMIT_REACHED' && (
                <>
                  {' '}
                  <Link href="/manage-subscription" className="font-bold underline">Upgrade your plan</Link>
                </>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)} disabled={create.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={create.isPending}
              className="bg-primary text-white font-label font-bold text-sm px-6 rounded-xl"
            >
              {create.isPending ? 'Adding…' : 'Add hospital'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
