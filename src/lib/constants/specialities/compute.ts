export type ComputeFn = (values: Record<string, unknown>) => unknown;
export type SpecialtyComputeMap = Record<string, Record<string, ComputeFn>>;
export type CellTone = 'green' | 'amber' | 'red' | 'muted';
export type TableCellComputeFn = (row: Record<string, unknown>) => { text: string; tone: CellTone };
export type FieldAlertFn = (
  value: unknown,
  values: Record<string, unknown>,
) => { text: string; tone: CellTone } | null;

export const ONCOLOGY_PRIMARY_SITE_MAP: {
  primarySite: string;
  workingDiagnosis: string;
  icd10Topography: string;
  histopathSubtype: string;
}[] = [
    {
      primarySite: 'Breast — Invasive Ductal / Lobular Carcinoma',
      workingDiagnosis: 'Breast — Invasive Ductal / Lobular Carcinoma',
      icd10Topography: 'C50.4',
      histopathSubtype: 'Invasive Carcinoma of No Special Type (NST / IDC)',
    },
    {
      primarySite: 'Lung — Non-Small Cell Lung Cancer (Adenocarcinoma)',
      workingDiagnosis: 'Lung — Non-Small Cell Lung Cancer (Adenocarcinoma)',
      icd10Topography: 'C34.1',
      histopathSubtype: 'Pulmonary Adenocarcinoma (Acinar/Solid predominant)',
    },
    {
      primarySite: 'Oral Cavity / Buccal Mucosa — Squamous Cell Carcinoma',
      workingDiagnosis: 'Oral Cavity / Buccal Mucosa — Squamous Cell Carcinoma',
      icd10Topography: 'C06.0',
      histopathSubtype: 'Moderately Differentiated Squamous Cell Carcinoma',
    },
    {
      primarySite: 'Colon / Rectosigmoid — Colorectal Adenocarcinoma',
      workingDiagnosis: 'Colon / Rectosigmoid — Colorectal Adenocarcinoma',
      icd10Topography: 'C18.7',
      histopathSubtype: 'Invasive Colorectal Adenocarcinoma',
    },
    {
      primarySite: 'Uterine Cervix — Squamous Cell Carcinoma',
      workingDiagnosis: 'Uterine Cervix — Squamous Cell Carcinoma',
      icd10Topography: 'C53.9',
      histopathSubtype: 'HPV-Associated Non-Keratinizing Squamous Cell Carcinoma',
    },
    {
      primarySite: 'Ovary / Fallopian Tube — High-Grade Serous Carcinoma',
      workingDiagnosis: 'Ovary / Fallopian Tube — High-Grade Serous Carcinoma',
      icd10Topography: 'C56.9',
      histopathSubtype: 'High-Grade Serous Epithelial Carcinoma',
    },
    {
      primarySite: 'Lymph Node — Diffuse Large B-Cell Lymphoma (DLBCL)',
      workingDiagnosis: 'Lymph Node — Diffuse Large B-Cell Lymphoma (DLBCL)',
      icd10Topography: 'C77.9',
      histopathSubtype: 'Diffuse Large B-Cell Lymphoma, NOS (GCB / ABC)',
    },
    {
      primarySite: 'Stomach / GE Junction — Gastric Adenocarcinoma',
      workingDiagnosis: 'Stomach / GE Junction — Gastric Adenocarcinoma',
      icd10Topography: 'C16.2',
      histopathSubtype: 'Intestinal-Type Gastric Adenocarcinoma',
    },
    {
      primarySite: 'Prostate — Acinar Adenocarcinoma',
      workingDiagnosis: 'Prostate — Acinar Adenocarcinoma',
      icd10Topography: 'C61.9',
      histopathSubtype: 'Prostatic Acinar Adenocarcinoma',
    },
  ];

// Oncology: picking an ECOG score auto-fills its description and KPS.
export const ONCOLOGY_ECOG_MAP: {
  ecog: string;
  description: string;
  kps: string;
}[] = [
    { ecog: 'ECOG 0', description: 'Fully active; no restriction', kps: '100% — Normal; no complaints, no evidence of disease' },
    { ecog: 'ECOG 1', description: 'Restricted in strenuous activity; light work OK', kps: '80% — Normal activity with effort; some signs/symptoms' },
    { ecog: 'ECOG 2', description: 'Self-care OK; unable to work; up >50% of day', kps: '60% — Requires occasional assistance, cares for most personal needs' },
    { ecog: 'ECOG 3', description: 'Limited self-care; bed/chair >50% of day', kps: '40% — Disabled; requires special care and assistance' },
    { ecog: 'ECOG 4', description: 'Completely disabled; totally confined to bed/chair', kps: '20% — Very sick; active supportive treatment necessary' },
  ];


