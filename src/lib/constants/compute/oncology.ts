import type { ComputeFn } from './types';
import { unwrap } from './shared';

export const ONCOLOGY_ADVERSE_EFFECTS: {
  adverseEffect: string;
  grades: { [grade: string]: { criteria: string; recommendedManagement: string } };
}[] = [
  {
    adverseEffect: 'Neutrophil Count Decreased (Neutropenia)-Hematologic',
    grades: {
      G0: { criteria: 'Within normal limits (ANC >= 2,000 /µL)', recommendedManagement: 'Within normal limits (ANC >= 2,000 /µL)' },
      G1: { criteria: 'LLN to 1,500 /µL', recommendedManagement: 'Proceed if clinical protocol permits; repeat CBC prior to next cycle.' },
      G2: { criteria: '1,000 to < 1,500 /µL', recommendedManagement: 'Hold cytotoxic cycle until ANC >= 1,500/µL; consider secondary G-CSF support.' },
      G3: { criteria: '500 to < 1,000 /µL (Severe Neutropenia)', recommendedManagement: 'HOLD chemotherapy. Re-check CBC in 48–72h; add Filgrastim/Pegfilgrastim; reduce next cycle to 75–80% if recurrent.' },
      G4: { criteria: '< 500 /µL (Life-threatening agranulocytosis)', recommendedManagement: 'IMMEDIATE HOLD. Reverse barrier nursing, urgent G-CSF, reduce subsequent dose to 75% upon recovery.' },
    },
  },
  {
    adverseEffect: 'Febrile Neutropenia (ANC <1,000 + Temp >=38.3°C)-Hematologic',
    grades: {
      G0: { criteria: 'Hematologic', recommendedManagement: 'Routine neutropenic fever counseling provided.' },
      G1: { criteria: 'Not applicable in CTCAE v5.0 (Grade 3–5 event)', recommendedManagement: 'Classify as Grade 3 if febrile neutropenia criteria met.' },
      G2: { criteria: 'Not applicable in CTCAE v5.0 (Grade 3–5 event)', recommendedManagement: 'Classify as Grade 3 if febrile neutropenia criteria met.' },
      G3: { criteria: 'ANC <1,000/µL with single oral temp >38.3°C (101°F) or >=38.0°C sustained >1h', recommendedManagement: 'EMERGENCY ADMISSION: Blood cultures ×2 sets, administer IV Cefoperazone-Sulbactam or Piperacillin-Tazobactam within 60 mins; reduce future chemo dose 20–25% + primary G-CSF.' },
      G4: { criteria: 'Life-threatening consequences (septic shock, hypotension, multi-organ dysfunction)', recommendedManagement: 'ICU Sepsis Bundle: Meropenem ± Vancomycin + Vasopressors; permanent regimen re-evaluation.' },
    },
  },
  {
    adverseEffect: 'Platelet Count Decreased (Thrombocytopenia)-Hematologic',
    grades: {
      G0: { criteria: 'Within normal limits (>= 150,000 /µL)', recommendedManagement: 'Proceed with 100% scheduled dose.' },
      G1: { criteria: 'LLN to 75,000 /µL', recommendedManagement: 'Proceed if >= 100,000/µL; caution/defer if 75k–99k per protocol.' },
      G2: { criteria: '50,000 to < 75,000 /µL', recommendedManagement: 'HOLD chemotherapy until Platelets >= 100,000/µL.' },
      G3: { criteria: '25,000 to < 50,000 /µL', recommendedManagement: 'HOLD chemotherapy; monitor mucosal bleeding; reduce Carboplatin/myelosuppressive dose by 25% on recovery.' },
      G4: { criteria: '< 25,000 /µL (Spontaneous hemorrhage risk)', recommendedManagement: 'URGENT Single-Donor Platelet (SDP) transfusion if <10,000/µL or active bleeding (<20,000/µL if febrile); 25–50% dose reduction.' },
    },
  },
  {
    adverseEffect: 'Anemia (Hemoglobin Decreased)-Hematologic',
    grades: {
      G0: { criteria: 'Hemoglobin within normal limits', recommendedManagement: 'Continue standard care.' },
      G1: { criteria: 'Hb < LLN to 10.0 g/dL', recommendedManagement: 'Evaluate iron studies (Ferritin, TSAT), Vitamin B12 & Folate.' },
      G2: { criteria: 'Hb 8.0 to < 10.0 g/dL', recommendedManagement: 'Supplement IV Ferric Carboxymaltose if functional iron deficiency; monitor cardiopulmonary symptoms.' },
      G3: { criteria: 'Hb < 8.0 g/dL; PRBC transfusion indicated', recommendedManagement: 'Transfuse Leukodepleted Packed RBCs to target Hb >8–9 g/dL prior to radiation/chemotherapy.' },
      G4: { criteria: 'Life-threatening consequences; urgent intervention indicated', recommendedManagement: 'Emergency resuscitation & leukoreduced PRBC transfusion; hold cytotoxic infusion.' },
    },
  },
  {
    adverseEffect: 'Chemotherapy-Induced Nausea & Vomiting (CINV)-GI & Mucosal',
    grades: {
      G0: { criteria: 'No nausea or emesis', recommendedManagement: 'Maintain current antiemetic prophylaxis.' },
      G1: { criteria: 'Loss of appetite without alteration in eating habits; 1–2 episodes/24h', recommendedManagement: 'Add breakthrough Ondansetron 8mg / Domperidone / Metoclopramide PRN.' },
      G2: { criteria: 'Oral intake decreased without significant weight loss; 3–5 episodes/24h; IV fluids <24h', recommendedManagement: 'Escalate next cycle to 4-drug NCG regimen (NK1 + Palonosetron + Dexa + Olanzapine 5mg); IV hydration.' },
      G3: { criteria: 'Inadequate oral caloric/fluid intake; >=6 episodes/24h; TPN or hospitalization indicated', recommendedManagement: 'Admit for IV rehydration & electrolyte K+/Mg2+ correction; mandatory antiemetic escalation + consider 20% dose reduction.' },
      G4: { criteria: 'Life-threatening consequences (hypokalemic alkalosis, Mallory-Weiss tear, shock)', recommendedManagement: 'Inpatient HDU stabilization; hold chemotherapy.' },
    },
  },
  {
    adverseEffect: 'Oral Mucositis / Stomatitis - GI & Mucosal',
    grades: {
      G0: { criteria: 'Intact oral mucosa', recommendedManagement: 'Continue salt-soda mouthwash QID.' },
      G1: { criteria: 'Asymptomatic or mild erythema; normal diet maintained', recommendedManagement: 'Benzydamine 0.15% + Saline-bicarbonate mouth rinses; oral cryotherapy with 5-FU bolus.' },
      G2: { criteria: 'Moderate pain or ulcers not interfering with oral intake; modified soft diet', recommendedManagement: 'Topical lignocaine viscous + magic mouthwash; rule out oral candidiasis (Fluconazole if thrush).' },
      G3: { criteria: 'Severe pain; interfering with oral liquid/solid intake', recommendedManagement: 'HOLD 5-FU / Methotrexate / Anthracycline until <= Grade 1; systemic analgesia + IV nutrition; reduce next dose by 25%.' },
      G4: { criteria: 'Life-threatening airway compromise or tissue necrosis; urgent intervention', recommendedManagement: 'Inpatient admission, airway protection, parenteral nutrition, test DPYD deficiency if on 5-FU/Capecitabine.' },
    },
  },
  {
    adverseEffect: 'Chemotherapy-Induced Diarrhea - GI & Mucosal',
    grades: {
      G0: { criteria: 'Normal baseline bowel frequency', recommendedManagement: 'Continue standard dietary counseling.' },
      G1: { criteria: 'Increase of <4 stools/day over baseline', recommendedManagement: 'WHO ORS + Loperamide 4 mg stat, then 2 mg after each loose stool (max 16 mg/day).' },
      G2: { criteria: 'Increase of 4–6 stools/day over baseline; limiting instrumental ADL', recommendedManagement: 'Hold Irinotecan/5-FU until resolved to <=Grade 1; aggressive oral/IV electrolytes; stool C. difficile check.' },
      G3: { criteria: 'Increase of >=7 stools/day over baseline; hospitalization; limiting self-care ADL', recommendedManagement: 'ADMIT for IV Ringer Lactate/NS + Octreotide 100–150 mcg SC TID if Loperamide-refractory; reduce next cycle dose by 25%.' },
      G4: { criteria: 'Life-threatening hemodynamic collapse / hypovolemic shock', recommendedManagement: 'ICU resuscitation, broad-spectrum antibiotics, test UGT1A1/DPYD; discontinue offending agent.' },
    },
  },
  {
    adverseEffect: 'Peripheral Sensory Neuropathy (Taxane / Platinum) - GI & Mucosal',
    grades: {
      G0: { criteria: 'Intact distal sensation', recommendedManagement: 'Monitor distal finger/toe paresthesia each cycle.' },
      G1: { criteria: 'Asymptomatic paresthesia or loss of deep tendon reflexes', recommendedManagement: 'Continue full dose; avoid cold exposure if on Oxaliplatin.' },
      G2: { criteria: 'Moderate paresthesia; limiting instrumental ADL (buttoning clothes, typing)', recommendedManagement: 'Consider 20–25% reduction of Paclitaxel / Oxaliplatin (STOP-and-GO OPTIMOX strategy); add Duloxetine 30–60mg OD.' },
      G3: { criteria: 'Severe sensory loss/pain; limiting self-care ADL or assistive device required', recommendedManagement: 'HOLD neurotoxic agent (Paclitaxel / Vincristine / Oxaliplatin) until <=Grade 1; permanently reduce by 25–50% or switch agent.' },
      G4: { criteria: 'Life-threatening motor/autonomic paralysis', recommendedManagement: 'Permanently discontinue neurotoxic agent; neurology consult.' },
    },
  },
  {
    adverseEffect: 'Hepatotoxicity (AST / ALT / Bilirubin Elevation) - GI & Mucosal',
    grades: {
      G0: { criteria: 'AST/ALT & Bilirubin within normal limits', recommendedManagement: 'Full hepatic clearance drugs permitted.' },
      G1: { criteria: 'AST/ALT >ULN–3.0× ULN; Bilirubin >ULN–1.5× ULN', recommendedManagement: 'Monitor LFTs every cycle; review concomitant hepatotoxins.' },
      G2: { criteria: 'AST/ALT >3.0–5.0× ULN; Bilirubin >1.5–3.0× ULN', recommendedManagement: 'Reduce Doxorubicin by 50% (if Bili 1.5–3.0 mg/dL) & adjust Paclitaxel/Irinotecan; check HBV/HCV viral load.' },
      G3: { criteria: 'AST/ALT >5.0–20.0× ULN; Bilirubin >3.0–10.0× ULN', recommendedManagement: 'HOLD hepatically-cleared cytotoxics / TKIs / Checkpoint Inhibitors (start Prednisolone 1 mg/kg if immune-mediated hepatitis).' },
      G4: { criteria: 'AST/ALT >20.0× ULN or Bilirubin >10.0× ULN / Acute hepatic failure', recommendedManagement: 'Permanently discontinue offending agent; urgent hepatology consult.' },
    },
  },
];

