import type { ComputeFn } from './types';
import { unwrap, ESS_OVERRIDE_SET } from './shared';

export const pulmonologyCompute: Record<string, ComputeFn> = {
  lightsCriteriaResult: (v) => {
    const o = pulmonologyCompute;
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
    const o = pulmonologyCompute;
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
};