export const FIELD_ALERT: Record<string, FieldAlertFn> = {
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
    const deltaMl = Number(SPECIALTY_COMPUTE.pulmonology_sleep.fev1DeltaMl(values));
    const deltaPct = Number(SPECIALTY_COMPUTE.pulmonology_sleep.fev1DeltaPct(values));
    const postRatio = Number(SPECIALTY_COMPUTE.pulmonology_sleep.fev1FvcRatioPostBd(values));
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
    if (s <= 1) return { text: 'CURB-65 ≤1: Low — outpatient management.', tone: 'green' };
    if (s === 2) return { text: 'CURB-65 2: Moderate — admit to ward.', tone: 'amber' };
    return { text: 'CURB-65 ≥3: Severe — consider ICU.', tone: 'red' };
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
    return { text: 'BISAP ≥3: High risk — mortality rises sharply; consider HDU/ICU.', tone: 'red' };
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
    if (q >= 500) return { text: 'QTc ≥500 ms: Prolonged — Torsades risk. Review QT-prolonging drugs & electrolytes.', tone: 'red' };
    if (q >= 460) return { text: 'QTc 460–499 ms: Borderline prolonged.', tone: 'amber' };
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

const digit = (v: unknown): number => Number(String(v ?? '').trim().charAt(0)) || 0;

const unwrap = (v: unknown): unknown =>
  v && typeof v === 'object' && 'value' in v ? (v as { value: unknown }).value : v;

// True when a direct ESS override value has been entered (non-empty).
const ESS_OVERRIDE_SET = (v: Record<string, unknown>): boolean => {
  const o = unwrap(v.essOverride);
  return o !== '' && o !== null && o !== undefined && !Number.isNaN(Number(o));
};

const PHQ_KEYS = [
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

export const SPECIALTY_COMPUTE: SpecialtyComputeMap = {
  psychiatry_mental_health: {
    phq9Total: (v) => PHQ_KEYS.reduce((sum, k) => sum + digit(v[k]), 0),
    phq9Severity: (v) => {
      const t = PHQ_KEYS.reduce((sum, k) => sum + digit(v[k]), 0);
      if (t >= 20) return 'Severe';
      if (t >= 15) return 'Moderately severe';
      if (t >= 10) return 'Moderate';
      if (t >= 5) return 'Mild';
      return 'Minimal';
    },
  },
  oncology: {
    workingDiagnosis: (v) =>
      ONCOLOGY_PRIMARY_SITE_MAP.find((site) => site.primarySite === v.primarySite)?.workingDiagnosis,
    histopathSubtype: (v) =>
      ONCOLOGY_PRIMARY_SITE_MAP.find((site) => site.primarySite === v.primarySite)?.histopathSubtype,
    icd10Topography: (v) =>
      ONCOLOGY_PRIMARY_SITE_MAP.find((site) => site.primarySite === v.primarySite)?.icd10Topography,
    kps: (v) => ONCOLOGY_ECOG_MAP.find((e) => e.ecog === v.ecog)?.kps,
    ecogDescription: (v) => ONCOLOGY_ECOG_MAP.find((e) => e.ecog === v.ecog)?.description,
    mostellerBsa: (v) => {
      const height = Number(unwrap(v.height));
      const weight = Number(unwrap(v.weight));
      if (Number.isNaN(height) || Number.isNaN(weight) || height <= 0 || weight <= 0) return '';
      return Math.sqrt((height * weight) / 3600).toFixed(2);
    },
    duBoisBsa: (v) => {
      const height = Number(unwrap(v.height));
      const weight = Number(unwrap(v.weight));
      if (Number.isNaN(height) || Number.isNaN(weight) || height <= 0 || weight <= 0) return '';
      return (0.007184 * Math.pow(height, 0.725) * Math.pow(weight, 0.425)).toFixed(2);
    },
    activeBsa: (v) => {
      const bsa =
        v.bsaFormula === 'Du Bois'
          ? SPECIALTY_COMPUTE.oncology.duBoisBsa(v)
          : SPECIALTY_COMPUTE.oncology.mostellerBsa(v);
      const n = Number(bsa);
      if (!bsa || Number.isNaN(n)) return '';
      // Cap at 2.0 m² when the "Cap BSA at 2.0 m²" checkbox is ticked.
      return (v.capBsa2 && n > 2 ? 2 : n).toFixed(2);
    },
    gyfx: (v) => {
      const totalDose = Number(unwrap(v.totalDose));
      const deliveredFractions = Number(unwrap(v.deliveredFractions));
      if (
        Number.isNaN(totalDose) ||
        Number.isNaN(deliveredFractions) ||
        totalDose <= 0 ||
        deliveredFractions <= 0
      )
        return '';
      return (totalDose / deliveredFractions).toFixed(2);
    },
    // BED10 = Total Dose × (1 + dose-per-fx ÷ 10); dose-per-fx = totalDose / deliveredFractions.
    bede10: (v) => {
      const totalDose = Number(unwrap(v.totalDose));
      const deliveredFractions = Number(unwrap(v.deliveredFractions));
      if (
        Number.isNaN(totalDose) ||
        Number.isNaN(deliveredFractions) ||
        totalDose <= 0 ||
        deliveredFractions <= 0
      )
        return '';
      const dosePerFx = totalDose / deliveredFractions;
      return (totalDose * (1 + dosePerFx / 10)).toFixed(2);
    },
    eqd2: (v) => {
      const bed10 = Number(SPECIALTY_COMPUTE.oncology.bede10(v));
      if (!bed10 || Number.isNaN(bed10)) return '';
      return (bed10 / 1.2).toFixed(2);
    },
  },
  pulmonology_sleep: {
    lightsCriteriaResult: (v) => {
      const o = SPECIALTY_COMPUTE.pulmonology_sleep;
      const proteinRatio = Number(o.proteinRatio(v));
      const ldhRatio = Number(o.ldhRatio(v));
      const fluidLdh = Number(unwrap(v.fluidLdh));
      const serumLdhUln = Number(unwrap(v.serumLdhUln));
      const haveAny =
        !Number.isNaN(proteinRatio) ||
        !Number.isNaN(ldhRatio) ||
        (!Number.isNaN(fluidLdh) && !Number.isNaN(serumLdhUln));
      if (!haveAny) return '';
      const exudate =
        (!Number.isNaN(proteinRatio) && proteinRatio > 0.5) ||
        (!Number.isNaN(ldhRatio) && ldhRatio > 0.6) ||
        (!Number.isNaN(fluidLdh) && !Number.isNaN(serumLdhUln) && fluidLdh > (2 / 3) * serumLdhUln);
      return exudate ? 'Exudate' : 'Transudate';
    },
    pleuralInterpretation: (v) => {
      const o = SPECIALTY_COMPUTE.pulmonology_sleep;
      const result = o.lightsCriteriaResult(v);
      const appearance = String(unwrap(v.pleuralFluidAppearance) ?? '');
      const ph = Number(unwrap(v.pleuralPh));
      const ada = Number(unwrap(v.pleuralAda));
      const proteinRatio = o.proteinRatio(v);
      const ldhRatio = o.ldhRatio(v);

      if (appearance === 'Purulent-Empyema' || (!Number.isNaN(ph) && ph < 7.2))
        return 'Empyema / pH <7.2 — drainage indicated';
      if (!Number.isNaN(ada) && ada >= 40 && result === 'Exudate')
        return 'ADA ≥40 + exudate — TB suspect';
      if (proteinRatio === '' && ldhRatio === '') return '';
      return `Protein ratio ${proteinRatio || '—'} · LDH ratio ${ldhRatio || '—'}`;
    },
    proteinRatio: (v) => {
      const fluid = Number(unwrap(v.fluidProtein));
      const serum = Number(unwrap(v.serumProtein));
      if (Number.isNaN(fluid) || Number.isNaN(serum) || serum <= 0) return '';
      return +(fluid / serum).toFixed(2);
    },
    ldhRatio: (v) => {
      const fluid = Number(unwrap(v.fluidLdh));
      const serum = Number(unwrap(v.serumLdh));
      if (Number.isNaN(fluid) || Number.isNaN(serum) || serum <= 0) return '';
      return +(fluid / serum).toFixed(2);
    },
    complianceLabel: (v) => {
      const nights = Number(unwrap(v.nightsOver4h));
      if (Number.isNaN(nights) || String(unwrap(v.nightsOver4h) ?? '') === '') return '';
      return nights >= 70 ? 'Compliant' : 'Suboptimal Adherence';
    },
    osaSeverity: (v) => {
      const ahi = Number(unwrap(v.ahi));
      if (Number.isNaN(ahi) || String(unwrap(v.ahi) ?? '') === '') return '';
      if (ahi < 5) return 'Normal';
      if (ahi < 15) return 'Mild';
      if (ahi < 30) return 'Moderate';
      return 'Severe';
    },
    stageSum: (v) => {
      const keys = ['stageN1', 'stageN2', 'stageN3', 'stageRem'];
      if (keys.every((k) => String(unwrap(v[k]) ?? '') === '')) return '';
      return keys.reduce((sum, k) => sum + (Number(unwrap(v[k])) || 0), 0);
    },
    // When a direct ESS override is entered, the 8 item scores are cleared.
    essReading: (v) => (ESS_OVERRIDE_SET(v) ? '' : v.essReading),
    essTv: (v) => (ESS_OVERRIDE_SET(v) ? '' : v.essTv),
    essPublic: (v) => (ESS_OVERRIDE_SET(v) ? '' : v.essPublic),
    essPassenger: (v) => (ESS_OVERRIDE_SET(v) ? '' : v.essPassenger),
    essLying: (v) => (ESS_OVERRIDE_SET(v) ? '' : v.essLying),
    essTalking: (v) => (ESS_OVERRIDE_SET(v) ? '' : v.essTalking),
    essAfterLunch: (v) => (ESS_OVERRIDE_SET(v) ? '' : v.essAfterLunch),
    essTraffic: (v) => (ESS_OVERRIDE_SET(v) ? '' : v.essTraffic),
    essTotal: (v) => {
      const items = ['essReading', 'essTv', 'essPublic', 'essPassenger', 'essLying', 'essTalking', 'essAfterLunch', 'essTraffic'];
      const override = Number(unwrap(v.essOverride));
      const total = ESS_OVERRIDE_SET(v)
        ? override
        : items.reduce((sum, k) => sum + (Number(unwrap(v[k])) || 0), 0);
      const band = total >= 16 ? 'Severe' : total >= 11 ? 'Moderate' : 'Normal';
      return `${total} / 24 — ${band}`;
    },
    stopBangScore: (v) => {
      const keys = ['sbSnoring', 'sbTired', 'sbObservedApnea', 'sbPressure', 'sbBmi', 'sbAge', 'sbNeck', 'sbGender'];
      return keys.filter((k) => Boolean(unwrap(v[k]))).length;
    },
    curb65Score: (v) => {
      const keys = ['curbConfusion', 'curbUrea', 'curbRespRate', 'curbBp', 'curbAge'];
      return keys.filter((k) => Boolean(unwrap(v[k]))).length;
    },
    ginaControlLabel: (v) => {
      const keys = ['ginaDaytimeSymptoms', 'ginaNocturnalWaking', 'ginaReliever', 'ginaActivityLimitation'];
      const ticked = keys.filter((k) => Boolean(unwrap(v[k]))).length;
      if (ticked === 0) return 'Well-Controlled';
      if (ticked <= 2) return 'Partly Controlled';
      return 'Uncontrolled';
    },
    abeGroup: (v) => {
      const modExac = Number(unwrap(v.moderateExacerbations));
      const hospExac = Number(unwrap(v.hospitalizedExacerbations));
      const mmrc = Number(String(unwrap(v.mmrcGrade) ?? '').replace(/\D/g, ''));
      const cat = Number(unwrap(v.catScore));
      if ((modExac >= 2 && !Number.isNaN(modExac)) || (hospExac >= 1 && !Number.isNaN(hospExac)))
        return 'Group E';
      if ((mmrc >= 2 && !Number.isNaN(mmrc)) || (cat >= 10 && !Number.isNaN(cat))) return 'Group B';
      return 'Group A';
    },
    desatDrop: (v) => {
      const baseline = Number(unwrap(v.baselineSpo2));
      const nadir = Number(unwrap(v.nadirSpo2));
      if (Number.isNaN(baseline) || Number.isNaN(nadir)) return '';
      return baseline - nadir;
    },
    rvTlcRatio: (v) => {
      const rv = Number(unwrap(v.residualVolume));
      const tlc = Number(unwrap(v.tlcAbsolute));
      if (Number.isNaN(rv) || Number.isNaN(tlc) || tlc <= 0) return '';
      return +((rv / tlc) * 100).toFixed(1);
    },
    fvcPctPredicted: (v) => {
      const post = Number(unwrap(v.fvcPostBd));
      const pred = Number(unwrap(v.fvcPredicted));
      if (Number.isNaN(post) || Number.isNaN(pred) || pred <= 0) return '';
      return Math.round((post / pred) * 100);
    },
    fev1PctPredicted: (v) => {
      const post = Number(unwrap(v.fev1PostBd));
      const pred = Number(unwrap(v.fev1Predicted));
      if (Number.isNaN(post) || Number.isNaN(pred) || pred <= 0) return '';
      return Math.round((post / pred) * 100);
    },
    fev1DeltaMl: (v) => {
      const post = Number(unwrap(v.fev1PostBd));
      const pre = Number(unwrap(v.fev1PreBd));
      if (Number.isNaN(post) || Number.isNaN(pre)) return '';
      return Math.round((post - pre) * 1000);
    },
    fev1DeltaPct: (v) => {
      const post = Number(unwrap(v.fev1PostBd));
      const pre = Number(unwrap(v.fev1PreBd));
      if (Number.isNaN(post) || Number.isNaN(pre) || pre <= 0) return '';
      return +(((post - pre) / pre) * 100).toFixed(1);
    },
    fev1FvcRatioPredicted: (v) => {
      const fev1 = Number(unwrap(v.fev1Predicted));
      const fvc = Number(unwrap(v.fvcPredicted));
      if (Number.isNaN(fev1) || Number.isNaN(fvc) || fvc <= 0) return '';
      return +((fev1 / fvc) * 100).toFixed(1);
    },
    fev1FvcRatioPreBd: (v) => {
      const fev1 = Number(unwrap(v.fev1PreBd));
      const fvc = Number(unwrap(v.fvcPreBd));
      if (Number.isNaN(fev1) || Number.isNaN(fvc) || fvc <= 0) return '';
      return +((fev1 / fvc) * 100).toFixed(1);
    },
    fev1FvcRatioPostBd: (v) => {
      const fev1 = Number(unwrap(v.fev1PostBd));
      const fvc = Number(unwrap(v.fvcPostBd));
      if (Number.isNaN(fev1) || Number.isNaN(fvc) || fvc <= 0) return '';
      return +((fev1 / fvc) * 100).toFixed(1);
    },
    pefrChange: (v) => {
      const post = Number(unwrap(v.pefrPostBd));
      const pre = Number(unwrap(v.pefrPreBd));
      if (Number.isNaN(post) || Number.isNaN(pre)) return '';
      return post - pre;
    },

  },
  nephrology_dialysis: {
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
    caPo4Product: (v) => {
      const ca = Number(unwrap(v.calcium));
      const po4 = Number(unwrap(v.phosphate));
      if (Number.isNaN(ca) || Number.isNaN(po4)) return '';
      return +(ca * po4).toFixed(1);
    },
  },
  cardiology_cath_lab: {
    hfPhenotype: (v) => {
      const lvef = Number(unwrap(v.lvef));
      if (Number.isNaN(lvef) || String(unwrap(v.lvef) ?? '') === '') return '';
      if (lvef <= 40) return 'HFrEF (reduced EF)';
      if (lvef <= 49) return 'HFmrEF (mildly reduced EF)';
      return 'HFpEF (preserved EF)';
    },
    // QTc (Bazett) = QT ÷ √RR, RR = 60 ÷ HR (seconds).
    qtcBazett: (v) => {
      const qt = Number(unwrap(v.qtUncorrected));
      const hr = Number(unwrap(v.ventricularRate));
      if (Number.isNaN(qt) || Number.isNaN(hr) || hr <= 0 || qt <= 0) return '';
      const rr = 60 / hr;
      return Math.round(qt / Math.sqrt(rr));
    },
  },
  orthopedics_traumatology: {
    hhsTotal: (v) => {
      const pain = Number(unwrap(v.hhsPain)) || 0;
      const gait = Number(unwrap(v.hhsGaitFunction)) || 0;
      const deformity = Number(unwrap(v.hhsDeformityRom)) || 0;
      return pain + gait + deformity;
    },
    koosMean: (v) => {
      const pain= Number(unwrap(v.koosPain)) || 0;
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
  },
  gastroenterology_liver: {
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
      const ascites = String(unwrap(v.ascitesGrade) ?? '');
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
      const right = Number(unwrap(v.bbpsRight)) || 0;
      const transverse = Number(unwrap(v.bbpsTransverse)) || 0;
      const left = Number(unwrap(v.bbpsLeft)) || 0;
      return right + transverse + left;
    },
  },
};