import type { SpecialtyCategories, SpecialtyCategoryLabels } from './types';

const IapMilestones = [
  { key: "grossMotor", label: "Gross Motor", type: "textarea" },
  { key: "fineMotor", label: "Fine Motor", type: "textarea" },
  { key: "language", label: "Language", type: "textarea" },
  { key: "social", label: "Social/Adaptive", type: "textarea" },
  { key: "clinicalNotes", label: "Clinical Notes", type: "textarea" },
] as const;

const ages=["2","4","6","9","12","18","24","36 (3 years)","5 years"]


export const pediatricsNeonatology: SpecialtyCategories = {
  dosing_fluids: [
    {
      heading: 'Live IAP Weight-Calibrated Liquid Formulary',
      inputs: [
        { key: 'dosingWeight', label: 'Dosing Weight', type: 'number', unit: 'kg' },
        { key: 'age', label: 'Age ', type: 'number', unit: 'months' },
        { key: 'height', label: 'Height ', type: 'number', unit: 'cm' },
        { key: 'headCirc', label: 'Head Circ/OFC', type: 'number', unit: 'cm' },
        { key: 'muacTape', label: 'MUAC Tape', type: 'number', unit: 'cm' },
        {
          key: 'formulary',
          label: 'Formulary',
          type: 'table',
          columns: [
            { key: 'medicineName', label: 'Medicine Name', type: 'text' },
            { key: 'genericMolecule', label: 'Generic Molecule / Salt', type: 'text' },
            { key: 'form', label: 'Form', type: 'select', options: ['Syrup', 'Drops'] },
            { key: 'concentrationMg', label: 'Concentration', type: 'number', unit: 'mg' },
            { key: 'concentrationMl', label: 'Vehicle', type: 'number', unit: 'mL' },
            { key: 'strengthMgMl', label: 'Strength (mg/mL)', type: 'number', auto: true },
            { key: 'targetMgKgDose', label: 'Target mg/kg/dose', type: 'number', unit: 'mg/kg/dose' },
            {
              key: 'frequency',
              label: 'Schedule/Frequency',
              type: 'select',
              options: ['OD', '1-0-1 BD', '1-1-1 TDS', 'QID ', 'SOS'],
            },
            { key: 'doses24h', label: 'Doses/24h', type: 'number', },
            {
              key: 'timing',
              label: 'Timing',
              type: 'select',
              options: ['After Food', 'Before Food', 'With Food'],
            },
            { key: 'durationDays', label: 'Days', type: 'number', unit: 'days' },
            { key: 'maxMgKgDay', label: 'Max mg/kg/day Cap', type: 'number', unit: 'mg/kg' },
            { key: 'singleDoseMg', label: 'Single Dose', type: 'number', unit: 'mg', auto: true },
            { key: 'mlPerDose', label: 'mL/dose', type: 'number', unit: 'mL', auto: true },
            { key: 'totalDailyMg', label: 'Total Daily mg', type: 'number', unit: 'mg', auto: true },
            { key: 'totalDailyMl', label: 'Total Daily ml', type: 'text', unit: "mL", auto: true },
          ],
        },
      ],
    },
    {
      heading: 'Holliday-Segar 4-2-1 & IMNCI Rehydration',
      inputs: [
        {
          key: 'imnciPlan',
          label: 'IMNCI Plan',
          type: 'select',
          options: ['IMNCI Plan A', 'IMNCI Plan B', 'IMNCI Plan C'],
        },
        { key: 'maintenanceRate', label: 'Maintenance Rate (4-2-1)', type: 'number', unit: 'mL/hr', auto: true },
        { key: 'maintenanceVolume24h', label: '24h Maintenance Volume', type: 'number', unit: 'mL/day', auto: true },
      ],
    },
  ],
  growth_charts: [{
    heading:"IAP/WHO Growth Charts (0-18y)",
    inputs:[
      {key:"chartCategory",label:"Chart",type:"select",options:["Interactive Curves", "IAP Milestones","Visits Log"]},
      {key:"gender",label:"Gender",type:"select",options:["Boy","Girl"],visibleWhen:{field:"chartCategory",equals:["Interactive Curves"]}},
      {key:"age",label:"Age",type:"number",unit:"months",visibleWhen:{field:"chartCategory",equals:["Interactive Curves"]}},
      {key:"dosingWeight",label:"Weight",type:"number",unit:"kg",visibleWhen:{field:"chartCategory",equals:["Interactive Curves"]}},
      {key:"height",label:"Height/Length",type:"number",unit:"cm",visibleWhen:{field:"chartCategory",equals:["Interactive Curves"]}},
      {key:"headCirc",label:"Head Circ/OFC",type:"number",unit:"cm",visibleWhen:{field:"chartCategory",equals:["Interactive Curves"]}},
      {key:"bmi",label:"BMI",type:"number",unit:'kg/m2',auto:true,visibleWhen:{field:"chartCategory",equals:["Interactive Curves"]}},
      {key:"percentileBand",label:"BMI-for-Age Classification",type:"text",auto:true,visibleWhen:{field:"chartCategory",equals:["Interactive Curves"]}},
      {key:"zscore",label:"Z Score ",type:"text",auto:true,visibleWhen:{field:"chartCategory",equals:["Interactive Curves"]}},

      {
      key: "iapMilestones",
      label: "IAP Developmental Milestones",
      type: "table",
      rows: ["2 months ","4 months ","6 months ","9 months ","12 months","18 months","24 months ","36 months (3 years)","5 years"],
      columns: [ ...IapMilestones, { key:"achieved", label:"Achieved", type:"checkbox" } ],
      visibleWhen:{field:"chartCategory",equals:["IAP Milestones"]}
    },
      {
        key: "visitNotes",
        label: "Visit Notes",
        type: "table",
        columns: [
          { key: "visitDate", label: "Visit Date", type: "datetime" },
          { key: "age", label: "Age", type: "number", unit: "months" },
          { key: "height", label: "Height/Length", type: "number", unit: "cm" },
          { key: "headCirc", label: "Head Circ/OFC", type: "number", unit: "cm" },
          { key: "clinicalNotes", label: "Clinical Notes", type: "textarea" },
        ],
        visibleWhen: { field: "chartCategory", equals: ["Visits Log"] },
      }
    ]
  }],
  nicu_apgar_bilirubin_gir: [
    {
      heading: 'NNF Delivery Room APGAR',
      inputs: [
        { key: 'heartRate', label: 'Heart Rate', type: 'select', options: ['0: Absent', '1: <100 bpm ', '2: >=100 bpm'] },
        { key: 'respiratoryEffort', label: 'Respiratory Effort', type: 'select', options: ['0:Apneic', '1: Slow/Irregular', '2: Lusty/Cry'] },
        { key: 'muscleTone', label: 'Muscle Tone', type: 'select', options: ['0: Flaccid', '1: Some Flexion', '2: Active motion'] },
        { key: 'grimace', label: 'Grimace/Reflex', type: 'select', options: ['0: No Response ', '1: Grimace', '2: Cry/Cough '] },
        { key: 'appearance', label: 'Appearance', type: 'select', options: ['0: Pale/Blue', '1: Acrocyanosis ', '2: Pink All Over'] },
        { key: 'totalAPGARScore', label: 'Total APGAR Score', type: 'number', unit: '/10', auto: true },
      ],
    },
    {
      heading: 'NNF / AAP Neonatal Jaundice Screen',
      inputs: [
        { key: 'postnatalAgeHours', label: 'Postnatal Age (Hours of Life)', type: 'number', unit: 'h' },
        { key: 'totalSerumBilirubin', label: 'Total Serum Bilirubin', type: 'number', unit: 'mg/dL' },
        { key: 'phototherapyThresholdterm', label: 'Phototherapy Threshold (Term Medium Risk)', type: 'text', auto: true },
        { key: "phototherapyThreshold", label: "Phototherapy Threshold", type: "text", auto: true }
      ],
    },
    {
      heading: 'NICU Glucose Infusion Rate (GIR)',
      inputs: [
        { key: 'dextroseConcentration', label: 'IV Dextrose Concentration', type: 'number', unit: '%' },
        { key: 'dailyFluidQuota', label: 'Daily Fluid Quota', type: 'number', unit: 'mL/kg/day' },
        { key: 'girRate', label: 'GIR', type: 'number', unit: 'mg/kg/min', auto: true },
      ],
    },
  ],
  immunization_registry: [
    {
      heading: 'U-WIN / IAP Immunization Registry',
      inputs: [
        {
          key: 'vaccineSchedule',
          label: 'Vaccine Schedule',
          type: 'table',
          columns: [
            { key: 'ageMilestone', label: 'Age Milestone', type: 'text' },
            { key: 'vaccines', label: 'Vaccines (UIP / IAP Schedule)', type: 'text' },
            { key: 'routeSite', label: 'Route & Site', type: 'text' },
            { key: 'coldChainBatch', label: 'Cold-Chain Batch', type: 'text' },
            { key: 'status', label: 'Status', type: 'select', options: ['DUE', 'GIVEN'] },
          ],
        },
      ],
    },
  ],
};

export const pediatricsNeonatologyLabels: SpecialtyCategoryLabels = {
  dosing_fluids: 'Dosing & Fluids',
  growth_charts: 'IAP/WHO Growth Charts',
  nicu_apgar_bilirubin_gir: 'NICU (APGAR, Bilirubin & GIR)',
  immunization_registry: 'U-WIN / IAP Immunization Registry',
};









































































