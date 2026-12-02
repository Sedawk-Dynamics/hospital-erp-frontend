import type { ComputeFn } from './types';
import { unwrap } from './shared';

export const nephrologyCompute: Record<string, ComputeFn> = {
  acrStage: (v) => {
    const acr = Number(unwrap(v.spotUrineAcr));
    if (Number.isNaN(acr) || String(unwrap(v.spotUrineAcr) ?? '') === '') return '';
    if (acr < 30) return 'A1 (<30 mg/g) — Normal to mildly increased';
    if (acr <= 300) return 'A2 (30–300 mg/g) — Moderately increased';
    return 'A3 (>300 mg/g) — Severely increased';
  },
  fenaPercent: (v) => {
    const uNa = Number(unwrap(v.urineNa));
    const sCr = Number(unwrap(v.serumCreatinine));
    const sNa = Number(unwrap(v.serumNa));
    const uCr = Number(unwrap(v.urineCr));
    if (
      Number.isNaN(uNa) || Number.isNaN(sCr) || Number.isNaN(sNa) || Number.isNaN(uCr) ||
      sNa <= 0 || uCr <= 0
    )
      return '';
    const fena = ((uNa * sCr) / (sNa * uCr)) * 100;
    const label = fena < 1 ? 'Pre-renal' : fena <= 2 ? 'Indeterminate' : 'ATN (intrinsic)';
    return `${fena.toFixed(1)}% — ${label}`;
  },
  caPo4Product: (v) => {
    const ca = Number(unwrap(v.calcium));
    const po4 = Number(unwrap(v.phosphate));
    if (Number.isNaN(ca) || Number.isNaN(po4)) return '';
    return +(ca * po4).toFixed(1);
  },
};
