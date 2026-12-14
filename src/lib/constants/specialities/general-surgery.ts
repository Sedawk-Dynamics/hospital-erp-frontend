import type { SpecialtyCategories, SpecialtyCategoryLabels } from './types';

export const generalSurgeryLaparoscopy: SpecialtyCategories = {
  preop_risk_pac: [
    {
      heading: 'ASA Physical Status & Universal VTE Risk Stratification',
      inputs: [
        {
          key: 'ASAPhysicalStatusClassification',
          label: 'ASA Physical Status Classification',
          type: 'select',
          options: [
            'ASA I (Normal healthy)',
            'ASA II (Mild systemic disease)',
            'ASA III (Severe, functional limitation)',
            'ASA IV (Constant threat to life)',
            'ASA V (Moribund)',
            'ASA VI (Brain-dead donor)',
          ],
        },
        { key: 'asaEmergencyModifier', label: 'Mark Emergency', type: 'checkbox' },
        {
          key: 'vteRiskModel',
          label: 'VTE Risk Model',
          type: 'select',
          options: ['Caprini Score', 'Padua Score'],
        },
        {
          key: 'vteRiskTier',
          label: 'VTE Risk Tier',
          type: 'multiselect',
          options: ['Low', 'Moderate', 'High', 'Highest'],
        },
        { key: 'vtePointScore', label: 'Caprini Score', type: 'number', visibleWhen: { field: "vteRiskModel", equals: ["Caprini Score"] } },
        { key: 'paduaScore', label: 'Padua Score', type: 'number', visibleWhen: { field: "vteRiskModel", equals: ["Padua Score"] } },
        { key: 'dvtProphylaxisOrder', label: 'DVT / VTE Prophylaxis Order', type: 'textarea' },
      ],
    },
    {
      heading: 'Pre-Anesthetic Check (PAC) Clearance & Consent Verification',
      inputs: [
        {
          key: 'pacClearanceStatus',
          label: 'PAC Clearance Status',
          type: 'select',
          options: ['Cleared', 'High-Risk Clearance', 'Pending Investigation',"Not Cleared /Deferred"],
        },
        { key: 'pacAnesthesiologist', label: 'PAC Anesthesiologist', type: 'textarea' },
        {
          key: 'mallampatiClass',
          label: 'Mallampati Airway Class',
          type: 'select',
          options: ['Class I - Full visibility of tonsils/uvula/soft palate', 'Class II - Hard/soft palate , upper tonsils & uvula', 'Class III - Soft/hard palate & base of uvula', 'Class IV - Hard palate only (Difficult Airway)'],
        },
        { key: 'pacDoctorNotes', label: 'PAC Doctor Notes', type: 'textarea' },
        {
          key: 'surgicalConsentVerified',
          label: 'Informed Surgical & Anesthesia Consent Verified',
          type: 'checkbox',
        },
        {
          key: 'highRiskConsentConfirmed',
          label: 'High-Risk Consent Confirmation',
          type: 'checkbox',
        },
        { key: 'consentWitness', label: 'Witness Name & ID', type: 'text' },
        {
          key: 'consentTimestamp',
          label: 'Digital Consent Timestamp',
          type: 'datetime',
          nowButton: true,
        },
      ],
    },
  ],
  intraop_who: [
    {
      heading: 'Surgical Approach & Access Technique',
      inputs: [
        {
          key: 'approach',
          label: 'Approach',
          type: 'select',
          options: ['Open', 'Laparoscopic', 'Robotic', 'Converted to Open'],
        },
        {
          key: 'conversionReason',
          label: 'Reason for Conversion',
          type: 'select',
          options: ['Adhesions', 'Bleeding', 'Anatomy', 'Technical'],
          visibleWhen: { field: 'approach', equals: 'Converted to Open' },
        },
        {
          key: 'conversionDetails',
          label: 'Conversion Details',
          type: 'textarea',
          visibleWhen: { field: 'approach', equals: 'Converted to Open' },
        },
      ],
    },
    {
      heading: 'Minimal Access / Pneumoperitoneum Telemetry',
      inputs: [
        {
          key: 'peritonealAccess',
          label: 'Laparoscopic Access Method',
          type: 'select',
          options: ['Veress Needle', 'Hasson Open', 'Optical Trocar'],
          visibleWhen: { field: 'approach', equals: ['Laparoscopic', 'Robotic', 'Converted to Open'] },
        },
        {
          key: 'insufflationPressure',
          label: 'Insufflation Pressure',
          type: 'number',
          unit: 'mmHg',
          visibleWhen: { field: 'approach', equals: ['Laparoscopic', 'Robotic', 'Converted to Open'] },
        },
        {
          key: 'totalCO2VolumeUsed',
          label: 'Total CO₂ Volume Used',
          type: 'number',
          unit: 'L',
          visibleWhen: { field: 'approach', equals: ['Laparoscopic', 'Robotic', 'Converted to Open'] },
        },
        {
          key: 'CVSHepatocysticTriangle',
          label: 'CVS — Hepatocystic (Calot) triangle cleared of fat & fibrous tissue',
          type: 'checkbox',
          visibleWhen: { field: 'approach', equals: ['Laparoscopic', 'Robotic', 'Converted to Open'] },
        },
        {
          key: 'cvsLowerThirdGallBladder',
          label: 'CVS — Lower ⅓ of gallbladder separated from cystic plate',
          type: 'checkbox',
          visibleWhen: { field: 'approach', equals: ['Laparoscopic', 'Robotic', 'Converted to Open'] },
        },
        {
          key: 'cvsTwoStructures',
          label: 'CVS — 2 and only 2 structures (cystic duct & artery) entering GB confirmed',
          type: 'checkbox',
          visibleWhen: { field: 'approach', equals: ['Laparoscopic', 'Robotic', 'Converted to Open'] },
        },
      ],
    },
    {
      heading: 'Dynamic Interactive Abdominal Port Mapping Grid',
      inputs: [
        {
          key: 'portMapping',
          label: 'Trocar Ports (+ Add Port to append a row)',
          type: 'table',
          visibleWhen: { field: 'approach', equals: ['Laparoscopic', 'Robotic', 'Converted to Open'] },
          columns: [
            {
              key: 'portLocation',
              label: 'Port Location',
              type: 'select',
              options: [
                'RUQ',
                'Epigastric',
                'LUQ',
                'R Flank',
                'Umbilical',
                'L Flank',
                'RLQ',
                'Suprapubic',
                'LLQ',
              ],
            },
            {
              key: 'portSize',
              label: 'Port Size',
              type: 'select',
              options: ['5mm', '10mm', '12mm', '15mm'],
            },
            {
              key: 'purpose',
              label: 'Purpose',
              type: 'select',
              options: ['Camera', 'Working', 'Assist', 'Retraction'],
            },
            {
              key: 'fasciaClosed',
              label: 'Port-site fascia closed',
              type: 'checkbox',
              visibleWhen: { field: 'portSize', equals: ['10mm', '12mm', '15mm'] },
            },
          ],
        },
      ],
    },
    {
      heading: 'Surgical Safety Checklist (WHO Standard)',
      inputs: [
        {
          key: 'whoSignIn',
          label: 'Sign In (Pre-Induction)',
          type: 'checkbox',
          description: "Identity, site marked, pulse oximeter, allergy & difficult airway/blood loss check",
          fields: [
            { key: 'whoSignInTime', label: 'Sign In Time', type: 'text', auto: true },
          ],
        },
        {
          key: 'whoTimeOut',
          label: 'Time Out (Pre-Incision)',
          type: 'checkbox',
          description: "Team introductions, patient/procedure confirmation, antibiotic within 60 min, imaging displayed",
          fields: [
            { key: 'whoTimeOutTime', label: 'Time Out Time', type: 'text', auto: true },
          ],
        },
        {
          key: 'whoSignOut',
          label: 'Sign Out (Pre-Closure)',
          type: 'checkbox',
          description: "Team introductions, patient/procedure confirmation, antibiotic within 60 min, imaging displayed",
          fields: [
            { key: 'whoSignOutTime', label: 'Sign Out Time', type: 'text', auto: true },
          ],
        },
      ],
    },
    {
      heading: 'Intra-Operative Events & Hemodynamics',
      inputs: [
        { key: 'estimatedBloodLoss', label: 'Estimated Blood Loss', type: 'number', unit: 'mL' },
        {
          key: 'totalCrystalloidsColloids',
          label: 'Total Crystalloids / Colloids',
          type: 'number',
          unit: 'mL',
        },
        { key: 'urineOutput', label: 'Urine Output', type: 'number', unit: 'mL' },
        {
          key: 'operativeFindings',
          label: 'Operative Findings & Hemodynamic/Surgical Events',
          type: 'textarea',
        },
        {
          key: 'netFluidBalance',
          label: 'Net Fluid Balance (mL)',
          type: 'number',
          unit: 'mL',
          auto: true,
        },
      ],
    },
    {
      heading: 'Intraoperative Findings & Procedure Log',
      inputs: [
        { key: 'preOpDiagnosis', label: 'Pre-Operative Diagnosis', type: 'textarea' },
        {
          key: 'postOpDiagnosis',
          label: 'Post-Operative Diagnosis (Deviations/Confirmed)',
          type: 'textarea',
        },
        {
          key: 'detailedOperativeFindings&Description',
          label: 'Detailed Operative Findings & Anatomical Description',
          type: 'textarea',
        },
        { key: 'estimatedBloodLoss', label: 'Estimated Blood Loss (EBL)', type: 'number', unit: 'mL' },
        {
          key: 'intraoperativeComplications',
          label: 'Intraoperative Complications',
          type: 'select',
          options: [
            'None',
            'Hemorrhage',
            'Serosal Tear',
            'Visceral Injury',
            'Vascular Injury',
            'Other',
          ],
        },
        {
          key: 'complication&CorrectiveActionNotes',
          label: 'Complication & Corrective Action Notes',
          type: 'text',
          visibleWhen: {
            field: 'intraopComplications',
            equals: ['Hemorrhage', 'Serosal Tear', 'Visceral Injury', 'Vascular Injury', 'Other'],
          },
        },
      ],
    },
  ],
  implants_postop: [
    {
      heading: 'Consumables, Implants & Specimen Tracking (NABH & Billing)',
      inputs: [
        {
          key: 'consumablesImplants',
          label: 'Consumables / Implants',
          type: 'table',
          columns: [
            {
              key: 'itemType',
              label: 'Item Type',
              type: 'select',
              options: ['Mesh', 'Surgical Clip', 'Stapler', 'Suture', 'Other Consumable'],
            },
            { key: 'sizeBrandDesc', label: 'Size / Brand / Description', type: 'text' },
            { key: 'serialBatchNo', label: 'Serial / Batch No.', type: 'text' },
          ],
        },
      ],
    },
    {
      heading: 'Immediate Post-Operative Plan & Ward Recovery Orders',
      inputs: [
        { key: 'woundDrainCare', label: 'Wound & Drain Care Instructions', type: 'textarea' },
        {
          key: 'postOpMedsAnalgesia',
          label: 'Post-Op Medications & Analgesia Bundle',
          type: 'textarea',
        },
        { key: 'dietProgression', label: 'Diet Progression Timeline', type: 'textarea' },
      ],
    },
  ],
};






export const generalSurgeryLaparoscopyLabels: SpecialtyCategoryLabels = {
  preop_risk_pac: 'Pre-Op Risk & PAC Clearance',
  intraop_who: 'Intra-Op Execution & WHO Checklist',
  implants_postop: 'Implants, Operative Note & Post-Op Orders',
};
