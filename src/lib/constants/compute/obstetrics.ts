import type { ComputeFn } from './types';
import { unwrap } from './shared';

const parseDate = (v: unknown): Date | null => {
  const s = String(unwrap(v) ?? '').trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

const fmt = (d: Date): string =>
  d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

const DAY = 86400000;

export const obstetricsCompute: Record<string, ComputeFn> = {
  // EDD (Naegele) = LMP + 280d + (cycle − 28); a 1st-tri CRL override wins.
  edd: (v) => {
    const override = parseDate(v.crlEddOverride);
    if (override) return fmt(override);
    const lmp = parseDate(v.lmpDate);
    if (!lmp) return '';
    const cycle = Number(unwrap(v.cycleLength));
    const adj = Number.isNaN(cycle) ? 0 : cycle - 28;
    return fmt(new Date(lmp.getTime() + (280 + adj) * DAY));
  },
  // POG = weeks + days from LMP to today → "Xw + Yd".
  pog: (v) => {
    const lmp = parseDate(v.lmpDate);
    if (!lmp) return '';
    const days = Math.floor((Date.now() - lmp.getTime()) / DAY);
    if (days < 0) return '';
    return `${Math.floor(days / 7)}w + ${days % 7}d`;
  },
  // Trimester: 1st <14w · 2nd <28w · 3rd ≥28w.
  trimester: (v) => {
    const lmp = parseDate(v.lmpDate);
    if (!lmp) return '';
    const weeks = Math.floor((Date.now() - lmp.getTime()) / DAY / 7);
    if (weeks < 0) return '';
    if (weeks < 14) return '1st Trimester';
    if (weeks < 28) return '2nd Trimester';
    return '3rd Trimester';
  },
  // Anemia (Hb): Severe <7 · Moderate 7–9.9 · Mild 10–10.9 · Normal ≥11.
  anemiaInterpretation: (v) => {
    const hb = Number(unwrap(v.maternalHb));
    if (Number.isNaN(hb) || String(unwrap(v.maternalHb) ?? '') === '') return '';
    if (hb < 7) return 'Severe Anemia (<7 g/dL)';
    if (hb < 10) return 'Moderate Anemia (7–9.9 g/dL)';
    if (hb < 11) return 'Mild Anemia (10–10.9 g/dL)';
    return 'Normal (≥11 g/dL)';
  },
  // GDM (DIPSI 2-hr): Overt ≥200 · GDM ≥140 · Normal <140.
  gdmInterpretation: (v) => {
    const g = Number(unwrap(v.dipsiGlucose));
    if (Number.isNaN(g) || String(unwrap(v.dipsiGlucose) ?? '') === '') return '';
    if (g >= 200) return 'Overt Diabetes (≥200 mg/dL)';
    if (g >= 140) return 'GDM (≥140 mg/dL)';
    return 'Normal (<140 mg/dL)';
  },
};
