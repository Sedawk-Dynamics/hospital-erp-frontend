import type { SpecialtyComputeMap } from './types';
import { neurologyCompute } from './neurology';
import { psychiatryCompute } from './psychiatry';
import { oncologyCompute } from './oncology';
import { pulmonologyCompute } from './pulmonology';
import { nephrologyCompute } from './nephrology';
import { cardiologyCompute } from './cardiology';
import { orthopedicsCompute } from './orthopedics';
import { gastroenterologyCompute } from './gastroenterology';
import { obstetricsCompute } from './obstetrics';
import { generalSurgeryCompute } from './general-surgery';
import { pediatricsCompute } from './pediatrics';
import { diabetology } from './diabetology';

export type { ComputeFn, SpecialtyComputeMap, CellTone, TableCellComputeFn, FieldAlertFn } from './types';
export { ONCOLOGY_PRIMARY_SITE_MAP, ONCOLOGY_ECOG_MAP } from './oncology';
export { FIELD_ALERT, TABLE_CELL_COMPUTE } from './alerts';

export const SPECIALTY_COMPUTE: SpecialtyComputeMap = {
  neurology_neurosurgery: neurologyCompute,
  psychiatry_mental_health: psychiatryCompute,
  oncology: oncologyCompute,
  pulmonology_sleep: pulmonologyCompute,
  nephrology_dialysis: nephrologyCompute,
  cardiology_cath_lab: cardiologyCompute,
  orthopedics_traumatology: orthopedicsCompute,
  gastroenterology_liver: gastroenterologyCompute,
  obstetrics_gynecology: obstetricsCompute,
  general_surgery_laparoscopy:generalSurgeryCompute,
  pediatrics_neonatology: pediatricsCompute,
  diabetology_endocrinology: diabetology,
  
};
