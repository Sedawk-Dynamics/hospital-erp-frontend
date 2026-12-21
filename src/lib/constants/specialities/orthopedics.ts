import type { SpecialtyCategories, SpecialtyCategoryLabels } from './types';

const MECHANISM_OPTIONS = [
  'High-Velocity RTA',
  'Fall from Height',
  'Industrial/Agri Crush',
  'Pedestrian Hit',
  'Sports/Twisting',
  'Low-Energy Fragility Fall',
];

export const orthopedicsTraumatology: SpecialtyCategories = {
  // 1. Pre-Hospital, Golden Hour & ATLS
  pre_hospital: [
    {
      heading: 'Mechanism of Injury & Golden Hour Tracker',
      inputs: [
        { key: 'timeOfInjury', label: 'Time of Injury', type: 'datetime' },
        { key: 'edPresentationTime', label: 'ED Presentation Time', type: 'datetime', nowButton: true },
        { key: 'goldenHourElapsed', label: 'Golden Hour Elapsed', type: 'text', auto: true,unit:"hours" },
        { key: 'primaryMechanism', label: 'Primary Mechanism', type: 'select', options: MECHANISM_OPTIONS },
        {
          key: 'preHospitalContext',
          label: 'Pre-hospital context (helmet, ambulance, MLC)',
          type: 'textarea',
        },
      ],
    },
    {
      heading: 'ATLS Primary Survey Snapshot (ABC & Cervical Spine)',
      inputs: [
        {
          key: 'airway',
          label: 'A – Airway Patency',
          type: 'select',
          options: [
            'Patent & Vocalizing',
            'Maintained with OPA-NPA + Suction',
            'Definitive Airway (ETT or Tracheostomy)',
          ],
        },
        {
          key: 'breathing',
          label: 'B – Breathing & Ventilation',
          type: 'select',
          options: [
            'Bilateral Equal Air Entry, SpO2 ≥ 95% RA',
            'Supplemental O2 via NRBM / Nasal Prongs',
            'ICD / Chest Tube In-Situ (Hemopneumothorax)',
            'Mechanical Ventilation',
          ],
        },
        {
          key: 'spine',
          label: 'Cervical Spine Immobilization',
          type: 'select',
          options: [
            'Hard Cervical Collar + Head Blocks In-Situ',
            'Clinically Cleared (NEXUS / Canadian C-Spine)',
            'Radiologically Cleared (NCCT C-Spine Normal)',
            'Unstable C-Spine Injury — Strict Log-Roll Precautions',
          ],
        },
        {
          key: 'circulation',
          label: 'C – Circulation & Shock Class',
          type: 'select',
          options: [
            'Hemodynamically Stable (ATLS Class I)',
            'Tachycardic / Compensated (ATLS Class II — Crystalloid Resuscitation)',
            'Hypotensive Hemorrhagic Shock (ATLS Class III–IV — Blood / TXA 1g IV)',
          ],
        },
        { key: 'gcsFastTxaNotes', label: 'GCS / FAST / TXA notes', type: 'textarea' },
      ],
    },
    {
      heading: 'Immediate ER Trauma Stabilization Checklist',
      inputs: [
        {
          key: 'pelvicBinder',
          label: 'Pelvic Binder',
          type: 'checkbox',
          fields: [
            { key: 'pelvicBinderNotes', label: 'Notes', type: 'text' },
            { key: 'pelvicBinderTime', label: 'Time', type: 'datetime', nowButton: true },
          ],
        },
        {
          key: 'hemorrhageControl',
          label: 'Hemorrhage Control',
          type: 'checkbox',
          fields: [
            {
              key: 'hemorrhageMethod',
              label: 'Method',
              type: 'select',
              options: ['Direct Pressure / Compressive Dressing', 'Arterial CAT/Pneumatic Tourniquet (Track Ischemia Time)'],
            },
            { key: 'hemorrhageTime', label: 'Time', type: 'datetime', nowButton: true },
          ],
        },
        {
          key: 'erSplintingTraction',
          label: 'ER Splinting / Traction',
          type: 'checkbox',
          fields: [
            { key: 'erSplintingType', label: 'Type', type: 'text' },
            { key: 'erSplintingTime', label: 'Time', type: 'datetime', nowButton: true },
          ],
        },
      ],
    },
  ],

  // 2. Injury Details, AO/OTA Map & Ganga
  injury_details: [
    {
      heading: 'Comprehensive Injury Details & Characteristics Module',
      inputs: [
        { key: 'laterality', label: 'Exact Laterality', type: 'select', options: ['Left', 'Right', 'Bilateral'] },
        {
          key: 'anatomicalRegion',
          label: 'Anatomical Region',
          type: 'select',
          options: ['Upper Extremity', 'Lower Extremity', 'Pelvis & Acetabulum', 'Axial (Spine / Thorax)'],
        },
        { key: 'aoOtaCode', label: 'AO/OTA Code', type: 'text' },
        {
          key: 'specificBone',
          label: 'Specific Bone',
          type: 'select',
          options:["Clavicle","Scapula","Humerus","Radius","Ulna","Carpals,Metacarpals & Hand"]
        },
        {
          key: 'segmentZone',
          label: 'Segment / Anatomical Zone',
          type: 'select',
          options: [
            'Proximal',
            'Diaphyseal (Shaft)',
            'Distal',
            'Intra-articular (Epiphyseal)',
            'Malleolar / Apophyseal',
          ],
        },
        // TODO: fill fracture pattern options
        {
          key: 'fracturePattern',
          label: 'Fracture Pattern',
          type: 'multiselect',
          options: [
            'Transverse',
            'Oblique',
            'Spiral',
            'Comminuted',
            'Segmental',
            'Greenstick (Pediatric)',
            'Compression / Impacted',
            'Avulsion',
          ],
        },
        { key: 'displacementStatus', label: 'Displacement Status', type: 'select', options: ['Undisplaced', 'Displaced'] },
        { key: 'angulation', label: 'Angulation', type: 'number', unit: '°' },
        { key: 'shortening', label: 'Shortening', type: 'number', unit: 'cm' },
        {
          key: 'articularCongruity',
          label: 'Articular Congruity',
          type: 'select',
          options: ['Step-Off Absent (<2mm)', 'Step-Off Present (≥2mm)'],
        },
        { key: 'articularStepOff', label: 'Articular Step-Off', type: 'number', unit: 'mm' },
      ],
    },
    {
      heading: 'Chronology, Acuity & Soft-Tissue Integrity',
      inputs: [
        // Synced with Tab 1 (same keys ⇒ same value).
        { key: 'timeOfInjury', label: 'Time of Injury (Synced)', type: 'datetime' },
        { key: 'edPresentationTime', label: 'Presentation Time (Synced)', type: 'datetime', nowButton: true },
        { key: 'goldenHourElapsed', label: 'Golden Hour Elapsed (Synced)', type: 'text', auto: true },
        {
          key: 'injuryAgeAcuityClassification',
          label: 'Injury Age / Acuity Classification',
          type: 'buttons',
          options: [
            'Acute (< 24 hours)',
            'Sub-acute (1 to 7 days)',
            'Chronic / Neglected (> 7 days)',
            'Non-union / Mal-union',
          ],
        },
        {
          key: 'skinIntegrity',
          label: 'Skin Integrity Type',
          type: 'buttons',
          options: ['Closed Fracture', 'Open Fracture'],
        },
        {
          key: 'tscherneGrade',
          label: 'Tscherne Soft-Tissue Grading',
          type: 'select',
          options: ['Tscherne Grade 0 — Minimal soft-tissue damage, simple fracture', 'Tscherne Grade 1 — Superficial abrasion or contusion from within', 'Tscherne Grade 2 — Deep contaminated abrasion, muscle contusion, impending compartment', 'Tscherne Grade 3 — Extensive crush, degloving, compartment or arterial injury'],
          visibleWhen: { field: 'skinIntegrity', equals: 'Closed Fracture' },
        },
        {
          key: 'gustiloGrade',
          label: 'Gustilo-Anderson Classification',
          type: 'select',
          options: ['Type I — Clean wound <1 cm, minimal soft-tissue damage', 'Type II — Wound 1–10 cm without extensive flap or avulsion', 'Type IIIA — High-energy / comminuted, adequate soft-tissue bone cover', 'Type IIIB — Extensive soft-tissue loss & bone exposure (Flap needed)', 'Type IIIC — Open fracture with arterial injury requiring repair / shunt'],
          visibleWhen: { field: 'skinIntegrity', equals: 'Open Fracture' },
        },
      ],
    },
    {
      heading: 'Ganga Hospital Open Injury Score (GHOISS)',
      inputs: [
        { key: 'coveringskin', label: 'Covering Skin (1-5)', type: 'number' ,min:1,max:5},
        { key: 'skeletalBoneLoss', label: 'Skeletal/Bone Loss (1-5)', type: 'number' ,min:1,max:5 },
        { key: 'musculotendious', label: 'Musculotendinous & Nerve (1-5)', type: 'number' ,min:1,max:5 },
        { key: 'combinedFactors', label: 'Comorbid Factors (+2 each,0-14)', type: 'number' ,min:0,max:14 },
        { key: 'total', label: 'Total', type: 'number', auto: true },
        { key: 'ghoissInterpretation', label: 'Salvage Interpretation', type: 'textarea', auto: true },
      ],
    },
    {
      heading: 'Associated Ligament, Tendon & Neurovascular Linkage',
      inputs: [
        {
          key: 'associatedSoftTissue',
          label: 'Soft-Tissue Tags',
          type: 'multiselect',
          options: [
            'ACL Tear',
            'PCL Tear',
            'Collateral Ligament (MCL/LCL) Rupture',
            'Meniscal Tear',
            'Syndesmotic Disruption',
            'Tendon Laceration',
            'Morel-Lavallée Degloving',
            'Rotator Cuff / Labral Tear',
          ],
        },
        {
          key: 'nvDeficitLink',
          label: "Associated Neurovascular Deficit (5 P's Link)",
          type: 'select',
          options: [
            'No Acute Neurovascular Deficit',
            'Acute Peripheral Nerve Palsy / Neuropraxia (Radial / Peroneal / AIN)',
            'Acute Arterial Injury / Ischemic Limb — Urgent Vascular Shunt',
            'Suspected Acute Compartment Syndrome — Emergent Fasciotomy Watch',
          ],
        },
        { key: 'pathologyNotes', label: 'Additional Soft-Tissue / Osteochondral Notes', type: 'textarea' },
      ],
    },
  ],

  distal_nv: [
    {
      heading: "Structured 5 P's Compartment & Extremity Viability Tracker",
      inputs: [
        {
          key: 'pPain',
          label: 'Pain (Passive Stretch) — Mark (+)',
          type: 'checkbox',
          fields: [{ key: 'pPainDetail', label: 'Detail', type: 'text' }],
        },
        {
          key: 'pPallor',
          label: 'Pallor (Skin Color) — Mark (+)',
          type: 'checkbox',
          fields: [
            {
              key: 'pPallorGrade',
              label: 'Skin Color',
              type: 'select',
              options: ['Pink & Warm', 'Pale', 'Pallor (+)', 'Mottled-Dusky', 'Cyanotic-Cold'],
            },
          ],
        },
        {
          key: 'pPulselessness',
          label: 'Pulselessness (Doppler vs. Palpable) — Mark (+)',
          type: 'checkbox',
          fields: [
            {
              key: 'pPulseGrade',
              label: 'Pulse',
              type: 'select',
              options: ['Palpable (+2)', 'Diminished (+1)', 'Impalpable-Doppler audible', 'Absent on both (0)'],
            },
          ],
        },
        {
          key: 'pParesthesia',
          label: 'Paresthesia (Nerve Compression) — Mark (+)',
          type: 'checkbox',
          fields: [{ key: 'pParesthesiaDetail', label: 'Detail', type: 'text' }],
        },
        {
          key: 'pParalysis',
          label: 'Paralysis (Motor Integrity) — Mark (+)',
          type: 'checkbox',
          fields: [
            {
              key: 'pParalysisGrade',
              label: 'Motor',
              type: 'select',
              options: ['Intact (MRC 5/5)', 'Weakness (MRC 2–4/5)', 'Paralysis (MRC 0–1/5)'],
            },
          ],
        },
      ],
    },
    {
      heading: 'Vessel-Specific Pulses, CRT & Manometry',
      inputs: [
        { key: 'nvCheckTimestamp', label: 'NV Check Timestamp', type: 'datetime', nowButton: true },
        {
          key: 'examinedLimb',
          label: 'Examined Limb',
          type: 'select',
          options: ['Right Lower Limb', 'Left Lower Limb', 'Right Upper Limb', 'Left Upper Limb'],
        },
        {
          key: 'dorsalisPedisRadial',
          label: 'Dorsalis Pedis / Radial',
          type: 'select',
          options: ['Normal (+2)', 'Diminished (+1)', 'Doppler Only (Impalpable)', 'Absent (0)'],
        },
        {
          key: 'posteriorTibialUlnar',
          label: 'Posterior Tibial / Ulnar',
          type: 'select',
          options: ['Normal (+2)', 'Diminished (+1)', 'Doppler Only (Impalpable)', 'Absent (0)'],
        },
        {
          key: 'capillaryRefill',
          label: 'Capillary Refill',
          type: 'buttons',
          options: ['< 2 seconds', '2–3 seconds', '> 3 seconds'],
        },
        { key: 'crtSec', label: 'CRT', type: 'number', unit: 'sec' },
        { key: 'diastolicBp', label: 'Diastolic BP', type: 'number', unit: 'mmHg' },
        { key: 'compartmentPressure', label: 'Compartment Pressure', type: 'number', unit: 'mmHg' },
        { key: 'vesselNotes', label: 'Compartment Notes', type: 'text' },
      ],
    },
    {
      heading: 'Serial Extremity Viability & Vascular Re-Evaluation Log (q2–4h)',
      inputs: [
        {
          key: 'serialViabilityLog',
          label: 'Snapshots',
          type: 'table',
          columns: [
            { key: 'timestamp', label: 'Time', type: 'datetime', nowButton: true },
            { key: 'interval', label: 'Interval', type: 'text' },
            { key: 'pulseStatus', label: 'Pulse Status', type: 'text' },
            { key: 'skinCrt', label: 'Skin / CRT', type: 'text' },
            { key: 'passiveStretchPain', label: 'Passive Stretch Pain', type: 'text' },
            { key: 'sensoryMotor', label: 'Sensory / Motor', type: 'text' },
            { key: 'examinerAction', label: 'Examiner Action', type: 'text' },
          ],
        },
      ],
    },
    {
      heading: 'Limb-Specific Peripheral Motor & Sensory Nerve Check',
      inputs: [
        {
          key: 'nerveCheck',
          label: 'Nerve Check',
          type: 'table',
          rows: ['Deep Peroneal', 'Tibial', 'Median/AIN', 'Radial/PIN', 'Ulnar'],
          columns: [
            { key: 'status', label: 'Status', type: 'text' },
            { key: 'notes', label: 'Notes', type: 'text' },
          ],
        },
        {
          key: 'lachmanTest',
          label: 'Lachman Test (ACL)',
          type: 'select',
          options: ['Negative', 'Grade I+', 'Grade II+', 'Grade III+'],
        },
        {
          key: 'mcMurrayTest',
          label: 'McMurray Meniscal Test',
          type: 'select',
          options: ['Negative', 'Positive Medial', 'Positive Lateral'],
        },
        { key: 'slrDegrees', label: 'Passive Straight Leg Raise (SLR)', type: 'number', unit: '°' },
        {
          key: 'hawkinsKennedy',
          label: 'Hawkins-Kennedy Impingement',
          type: 'select',
          options: ['Negative', 'Positive'], // TODO: confirm positive grades
        },
      ],
    },
  ],

  traction_dvt: [
    {
      heading: 'Deep Vein Thrombosis (DVT) Risk Stratification & Prophylaxis Protocol',
      inputs: [
        { key: 'dvtScoreModel', label: 'Score model', type: 'buttons', options: ['Caprini Score', 'Padua Score'] },
        // Options depend on the chosen score model (each carries points). TODO: fill risk-factor lists.
        { key: 'dvtRiskFactors', label: 'Applicable Patient & Orthopedic Risk Factors', type: 'multiselect', options: [] },
        { key: 'dvtManualOverride', label: 'Manual Override (score)', type: 'number' },
        { key: 'dvtStratification', label: 'Risk Tier / Recommendation', type: 'text', auto: true },
        {
          key: 'mechanicalProphylaxis',
          label: 'Mechanical Prophylaxis Bundle',
          type: 'multiselect',
          options: [
            'Intermittent Pneumatic Compression (IPC / SCD)',
            'Graduated Compression Stockings (TED)',
            'Hourly Active Ankle Pumps & Foot Elevation',
          ],
        },
        {
          key: 'pharmacoProphylaxis',
          label: 'Pharmacological Prophylaxis Agent (LMWH / DOAC)',
          type: 'select',
          options: [
            'Mechanical Only',
            'Enoxaparin 40mg SC OD',
            'Fondaparinux 2.5mg SC OD',
            'Rivaroxaban 10mg OD',
            'Apixaban 2.5mg BD',
            'Aspirin 150mg OD',
          ],
        },
      ],
    },
    {
      heading: 'Traction, Splintage & Definitive Pre-Op Stabilization',
      inputs: [
        { key: 'appliedIst', label: 'Applied IST', type: 'datetime', nowButton: true },
        {
          key: 'stabilizationMode',
          label: 'Stabilization mode',
          type: 'buttons',
          options: [
            'Bohler-Braun Splint',
            'Skin Traction',
            'Skeletal Traction',
            'POP Slab-Cast',
            'External Fixator',
          ],
        },
        { key: 'tractionWeight', label: 'Traction Weight', type: 'number', unit: 'kg' },
        { key: 'pinInsertionLocus', label: 'Pin Insertion Locus / Slab Configuration', type: 'text' },
        {
          key: 'pinSiteCastStatus',
          label: 'Pin-Site / Cast Skin Status',
          type: 'select',
          options: [
            'Clean & Dry (Grade 0)',
            'Mild Erythema (Grade 1)',
            'Tenderness & Discharge (Grade 2)',
            'Pin Loosening-Deep Infection (Grade 4+)',
            'Intact Skin Under POP-Skin Traction',
          ],
        },
        { key: 'castBivalved', label: 'Circumferential Cast Bivalved / Split', type: 'checkbox' },
        { key: 'postSplintNvVerified', label: 'Post-Splint / Traction Distal NV Verified', type: 'checkbox' },
        { key: 'tractionNotes', label: 'Notes', type: 'text' },
      ],
    },
    {
      heading: 'Pre-Op Orthopedic Readiness & PAC Clearance',
      inputs: [
        {
          key: 'pacStatus',
          label: 'Pre-Anesthetic Check (PAC) Status',
          type: 'buttons',
          options: ['Cleared', 'High-Risk Clearance', 'Pending Optimization'],
        },
        {
          key: 'tetanusProphylaxis',
          label: 'Tetanus Prophylaxis (Open / RTA Contamination)',
          type: 'select',
          options: [
            'Td/TT 0.5mL IM',
            'Td + Human TIG 250–500 IU',
            'Immunized Within Last 5 Years',
          ],
        },
        {
          key: 'tourniquetCArmPlan',
          label: 'Tourniquet Cuff Pressure & C-Arm / Templating Plan',
          type: 'textarea',
        },
      ],
    },
  ],

  implants: [
    {
      heading: 'Implant & Hardware Inventory Tracking (NABH / IJR / CDSCO Materiovigilance)',
      inputs: [
        {
          key: 'implantLog',
          label: 'Hardware Items',
          type: 'table',
          columns: [
            // button-select in spec; dropdown in table. TODO: implant category list
            { key: 'implantCategory', label: 'Category', type: 'select', options: [] },
            { key: 'implantName', label: 'Implant / Hardware Name', type: 'text' },
            { key: 'manufacturer', label: 'Manufacturer / Brand', type: 'text' },
            { key: 'lotUdi', label: 'Lot No. / UDI', type: 'text', placeholder: 'Scan or enter UDI' },
            { key: 'sizeSpec', label: 'Size / Length / Diameter', type: 'text' },
            {
              key: 'side',
              label: 'Side',
              type: 'select',
              options: ['Right', 'Left', 'Bilateral', 'Axial', 'Pelvis'],
            },
            { key: 'fixationSite', label: 'Anatomical Fixation Site', type: 'text' },
          ],
        },
      ],
    },
    {
      heading: 'Billing',
      inputs: [
        { key: 'icd10Code', label: 'ICD-10 Code', type: 'text' },
        { key: 'tpaPackage', label: 'TPA / PM-JAY Package', type: 'text' },
        {
          key: 'implantStickersVerified',
          label: 'Physical Peel-Off Implant Stickers Verified for TPA Invoice',
          type: 'checkbox',
        },
      ],
    },
  ],

  rom_scores: [
    {
      heading: 'Biomechanical Goniometry — Active vs. Passive Range of Motion (Pre-Op & Post-Op)',
      inputs: [
        {
          key: 'romLog',
          label: 'Joint Motions',
          type: 'table',
          columns: [
            { key: 'jointMotionPlane', label: 'Joint & Motion Plane', type: 'text' },
            { key: 'side', label: 'Side', type: 'select', options: ['Right', 'Left', 'Bilateral'] },
            { key: 'preOpActive', label: 'Pre-Op Active', type: 'number', unit: '°' },
            { key: 'preOpPassive', label: 'Pre-Op Passive', type: 'number', unit: '°' },
            { key: 'postOpActive', label: 'Post-Op Active', type: 'number', unit: '°' },
            { key: 'postOpPassive', label: 'Post-Op Passive', type: 'number', unit: '°' },
            { key: 'activeGain', label: 'Active Gain (Δ)', type: 'number', unit: '°', auto: true },
          ],
        },
      ],
    },
    {
      heading: 'Limb Length Discrepancy (LLD) & Axis / Alignment Mapping',
      inputs: [
        { key: 'trueRight', label: 'True Right (ASIS–MM)', type: 'number', unit: 'cm' },
        { key: 'trueLeft', label: 'True Left (ASIS–MM)', type: 'number', unit: 'cm' },
        { key: 'trueLld', label: 'True LLD (editable override)', type: 'number', unit: 'cm', auto: true },
        { key: 'apparentRight', label: 'Apparent Right (Umb–MM)', type: 'number', unit: 'cm' },
        { key: 'apparentLeft', label: 'Apparent Left (Umb–MM)', type: 'number', unit: 'cm' },
        { key: 'apparentLld', label: 'Apparent LLD (editable override)', type: 'number', unit: 'cm', auto: true },
        {
          key: 'shortenedSide',
          label: 'Shortened side',
          type: 'select',
          options: ['Right Limb Short', 'Left Limb Short', 'Equal Limb Length'],
        },
        {
          key: 'axisDeformityPattern',
          label: 'Axis / Deformity Pattern',
          type: 'select',
          options: ['Neutral', 'Varus', 'Valgus', 'Procurvatum', 'Recurvatum', 'Rotational Malalignment'],
        },
        { key: 'varusValgusAngle', label: 'Varus / Valgus Angle', type: 'number', unit: '°' },
        { key: 'sagittalTorsion', label: 'Sagittal / Torsion', type: 'number', unit: '°' },
        {
          key: 'weightBearingRegimen',
          label: 'Weight-Bearing Regimen',
          type: 'select',
          options: [
            'NWB 6 Weeks',
            'Toe-Touch (TTWB)',
            'Partial (50% PWB)',
            'Full as Tolerated (FWBAT)',
          ],
        },
        { key: 'mechanicalAxisNotes', label: 'Mechanical Axis / Alignment Notes', type: 'text' },
      ],
    },
    {
      heading: 'Functional Score — HSS Knee',
      inputs: [
        { key: 'hssPain', label: 'Pain (/30)', type: 'number', min: 0, max: 30 },
        { key: 'hssFunction', label: 'Function (/22)', type: 'number', min: 0, max: 22 },
        { key: 'hssRom', label: 'ROM (/18)', type: 'number', min: 0, max: 18 },
        { key: 'hssMuscleStrength', label: 'Muscle Strength (/10)', type: 'number', min: 0, max: 10 },
        { key: 'hssFlexionDeformity', label: 'Flexion Deformity (/10)', type: 'number', min: 0, max: 10 },
        { key: 'hssInstability', label: 'stability (/10)', type: 'number', min: 0, max: 10 },
        { key: 'hssDeductions', label: 'Deductions', type: 'number' },
        { key: 'hssTotal', label: 'Total (/100)', type: 'number', auto: true },
      ],
    },
    {
      heading: 'Functional Score — KOOS',
      inputs: [
        { key: 'koosPain', label: 'Pain', type: 'number', min: 0, max: 100 },
        { key: 'koosSymptoms', label: 'Symptoms', type: 'number', min: 0, max: 100 },
        { key: 'koosAdl', label: 'ADL', type: 'number', min: 0, max: 100 },
        { key: 'koosSportRec', label: 'Sport / Rec', type: 'number', min: 0, max: 100 },
        { key: 'koosQol', label: 'QoL', type: 'number', min: 0, max: 100 },
        { key: 'koosMean', label: 'Mean', type: 'number', auto: true },
      ],
    },
    {
      heading: 'Functional Score — HHS Hip',
      inputs: [
        { key: 'hhsPain', label: 'Pain (/44)', type: 'number', min: 0, max: 44 },
        { key: 'hhsGaitFunction', label: 'Gait-Function (/47)', type: 'number', min: 0, max: 47 },
        { key: 'hhsDeformityRom', label: 'Deformity-ROM (/9)', type: 'number', min: 0, max: 9 },
        { key: 'hhsTotal', label: 'Total', type: 'number', auto: true },
      ],
    },
  ],
};

export const orthopedicsTraumatologyLabels: SpecialtyCategoryLabels = {
  pre_hospital: 'Pre-Hospital, Golden Hour & ATLS',
  injury_details: 'Injury Details, AO/OTA Map & Ganga',
  distal_nv: "Distal NV, 5 P's & Serial Viability",
  traction_dvt: 'Traction, DVT Score & Pre-Op',
  implants: 'Implants, Hardware & Prosthesis Log',
  rom_scores: 'Goniometric ROM & Functional Scores (HSS/KOOS)',
};




