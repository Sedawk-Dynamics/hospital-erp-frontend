import { ComputeFn } from "./types";
import { unwrap } from "./shared";
import { IAP_BMI_BOYS_5_18,IAP_BMI_GIRLS_5_18 } from "../../../../data/speciality/iapGrowth";

// Term, medium-risk phototherapy thresholds (NNF / AAP) by hours of life.
// First row whose `maxHours` the age is under wins; last row is the ≥72h floor.
export const TERM_MEDIUM_RISK_THRESHOLDS: { maxHours: number; mgDl: number }[] = [
  { maxHours: 24, mgDl: 10 },
  { maxHours: 48, mgDl: 13 },
  { maxHours: 72, mgDl: 15 },
  { maxHours: Infinity, mgDl: 17 },
];

export const thresholdForHours = (hours: number): number =>
  TERM_MEDIUM_RISK_THRESHOLDS.find((t) => hours < t.maxHours)!.mgDl;

export const pediatricsCompute: Record<string, ComputeFn> = {
  phototherapyThresholdterm: (v) => {
    const hours = Number(unwrap(v.postnatalAgeHours));
    if (Number.isNaN(hours)) return '';
    return `Term Medium-Risk Threshold @ ${hours} hours: ${thresholdForHours(hours)} mg/dL`;
  },
  phototherapyThreshold: (v) => {
    const hours = Number(unwrap(v.postnatalAgeHours));
    const tsb = Number(unwrap(v.totalSerumBilirubin));
    if (Number.isNaN(hours) || Number.isNaN(tsb)) return '';
    return tsb >= thresholdForHours(hours) ? 'Phototherapy Indicated' : 'Below Threshold';
  },
  // Holliday-Segar 4-2-1 maintenance rate (mL/hr) from dosing weight (kg):
  // 4 mL/kg/hr for the first 10 kg, 2 for the next 10, 1 for every kg above 20.
  maintenanceRate: (v) => {
    const wt = Number(unwrap(v.dosingWeight));
    if (Number.isNaN(wt) || wt <= 0) return '';
    const first = Math.min(wt, 10) * 4;
    const second = Math.min(Math.max(wt - 10, 0), 10) * 2;
    const third = Math.max(wt - 20, 0) * 1;
    return { value: first + second + third, unit: 'mL/hr' };
  },
  maintenanceVolume24h:(v)=>{
    return {value:Number(unwrap(v.maintenanceRate))*24,unit:'ml/day'};
  },
  // GIR = (Dextrose % × Daily Fluid Quota mL/kg/day) ÷ 144 → mg/kg/min
  girRate: (v) => {
    const dextrose = Number(unwrap(v.dextroseConcentration));
    const fluid = Number(unwrap(v.dailyFluidQuota));
    if (Number.isNaN(dextrose) || Number.isNaN(fluid)) return '';
    return { value: +((dextrose * fluid) / 144).toFixed(2), unit: 'mg/kg/min' };
  },
  // BMI = weight (kg) ÷ height (m)²; height is captured in cm.
  bmi: (v) => {
    const wt = Number(unwrap(v.dosingWeight));
    const heightCm = Number(unwrap(v.height));
    if (Number.isNaN(wt) || Number.isNaN(heightCm) || heightCm <= 0) return '';
    const heightM = heightCm / 100;
    return { value: +(wt / (heightM * heightM)).toFixed(1), unit: 'kg/m2' };
  },
  // BMI-for-age band + classification (IAP 5–18y). Interpolates the p-cutoffs
  // between the two age-rows bracketing the child's age, then classifies BMI.
  percentileBand: (v) => {
  },
};
