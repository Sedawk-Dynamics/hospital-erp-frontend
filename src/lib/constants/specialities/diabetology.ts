import type { SpecialtyCategories, SpecialtyCategoryLabels } from './types';

export const diabetologyEndocrinology: SpecialtyCategories = {
  smbg_cgm_tir: [
    {
      heading: '7-Point SMBG & CGM Ambulatory Glucose Profile',
      inputs: [
        { key: 'fbg', label: 'Fasting (FBG)', type: 'number', unit: 'mg/dL' },
        { key: 'post2hBf', label: '2h Post-BF', type: 'number', unit: 'mg/dL' },
        { key: 'preLunch', label: 'Pre-Lunch', type: 'number', unit: 'mg/dL' },
        { key: 'post2hLunch', label: '2h Post-Lunch', type: 'number', unit: 'mg/dL' },
        { key: 'preDinner', label: 'Pre-Dinner', type: 'number', unit: 'mg/dL' },
        { key: 'post2hDinner', label: '2h Post-Dinner', type: 'number', unit: 'mg/dL' },
        { key: 'bed3am', label: 'Bed / 3 AM', type: 'number', unit: 'mg/dL' },
        { key: 'mean7pt', label: 'Mean 7-Point', type: 'number', unit: 'mg/dL', auto: true },
        { key: 'peakPpbg', label: 'Peak PPBG', type: 'number', unit: 'mg/dL', auto: true },
        { key: 'smbgHba1c', label: 'HbA1c', type: 'number', unit: '%' },
        { key: 'derivedEag', label: 'Derived eAG (ADAG)', type: 'number', unit: 'mg/dL', auto: true },
        { key: 'tir', label: 'TIR 70–180', type: 'number', unit: '%' },
        { key: 'tbr', label: 'TBR <70', type: 'number', unit: '%' },
        { key: 'tar', label: 'TAR >180', type: 'number', unit: '%' },
        { key: 'glycemicCv', label: 'Glycemic %CV', type: 'number', unit: '%' },
      ],
    },
    {
      heading: 'RSSDI MNT, Millets & FITTE Lifestyle Prescription',
      inputs: [
        {
          key: 'autoEstimateIbw',
          label: 'Auto-Estimate IBW Calories & Fiber',
          type: 'skeleton',
          auto: true,
        },
        { key: 'calorieTarget', label: 'Daily Calorie Target', type: 'number', unit: 'kcal/day' },
        { key: 'fiberTarget', label: 'Dietary Fiber Target', type: 'number', unit: 'g/day' },
        {
          key: 'regionalDietPattern',
          label: 'Regional Indian Diet Pattern & Low-GI Millet Alternative',
          type: 'select',
          options: [
            'South Indian — White Rice Limit + Ragi / Foxtail (Thinai) / Red Rice Swap',
            'North Indian — Refined Wheat Limit + Jowar / Bajra / Missi Roti Swap',
            'West Indian — Zero Jaggery in Dal + Jowar Bhakri & Sprouted Usal',
            "East Indian — Parboiled Rice Portion Cap + Fish / Dal Protein Anchor",
            "Pan-Indian Vegetarian — Soya / Paneer / Sprouted Moong + Whole Millets",
            "Religious / Intermittent Fasting — RSSDI Risk-Stratified Protocol",
          ],
        },
        {
          key: 'carbCountingStatus',
          label: 'Carbohydrate Counting Status',
          type: 'select',
          options: [
            'Not Practicing — Initiate MNT Counselling',
            'RSSDI Indian Plate Method (50-25-25)',
            '15g Carb Exchange Counting',
            'Advanced Gram-to-Insulin (ICR) Counting',
          ],
        },
        {
          key: 'proteinStrategy',
          label: 'Protein Intake Strategy',
          type: 'select',
          options: ['1.0 g/kg/day Standard Adult (15–20% kcal)', "1.2 g/kg/day Sarcopenia / Muscle Preservation" , "0.8 g/kg/day Non-Dialysis DKD (CKD G3-G5) / Muscle Preservation" ],
        },
        { key: 'fitteAerobicDays', label: 'FITTE — Aerobic', type: 'number', unit: 'days/wk' },
        { key: 'fitteSessionMins', label: 'FITTE — Session', type: 'number', unit: 'mins' },
        { key: 'weeklyAerobicMins', label: 'Weekly Aerobic Mins', type: 'number', unit: 'mins',auto:true },
        {
          key: 'fitteResistanceDays',
          label: 'FITTE — Resistance',
          type: 'number',
          unit: 'days/wk',
        },
        {
          key: 'fitteIntensity',
          label: 'FITTE — Intensity Tier',
          type: 'select',
          options: ['Light (40-50% HRmax - Frail/CAD Rehab ) ', 'Moderate (50-70% HRmax - Brisk Talk Test)', 'Moderate-to-Vigorous (70-80% HRmax)'],
        },
        {
          key: 'fitteEnjoyment',
          label: 'FITTE — Enjoyment & Preferred Routine',
          type: 'textarea',
        },
        {
          key: 'fitteExerciseType',
          label: 'FITTE — Exercise Type Selection',
          type: 'multiselect',
          options: [
            'Brisk Walking',
            'Post-Meal 15-Min Walk',
            'Resistance Bands',
            'Cycling-Swimming',
            'Yoga-Pranayama',
          ],
        },
      ],
    },
  ],
  insulin_engine: [
    {
      heading: 'RSSDI/ESI Weight-Based Insulin Engine',
      inputs: [
        {
          key: 'insulinRegimen',
          label: 'Insulin Regimen Architecture',
          type: 'select',
          options: [
            'Full Basal-Bolus (50% Basal Glargine/Degludec · 50% Prandial TID)',
            'Basal-Plus (Basal HS + 1 Rapid Bolus before Largest Carb Meal)',
            'Basal-Only Initiation (0.1–0.2 U/kg Bedtime + OHA)',
            'Premix Biphasic 30/70 Split (2/3 Pre-Breakfast · 1/3 Pre-Dinner)',
          ],
        },
        { key: 'bodyWeight', label: 'Body Weight', type: 'number', unit: 'kg' },
        {
          key: 'sensitivity',
          label: 'Sensitivity (0.2–0.7)',
          type: 'number',
          unit: 'U/kg/day',
        },
        {
          key: 'isfRule',
          label: '500-Rule ICR · ISF Rule',
          type: 'select',
          options: ['1800 Rule', '1500 Rule'],
        },
        { key: 'tdd', label: 'Total Daily Dose (TDD)', type: 'number', unit: 'Units/day', auto: true },
        { key: 'basalDose', label: 'Basal Dose', type: 'number', unit: 'U', auto: true },
        { key: 'prandialSplit', label: 'Prandial Split', type: 'text', auto: true },
        { key: 'icrIcf', label: '500 ICR · ISF', type: 'text', auto: true },
        { key: 'correctionFactor', label: 'Correction Factor', type: 'text', auto: true },
      ],
    },
    {
      heading: 'Mealtime Rapid-Acting Bolus Simulator',
      inputs: [
        { key: 'mealCarbs', label: 'Planned Meal Carbs', type: 'number', unit: 'g' },
        { key: 'preMealBg', label: 'Pre-Meal BG', type: 'number', unit: 'mg/dL' },
        { key: 'targetBg', label: 'Target BG', type: 'number', unit: 'mg/dL' },
        {
          key: 'suggestedBolus',
          label: 'Suggested Bolus (nutritional + correction)',
          type: 'number',
          unit: 'U',
          auto: true,
        },
      ],
    },
  ],
  diabetic_foot_neuropathy: [
    {
      heading: 'Interactive 10g Monofilament Mapping (Right & Left foot)',
      inputs: [
        {
          key: 'footMonofilamentRight',
          label: 'Monofilament Score — Right (/10)',
          type: 'number',
          min: 0,
          max: 10,
        },
        {
          key: 'footMonofilamentLeft',
          label: 'Monofilament Score — Left (/10)',
          type: 'number',
          min: 0,
          max: 10,
        },
        {
          key: 'rightInsensate',
          label: 'Right Insensate Score',
          type: 'number',
          min: 0,
          max: 10,
          auto:true
        },
        {
          key: 'leftInsensate',
          label: 'Left Insensate Score',
          type: 'number',
          min: 0,
          max: 10,
          auto:true
        },
      ],
    },
    {
      heading: 'Tuning Fork, VPT, ABI',
      inputs: [
        {
          key: 'tuningForkVibRight',
          label: '128 Hz Tuning Fork — Right',
          type: 'select',
          options: ['Intact ≥8s', 'Diminished', 'Absent (LOPS)'],
        },
        { key: 'tuningForkVibRightSecs', label: 'Tuning Fork Right', type: 'number', unit: 's' },
        {
          key: 'tuningForkVibLeft',
          label: '128 Hz Tuning Fork — Left',
          type: 'select',
          options: ['Intact ≥8s', 'Diminished', 'Absent (LOPS)'],
        },
        { key: 'tuningForkVibLeftSecs', label: 'Tuning Fork Left', type: 'number', unit: 's' },
        { key: 'vptRight', label: 'VPT Biothesiometer — Right', type: 'number', unit: 'V' },
        { key: 'vptLeft', label: 'VPT Biothesiometer — Left', type: 'number', unit: 'V' },
        { key: 'abiRight', label: 'Ankle-Brachial Index — Right', type: 'number' },
        { key: 'abiLeft', label: 'Ankle-Brachial Index — Left', type: 'number' },
      ],
    },
    {
      heading: 'Cardiovascular Autonomic Neuropathy (CAN) & Postural Hypotension',
      inputs: [
        { key: 'supineSBP', label: 'Supine SBP', type: 'number', unit: 'mmHg' },
        { key: 'supineDBP', label: 'Supine DBP', type: 'number', unit: 'mmHg' },
        { key: 'standingSBP', label: 'Standing 3m SBP', type: 'number', unit: 'mmHg' },
        { key: 'standingDBP', label: 'Standing 3m DBP', type: 'number', unit: 'mmHg' },
        { key: 'deltaSBP', label: 'Delta SBB ', type: 'number', unit: 'mmHg',auto:true },
        { key: 'deltaDBP', label: 'Delta DBP', type: 'number', unit: 'mmHg' ,auto:true},
        { key: 'restingHR', label: 'Resting HR', type: 'number', unit: 'bpm' },
        {
          key: 'autonomicSymptoms',
          label: 'Autonomic Symptoms',
          type: 'multiselect',
          options: [
            'Resting Tachycardia',
            'Hypoglycemia Unawareness',
            'Gastroparesis',
            'Sudomotor Anhidrosis',
          ],
        },
      ],
    },
    {
      heading: 'Wagner Grade & Ankle Reflexes',
      inputs: [
        {
          key: 'wagnerGrade',
          label: 'Wagner Diabetic Foot Ulcer Classification',
          type: 'select',
          options: ["Grade 0 — Intact skin / Hyperkeratotic callus (High-Risk Foot)", "Grade 1 — Superficial ulcer (Total Contact Offloading)" ,"Grade 2 — Deep ulcer to tendon / joint capsule" ,  "Grade 3 — Osteomyelitis / Abscess (Probe-to-Bone +)" , "Grade 4 — Localized forefoot / toe gangrene" , "Grade 5 — Extensive whole-foot gangrene"],
        },
        {
          key: 'ankleJerkRight',
          label: 'Ankle Jerk Reflex — Right',
          type: 'select',
          options: ['Normal (2+)', 'Diminished (1+)', 'Absent (0)'],
        },
        {
          key: 'ankleJerkLeft',
          label: 'Ankle Jerk Reflex — Left',
          type: 'select',
          options: ['Normal (2+)', 'Diminished (1+)', 'Absent (0)'],
        },
      ],
    },
  ],
  thyroid_lipid_metabolic: [
    {
      heading: 'Thyroid Axis & Autoimmune Screening',
      inputs: [
        {
          key: 'thyroidContext',
          label: 'Thyroid Context',
          type: 'select',
          options: [
            'Non-Pregnant Adult',
            '1st Trimester Pregnancy',
            '2nd-3rd Trimester',
            'Type 1 DM Autoimmune Screen',
          ],
        },
        { key: 'tsh', label: 'TSH', type: 'number', unit: 'mIU/L' },
        { key: 'freeT3', label: 'Free T3', type: 'number', unit: 'pg/mL' },
        { key: 'freeT4', label: 'Free T4', type: 'number', unit: 'ng/dL' },
        { key: 'antiTpo', label: 'Anti-TPO', type: 'number', unit: 'IU/mL' },
      ],
    },
    {
      heading: 'HOMA-IR, HOMA-β & eAG',
      inputs: [
        { key: 'fastingGlucose', label: 'Fasting Glucose', type: 'number', unit: 'mg/dL' },
        { key: 'fastingInsulin', label: 'Fasting Insulin', type: 'number', unit: 'µIU/mL' },
        { key: 'hba1c', label: 'HbA1c', type: 'number', unit: '%' },
        { key: 'homaIr', label: 'HOMA-IR', type: 'number', auto: true },
        { key: 'homaBeta', label: 'HOMA-β', type: 'number', auto: true },
        { key: 'derivedeag', label: 'Derived eAG', type: 'number', unit: 'mg/dL', auto: true },
        { key: 'measuredNa', label: 'Measured Na⁺', type: 'number', unit: 'mEq/L' },
        { key: 'acuteRbs', label: 'Acute RBS', type: 'number', unit: 'mg/dL' },
        {
          key: 'katzCorrectedNa',
          label: 'Katz Corrected Na',
          type: 'number',
          unit: 'mEq/L',
          auto: true,
        },
      ],
    },
    {
      heading: 'Comprehensive Lipid Metabolism (LAI South Asian)',
      inputs: [
        {
          key: 'computeFriedewaldLdl',
          label: 'Compute Friedewald LDL',
          type: 'skeleton',
          auto: true,
        },
        {
          key: 'laiAscvdRisk',
          label: 'LAI ASCVD Risk Stratification',
          type: 'select',
          options: ['High', 'Very High', 'Extreme Risk'],
        },
        { key: 'totalChol', label: 'Total Chol', type: 'number', unit: 'mg/dL' },
        { key: 'triglycerides', label: 'Triglycerides', type: 'number', unit: 'mg/dL' },
        { key: 'hdlC', label: 'HDL-C', type: 'number', unit: 'mg/dL' },
        { key: 'ldlC', label: 'LDL-C', type: 'number', unit: 'mg/dL' },
        { key: 'nonHdlC', label: 'Non-HDL-C', type: 'number', unit: 'mg/dL', auto: true },
        { key: 'tgHdlRatio', label: 'TG/HDL Ratio', type: 'number', auto: true },
      ],
    },
    {
      heading: 'Bone Mineral, 25-OH Vitamin D & Intact PTH',
      inputs: [
        { key: 'serumCalcium', label: 'Serum Calcium', type: 'number', unit: 'mg/dL' },
        { key: 'serumAlbumin', label: 'Serum Albumin', type: 'number', unit: 'g/dL' },
        { key: 'phosphorus', label: 'Phosphorus', type: 'number', unit: 'mg/dL' },
        { key: 'alkPhosphatase', label: 'Alk Phosphatase', type: 'number', unit: 'U/L' },
        { key: 'vitaminD25', label: '25-OH Vitamin D', type: 'number', unit: 'ng/mL' },
        { key: 'intactPth', label: 'Intact PTH', type: 'number', unit: 'pg/mL' },
        { key: 'correctedCa', label: 'Corrected Ca', type: 'number', unit: 'mg/dL', auto: true },
      ],
    },
  ],
  complication_screening: [
    {
      heading: 'Diabetic Kidney Disease (DKD) — UACR & eGFR Trajectory',
      inputs: [
        {
          key: 'computeCkdEpiEgfr',
          label: 'Compute 2021 CKD-EPI eGFR',
          type: 'skeleton',
          auto: true,
        },
        { key: 'plotEgfr', label: 'Plot Current eGFR on Graph', type: 'skeleton', auto: true },
        { key: 'spotUacr', label: 'Spot UACR', type: 'number', unit: 'mg/g' },
        { key: 'dkdCreatinine', label: 'Serum Creatinine', type: 'number', unit: 'mg/dL' },
        { key: 'egfr', label: 'eGFR', type: 'number', unit: 'mL/min/1.73m²' },
        { key: 'serumPotassium', label: 'Serum K⁺', type: 'number', unit: 'mEq/L' },
        { key: 'dkdStage', label: 'DKD Stage (A1–A3 / G1–G5)', type: 'text', auto: true },
        {
          key: 'kdigoPillars',
          label: 'KDIGO Renoprotective Pillars',
          type: 'multiselect',
          options: ['ACEi/ARB', 'SGLT2i', 'Finerenone nsMRA'],
        },
        {
          key: 'egfrTrajectory',
          label: 'eGFR Trajectory',
          type: 'table',
          columns: [
            { key: 'visitDate', label: 'Visit Date', type: 'datetime' },
            { key: 'egfrPoint', label: 'eGFR', type: 'number' },
            { key: 'uacrPoint', label: 'UACR', type: 'number' },
          ],
        },
      ],
    },
    {
      heading: 'Diabetic Retinopathy (ETDRS) & Macular Edema',
      inputs: [
        {
          key: 'odFundus',
          label: 'Right Eye (OD) Fundus Status',
          type: 'select',
          options: ['No Apparent Diabetic Retinopathy', 'Mild NPDR (Microaneurysms only)', 'Moderate NPDR', 'Severe NPDR (4-2-1 Rule)', 'Proliferative DR (PDR — NVD / NVE / VH)'],
        },
        {
          key: 'osFundus',
          label: 'Left Eye (OS) Fundus Status',
          type: 'select',
          options: ['No Apparent Diabetic Retinopathy', 'Mild NPDR (Microaneurysms only)', 'Moderate NPDR', 'Severe NPDR (4-2-1 Rule)', 'Proliferative DR (PDR — NVD / NVE / VH)'],        },
        {
          key: 'dme',
          label: 'Diabetic Macular Edema (DME)',
          type: 'select',
          options: ['Absent (Normal Foveal Contour', 'Non-Center-Involving DME', 'Center-Involving DME (Urgent Anti-VEGF/OCT'],
        },
        { key: 'lastDilatedExam', label: 'Last Dilated Exam Date', type: 'datetime' },
        { key: 'daysSinceExamined', label: 'Days Since Last Examined', type: 'number', auto: true },
        {
          key: 'fundusModality',
          label: 'Fundus Screening Modality',
          type: 'select',
          options: ['Dilated Indirect Ophthalmoscopy', 'Non-Mydriatic Digital/AI Fundus Camera', 'SD-OCT Macula + Fluorescein Anglography'],
        },
        {
          key: 'priorRetinalIntervention',
          label: 'Prior Retinal Intervention',
          type: 'select',
          options: ['Treatment-Naive', 'PRP Laser', 'Intravitreal Anti-VEGF', 'Pars Plana Vitrectomy'],
        },
        {
          key: 'drInterpretation',
          label: 'Interpretation',
          type: 'textarea',
          auto: true,
        },
      ],
    },
    {
      heading: 'Peripheral & Autonomic Neuropathy Quick Screen',
      inputs: [
        { key: 'monofilamentRight', label: '10g Monofilament Right (/10)', type: 'number' },
        { key: 'monofilamentLeft', label: '10g Monofilament Left (/10)', type: 'number' },
        {
          key: 'tuningForkRight',
          label: '128 Hz Tuning Fork Right',
          type: 'select',
         options: ['Intact (>=8s', 'Diminished (4-7s)', 'Absent (LOPS)'],
        },
        {
          key: 'tuningForkLeft',
          label: '128 Hz Tuning Fork Left',
          type: 'select',
          options: ['Intact (>=8s', 'Diminished (4-7s)', 'Absent (LOPS)'],
        },
        { key: 'supineSystolicBp', label: 'Supine Systolic BP', type: 'number', unit: 'mmHg' },
        {
          key: 'standingSystolicBp',
          label: 'Standing 3m Systolic BP',
          type: 'number',
          unit: 'mmHg',
        },
        {
          key: 'orthostaticDrop',
          label: 'Orthostatic Drop',
          type: 'number',
          unit: 'mmHg',
          auto: true,
        },
        {
          key: 'orthostaticInterpretation',
          label: 'Interpretation',
          type: 'textarea',
          auto: true,
        },
      ],
    },
  ],
};

export const diabetologyEndocrinologyLabels: SpecialtyCategoryLabels = {
  smbg_cgm_tir: 'SMBG & CGM Time-in-Range AGP',
  insulin_engine: 'Basal-Bolus TDD, ICR/ISF & Insulin Engine',
  diabetic_foot_neuropathy: 'RSSDI Diabetic Foot, VPT, ABI & Neuropathy',
  thyroid_lipid_metabolic: 'Thyroid Axis, Lipid Panel, HOMA-IR & eAG',
  complication_screening: 'Complication Screening: DKD (UACR) & Retinopathy',
};















