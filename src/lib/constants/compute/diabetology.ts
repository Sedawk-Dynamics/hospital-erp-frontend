import { ComputeFn } from "./types";
import { unwrap } from "./shared";

// Keys of the 7-point SMBG profile, in order.
const SEVEN_POINT_KEYS = [
  'fbg',
  'post2hBf',
  'preLunch',
  'post2hLunch',
  'preDinner',
  'post2hDinner',
  'bed3am',
];

export const diabetology: Record<string, ComputeFn> = {
  // Mean 7-Point = average of the entered SMBG readings (mg/dL).
  mean7pt: (v) => {
    const readings = SEVEN_POINT_KEYS.map((k) => unwrap(v[k]))
      .filter((raw) => String(raw ?? '').trim() !== '')
      .map((raw) => Number(raw))
      .filter((n) => !Number.isNaN(n));
    if (readings.length === 0) return '';
    const sum = readings.reduce((acc, n) => acc + n, 0);
    return {value:Math.round(sum / readings.length),unit:"mg/dL"};
  },
  // Peak PPBG = highest of the entered post-meal (2h) readings (mg/dL).
  peakPpbg: (v) => {
    const postMeals = ['post2hBf', 'post2hLunch', 'post2hDinner']
      .map((k) => unwrap(v[k]))
      .filter((raw) => String(raw ?? '').trim() !== '')
      .map((raw) => Number(raw))
      .filter((n) => !Number.isNaN(n));
    if (postMeals.length === 0) return '';
    return { value: Math.max(...postMeals), unit: 'mg/dL' };
  },
  // ADAG derived eAG (mg/dL) = 28.7 × HbA1c(%) − 46.7.
  derivedEag: (v) => {
    const raw = unwrap(v.smbgHba1c);
    if (String(raw ?? '').trim() === '') return '';
    const hba1c = Number(raw);
    if (Number.isNaN(hba1c)) return '';
    return { value: Math.round(28.7 * hba1c - 46.7), unit: 'mg/dL' };
  },
  // Weekly aerobic volume = aerobic days/wk × session mins.
  weeklyAerobicMins: (v) => {
    const days = Number(unwrap(v.fitteAerobicDays));
    const mins = Number(unwrap(v.fitteSessionMins));
    if (Number.isNaN(days) || Number.isNaN(mins)) return '';
    return { value: days * mins, unit: 'min/wk' };
  },
  tdd:(v)=>{
    const weight=Number(unwrap(v.bodyWeight));
    const senstivity=Number(unwrap(v.sensitivity));
    const result=weight * senstivity;
    if (Number.isNaN(result)) return '';
    return {value:result,unit:"Units/day"}
  },
  basalDose:(v)=>{
    const options=v.insulinRegimen;
    let formula=1;
    if(options==="Full Basal-Bolus (50% Basal Glargine/Degludec · 50% Prandial TID)")formula=0.5
    else if(options==='Basal-Plus (Basal HS + 1 Rapid Bolus before Largest Carb Meal)')formula=0.5
    else if(options==='Basal-Only Initiation (0.1–0.2 U/kg Bedtime + OHA)')formula=1
    else formula=2/3;
    const tdd=Number(unwrap(v.tdd));
    const result=tdd*formula;
    if (Number.isNaN(result)) return '';
    return {value:Math.round(result),units:"units"}
  },
  prandialSplit: (v) => {
    const regimen = v.insulinRegimen;
    const tdd = Number(unwrap(v.tdd));
    if (Number.isNaN(tdd) || String(unwrap(v.tdd) ?? '') === '') return '';
    if (regimen === 'Full Basal-Bolus (50% Basal Glargine/Degludec · 50% Prandial TID)') {
      const perMeal = Math.round((tdd * 0.5) / 3);
      return `${perMeal}–${perMeal}–${perMeal} U`;
    }
    if (regimen === 'Basal-Plus (Basal HS + 1 Rapid Bolus before Largest Carb Meal)') {
      return `${Math.round(tdd * 0.2)} U (largest meal only)`;
    }
    return 'None';
  },
  // ICR (500 rule) = 500 ÷ TDD g carb/U; ISF = 1800 (or 1500) ÷ TDD mg/dL per U.
  icrIcf: (v) => {
    const tdd = Number(unwrap(v.tdd));
    if (Number.isNaN(tdd) || tdd <= 0) return '';
    const isfNumerator = v.isfRule === '1500 Rule' ? 1500 : 1800;
    const icr = Math.round(500 / tdd);
    const isf = Math.round(isfNumerator / tdd);
    return `ICR 1:${icr} g · ISF ${isf} mg/dL`;
  },
  // HOMA-IR = (fasting glucose mg/dL × fasting insulin µIU/mL) ÷ 405.
  homaIr: (v) => {
    const fpg = Number(unwrap(v.fastingGlucose));
    const insulin = Number(unwrap(v.fastingInsulin));
    if (Number.isNaN(fpg) || Number.isNaN(insulin)) return '';
    return Number(((fpg * insulin) / 405).toFixed(2));
  },
  // HOMA-β (%) = (360 × fasting insulin µIU/mL) ÷ (fasting glucose mg/dL − 63).
  homaBeta: (v) => {
    const fpg = Number(unwrap(v.fastingGlucose));
    const insulin = Number(unwrap(v.fastingInsulin));
    if (Number.isNaN(fpg) || Number.isNaN(insulin)) return '';
    if (fpg - 63 <= 0) return ''; // denominator invalid when FPG ≤ 63
    return Number(((360 * insulin) / (fpg - 63)).toFixed(2));
  },
  // ADAG eAG (mg/dL) = 28.7 × HbA1c(%) − 46.7 (same formula as derivedEag,
  // but driven by this section's hba1c field).
  eag: (v) => {
    const raw = unwrap(v.hba1c);
    if (String(raw ?? '').trim() === '') return '';
    const hba1c = Number(raw);
    if (Number.isNaN(hba1c)) return '';
    return { value: Math.round(28.7 * hba1c - 46.7), unit: 'mg/dL' };
  },
  // Katz corrected Na⁺ = measured Na⁺ + 0.016 × (RBS − 100).
  katzCorrectedNa: (v) => {
    const na = Number(unwrap(v.measuredNa));
    const rbs = Number(unwrap(v.acuteRbs));
    if (Number.isNaN(na) || Number.isNaN(rbs)) return '';
    return { value: Number((na + 0.016 * (rbs - 100)).toFixed(1)), unit: 'mEq/L' };
  },
  // Albumin-corrected calcium = measured Ca + 0.8 × (4.0 − albumin).
  correctedCa: (v) => {
    const ca = Number(unwrap(v.serumCalcium));
    const albumin = Number(unwrap(v.serumAlbumin));
    if (Number.isNaN(ca) || Number.isNaN(albumin)) return '';
    return { value: Number((ca + 0.8 * (4.0 - albumin)).toFixed(1)), unit: 'mg/dL' };
  },
  // Orthostatic drop in SBP = supine SBP − standing (3m) SBP.
  deltaSBP: (v) => {
    const supine = Number(unwrap(v.supineSBP));
    const standing = Number(unwrap(v.standingSBP));
    if (Number.isNaN(supine) || Number.isNaN(standing)) return '';
    return { value: supine - standing, unit: 'mmHg' };
  },
  // Orthostatic drop in DBP = supine DBP − standing (3m) DBP.
  deltaDBP: (v) => {
    const supine = Number(unwrap(v.supineDBP));
    const standing = Number(unwrap(v.standingDBP));
    if (Number.isNaN(supine) || Number.isNaN(standing)) return '';
    return { value: supine - standing, unit: 'mmHg' };
  },
  // Insensate score = 10 − monofilament score (sites that failed to sense).
  rightInsensate: (v) => {
    const raw = unwrap(v.footMonofilamentRight);
    if (String(raw ?? '').trim() === '') return '';
    const score = Number(raw);
    if (Number.isNaN(score)) return '';
    return 10 - score;
  },
  leftInsensate: (v) => {
    const raw = unwrap(v.footMonofilamentLeft);
    if (String(raw ?? '').trim() === '') return '';
    const score = Number(raw);
    if (Number.isNaN(score)) return '';
    return 10 - score;
  },
  // Days since the last dilated fundus exam = today − lastDilatedExam date.
  daysSinceExam: (v) => {
    const raw = unwrap(v.lastDilatedExam);
    if (String(raw ?? '').trim() === '') return '';
    const exam = new Date(String(raw));
    if (Number.isNaN(exam.getTime())) return '';
    const MS_PER_DAY = 1000 * 60 * 60 * 24;
    // Signed day difference; negative means the chosen date is in the future.
    return Math.round((Date.now() - exam.getTime()) / MS_PER_DAY);
  },
  // Orthostatic drop = supine systolic BP − standing (3m) systolic BP.
  orthostaticDrop: (v) => {
    const supine = Number(unwrap(v.supineSystolicBp));
    const standing = Number(unwrap(v.standingSystolicBp));
    if (Number.isNaN(supine) || Number.isNaN(standing)) return '';
    return { value: supine - standing, unit: 'mmHg' };
  },
  // Narrative interpretation of the orthostatic systolic drop.
  orthostaticInterpretation: (v) => {
    const supineRaw = unwrap(v.supineSystolicBp);
    const standingRaw = unwrap(v.standingSystolicBp);
    const supine = Number(supineRaw);
    const standing = Number(standingRaw);
    if (
      String(supineRaw ?? '').trim() === '' ||
      String(standingRaw ?? '').trim() === '' ||
      Number.isNaN(supine) ||
      Number.isNaN(standing)
    ) {
      return 'Enter Supine & Standing SBP to evaluate orthostatic hypotension.';
    }
    const drop = supine - standing;
    if (drop > 20) {
      return `Orthostatic Drop ${drop} mmHg (>20) — Autonomic neuropathy present; review alpha-blockers, diuretics & hydration status.`;
    }
    return `Orthostatic Systolic Change: ${drop} mmHg (Within ≤20 normal threshold).`;
  },
  // Narrative interpretation of the bilateral ETDRS fundus grades + DME status.
  drInterpretation: (v) => {
    const od = String(unwrap(v.odFundus) ?? '');
    const os = String(unwrap(v.osFundus) ?? '');
    const dme = String(unwrap(v.dme) ?? '');
    const eyes = [od, os];
    const isSightThreatening = (g: string) =>
      g.startsWith('Severe NPDR') || g.startsWith('Proliferative DR');
    const ciDme = dme.startsWith('Center-Involving DME');
    const noDr = (g: string) => g === 'No Apparent Diabetic Retinopathy';

    if (eyes.some(isSightThreatening) || ciDme) {
      return 'Sight-Threatening DR / DME Detected: Expedite Vitreoretinal referral for PRP laser / intravitreal anti-VEGF.';
    }
    if (eyes.some((g) => g === 'Moderate NPDR')) {
      return 'Moderate NPDR: Repeat exam 3–6 months; optimise glycaemic & BP control.';
    }
    if (od !== '' && os !== '' && eyes.every(noDr)) {
      return 'No Diabetic Retinopathy: annual exam; continue metabolic optimisation.';
    }
    return 'Document bilateral ETDRS fundus grades and last dilated exam date for annual microvascular tracking.';
  },
};