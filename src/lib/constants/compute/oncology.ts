import type { ComputeFn } from './types';
import { unwrap } from './shared';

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

export const oncologyCompute: Record<string, ComputeFn> = {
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
        ? oncologyCompute.duBoisBsa(v)
        : oncologyCompute.mostellerBsa(v);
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
    const bed10 = Number(oncologyCompute.bede10(v));
    if (!bed10 || Number.isNaN(bed10)) return '';
    return (bed10 / 1.2).toFixed(2);
  },
};
