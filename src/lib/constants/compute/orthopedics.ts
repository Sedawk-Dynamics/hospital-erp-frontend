import type { ComputeFn } from './types';
import { unwrap } from './shared';

export const orthopedicsCompute: Record<string, ComputeFn> = {
  hhsTotal: (v) => {
    const pain = Number(unwrap(v.hhsPain)) || 0;
    const gait = Number(unwrap(v.hhsGaitFunction)) || 0;
    const deformity = Number(unwrap(v.hhsDeformityRom)) || 0;
    return pain + gait + deformity;
  },
  koosMean: (v) => {
    const pain = Number(unwrap(v.koosPain)) || 0;
    const symptoms = Number(unwrap(v.koosSymptoms)) || 0;
    const adl = Number(unwrap(v.koosAdl)) || 0;
    const sportRec = Number(unwrap(v.koosSportRec)) || 0;
    const qol = Number(unwrap(v.koosQol)) || 0;
    if (
      Number.isNaN(pain) ||
      Number.isNaN(symptoms) ||
      Number.isNaN(adl) ||
      Number.isNaN(sportRec) ||
      Number.isNaN(qol)
    )
      return '';
    return (pain + symptoms + adl + sportRec + qol) / 5;
  },
  hssTotal: (v) => {
    const pain = Number(unwrap(v.hssPain)) || 0;
    const func = Number(unwrap(v.hssFunction)) || 0;
    const rom = Number(unwrap(v.hssRom)) || 0;
    const strength = Number(unwrap(v.hssMuscleStrength)) || 0;
    const flexion = Number(unwrap(v.hssFlexionDeformity)) || 0;
    const instability = Number(unwrap(v.hssInstability)) || 0;
    const deductions = Number(unwrap(v.hssDeductions)) || 0;
    return pain + func + rom + strength + flexion + instability - deductions;
  },
  total: (v) => {
    const skin = Number(unwrap(v.coveringskin)) || 0;
    const skeletal = Number(unwrap(v.skeletalBoneLoss)) || 0;
    const musculo = Number(unwrap(v.musculotendious)) || 0;
    const comorbid = Number(unwrap(v.combinedFactors)) || 0;
    return skin + skeletal + musculo + comorbid;
  },
  // GHOISS salvage verdict by total score: ≤14 salvage, 15–16 grey zone, ≥17 amputation risk.
  ghoissInterpretation: (v) => {
    const skin = Number(unwrap(v.coveringskin));
    const skeletal = Number(unwrap(v.skeletalBoneLoss));
    const musculo = Number(unwrap(v.musculotendious));
    const comorbid = Number(unwrap(v.combinedFactors)) || 0;
    // Require the three core components before interpreting.
    if (Number.isNaN(skin) || Number.isNaN(skeletal) || Number.isNaN(musculo)) return '';
    const total = skin + skeletal + musculo + comorbid;
    if (total <= 14) return `Score ${total}/29 (<=14): Limb salvage indicated.`;
    if (total <= 16) return `Score ${total}/29 (15–16 Grey Zone): Dual senior Ortho-Plastic decision.`;
    return `Score ${total}/29 (>=17): High reconstruction failure risk — evaluate primary amputation.`;
  },
  goldenHourElapsed: (v) => {
    const injury = new Date(String(unwrap(v.timeOfInjury) ?? ''));
    const presentation = new Date(String(unwrap(v.edPresentationTime) ?? ''));
    if (Number.isNaN(injury.getTime()) || Number.isNaN(presentation.getTime())) return '';
    const hours = (presentation.getTime() - injury.getTime()) / 3600000;
    return {value:+hours.toFixed(1),unit:"hours"};
  },
};
