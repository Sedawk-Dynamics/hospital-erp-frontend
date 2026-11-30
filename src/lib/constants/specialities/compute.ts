export type ComputeFn = (values: Record<string, unknown>) => unknown;
export type SpecialtyComputeMap = Record<string, Record<string, ComputeFn>>;
export type CellTone = 'green' | 'amber' | 'red' | 'muted';
export type TableCellComputeFn = (row: Record<string, unknown>) => { text: string; tone: CellTone };

export type FieldAlertFn = (value: unknown) => { text: string; tone: CellTone } | null;

export const FIELD_ALERT: Record<string, FieldAlertFn> = {
  gbsScore: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const s = Number(value);
    if (Number.isNaN(s)) return null;
    if (s <= 1) return { text: 'GBS 0–1: Very low risk — safe for outpatient early UGIE.', tone: 'green' };
    if (s >= 2 && s <= 5)
      return {
        text: 'GBS 2–5: Admit for hemodynamic resuscitation & inpatient UGIE within 24 hours',
        tone: 'amber',
      };
    return {
      text: "GBS ≥6: >50% likelihood of endotherapy / transfusion — Urgent UGIE (<12h if variceal, <24h non-variceal).",
      tone: 'red',
    };
  },
};

export const TABLE_CELL_COMPUTE: Record<string, TableCellComputeFn> = {
  lateralization: (row) => {
    const r = String(row.rightLimb ?? '').trim();
    const l = String(row.leftLimb ?? '').trim();
    if (!r || !l) return { text: '—', tone: 'muted' };
    if (r === l) return { text: 'Symmetric', tone: 'green' };
    return { text: `Asymmetric (R ${r} vs L ${l})`, tone: 'amber' };
  },
};

const digit = (v: unknown): number => Number(String(v ?? '').trim().charAt(0)) || 0;
const numOf = (v: unknown): number => Number(String(v ?? '').replace(/\D/g, '')) || 0;
const n = (v: unknown): number => Number(v) || 0;
const lastDigit = (v: unknown): number => {
  const m = String(v ?? '').match(/\d(?!.*\d)/);
  return m ? Number(m[0]) : 0;
};


const PHQ_KEYS = [
  'phqAnhedonia',
  'phqDepressed',
  'phqSleep',
  'phqFatigue',
  'phqAppetite',
  'phqGuilt',
  'phqConcentration',
  'phqPsychomotor',
  'phqSelfHarm',
];

const NIHSS_KEYS = [
  'nihss1a', 'nihss1b', 'nihss1c', 'nihss2', 'nihss3', 'nihss4', 'nihss5a',
  'nihss5b', 'nihss6a', 'nihss6b', 'nihss7', 'nihss8', 'nihss9', 'nihss10', 'nihss11',
];

/** Unwrap a value stored as `{ value, unit }` (unit fields) → its number. */
const unwrap = (v: unknown): number => {
  if (v && typeof v === 'object' && 'value' in v) return Number((v as { value: unknown }).value) || 0;
  return Number(v) || 0;
};
/** Is a unit/number field actually filled? */
const filled = (v: unknown): boolean => {
  const inner = v && typeof v === 'object' && 'value' in v ? (v as { value: unknown }).value : v;
  return inner !== '' && inner !== null && inner !== undefined;
};
/** Wrap a computed number so a unit-bearing field renders it correctly. */
const withUnit = (value: number, unit: string) => ({ value, unit });
const round = (x: number, dp = 0) => Number(x.toFixed(dp));

export const SPECIALTY_COMPUTE: SpecialtyComputeMap = {
  neurology_neurosurgery: {
    gcsTotal: (v) => {
      if (!v.gcsEye || !v.gcsVerbal || !v.gcsMotor) return undefined;
      return numOf(v.gcsEye) + numOf(v.gcsVerbal) + numOf(v.gcsMotor);
    },
    // NIHSS = sum of all 15 items.
    nihssTotal: (v) => NIHSS_KEYS.reduce((sum, k) => sum + n(v[k]), 0),
    // ABCD² = 3 checkboxes (+1 each) + clinical dropdown (0–2) + duration dropdown (0–2).
    abcdTotal: (v) =>
      (v.abcdAge ? 1 : 0) +
      (v.abcdBp ? 1 : 0) +
      (v.abcdDiabetes ? 1 : 0) +
      lastDigit(v.abcdClinical) +
      lastDigit(v.abcdDuration),

    // Status-epilepticus weight-based ASM loading doses (mg), each capped.
    doseLorazepam: (v) =>
      filled(v.seWeight) ? withUnit(round(Math.min(unwrap(v.seWeight) * 0.1, 4), 1), 'mg') : undefined,
    doseLevetiracetam: (v) =>
      filled(v.seWeight) ? withUnit(round(Math.min(unwrap(v.seWeight) * 60, 4500)), 'mg') : undefined,
    dosePhenytoin: (v) =>
      filled(v.seWeight) ? withUnit(round(Math.min(unwrap(v.seWeight) * 20, 1500)), 'mg') : undefined,
    doseValproate: (v) =>
      filled(v.seWeight) ? withUnit(round(Math.min(unwrap(v.seWeight) * 40, 3000)), 'mg') : undefined,
  },
  gastroenterology_liver: {
    // Boston Bowel Prep Scale = Right + Transverse + Left (0–9).
    bbpsTotal: (v) => n(v.bbpsRight) + n(v.bbpsTransverse) + n(v.bbpsLeft),
    // BISAP = number of the 5 criteria checked (0–5).
    bisapTotal: (v) =>
      (v.bisapBun ? 1 : 0) +
      (v.bisapMentalStatus ? 1 : 0) +
      (v.bisapSirs ? 1 : 0) +
      (v.bisapAge ? 1 : 0) +
      (v.bisapPleuralEffusion ? 1 : 0),
  },
  psychiatry_mental_health: {
    phq9Total: (v) => PHQ_KEYS.reduce((sum, k) => sum + digit(v[k]), 0),
    phq9Severity: (v) => {
      const t = PHQ_KEYS.reduce((sum, k) => sum + digit(v[k]), 0);
      if (t >= 20) return 'Severe';
      if (t >= 15) return 'Moderately severe';
      if (t >= 10) return 'Moderate';
      if (t >= 5) return 'Mild';
      return 'Minimal';
    },
  },
};
