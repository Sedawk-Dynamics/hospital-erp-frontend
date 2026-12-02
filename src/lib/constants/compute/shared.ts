// Shared helpers used across the per-speciality compute blocks.

export const digit = (v: unknown): number => Number(String(v ?? '').trim().charAt(0)) || 0;

export const unwrap = (v: unknown): unknown =>
  v && typeof v === 'object' && 'value' in v ? (v as { value: unknown }).value : v;

// True when a direct ESS override value has been entered (non-empty).
export const ESS_OVERRIDE_SET = (v: Record<string, unknown>): boolean => {
  const o = unwrap(v.essOverride);
  return o !== '' && o !== null && o !== undefined && !Number.isNaN(Number(o));
};

export const PHQ_KEYS = [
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
