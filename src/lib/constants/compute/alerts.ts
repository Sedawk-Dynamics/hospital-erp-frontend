import type { FieldAlertFn, TableCellComputeFn } from './types';
import { unwrap } from './shared';
import { pulmonologyCompute } from './pulmonology';

export const FIELD_ALERT: Record<string, FieldAlertFn> = {
  // Golden hour (hours elapsed injury → ED): ≤1 green, ≤6 amber, >6 red.
  goldenHourElapsed: (value) => {
    const hours = Number(unwrap(value));
    if (Number.isNaN(hours)) return null;
    if (hours <= 1) return { text: 'Within Golden Hour', tone: 'green' };
    if (hours <= 6) return { text: 'Urgent Debridement / Reduction Window', tone: 'amber' };
    return { text: 'Delayed Presentation', tone: 'red' };
  },
  // Both reuse safety checks must be ticked together: flag the one left unticked.
  tcvVerified: (value, values) => {
    const tcv = value === true;
    const residue = unwrap(values.residueStripNegative) === true;
    if (!tcv && residue)
      return { text: 'Verify Sterilant & Residue Test Before Priming Reuse', tone: 'red' };
    return null;
  },
  residueStripNegative: (value, values) => {
    const residue = value === true;
    const tcv = unwrap(values.tcvVerified) === true;
    if (!residue && tcv)
      return { text: 'Verify Sterilant & Residue Test Before Priming Reuse', tone: 'red' };
    return null;
  },
  // HD adequacy: green when spKt/V ≥ 1.2 AND URR ≥ 65%, else red.
  hdAdequacy: (value) => {
    if (value === '' || value == null) return null;
    const text = String(value);
    return { text, tone: text === 'Adequate' ? 'green' : 'red' };
  },
  // Retinal screening overdue when last dilated exam was >365 days ago.
  daysSinceExam: (value) => {
    if (value === '' || value == null) return null;
    const days = Number(value);
    if (Number.isNaN(days)) return null;
    if (days > 365) return { text: 'Overdue', tone: 'red' };
    return null;
  },
  // Postural (orthostatic) hypotension: SBP drop >20 OR DBP drop >10 mmHg.
  deltaSBP: (value, values) => {
    const dSbp = Number(value);
    const dDbp = Number(unwrap(values.deltaDBP));
    if (dSbp > 20 || dDbp > 10)
      return { text: 'Postural (Orthostatic) Hypotension', tone: 'red' };
    return null;
  },
  deltaDBP: (value, values) => {
    const dDbp = Number(value);
    const dSbp = Number(unwrap(values.deltaSBP));
    if (dSbp > 20 || dDbp > 10)
      return { text: 'Postural Hypotension Positive', tone: 'red' };
    return null;
  },
  // HOMA-IR: >2.5 insulin resistant, 2.0–2.5 borderline, <2.0 sensitive.
  homaIr: (value) => {
    if (value === '' || value == null) return null;
    const n = Number(value);
    if (Number.isNaN(n)) return null;
    if (n > 2.5) return { text: 'Insulin Resistant', tone: 'red' };
    if (n >= 2.0) return { text: 'Borderline insulin resistance', tone: 'amber' };
    return { text: 'Sensitive', tone: 'green' };
  },
  // HOMA-β: <60% suggests low β-cell reserve.
  homaBeta: (value) => {
    if (value === '' || value == null) return null;
    const n = Number(value);
    if (Number.isNaN(n)) return null;
    if (n < 60) return { text: 'Low β-Cell Reserve', tone: 'amber' };
    return null;
  },
  // Primary hyperparathyroidism: iPTH >65 with corrected Ca >10.2.
  intactPth: (value, values) => {
    const pth = Number(value);
    const ca = Number(unwrap(values.correctedCa));
    if (Number.isNaN(pth) || Number.isNaN(ca)) return null;
    if (pth > 65 && ca > 10.2)
      return { text: 'Primary Hyperparathyroidism → urine Ca, DEXA, Sestamibi', tone: 'red' };
    return null;
  },
  // 25-OH Vitamin D status bands (ng/mL).
  vitaminD25: (value, values) => {
    if (value === '' || value == null) return null;
    const d = Number(value);
    if (Number.isNaN(d)) return null;
    const pth = Number(unwrap(values.intactPth));
    if (d < 20) {
      const secondary =
        !Number.isNaN(pth) && pth > 65 ? ' (secondary hyperPTH — iPTH >65)' : '';
      return {
        text: `Deficiency → Cholecalciferol 60,000 IU weekly × 8 wk${secondary}`,
        tone: 'red',
      };
    }
    if (d < 30) return { text: 'Insufficiency → 1000–2000 IU/day', tone: 'amber' };
    return { text: 'Replete / normal profile', tone: 'green' };
  },
  // Reperfusion eligibility band: amber = outside IVT (assess EVT),
  // blue = extended EVT window candidate, green = IV thrombolysis eligible.
  thrombolysisEligibility: (value) => {
    if (!value) return null;
    const text = String(value);
    const tone = text.includes('OUTSIDE') ? 'amber' : text.includes('CANDIDATE') ? 'blue' : 'green';
    return { text, tone };
  },
  // ABCD² TIA stroke-risk score: 0–3 low, 4–5 moderate, 6–7 high (~8.1%).
  abcdTotal: (value) => {
    const n = Number(value);
    if (value === '' || value == null || Number.isNaN(n)) return null;
    if (n <= 3) return { text: 'Low risk', tone: 'green' };
    if (n <= 5) return { text: 'Moderate risk', tone: 'amber' };
    return { text: 'High risk (~8.1% at 2 days)', tone: 'red' };
  },
  // DLCO (% predicted): grade diffusion capacity.
  dlcoPercent: (value) => {
    const n = Number(value);
    if (value === '' || value == null || Number.isNaN(n)) return null;
    if (n >= 80) return { text: 'Normal diffusion', tone: 'green' };
    if (n >= 60) return { text: 'Mild diffusion defect', tone: 'amber' };
    if (n >= 40) return { text: 'Moderate diffusion defect', tone: 'amber' };
    return { text: 'Severe diffusion impairment', tone: 'red' };
  },
  // TLC (% predicted): restriction vs hyperinflation.
  tlcPercent: (value) => {
    const n = Number(value);
    if (value === '' || value == null || Number.isNaN(n)) return null;
    if (n < 80) return { text: 'True Restrictive Defect', tone: 'red' };
    if (n <= 120) return { text: 'Normal TLC', tone: 'green' };
    return { text: 'Pulmonary Hyperinflation', tone: 'amber' };
  },
  // 6MWT distance: < 350 m → reduced exercise capacity.
  distanceWalked: (value) => {
    const n = Number(value);
    if (value === '' || value == null || Number.isNaN(n)) return null;
    if (n < 350) return { text: 'Reduced exercise capacity <350m', tone: 'amber' };
    return null;
  },
  // 6MWT: drop ≥ 4% OR Nadir ≤ 88% → exertional desaturation.
  desatDrop: (value, values) => {
    const drop = Number(value);
    const nadir = Number(unwrap(values.nadirSpo2));
    const hasDrop = !Number.isNaN(drop) && drop >= 4;
    const hasNadir = !Number.isNaN(nadir) && nadir <= 88;
    if (!hasDrop && !hasNadir) return null;
    return { text: '⚠ Exertional Desaturation', tone: 'red' };
  },
  // Type-2 / ACO phenotype: AEC ≥300 OR (BD reversible AND post ratio <70).
  absoluteEosinophilCount: (value, values) => {
    const aec = Number(value);
    const deltaMl = Number(pulmonologyCompute.fev1DeltaMl(values));
    const deltaPct = Number(pulmonologyCompute.fev1DeltaPct(values));
    const postRatio = Number(pulmonologyCompute.fev1FvcRatioPostBd(values));
    const reversible =
      !Number.isNaN(deltaMl) && !Number.isNaN(deltaPct) && deltaMl >= 200 && deltaPct >= 12;
    const flag =
      (!Number.isNaN(aec) && aec >= 300) ||
      (reversible && !Number.isNaN(postRatio) && postRatio < 70);
    if (!flag) return null;
    return { text: 'Type-2 / ACO phenotype flagged', tone: 'amber' };
  },
  airLeakStatus: (value) => {
    if (!String(value ?? '').includes('Bubbling')) return null;
    return { text: '⚠ Active Air Leak — Do Not Clamp ICD', tone: 'red' };
  },
  stageSum: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const s = Number(value);
    if (Number.isNaN(s)) return null;
    if (Math.abs(s - 100) <= 1) return null; // ≈100% is fine
    return { text: `Stage sum ${s}% ≠ 100% — check N1/N2/N3/REM entries.`, tone: 'amber' };
  },
  stopBangScore: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const s = Number(value);
    if (Number.isNaN(s)) return null;
    if (s <= 2) return { text: 'STOP-Bang 0–2: Low OSA risk.', tone: 'green' };
    if (s <= 4) return { text: 'STOP-Bang 3–4: Intermediate OSA risk.', tone: 'amber' };
    return { text: 'STOP-Bang 5–8: High OSA risk.', tone: 'red' };
  },
  curb65Score: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const s = Number(value);
    if (Number.isNaN(s)) return null;
    if (s <= 1) return { text: '0–1: Low risk (<3%) — Outpatient oral Rx.', tone: 'green' };
    if (s === 2) return { text: '2: Moderate risk (9%) — Inpatient ward.', tone: 'amber' };
    return { text: '≥3: Severe CAP (15–40%) — Urgent ICU/HDU.', tone: 'red' };
  },
  ecog: (value) => {
    const v = String(value ?? '');
    if (v !== 'ECOG 3' && v !== 'ECOG 4') return null;
    return {
      text: `Clinical Note: ${v} indicates limited functional reserve; full-dose combination cytotoxic chemotherapy is generally deferred unless symptom-driven or chemo-sensitive hematologic disease.`,
      tone: 'amber',
    };
  },
  bbpsTotal: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const s = Number(value);
    if (Number.isNaN(s)) return null;
    if (s >= 6) return { text: 'BBPS ≥6: Adequate preparation.', tone: 'green' };
    return { text: 'BBPS <6: Inadequate — Repeat colonoscopy.', tone: 'red' };
  },
  bisapTotal: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const s = Number(value);
    if (Number.isNaN(s) || s < 3) return null;
    return { text: 'BISAP >=3 ', tone: 'red' };
  },
  caPo4Product: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const p = Number(value);
    if (Number.isNaN(p) || p < 55) return null;
    return { text: 'Ca×PO₄ ≥55 mg²/dL²: High risk of metastatic/vascular calcification.', tone: 'red' };
  },
  qtcBazett: (v) => {
    if (v === '' || v === null || v === undefined) return null;
    const q = Number(v);
    if (Number.isNaN(q)) return null;
    if (q >= 450) return { text: 'QTc ≥500 ms: Prolonged — Torsades risk.', tone: 'red' };
    return null;
  },
  nasScore: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const s = Number(value);
    if (Number.isNaN(s)) return null;
    if (s >= 5) return { text: 'NAS ≥5: Definite MASH (steatohepatitis).', tone: 'red' };
    if (s >= 3) return { text: 'NAS 3–4: Borderline MASH.', tone: 'amber' };
    return { text: 'NAS <3: Non-MASH.', tone: 'green' };
  },
  adverseNone: (value) => {
    if (Boolean(value)) return null; // "None (Uneventful)" confirmed → no alert
    return { text: '⚠ Adverse event — document the incident unless uneventful is confirmed.', tone: 'red' };
  },
  gbsScore: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const s = Number(value);
    if (Number.isNaN(s)) return null;
    if (s <= 1) return { text: 'GBS 0–1: Very low risk — safe for outpatient early UGIE.', tone: 'green' };
    if (s >= 2 && s <= 5)
      return {
        text: 'GBS 2–5: Admit for hemodynamic resuscitation & inpatient UGIE within 24 hours',
        tone: 'amber',
      };
    return {
      text: "GBS ≥6: >50% likelihood of endotherapy / transfusion — Urgent UGIE (<12h if variceal, <24h non-variceal).",
      tone: 'red',
    };
  },
  insufflationPressure: (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const p = Number(value);
    if (Number.isNaN(p)) return null;
    if (p > 15) return { text: 'Elevated Pressure (> 15 mmHg)', tone: 'red' };
    if (p < 10) return { text: 'Low-Pressure Pneumoperitoneum (< 10 mmHg)', tone: 'amber' };
    return { text: 'Target Pneumoperitoneum', tone: 'green' };
  },
  // IMNCI rehydration plan: dose/volume depend on dosing weight (kg) and age (months).
  imnciPlan: (value, values) => {
    const wt = Number(unwrap(values.dosingWeight));
    const ageM = Number(unwrap(values.age));
    // Weight-based volume: show the computed mL once a weight is entered, else the formula.
    const vol = (mult: number) => (Number.isNaN(wt) ? `wt × ${mult}` : String(Math.round(wt * mult)));

    if (value === 'IMNCI Plan A') {
      const ors = Number.isNaN(ageM)
        ? '50–100 mL (<24m) / 100–200 mL (≥24m)'
        : ageM < 24
          ? '50–100 mL'
          : '100–200 mL';
      const zinc = Number.isNaN(ageM) ? '10mg (<6m) / 20mg' : ageM < 6 ? '10mg' : '20mg';
      return {
        text: `Plan A — No Dehydration (Home ORT): give ${ors} WHO ORS after each loose stool + Zinc ${zinc} OD × 14d.`,
        tone: 'green',
      };
    }
    if (value === 'IMNCI Plan B') {
      return {
        text: `Plan B — Some Dehydration (ORT Corner 4h): ORS = ${vol(75)} mL (75 mL/kg) over 4h; reassess hydration & skin pinch at 4h + Zinc 20mg OD × 14d.`,
        tone: 'amber',
      };
    }
    if (value === 'IMNCI Plan C') {
      const bolus1Time = Number.isNaN(ageM)
        ? '1h (<12m) / 30 min (≥12m)'
        : ageM < 12
          ? '1h'
          : '30 min';
      return {
        text: `Plan C — Severe Dehydration (IV Ringer Lactate): Bolus-1 = ${vol(30)} mL over ${bolus1Time}, then Bolus-2 = ${vol(70)} mL.`,
        tone: 'red',
      };
    }
    return null;
  },
};

