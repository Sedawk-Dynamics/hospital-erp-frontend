import type { SpecialtyCategories, SpecialtyCategoryLabels } from './types';
import {
  orthopedicsTraumatology,
  orthopedicsTraumatologyLabels,
} from './orthopedics';
import {
  nephrologyDialysis,
  nephrologyDialysisLabels,
} from './nephrology';
import {
  gastroenterologyLiver,
  gastroenterologyLiverLabels,
} from './gastroentrology';
import {
  psychiatryMentalHealth,
  psychiatryMentalHealthLabels,
} from './psychiatry';
import {
  generalSurgeryLaparoscopy,
  generalSurgeryLaparoscopyLabels,
} from './general-surgery';
import { cardiologyCathLab, cardiologyCathLabLabels } from './cardiology';
import { oncology, oncologyLabels } from './oncology';
import {
  diabetologyEndocrinology,
  diabetologyEndocrinologyLabels,
} from './diabetology';
import {
  neurologyNeurosurgery,
  neurologyNeurosurgeryLabels,
} from './neurology';
import { pulmonologySleep, pulmonologySleepLabels } from './pulmonology';
import {
  anesthesiologyPerioperative,
  anesthesiologyPerioperativeLabels,
} from './anesthesiology';
import {
  pediatricsNeonatology,
  pediatricsNeonatologyLabels,
} from './pediatrics';
import {
  obstetricsGynecology,
  obstetricsGynecologyLabels,
} from './obstetrics';

export type {
  FieldType,
  SpecialtyField,
  SpecialtyGroup,
  SpecialtyCategories,
  SpecialtyCategoryLabels,
} from './types';

export const SPECIALTY_FIELDS: Record<string, SpecialtyCategories> = {
  orthopedics_traumatology: orthopedicsTraumatology,
  nephrology_dialysis: nephrologyDialysis,
  gastroenterology_liver: gastroenterologyLiver,
  psychiatry_mental_health: psychiatryMentalHealth,
  general_surgery_laparoscopy: generalSurgeryLaparoscopy,
  cardiology_cath_lab: cardiologyCathLab,
  oncology: oncology,
  diabetology_endocrinology: diabetologyEndocrinology,
  neurology_neurosurgery: neurologyNeurosurgery,
  pulmonology_sleep: pulmonologySleep,
  anesthesiology_perioperative: anesthesiologyPerioperative,
  pediatrics_neonatology: pediatricsNeonatology,
  obstetrics_gynecology: obstetricsGynecology,
};


export const SPECIALTY_CATEGORY_LABELS: Record<string, SpecialtyCategoryLabels> = {
  orthopedics_traumatology: orthopedicsTraumatologyLabels,
  nephrology_dialysis: nephrologyDialysisLabels,
  gastroenterology_liver: gastroenterologyLiverLabels,
  psychiatry_mental_health: psychiatryMentalHealthLabels,
  general_surgery_laparoscopy: generalSurgeryLaparoscopyLabels,
  cardiology_cath_lab: cardiologyCathLabLabels,
  oncology: oncologyLabels,
  diabetology_endocrinology: diabetologyEndocrinologyLabels,
  neurology_neurosurgery: neurologyNeurosurgeryLabels,
  pulmonology_sleep: pulmonologySleepLabels,
  anesthesiology_perioperative: anesthesiologyPerioperativeLabels,
  pediatrics_neonatology: pediatricsNeonatologyLabels,
  obstetrics_gynecology: obstetricsGynecologyLabels,
};








































