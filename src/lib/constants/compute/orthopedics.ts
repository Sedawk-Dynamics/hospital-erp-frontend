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
  ghoissTotal: (v) => {
    const skin = Number(unwrap(v.ghoissCoveringSkin)) || 0;
    const skeletal = Number(unwrap(v.ghoissSkeletalStructures)) || 0;
    const musculo = Number(unwrap(v.ghoissMusculotendinous)) || 0;
    const comorbid = Number(unwrap(v.ghoissComorbidFactors)) || 0;
    return skin + skeletal + musculo + comorbid;
  },
  goldenHourElapsed: (v) => {
    const injury = new Date(String(unwrap(v.timeOfInjury) ?? ''));
    const presentation = new Date(String(unwrap(v.edPresentationTime) ?? ''));
    if (Number.isNaN(injury.getTime()) || Number.isNaN(presentation.getTime())) return '';
    const minutes = (presentation.getTime() - injury.getTime()) / 60000;
    if (minutes <= 60) return 'Within Golden Hour (≤60 min)';
    if (minutes <= 360) return '1–6 h';
    return 'Delayed (>6 h)';
  },
};
