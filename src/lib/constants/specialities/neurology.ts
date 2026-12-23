import type { SpecialtyCategories, SpecialtyCategoryLabels } from './types';

export const neurologyNeurosurgery: SpecialtyCategories = {
  code_stroke: [
    {
      heading: 'Hyperacute Code Stroke Clock & IV Thrombolysis (≤4.5h)',
      inputs: [
        { key: 'lastKnownWell', label: 'Last Known Well (Hours ago)', type: 'number', unit: 'hrs' },
        { key: 'doorToNcct', label: 'Door-to-NCCT', type: 'number', unit: 'mins' },
        { key: 'doorToNeedle', label: 'Door-to-Needle', type: 'number', unit: 'mins' },
        { key: 'ncctAspects', label: 'NCCT ASPECTS (0–10)', type: 'number', min: 0, max: 10 },
        { key: 'patientWeight', label: 'Patient Weight', type: 'number', unit: 'kg' },
        { key: 'preLysisSbp', label: 'Pre-Lysis SBP', type: 'number', unit: 'mmHg' },
        { key: 'preLysisDbp', label: 'Pre-Lysis DBP', type: 'number', unit: 'mmHg' },
        { key: 'ichExcluded', label: 'ICH Excluded on NCCT', type: 'checkbox' },
        {
          key: 'thrombolysisEligibility',
          label: 'Thrombolysis Eligibility',
          type: 'text',
          auto: true,
        },
        {
          key: 'tenecteplaseDose',
          label: 'Tenecteplase (0.25 mg/kg)',
          type: 'number',
          auto: true,
        },
        {
          key: 'alteplaseDose',
          label: 'Alteplase (0.9 mg/kg, max 90 mg)',
          type: 'text',
          auto: true,
        },
        /* {
          key: 'windowEligibility',
          label: 'Window Eligibility',
          type: 'skeleton',
          auto: true,
        }, */
      ],
    },
    {
      heading: 'Extended-Window Perfusion Imaging & Mechanical Thrombectomy (EVT ≤24h)',
      inputs: [
        {
          key: 'lvoSite',
          label: 'Large Vessel Occlusion (LVO) Site',
          type: 'select',
          options: ['No Large Vessel Occlusion', 'ICA Terminus (Carotid-T)', 'M1 Segment (Proximal MCA)', 'M1 Segment (Proximal MCA)', 'Basilar Artery', 'Vertebral Artery (Intracranial V4)'],
        },
        {
          key: 'occlusionLaterality',
          label: 'Occlusion Laterality',
          type: 'select',
          options: ['Right Hemisphere', 'Left Hemisphere', 'Midline Posterior (Basilar)'],
        },
        { key: 'coreInfarct', label: 'Core Infarct CBF <30%', type: 'number', unit: 'mL' },
        { key: 'penumbraTmax', label: 'Tmax >6s Penumbra', type: 'number', unit: 'mL' },
        { key: 'rapidMismatchRatio', label: 'RAPID Mismatch Ratio', type: 'number', auto: true },
        {
          key: 'evtDeviceStrategy',
          label: 'EVT Thrombectomy Device/Strategy',
          type: 'select',
          options: [
            'Stent Retriever Thrombectomy (Solitaire / Trevo)',
            'Stent Retriever Thrombectomy (Solitaire / Trevo)',
            'Combined Stent Retriever + Aspiration (Solumbra)',
            'Rescue Angioplasty / Stenting (ICAD)',
          ],
        },
        { key: 'doorToGroin', label: 'Door-to-Groin Puncture', type: 'number', unit: 'mins' },
        { key: 'thrombectomyPasses', label: 'Thrombectomy Passes (#)', type: 'number' },
        {
          key: 'mticiGrade',
          label: 'Final Reperfusion Grade (mTICI)',
          type: 'select',
          options: ['mTICI 3 — Complete Reperfusion (100%)', 'mTICI 2c — Near-Complete (90–99%)', 'mTICI 2b — Successful (≥50% Territory)', 'mTICI 2a — Partial (<50% Territory)', 'mTICI 1 — Minimal Penetration', 'mTICI 0 — No Perfusion'],
        },
      ],
    },
  ],
  stroke_scores: [
    {
      heading: 'Glasgow Coma Scale (GCS 3–15)',
      inputs: [
        {
          key: 'gcsEye',
          label: 'Eye Opening',
          type: 'select',
          options: ['E4 — Spontaneous opening', 'E3 — To verbal command', 'E2 — To pain / supraorbital pressure', 'E1 — No eye opening'],
        },
        {
          key: 'gcsVerbal',
          label: 'Verbal Response',
          type: 'select',
          options: ['V5 — Oriented & conversing', 'V4 — Confused conversation', 'V3 — Inappropriate words', 'V2 — Incomprehensible sounds', 'V1 — No verbal response'],
        },
        {
          key: 'gcsMotor',
          label: 'Best Motor Response',
          type: 'select',
          options: ['M6 — Obeys commands', 'M5 — Localizes supraorbital/trapezius pain', 'M4 — Normal flexion withdrawal', 'M3 — Abnormal flexion (Decorticate)', 'M2 — Extension posturing (Decerebrate)', 'M1 — Flaccid / No motor response'],
        },
        { key: 'gcsIntubated', label: 'Intubated / Tracheostomy (V1T)', type: 'checkbox' },
        { key: 'gcsTotal', label: 'Total GCS', type: 'number', auto: true },
      ],
    },
    {
      heading: 'NIH Stroke Scale (NIHSS 0–42)',
      inputs: [
        { key: 'nihss1a', label: '1a. Consciousness (0-3)', type: 'number', min: 0, max: 3 },
        { key: 'nihss1b', label: '1b. Month/Age Qs (0-2)', type: 'number', min: 0, max: 2 },
        { key: 'nihss1c', label: '1c. Commands (0-2)', type: 'number', min: 0, max: 2 },
        { key: 'nihss2', label: '2. Horizontal Gaze (0-3)', type: 'number', min: 0, max: 2 },
        { key: 'nihss3', label: '3. Visual Fields (0-3)', type: 'number', min: 0, max: 3 },
        { key: 'nihss4', label: '4. Facial Palsy (0-3)', type: 'number', min: 0, max: 3 },
        { key: 'nihss5a', label: '5a. Right Arm Drift (0-4)', type: 'number', min: 0, max: 4 },
        { key: 'nihss5b', label: '5b. Left Arm Drift (0-4)', type: 'number', min: 0, max: 4 },
        { key: 'nihss6a', label: '6a. Right Leg Drift (0-4)', type: 'number', min: 0, max: 4 },
        { key: 'nihss6b', label: '6b. Left Leg Drift (0-4)', type: 'number', min: 0, max: 4 },
        { key: 'nihss7', label: '7. Limb Ataxia (0-2)', type: 'number', min: 0, max: 2 },
        { key: 'nihss8', label: '8. Pinprick Sensory (0-2)', type: 'number', min: 0, max: 2 },
        { key: 'nihss9', label: '9. Best Language (0-3)', type: 'number', min: 0, max: 3 },
        { key: 'nihss10', label: '10. Dysarthria (0-2)', type: 'number', min: 0, max: 2 },
        { key: 'nihss11', label: '11. Extinction/Neglect (0-2)', type: 'number', min: 0, max: 2 },
        { key: 'nihssTotal', label: 'NIHSS Total', type: 'number', auto: true },
      ],
    },
    {
      heading: 'Modified Rankin Scale (mRS 0–6)',
      inputs: [
        {
          key: 'mrsGrade',
          label: 'Functional Disability Grade',
          type: 'select',
          options: ['mRS 0 — No symptoms at all', 'mRS 1 — No significant disability; carries out all usual duties', 'mRS 2 — Slight disability; unable to do all previous activities, independent', 'mRS 3 — Moderate disability; requires some help, walks unassisted', 'mRS 4 — Moderately severe disability; unable to walk / attend bodily needs alone', 'mRS 5 — Severe disability; bedridden, incontinent, constant nursing care', 'mRS 6 — Dead'],
          description:"Pre-stroke mRS ≤1–2 is standard functional independence benchmark for mechanical thrombectomy trials; 90-day mRS 0–2 defines favorable outcome."
        },
      ],
    },
    {
      heading: 'ABCD² Score for TIA (0–7)',
      inputs: [
        { key: 'abcdAge', label: 'Age ≥60y (+1)', type: 'checkbox' },
        { key: 'abcdBp', label: 'BP ≥140/90 (+1)', type: 'checkbox' },
        { key: 'abcdDiabetes', label: 'Diabetes (+1)', type: 'checkbox' },
        {
          key: 'abcdClinical',
          label: 'Clinical Features',
          type: 'select',
          options: ['Clinical Other Symptoms (0)', 'Speech disturbance without weakness (+1)', 'Unilateral motor weakness (+2)'],
        },
        {
          key: 'abcdDuration',
          label: 'Duration',
          type: 'select',
          options: ['Duration:<10 min (+0)', 'Duration:10–59 min (+1)', 'Duration : ≥60 min (+2)'],
        },
        { key: 'abcdTotal', label: 'ABCD² Total', type: 'number', auto: true },
      ],
    },
  ],
  motor_cranial_sensory: [
    {
      heading: 'Bilateral MRC (0–5) Motor Matrix',
      inputs: [
        {
          key: 'myotomeMatrix',
          label: 'Myotomes',
          type: 'table',
          rows:["Shoulder Abduction — Deltoid (C5)","Elbow Flexion — Biceps (C5–C6)","Elbow Extension — Triceps (C7)","Wrist Extension & Grip Intrinsic (C6–T1)","Hip Flexion — Iliopsoas (L2–L3)","Knee Extension — Quadriceps (L3–L4)","Ankle Dorsiflexion — Tibialis Ant. (L4–L5)","Great Toe / Plantarflexion (L5–S1)"],
          columns: [
            {
              key: 'rightLimb',
              label: 'Right Limb',
              type: 'select',
              options: ['5/5', '4+/5', '4/5', '4-/5', '3/5', '2/5', '1/5', '0/5'],
            },
            {
              key: 'leftLimb',
              label: 'Left Limb',
              type: 'select',
              options: ['5/5', '4+/5', '4/5', '4-/5', '3/5', '2/5', '1/5', '0/5'],
            },
            { key: 'lateralization', label: 'Lateralization', type: 'text', auto: true },
          ],
        },
        {
          key: 'muscleTone',
          label: 'Muscle Tone (Ashworth/Rigidity)',
          type: 'select',
          options: [
            'Normal Tone Bilaterally',
            'Spastic Hypertonia (Clasp-Knife — UMN)',
            'Lead-Pipe / Cogwheel Rigidity (Extrapyramidal)',
            'Flaccid Hypotonia (Acute Spinal / LMN)',
          ],
        },
        {
          key: 'plantarDtr',
          label: 'Plantar (Babinski) & Deep Tendon Reflexes',
          type: 'textarea',
        },
      ],
    },
    {
      heading: 'Pupils, Brainstem Reflexes & Cranial Nerve (I–XII) Grid',
      inputs: [
        { key: 'rightPupil', label: 'Right Pupil', type: 'number', unit: 'mm' },
        {
          key: 'rightReactivity',
          label: 'Right Reactivity',
          type: 'select',
          options: ['Brisk (+)', 'Sluggish', 'Fixed (Herniation Watch)'],
        },
        { key: 'leftPupil', label: 'Left Pupil', type: 'number', unit: 'mm' },
        {
          key: 'leftPupilReactivity',
          label: 'Left Reactivity',
          type: 'select',
          options: ['Brisk (+)', 'Sluggish', 'Fixed (Herniation Watch)'],
        },
        {
          key: 'cornealReflex',
          label: 'Corneal Reflex',
          type: 'select',
          options: ['Present Bilaterally', 'Absent Unilaterally', 'Absent Bilaterally'],
        },
        {
          key: 'gagCoughReflex',
          label: 'Gag / Cough Reflex',
          type: 'select',
          options: ['Intact', "Impaired (NPO/Ryle's)", 'Absent'],
        },
        {
          key: 'cnOlfactorySmell',
          label: 'CN I — Olfactory (Smell)',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'cnOptic',
          label: 'CN II — Optic (Acuity, Fields, Fundus)',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'cnOculomotor',
          label: 'CN III, IV, VI — Oculomotor / EOM / Ptosis',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'cnTrigeminal',
          label: 'CN V — Trigeminal (V1–V3 Sensation, Masseter)',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'cnFacial',
          label: 'CN VII — Facial (Forehead / Nasolabial Symmetry)',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'cnVestibulocochlear',
          label: 'CN VIII — Vestibulocochlear (Hearing, Nystagmus)',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'cnGlossoVagus',
          label: 'CN IX, X — Glossopharyngeal / Vagus (Palate, Gag)',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'cnAccessory',
          label: 'CN XI — Spinal Accessory (SCM, Trapezius)',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'cnHypoglossal',
          label: 'CN XII — Hypoglossal (Tongue Midline / Fasciculations)',
          type: 'select',
          options: ['Intact', 'Deficit'],
        },
        {
          key: 'focalCnDeficitNotes',
          label: 'Focal Cranial Nerve Deficit Localization Notes',
          type: 'textarea',
        },
        {
          key: 'sensoryCerebellarGait',
          label: 'Sensory (Spinothalamic/Dorsal Column/Cord Level) & Cerebellar Gait',
          type: 'textarea',
        },
      ],
    },
  ],
  epilepsy_eeg: [
    {
      heading: 'Status Epilepticus Weight-Based ASM Loading Calculator',
      inputs: [
        { key: 'seWeight', label: 'Patient Weight', type: 'number', unit: 'kg' },
        {
          key: 'lorazepamIV',
          label: '1st Line: Inj. Lorazepam IV',
          description:"0.1 mg/kg IV @ 2 mg/min (Max 4 mg)",
          type: 'number',
          auto: true,
        },
        {
          key: 'levetiracetamLoad',
          label: 'Inj. Levetiracetam Load',
          description:"60 mg/kg IV over 15 min (Max 4500 mg)",
          type: 'number',
          auto: true,
        },
        {
          key: 'phenytoin',
          label: 'Inj. Phenytoin / Fosphenytoin',
          description:"20 mg/kg IV in NS (≤50 mg/min, Max 1500 mg)",
          type: 'number',
          auto: true,
        },
        {
          key: 'sodiumValproateLoad',
          label: 'Inj. Sodium Valproate Load',
          description:"40 mg/kg IV over 10 min (Max 3000 mg)",
          type: 'number',
          auto: true,
        },
      ],
    },
    {
      heading: 'ILAE Semiology, cEEG & NCC/Tuberculoma Workup',
      inputs: [
        {
          key: 'ilaeSemiology',
          label: 'ILAE 2017 Seizure Semiology',
          type: 'select',
          options: [
            'Focal Impaired Awareness Seizure (Temporal)',
            'Focal to Bilateral Tonic-Clonic (Evaluate NCC / Tuberculoma)',
            'Generalized Motor Tonic-Clonic (GTCS)',
            'Convulsive / Refractory Status Epilepticus',
            'Juvenile Myoclonic Epilepsy (Avoid Phenytoin/CBZ)',
          ],
        },
        {
          key: 'ceegStatus',
          label: 'Continuous EEG (cEEG) Monitoring Status',
          type: 'select',
          options: [
            'Routine 30-Min 10-20 Scalp EEG',
            'Continuous Bedside Video-EEG Active — No Electrographic Seizures',
            'Non-Convulsive Status Epilepticus (NCSE) Detected on cEEG',
            'Burst-Suppression Achieved (Midazolam / Propofol Infusion)',
          ],
        },
        {
          key: 'asmDrugLevel',
          label: 'ASM Therapeutic Drug Level',
          type: 'text',
          unit:"mcg/mL"
        },
        { key: 'maintenanceAsm', label: 'Maintenance ASM Regimen', type: 'textarea' },
        {
          key: 'eegBackgroundReport',
          label: 'EEG Background & Epileptiform Discharge Report',
          type: 'textarea',
        },
        {
          key: 'mriEpilepsyFindings',
          label: '3T MRI Epilepsy / CISS Ring-Lesion Findings',
          type: 'textarea',
        },
      ],
    },
  ],
  neuro_icu_icp: [
    {
      heading: 'ICP & Cerebral Perfusion Pressure (CPP = MAP − ICP) Monitor',
      inputs: [
        { key: 'transducerIcp', label: 'Transducer ICP', type: 'number', unit: 'mmHg' },
        { key: 'arterialSbp', label: 'Arterial SBP', type: 'number', unit: 'mmHg' },
        { key: 'arterialDbp', label: 'Arterial DBP', type: 'number', unit: 'mmHg' },
        { key: 'map', label: 'MAP (mmHg, auto from SBP/DBP if blank)', type: 'number' },
        { key: 'cpp', label: 'Calculated CPP ', type: 'number', auto: true,unit:"mmHg" },
        {
          key: 'evdCatheterSite',
          label: 'EVD / Lumbar Drain Catheter Site',
          type: 'select',
          options: [
            "Right Frontal EVD (Kocher's Point)",
            "Left Frontal EVD (Kocher's Point)",
            'Intraparenchymal ICP Bolt (No CSF Drain)',
            'Lumbar CSF Drain (L3–L4)',
          ],
        },
        {
          key: 'chamberLevelTragus',
          label: 'Chamber Level Above Tragus (cmH₂O)',
          type: 'text',
        },
        {
          key: 'stopcockDrainStatus',
          label: 'Stopcock / Drain Status',
          type: 'select',
          options: [
            'Open to Continuous Pop-off Drainage',
            'Intermittent Drain — Clamped for ICP Waveform (Continuous ICP Transduction)',
            'Clamped for EVD Weaning Trial (24h)',
          ],
        },
        {
          key: 'hyperosmolar/ICPTierIntervention',
          label: 'Hyperosmolar / ICP Tier Intervention',
          type: 'select',
          options: [
            "None / Standard HOB 30°",
            '3% Hypertonic Saline Bolus (2–5 mL/kg IV)',
            '20% Mannitol (0.25–1 g/kg IV over 20m)',
            'Decompressive Hemicraniectomy / Suboccipital Craniectomy',
          ],
        },
      ],
    },
    {
      heading: 'Hourly EVD / Lumbar CSF Drainage Flowsheet',
      inputs: [
        {
          key: 'csfFlowsheet',
          label: 'CSF Drainage Log',
          type: 'table',
          columns: [
            { key: 'timestamp', label: 'Timestamp', type: 'datetime' },
            { key: 'hourlyCsfVolume', label: 'Hourly CSF Volume (mL)', type: 'number' },
            {
              key: 'csfAppearance',
              label: 'CSF Gross Appearance',
              type: 'select',
              options: [
                'Clear/Colorless (Normal)',
                'Xanthochromic (SAH/Old Blood)',
                'Blood-Tinged/Intraventricular Hemorrhage',
                'Turbid/Cloudy (Send CSF Culture - Ventriculitis',
              ],
            },
            { key: 'rowIcp', label: 'ICP', type: 'number' },
            { key: 'rowCpp', label: 'CPP', type: 'number' },
          ],
        },
      ],
    },
  ],
};

export const neurologyNeurosurgeryLabels: SpecialtyCategoryLabels = {
  code_stroke: 'Code Stroke Clock & Tenecteplase/EVT',
  stroke_scores: 'Interactive NIHSS, GCS, mRS & ABCD²',
  motor_cranial_sensory: 'MRC Motor, Cranial Nerves & Sensory Exam',
  epilepsy_eeg: 'Epilepsy, Seizure Semiology & EEG Suite',
  neuro_icu_icp: 'Neuro-ICU, ICP Monitoring & EVD Surgical Log',
};
