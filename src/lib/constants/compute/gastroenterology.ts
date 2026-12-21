import type { ComputeFn } from './types';
import { unwrap } from './shared';

export const gastroenterologyCompute: Record<string, ComputeFn> = {
  nasScore: (v) => {
    const keys = ['steatosis', 'lobularInflammation', 'ballooning'];
    if (keys.every((k) => String(unwrap(v[k]) ?? '') === '')) return '';
    return keys.reduce((sum, k) => sum + (Number(unwrap(v[k])) || 0), 0);
  },
  bisapTotal: (v) => {
    const keys = ['bisapBun', 'bisapMentalStatus', 'bisapSirs', 'bisapAge', 'bisapPleuralEffusion'];
    return keys.filter((k) => Boolean(unwrap(v[k]))).length;
  },
  ctpScore: (v) => {
    const bili = Number(unwrap(v.totalBilirubin));
    const alb = Number(unwrap(v.serumAlbumin));
    const inr = Number(unwrap(v.ptInr));
    const ascites = String(unwrap(v.ascitesClinicalGrade) ?? '');
    const he = String(unwrap(v.hepaticEncephalopathy) ?? '');
    if (Number.isNaN(bili) || Number.isNaN(alb) || Number.isNaN(inr) || !ascites || !he) return '';

    const biliPts = bili < 2 ? 1 : bili <= 3 ? 2 : 3;
    const albPts = alb > 3.5 ? 1 : alb >= 2.8 ? 2 : 3;
    const inrPts = inr < 1.7 ? 1 : inr <= 2.3 ? 2 : 3;
    const ascitesPts = ascites === 'Absent' ? 1 : ascites.includes('Grade 3') ? 3 : 2;
    const hePts = he === 'Grade 0' ? 1 : he === 'Grade I' || he === 'Grade II' ? 2 : 3;

    const score = biliPts + albPts + inrPts + ascitesPts + hePts;
    const cls = score <= 6 ? 'A' : score <= 9 ? 'B' : 'C';
    return `${score} / 15 — Class ${cls}`;
  },
  fib4: (v) => {
    const age = Number(unwrap(v.age));
    const ast = Number(unwrap(v.ast));
    const alt = Number(unwrap(v.alt));
    const platelets = Number(unwrap(v.platelets));
    if (
      Number.isNaN(age) || Number.isNaN(ast) || Number.isNaN(alt) || Number.isNaN(platelets) ||
      platelets <= 0 || alt <= 0
    )
      return '';
    return +((age * ast) / (platelets * Math.sqrt(alt))).toFixed(2);
  },
  meldNa: (v) => {
    let bili = Number(unwrap(v.totalBilirubin));
    let inr = Number(unwrap(v.ptInr));
    let creat = Number(unwrap(v.creatinine));
    let na = Number(unwrap(v.serumNa));
    if (Number.isNaN(bili) || Number.isNaN(inr) || Number.isNaN(creat)) return '';

    // Clamp per MELD-Na rules.
    if (bili < 1) bili = 1;
    if (inr < 1) inr = 1;
    if (creat < 1) creat = 1;
    if (creat > 4) creat = 4;

    let meld = 3.78 * Math.log(bili) + 11.2 * Math.log(inr) + 9.57 * Math.log(creat) + 6.43;

    // Sodium correction applies only when MELD > 11.
    if (meld > 11 && !Number.isNaN(na)) {
      if (na < 125) na = 125;
      if (na > 137) na = 137;
      meld = meld + 1.32 * (137 - na) - 0.033 * meld * (137 - na);
    }

    return Math.round(meld);
  },
  bbpsTotal: (v) => {
    const right = Number(unwrap(v.bbpsRightColon)) || 0;
    const transverse = Number(unwrap(v.bbpsTransverse)) || 0;
    const left = Number(unwrap(v.bbpsLeftColon)) || 0;
    return right + transverse + left;
  },
};
