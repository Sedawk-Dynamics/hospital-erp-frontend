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

export const SPECIALTY_COMPUTE: SpecialtyComputeMap = {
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
