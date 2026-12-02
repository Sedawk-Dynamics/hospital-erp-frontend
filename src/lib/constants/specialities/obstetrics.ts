import type { SpecialtyCategories, SpecialtyCategoryLabels } from './types';

export const obstetricsGynecology: SpecialtyCategories = {
  anc_maternal_screening: [
    {
      heading: 'Obstetric Parity (GPLAE) & Naegele Dating',
      inputs: [
        { key: 'gravida', label: 'G (Gravida)', type: 'number' },
        { key: 'para', label: 'P (Para)', type: 'number' },
        { key: 'living', label: 'L (Living)', type: 'number' },
        { key: 'abortions', label: 'A (Abortions)', type: 'number' },
        { key: 'ectopic', label: 'E (Ectopic)', type: 'number' },
        { key: 'lmpDate', label: 'LMP Date', type: 'datetime' },
        { key: 'cycleLength', label: 'Cycle Length', type: 'number', unit: 'days' },
        { key: 'crlEddOverride', label: '1st Trimester CRL EDD Override', type: 'datetime' },
        { key: 'maternalAboRh', label: 'Maternal ABO / Rh Group', type: 'text' },
        { key: 'edd', label: 'Calculated EDD ', type: 'text', auto: true },
        { key: 'pog', label: 'Period of Gestation', type: 'text', auto: true },
        { key: 'trimester', label: 'Stage', type: 'text', auto: true },
      ],
    },
    {
      heading: 'FOGSI / MoHFW Antenatal Risk & Metabolic Screening',
      inputs: [
        { key: 'maternalHb', label: 'Maternal Hb', type: 'number', unit: 'g/dL' },
        { key: 'dipsiGlucose', label: 'DIPSI 75g 2-Hr Glucose', type: 'number', unit: 'mg/dL' },
        { key: 'serumTsh', label: 'Serum TSH', type: 'number', unit: 'mIU/L' },
        { key: 'td1Date', label: 'Td-1 Vaccine Date', type: 'datetime' },
        { key: 'td2Date', label: 'Td-2 / Booster Date', type: 'datetime' },
        { key: 'anemiaInterpretation', label: 'Anemia Interpretation', type: 'text', auto: true },
        { key: 'gdmInterpretation', label: 'GDM Interpretation', type: 'text', auto: true },
      ],
    },
    {
      heading: 'Longitudinal Antenatal Visit Flowsheet',
      inputs: [
        {
          key: 'ancVisitLog',
          label: 'ANC Visit Log',
          type: 'table',
          columns: [
            { key: 'date', label: 'Date', type: 'datetime' },
            { key: 'pog', label: 'POG', type: 'text' },
            { key: 'weight', label: 'Wt (kg)', type: 'text' },
            { key: 'bp', label: 'BP', type: 'text' },
            { key: 'sfh', label: 'SFH (cm)', type: 'text' },
            { key: 'fhr', label: 'FHR (bpm)', type: 'text' },
            { key: 'urineAlbumin', label: 'Urine Albumin', type: 'text' },
            { key: 'hb', label: 'Hb (g/dL)', type: 'text' },
            { key: 'remarks', label: 'Remarks/Plan', type: 'text' },
          ],
        },
      ],
    },
  ],
  pmsma_hrp: [
    {
      heading: 'Registry Header',
      inputs: [
        { key: 'rchId', label: 'RCH ID (12-digit)', type: 'text' },
        {
          key: 'pmsmaSchedule',
          label: 'PMSMA Schedule',
          type: 'select',
          options: [
            '9th of Month (Standard)',
            '24th e-PMSMA HRP Follow-up',
            'Weekly HRP Clinic at FRU',
          ],
        },
        { key: 'ashaContact', label: 'ASHA / Contact (name & mobile)', type: 'text' },
        {
          key: 'pmsmaHrpLog',
          label: 'PMSMA High-Risk Pregnancy Log',
          type: 'table',
          columns: [
            {
              key: 'riskCategory',
              label: 'National PMSMA Risk Category',
              type: 'select',
              options: [
                'Severe Maternal Anemia (Hb < 7.0 g/dL)',
                'Moderate Anemia Refractory to Oral Iron / Late 2nd–3rd Trimester (Hb 7.0–9.9)',
                'Hypertensive Disorders (Gestational HTN / Pre-Eclampsia / Eclampsia)',
                'Gestational Diabetes (DIPSI ≥140) or Overt Diabetes',
                'Maternal Thyroid Disorder (Hypo / Hyperthyroidism)',
                'Adolescent / Teenage Pregnancy (Age < 19)',
                'Elderly Primigravida / Advanced Maternal Age (≥ 35)',
                'Short Maternal Stature (Height < 140 cm — CPD risk)',
                'Severe Underweight (<40 kg / BMI <18.5) or Morbid Obesity (BMI ≥30)',
                'Grand Multiparity (Parity ≥ 4)',
                'Previous Cesarean (1 or ≥2 LSCS) / Prior Uterine Scar',
                'Bad Obstetric History (≥2 abortions, stillbirth, early neonatal loss)',
                'Malpresentation / Abnormal Lie (≥32–36 wks: breech, transverse, oblique)',
                'Multiple Gestation (Twins / Triplets / Higher-order)',
                'Antepartum Hemorrhage (Placenta Previa / Low-lying / Abruptio)',
                'Amniotic Fluid Disorder (Oligo AFI <5 / Poly AFI >24)',
                'Fetal Growth Restriction (FGR/IUGR) or Suspected Macrosomia (>4.0 kg)',
                'Rh-Negative / Rh Isoimmunization (ICT+ / prior hydrops)',
                'Maternal Heart Disease (Rheumatic / Valvular / Congenital / PPCM)',
                'Maternal Infections (HIV, Syphilis/VDRL+, HBsAg+, HCV, TORCH, Malaria)',
                'Active TB, Moderate–Severe Asthma, or Chronic Lung Disease',
                'CKD, Epilepsy/Seizure Disorder, or Hepatic Disorder (ICP/Hepatitis)',
                'Hemoglobinopathies & Bleeding Disorders (Sickle Cell, Thalassemia, Thrombocytopenia)',
                'Preterm Labour (<37 wks), PPROM, Cervical Insufficiency, or Post-Dated (>40 wks)',
                'Pelvic/Uterine Mass (Fibroid/Ovarian Cyst), Mullerian Anomaly, Autoimmune (SLE/APLA), or IVF/ART',
                'Other/Custom',
              ],
            },
            { key: 'customRiskSpec', label: 'Custom Specification', type: 'text' },
            { key: 'dateIdentified', label: 'Date Identified', type: 'datetime' },
            { key: 'followUpDueDate', label: 'Follow-Up Due Date', type: 'datetime' },
            { key: 'referralFacility', label: 'Referral Facility', type: 'text' },
            { key: 'birthPreparednessPlan', label: 'Birth Preparedness Plan', type: 'text' },
            {
              key: 'outcomeStatus',
              label: 'Outcome Status',
              type: 'select',
              options: [
                'Active',
                'Stabilized',
                'Referred',
                'Admitted',
                'Delivered healthy',
                'Delivered complication',
                'Missed — ASHA triggered',
              ],
            },
            { key: 'outcomeRemarks', label: 'Outcome Remarks', type: 'text' },
          ],
        },
      ],
    },
  ],
  labour_delivery_postpartum: [],
  gynecology_palm_coein: [
    {
      heading: 'Gynecology (PALM-COEIN)',
      inputs: [
        {
          key: 'figoAubEtiology',
          label: 'FIGO AUB Etiology (PALM-COEIN)',
          type: 'select',
          options: [
            'AUB-P',
            'AUB-A',
            'AUB-L',
            'AUB-M',
            'AUB-C',
            'AUB-O',
            'AUB-E',
            'AUB-I',
          ],
        },
        {
          key: 'cervicalScreening',
          label: 'Cervical Screening (VIA/Pap/HPV DNA)',
          type: 'select',
          options: [
            'NILM-VIA Negative',
            'VIA Positive',
            'ASC-US-LSIL',
            'HSIL-Suspicious',
          ],
        },
        { key: 'pelvicUltrasound', label: 'Pelvic Ultrasound (TAS/TVS) Summary', type: 'textarea' },
      ],
    },
  ],
  form_f_pcpndt: [],
};

export const obstetricsGynecologyLabels: SpecialtyCategoryLabels = {
  anc_maternal_screening: 'ANC & Maternal Screening',
  pmsma_hrp: 'PMSMA High-Risk Pregnancy (HRP)',
  labour_delivery_postpartum: 'Labour, Delivery & Postpartum',
  gynecology_palm_coein: 'Gynecology (PALM-COEIN)',
  form_f_pcpndt: 'Form F (PC-PNDT Validation)',
};








































































