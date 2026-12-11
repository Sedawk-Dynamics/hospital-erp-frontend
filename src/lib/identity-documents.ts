/**
 * ID proof and ABHA number rules for the registration form.
 *
 * Mirror of the backend's `src/shared/identity-documents.ts`: the form catches a
 * mistyped number before it is sent, the API refuses it if it gets through.
 * Change both together.
 */

export const ID_PROOF_TYPES = [
  { value: 'aadhaar', label: 'Aadhaar', placeholder: '2341 2341 2346' },
  { value: 'pan', label: 'PAN card', placeholder: 'ABCDE1234F' },
  { value: 'passport', label: 'Passport', placeholder: 'K1234567' },
  { value: 'voter_id', label: 'Voter ID', placeholder: 'ABC1234567' },
  { value: 'driving_licence', label: 'Driving licence', placeholder: 'MH1220110012345' },
  { value: 'other', label: 'Other ID', placeholder: 'ID number' },
] as const;

export type IdProofType = (typeof ID_PROOF_TYPES)[number]['value'];

export const ID_PROOF_VALUES = ID_PROOF_TYPES.map((t) => t.value) as [IdProofType, ...IdProofType[]];

export const idProofLabel = (type: IdProofType) => ID_PROOF_TYPES.find((t) => t.value === type)?.label ?? 'ID';

/** Upper case, without the spaces, hyphens, dots and slashes typed between groups. */
export function normaliseIdNumber(value: string): string {
  return value.replace(/[\s\-./]/g, '').toUpperCase();
}

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** Aadhaar's check digit: catches most single-digit typos and swapped neighbours. */
export function passesVerhoeff(digits: string): boolean {
  let c = 0;
  const reversed = digits.split('').reverse();
  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][Number(reversed[i])]];
  }
  return c === 0;
}

/** Why this ID number cannot be right for its type, or null when it can. */
export function idNumberProblem(type: IdProofType, raw: string): string | null {
  const number = normaliseIdNumber(raw);
  if (!number) return `Enter the ${idProofLabel(type)} number`;
  switch (type) {
    case 'aadhaar':
      if (!/^\d{12}$/.test(number)) return 'Aadhaar number must be 12 digits';
      if (/^[01]/.test(number)) return 'Aadhaar numbers never start with 0 or 1 — check the number';
      if (!passesVerhoeff(number)) return 'This is not a valid Aadhaar number — check for a mistyped digit';
      return null;
    case 'pan':
      return /^[A-Z]{5}\d{4}[A-Z]$/.test(number) ? null : 'PAN must be 5 letters, 4 digits and a letter (e.g. ABCDE1234F)';
    case 'passport':
      return /^[A-Z]\d{7}$/.test(number) ? null : 'Passport number must be a letter followed by 7 digits (e.g. K1234567)';
    case 'voter_id':
      return /^[A-Z]{3}\d{7}$/.test(number) ? null : 'Voter ID must be 3 letters followed by 7 digits (e.g. ABC1234567)';
    case 'driving_licence':
      return /^[A-Z]{2}[0-9A-Z]{8,18}$/.test(number)
        ? null
        : 'Driving licence number must start with the 2-letter state code (e.g. MH1220110012345)';
    case 'other':
      return /^[0-9A-Z]{3,50}$/.test(number) ? null : 'ID number must be 3 to 50 letters or digits';
  }
}

/** Why this cannot be an ABHA number, or null when it can. */
export function abhaProblem(value: string): string | null {
  return value.replace(/\D/g, '').length === 14 ? null : 'ABHA number must be 14 digits (e.g. 12-3456-7890-1234)';
}

/** Groups ABHA digits as they are typed: 12-3456-7890-1234. */
export function formatAbhaInput(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 14);
  return [d.slice(0, 2), d.slice(2, 6), d.slice(6, 10), d.slice(10, 14)].filter(Boolean).join('-');
}
