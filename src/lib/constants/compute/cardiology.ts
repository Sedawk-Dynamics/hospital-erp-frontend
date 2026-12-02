import type { ComputeFn } from './types';
import { unwrap } from './shared';

export const cardiologyCompute: Record<string, ComputeFn> = {
  hfPhenotype: (v) => {
    const lvef = Number(unwrap(v.lvef));
    if (Number.isNaN(lvef) || String(unwrap(v.lvef) ?? '') === '') return '';
    if (lvef <= 40) return 'HFrEF (reduced EF)';
    if (lvef <= 49) return 'HFmrEF (mildly reduced EF)';
    return 'HFpEF (preserved EF)';
  },
  // QTc (Bazett) = QT ÷ √RR, RR = 60 ÷ HR (seconds).
  qtcBazett: (v) => {
    const qt = Number(unwrap(v.qtUncorrected));
    const hr = Number(unwrap(v.ventricularRate));
    if (Number.isNaN(qt) || Number.isNaN(hr) || hr <= 0 || qt <= 0) return '';
    const rr = 60 / hr;
    return Math.round(qt / Math.sqrt(rr));
  },
};