export const ONCOLOGY_PRIMARY_SITE_MAP: {
  primarySiteTemplate: string;
  workingClinicalDiagnosis: string;
  icd10Topography: string;
  histopathologySubtype: string;
}[] = [
    {
      primarySiteTemplate: 'Breast — Invasive Ductal / Lobular Carcinoma (C50.4)',
      workingClinicalDiagnosis: 'Breast — Invasive Ductal / Lobular Carcinoma',
      icd10Topography: 'C50.4',
      histopathologySubtype: 'Invasive Carcinoma of No Special Type (NST / IDC)',
    },
    {
      primarySiteTemplate: 'Lung — Non-Small Cell Lung Cancer (Adenocarcinoma) (C34.1)',
      workingClinicalDiagnosis: 'Lung — Non-Small Cell Lung Cancer (Adenocarcinoma)',
      icd10Topography: 'C34.1',
      histopathologySubtype: 'Pulmonary Adenocarcinoma (Acinar/Solid predominant)',
    },
    {
      primarySiteTemplate: 'Oral Cavity / Buccal Mucosa — Squamous Cell Carcinoma (C06.0)',
      workingClinicalDiagnosis: 'Oral Cavity / Buccal Mucosa — Squamous Cell Carcinoma',
      icd10Topography: 'C06.0',
      histopathologySubtype: 'Moderately Differentiated Squamous Cell Carcinoma',
    },
    {
      primarySiteTemplate: 'Colon / Rectosigmoid — Colorectal Adenocarcinoma (C18.7)',
      workingClinicalDiagnosis: 'Colon / Rectosigmoid — Colorectal Adenocarcinoma',
      icd10Topography: 'C18.7',
      histopathologySubtype: 'Invasive Colorectal Adenocarcinoma',
    },
    {
      primarySiteTemplate: 'Uterine Cervix — Squamous Cell Carcinoma (C53.9)',
      workingClinicalDiagnosis: 'Uterine Cervix — Squamous Cell Carcinoma',
      icd10Topography: 'C53.9',
      histopathologySubtype: 'HPV-Associated Non-Keratinizing Squamous Cell Carcinoma',
    },
    {
      primarySiteTemplate: 'Ovary / Fallopian Tube — High-Grade Serous Carcinoma (C56.9)',
      workingClinicalDiagnosis: 'Ovary / Fallopian Tube — High-Grade Serous Carcinoma',
      icd10Topography: 'C56.9',
      histopathologySubtype: 'High-Grade Serous Epithelial Carcinoma',
    },
    {
      primarySiteTemplate: 'Lymph Node — Diffuse Large B-Cell Lymphoma (DLBCL) (C77.9)',
      workingClinicalDiagnosis: 'Lymph Node — Diffuse Large B-Cell Lymphoma (DLBCL)',
      icd10Topography: 'C77.9',
      histopathologySubtype: 'Diffuse Large B-Cell Lymphoma, NOS (GCB / ABC)',
    },
    {
      primarySiteTemplate: 'Stomach / GE Junction — Gastric Adenocarcinoma (C16.2)',
      workingClinicalDiagnosis: 'Stomach / GE Junction — Gastric Adenocarcinoma',
      icd10Topography: 'C16.2',
      histopathologySubtype: 'Intestinal-Type Gastric Adenocarcinoma',
    },
    {
      primarySiteTemplate: 'Prostate — Acinar Adenocarcinoma (C61.9)',
      workingClinicalDiagnosis: 'Prostate — Acinar Adenocarcinoma',
      icd10Topography: 'C61.9',
      histopathologySubtype: 'Prostatic Acinar Adenocarcinoma',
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
    { ecog: 'ECOG 2', description: 'Self-care OK; unable to work; up >50% of day', kps: '60% — Requires occasional assistance; cares for most personal needs' },
    { ecog: 'ECOG 3', description: 'Limited self-care; bed/chair >50% of day', kps: '40% — Disabled; requires special care and assistance' },
    { ecog: 'ECOG 4', description: 'Completely disabled; totally confined to bed/chair', kps: '20% — Very sick; active supportive treatment necessary' },
  ];


export const oncologyCompute: Record<string, ComputeFn> = {
  workingClinicalDiagnosis: (v) =>
    ONCOLOGY_PRIMARY_SITE_MAP.find((site) => site.primarySiteTemplate === v.primarySiteTemplate)?.workingClinicalDiagnosis,
  histopathologySubtype: (v) =>
    ONCOLOGY_PRIMARY_SITE_MAP.find((site) => site.primarySiteTemplate === v.primarySiteTemplate)?.histopathologySubtype,
  icd10Topography: (v) =>
    ONCOLOGY_PRIMARY_SITE_MAP.find((site) => site.primarySiteTemplate === v.primarySiteTemplate)?.icd10Topography,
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