export const TABLE_CELL_COMPUTE: Record<string, TableCellComputeFn> = {
  // Anaphylaxis / dialyzer reaction → immediate circuit-stop protocol.
  circuitStopProtocol: (row) => {
    if (row.adverseEvent === 'Anaphylaxis /Dialyzer Reaction (STOP CIRCUIT)') {
      return {
        text:
          'IMMEDIATE CIRCUIT STOP PROTOCOL — DO NOT RETURN EXTRACORPOREAL BLOOD. Stop blood pump immediately, clamp arterial and venous lines, do NOT reinfuse dialyzer blood containing anaphylatoxins/ethylene oxide/sterilant, maintain IV access for resuscitation, and alert Nephrologist & Code Blue team.',
        tone: 'red',
      };
    }
    return { text: '—', tone: 'muted' };
  },
  // Liquid formulary strength = concentration (mg) ÷ vehicle (mL).
  strengthMgMl: (row) => {
    const mg = Number(unwrap(row.concentrationMg));
    const ml = Number(unwrap(row.concentrationMl));
    if (Number.isNaN(mg) || Number.isNaN(ml) || ml <= 0) return { text: '—', tone: 'muted' };
    return { text: `${+(mg / ml).toFixed(2)} mg/mL`, tone: 'green' };
  },
  lateralization: (row) => {
    const r = String(row.rightLimb ?? '').trim();
    const l = String(row.leftLimb ?? '').trim();
    if (!r || !l) return { text: '—', tone: 'muted' };
    if (r === l) return { text: `Symmetric ${r}`, tone: 'green' };
    return { text: `Asymmetric (R ${r} vs L ${l})`, tone: 'amber' };
  },
  // Single dose (mg) = dosing weight (kg, a top-level field) × target mg/kg/dose (this row).
  singleDoseMg: (row, values) => {
    const wt = Number(unwrap(values.dosingWeight));
    const target = Number(unwrap(row.targetMgKgDose));
    if (Number.isNaN(wt) || Number.isNaN(target)) return { text: '—', tone: 'muted' };
    return { text: `${+(wt * target).toFixed(2)} mg`, tone: 'green' };
  },
  // mL per dose = single dose (mg) ÷ strength (mg/mL). Both are themselves derived,
  // so recompute from base inputs — computed cells are not stored on the row.
  mlPerDose: (row, values) => {
    const wt = Number(unwrap(values.dosingWeight));
    const target = Number(unwrap(row.targetMgKgDose));
    const mg = Number(unwrap(row.concentrationMg));
    const ml = Number(unwrap(row.concentrationMl));
    if (Number.isNaN(wt) || Number.isNaN(target) || Number.isNaN(mg) || Number.isNaN(ml) || mg <= 0 || ml <= 0)
      return { text: '—', tone: 'muted' };
    const singleDose = wt * target; // mg
    const strength = mg / ml; // mg/mL
    return { text: `${+(singleDose / strength).toFixed(2)} mL`, tone: 'green' };
  },
  // Total daily dose (mg) = wt × target × doses/24h, and it carries the cap alert:
  // actual vs max mg/kg/day (cap × wt, since the cap is per-kg). No separate column.
  totalDailyMg: (row, values) => {
    const wt = Number(unwrap(values.dosingWeight));
    const target = Number(unwrap(row.targetMgKgDose));
    const doses = Number(unwrap(row.doses24h));
    if ([wt, target, doses].some((n) => Number.isNaN(n)) || wt <= 0)
      return { text: '—', tone: 'muted' };
    const actualMg = wt * target * doses; // mg/day
    const base = `${+actualMg.toFixed(2)} mg`;
    const cap = Number(unwrap(row.maxMgKgDay));
    if (Number.isNaN(cap)) return { text: base, tone: 'amber' };
    const capMg = cap * wt; // cap → mg/day
    if (actualMg > capMg) return { text: `${base} — exceeds max ${cap} mg/kg/day`, tone: 'red' };
    if (actualMg === capMg) return { text: `${base} — at limit (${cap} mg/kg/day)`, tone: 'amber' };
    return { text: base, tone: 'green' };
  },
  // Total daily volume (mL) = mL/dose × doses/24h. mL/dose is itself derived, so
  // recompute it from base inputs (computed cells are not stored on the row).
  totalDailyMl: (row, values) => {
    const wt = Number(unwrap(values.dosingWeight));
    const target = Number(unwrap(row.targetMgKgDose));
    const mg = Number(unwrap(row.concentrationMg));
    const ml = Number(unwrap(row.concentrationMl));
    const doses = Number(unwrap(row.doses24h));
    if (
      Number.isNaN(wt) || Number.isNaN(target) || Number.isNaN(mg) ||
      Number.isNaN(ml) || Number.isNaN(doses) || mg <= 0 || ml <= 0
    )
      return { text: '—', tone: 'muted' };
    const mlPerDose = (wt * target) / (mg / ml);
    return { text: `${+(mlPerDose * doses).toFixed(2)} mL`, tone: 'green' };
  },
};