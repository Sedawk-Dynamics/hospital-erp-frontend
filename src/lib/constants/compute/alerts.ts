import type { FieldAlertFn, TableCellComputeFn } from './types';
import { unwrap } from './shared';
import { pulmonologyCompute } from './pulmonology';

export const FIELD_ALERT: Record<string, FieldAlertFn> = {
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
};

export const TABLE_CELL_COMPUTE: Record<string, TableCellComputeFn> = {
  lateralization: (row) => {
    const r = String(row.rightLimb ?? '').trim();
    const l = String(row.leftLimb ?? '').trim();
    if (!r || !l) return { text: '—', tone: 'muted' };
    if (r === l) return { text: 'Symmetric', tone: 'green' };
    return { text: `Asymmetric (R ${r} vs L ${l})`, tone: 'amber' };
  },
};
