import type { ComputeFn } from './types';
import { digit, PHQ_KEYS } from './shared';

export const psychiatryCompute: Record<string, ComputeFn> = {
  phq9Total: (v) => PHQ_KEYS.reduce((sum, k) => sum + digit(v[k]), 0),
  phq9Severity: (v) => {
    const t = PHQ_KEYS.reduce((sum, k) => sum + digit(v[k]), 0);
    if (t >= 20) return 'Severe';
    if (t >= 15) return 'Moderately severe';
    if (t >= 10) return 'Moderate';
    if (t >= 5) return 'Mild';
    return 'Minimal';
  },
};
