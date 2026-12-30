// How a patient search result is described to the desk (gap 031): why it
// matched, and the facts that tell two people of one name apart.

import { formatAge, formatDate } from '@/lib/date-utils';
import type { PatientMatchedBy } from '@/types';

export interface MatchLabel {
  text: string;
  /** Said on hover: what the badge means and what to do about it. */
  hint: string;
  tone: 'amber' | 'blue' | 'green';
}

/**
 * The badge beside a result, or null when the row already shows why it matched
 * (its name, MRN or phone is right there).
 */
export function matchLabel(matchedBy?: PatientMatchedBy | null, oldMrn?: string | null): MatchLabel | null {
  switch (matchedBy) {
    case 'similar_name':
      return {
        text: 'Similar name',
        hint: 'Spelt differently from what you typed. Check the age, phone and last visit before choosing.',
        tone: 'amber',
      };
    case 'old_mrn':
      return {
        text: oldMrn ? `Old MRN ${oldMrn}` : 'Old MRN',
        hint: 'That MRN belonged to a duplicate record that was merged into this one.',
        tone: 'blue',
      };
    case 'abha':
      return { text: 'ABHA match', hint: 'Found by ABHA number.', tone: 'green' };
    default:
      return null;
  }
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

/**
 * "34 yrs · Female · 9810028002 · Last visit 09/11/2026". Leave out the phone
 * where the row already shows it, and the last visit where it is not known
 * (a patient registered at another hospital).
 */
export function patientFacts(
  p: { dateOfBirth?: string | null; gender?: string | null; phone?: string | null; lastVisitAt?: string | null },
  opts: { phone?: boolean; lastVisit?: boolean } = {},
): string {
  const parts: string[] = [];
  if (p.dateOfBirth) parts.push(formatAge(p.dateOfBirth));
  if (p.gender) parts.push(capitalise(p.gender));
  if (opts.phone !== false && p.phone) parts.push(p.phone);
  if (opts.lastVisit !== false) parts.push(p.lastVisitAt ? `Last visit ${formatDate(p.lastVisitAt)}` : 'No visits yet');
  return parts.join(' · ');
}

/** Two letters for an avatar with no photo. */
export function initialsOf(p: { firstName?: string | null; lastName?: string | null }): string {
  return `${p.firstName?.[0] ?? '?'}${p.lastName?.[0] ?? ''}`.toUpperCase();
}

/** Where "Register new patient" goes from an empty search: the desk, with the form open. */
export const REGISTER_NEW_PATIENT_HREF = '/hospital/front-desk?register=1';
