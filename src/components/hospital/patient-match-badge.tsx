'use client';

// The small pieces every patient search result uses (gap 031): the photo or
// initials, and a badge saying why an unexpected row matched.

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { initialsOf, matchLabel } from '@/lib/patient-match';
import type { PatientMatchedBy } from '@/types';

const TONES = {
  amber: 'border-amber-300 bg-amber-50 text-amber-800',
  blue: 'border-sky-300 bg-sky-50 text-sky-800',
  green: 'border-emerald-300 bg-emerald-50 text-emerald-800',
} as const;

export function PatientMatchBadge({
  matchedBy,
  oldMrn,
  className,
}: {
  matchedBy?: PatientMatchedBy | null;
  oldMrn?: string | null;
  className?: string;
}) {
  const label = matchLabel(matchedBy, oldMrn);
  if (!label) return null;
  return (
    <span
      title={label.hint}
      data-testid="patient-match-badge"
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none',
        TONES[label.tone],
        className,
      )}
    >
      {label.text}
    </span>
  );
}

export function PatientPhoto({
  patient,
  className,
}: {
  patient: { firstName?: string | null; lastName?: string | null; photoUrl?: string | null };
  className?: string;
}) {
  return (
    <Avatar className={cn('size-8', className)}>
      {patient.photoUrl && <AvatarImage src={patient.photoUrl} alt="" />}
      <AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">{initialsOf(patient)}</AvatarFallback>
    </Avatar>
  );
}
