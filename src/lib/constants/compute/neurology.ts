import type { ComputeFn } from './types';
import { unwrap } from './shared';

export const neurologyCompute: Record<string, ComputeFn> = {
  // Tenecteplase = min(25, wt × 0.25) mg
  tenecteplaseDose: (v) => {
    const wt = Number(unwrap(v.patientWeight));
    if (!wt || Number.isNaN(wt)) return '';
    return +Math.min(25, wt * 0.25).toFixed(1);
  },
  // Alteplase = min(90, wt × 0.9) mg → shown as 10% bolus + 90% infusion
  alteplaseDose: (v) => {
    const wt = Number(unwrap(v.patientWeight));
    if (!wt || Number.isNaN(wt)) return '';
    const total = +Math.min(90, wt * 0.9).toFixed(1);
    const bolus = +(total * 0.1).toFixed(1);
    const infusion = +(total - bolus).toFixed(1);
    return `${total} mg (${bolus} mg bolus + ${infusion} mg infusion)`;
  },
  // Mismatch Ratio = Penumbra (Tmax >6s) ÷ Core (CBF <30%)
  rapidMismatchRatio: (v) => {
    const penumbra = Number(unwrap(v.penumbraTmax));
    const core = Number(unwrap(v.coreInfarct));
    if (!core || Number.isNaN(core) || Number.isNaN(penumbra)) return '';
    return +(penumbra / core).toFixed(1);
  },
  // Status epilepticus ASM loading doses (capped) — driven by seWeight
  doseLorazepam: (v) => {
    const wt = Number(unwrap(v.seWeight));
    if (!wt || Number.isNaN(wt)) return '';
    return +Math.min(4, wt * 0.1).toFixed(1);
  },
  doseLevetiracetam: (v) => {
    const wt = Number(unwrap(v.seWeight));
    if (!wt || Number.isNaN(wt)) return '';
    return +Math.min(4500, wt * 60).toFixed(0);
  },
  dosePhenytoin: (v) => {
    const wt = Number(unwrap(v.seWeight));
    if (!wt || Number.isNaN(wt)) return '';
    return +Math.min(1500, wt * 20).toFixed(0);
  },
  doseValproate: (v) => {
    const wt = Number(unwrap(v.seWeight));
    if (!wt || Number.isNaN(wt)) return '';
    return +Math.min(3000, wt * 40).toFixed(0);
  },
  // GCS = E + V + M (digit parsed from 'E4'/'V5'/'M6'); V1T → verbal 1
  gcsTotal: (v) => {
    const num = (s: unknown) => {
      const m = String(unwrap(s) ?? '').match(/\d+/);
      return m ? Number(m[0]) : null;
    };
    const e = num(v.gcsEye);
    const m = num(v.gcsMotor);
    let vb = num(v.gcsVerbal);
    if (vb === null && unwrap(v.gcsIntubated)) vb = 1;
    if (e === null || vb === null || m === null) return '';
    return e + vb + m;
  },
  // NIHSS = Σ of the 15 domains
  nihssTotal: (v) => {
    const keys = ['nihss1a', 'nihss1b', 'nihss1c', 'nihss2', 'nihss3', 'nihss4', 'nihss5a', 'nihss5b', 'nihss6a', 'nihss6b', 'nihss7', 'nihss8', 'nihss9', 'nihss10', 'nihss11'];
    return keys.reduce((sum, k) => sum + (Number(unwrap(v[k])) || 0), 0);
  },
  // MAP = (SBP + 2·DBP)/3, unless a direct MAP is entered (then kept).
  map: (v) => {
    const entered = unwrap(v.map);
    if (entered !== '' && entered !== null && entered !== undefined) return entered;
    const sbp = Number(unwrap(v.arterialSbp));
    const dbp = Number(unwrap(v.arterialDbp));
    if (Number.isNaN(sbp) || Number.isNaN(dbp)) return '';
    return Math.round((sbp + 2 * dbp) / 3);
  },
  // CPP = MAP − ICP (MAP = entered, else derived from SBP/DBP).
  cpp: (v) => {
    const icp = Number(unwrap(v.transducerIcp));
    let map = Number(unwrap(v.map));
    if (Number.isNaN(map)) {
      const sbp = Number(unwrap(v.arterialSbp));
      const dbp = Number(unwrap(v.arterialDbp));
      if (Number.isNaN(sbp) || Number.isNaN(dbp)) return '';
      map = (sbp + 2 * dbp) / 3;
    }
    if (Number.isNaN(icp)) return '';
    return Math.round(map - icp);
  },
  // ABCD² = Σ (Age + BP + Diabetes + Clinical + Duration), max 7
  abcdTotal: (v) => {
    const pts = (s: unknown) => {
      const m = String(unwrap(s) ?? '').match(/([+-]?\d+)\s*$/);
      return m ? Number(m[1]) : 0;
    };
    return (
      (unwrap(v.abcdAge) ? 1 : 0) +
      (unwrap(v.abcdBp) ? 1 : 0) +
      (unwrap(v.abcdDiabetes) ? 1 : 0) +
      pts(v.abcdClinical) +
      pts(v.abcdDuration)
    );
  },
};
