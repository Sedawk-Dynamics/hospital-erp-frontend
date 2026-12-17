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
  // Narrative interpretation of FENa% band (pre-renal vs indeterminate vs ATN).
  fenaInterpretation: (v) => {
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
    if (fena < 1)
      return 'FENa <1.0%: Suggestive of Pre-Renal Azotemia / Volume Depletion (sodium-avid intact tubules).';
    if (fena <= 2)
      return 'FENa 1.0–2.0%: Indeterminate — correlate with urine microscopy & diuretic exposure (use FEUrea if on loop diuretics).';
    return 'FENa >2.0%: Suggestive of Intrinsic Renal AKI / Acute Tubular Necrosis (ATN).';
  },
  caPo4Product: (v) => {
    const ca = Number(unwrap(v.calcium));
    const po4 = Number(unwrap(v.phosphate));
    if (Number.isNaN(ca) || Number.isNaN(po4)) return '';
    return +(ca * po4).toFixed(1);
  },
  // Interdialytic weight change = pre-HD weight − post-HD weight (kg).
  weightDelta: (v) => {
    const pre = Number(unwrap(v.preHdWeight));
    const post = Number(unwrap(v.postHdWeight));
    if (Number.isNaN(pre) || Number.isNaN(post)) return '';
    return { value: +(pre - post).toFixed(1), unit: 'kg' };
  },
  // Urea Reduction Ratio = (pre-BUN − post-BUN) ÷ pre-BUN × 100 (%).
  urrPercent: (v) => {
    const pre = Number(unwrap(v.preHdBun));
    const post = Number(unwrap(v.postHdBun));
    if (Number.isNaN(pre) || Number.isNaN(post) || pre <= 0) return '';
    return { value: +(((pre - post) / pre) * 100).toFixed(1), unit: '%' };
  },
  // Daugirdas 2nd-gen spKt/V = −ln(R − 0.008·t) + (4 − 3.5·R)·(UF/W)
  //   R  = post-BUN ÷ pre-BUN
  //   t  = session duration (hours)
  //   UF = fluid removed (L) = pre-HD − post-HD weight (kg)
  //   W  = post-HD weight (kg)
  spKtV: (v) => {
    const preBun = Number(unwrap(v.preHdBun));
    const postBun = Number(unwrap(v.postHdBun));
    const t = Number(unwrap(v.sessionDurationHours));
    const preWt = Number(unwrap(v.preHdWeight));
    const postWt = Number(unwrap(v.postHdWeight));
    if (
      Number.isNaN(preBun) || Number.isNaN(postBun) || Number.isNaN(t) ||
      Number.isNaN(preWt) || Number.isNaN(postWt) ||
      preBun <= 0 || postWt <= 0
    )
      return '';
    const R = postBun / preBun;
    const uf = preWt - postWt;
    const inner = R - 0.008 * t;
    if (inner <= 0) return ''; // ln() undefined for non-positive argument
    const ktv = -Math.log(inner) + (4 - 3.5 * R) * (uf / postWt);
    return +ktv.toFixed(2);
  },
  // UF achieved (%) = actual UF ÷ targeted UF goal × 100.
  ufAchieved: (v) => {
    const actual = Number(unwrap(v.actualUfAchieved));
    const target = Number(unwrap(v.targetedUfGoal));
    if (Number.isNaN(actual) || Number.isNaN(target) || target <= 0) return '';
    return { value: +((actual / target) * 100).toFixed(1), unit: '%' };
  },
  // HD adequacy verdict: Adequate if spKt/V ≥ 1.2 AND URR ≥ 65%.
  hdAdequacy: (v) => {
    const ktv = Number(unwrap(v.spKtV));
    const urr = Number(unwrap(v.urrPercent));
    if (Number.isNaN(ktv) || Number.isNaN(urr)) return '';
    return ktv >= 1.2 && urr >= 65 ? 'Adequate' : 'Inadequate';
  },
};
