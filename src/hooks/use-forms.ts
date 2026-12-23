import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import type { ApiResponse } from '@/lib/api-client';

// ──────────────────────────────────────────────────────────
// Field + form schema types — keep parallel with backend
// `forms.validation.ts` discriminated union.
// ──────────────────────────────────────────────────────────

export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'number_unit'
  | 'date'
  | 'datetime'
  | 'time'
  | 'select'
  | 'multiselect'
  | 'radio'
  | 'checkbox'
  | 'yesno'
  | 'text_duration'
  | 'number_date'
  | 'signature'
  | 'section'
  | 'divider';

/**
 * Patient attributes a form field can be prefilled from when the form is
 * launched under a patient. Kept as one list so the builder's picker, the
 * renderer's resolver and the API's whitelist cannot drift apart.
 */
export const PATIENT_AUTOFILL_FIELDS = [
  { key: 'patient_name', label: 'Patient name' },
  { key: 'mrn', label: 'MRN / UHID' },
  { key: 'age', label: 'Age (years)' },
  { key: 'gender', label: 'Sex' },
  { key: 'date_of_birth', label: 'Date of birth' },
  { key: 'blood_group', label: 'Blood group' },
  { key: 'phone', label: 'Phone' },
  { key: 'ward', label: 'Ward' },
  { key: 'bed', label: 'Bed' },
  { key: 'admission_date', label: 'Admission date' },
  { key: 'consultant', label: 'Consultant' },
] as const;

export type PatientAutofillKey = (typeof PATIENT_AUTOFILL_FIELDS)[number]['key'];

/**
 * The patient context a form is filled under. Every value is optional — a
 * temporary patient may have almost nothing on file, and a field whose source
 * is unknown is simply left blank rather than filled with a placeholder.
 */
export interface PatientAutofillContext {
  patient_name?: string | null;
  mrn?: string | null;
  age?: number | null;
  gender?: string | null;
  date_of_birth?: string | null;
  blood_group?: string | null;
  phone?: string | null;
  ward?: string | null;
  bed?: string | null;
  admission_date?: string | null;
  consultant?: string | null;
}

/** Units a `text_duration` field can express. Mirrors DURATION_UNITS on the API. */
export const DURATION_UNITS = ['minutes', 'hours', 'days', 'weeks', 'months', 'years'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

/** Stored shape of a `text_duration` answer. */
export interface TextDurationValue {
  text: string | null;
  duration: number | null;
  unit: DurationUnit | string;
}

/**
 * Units offered by the `number_unit` picker. A short, curated clinical list —
 * not the lab catalogue, which is built for assay results (µmol/L, 10^3/µL)
 * and carries none of kg / cm / bpm. The picker is a suggestion, not a
 * restriction: anything else can still be typed, which is what keeps an
 * unusual unit possible while stopping kg / Kg / kgs drifting across forms.
 */
export const COMMON_FIELD_UNITS: { group: string; units: string[] }[] = [
  { group: 'Body', units: ['kg', 'g', 'lb', 'cm', 'm', 'in', 'kg/m²'] },
  { group: 'Vitals', units: ['°C', '°F', 'bpm', 'mmHg', '/min', 'breaths/min', '%'] },
  { group: 'Fluids & dose', units: ['mL', 'L', 'mL/hr', 'mL/kg/hr', 'mg', 'mcg', 'g', 'units', 'drops/min'] },
  { group: 'Other', units: ['score', 'episodes', 'days', 'hours', 'mmol/L', 'mg/dL'] },
];

/** Stored shape of a `number_date` answer. */
export interface NumberDateValue {
  value: number | null;
  date: string | null;
}

export type FormCategory =
  | 'assessment'
  | 'screening'
  | 'intake'
  | 'vitals'
  | 'daily_note'
  | 'procedure'
  | 'discharge'
  | 'other';

export const FORM_CATEGORIES: { value: FormCategory; label: string }[] = [
  { value: 'assessment', label: 'Assessment' },
  { value: 'screening', label: 'Screening' },
  { value: 'intake', label: 'Intake' },
  { value: 'vitals', label: 'Vitals' },
  { value: 'daily_note', label: 'Daily Note' },
  { value: 'procedure', label: 'Procedure' },
  { value: 'discharge', label: 'Discharge' },
  { value: 'other', label: 'Other' },
];

export interface FormFieldOption {
  value: string;
  label: string;
}

export interface FormFieldBase {
  id: string;
  key: string;
  label: string;
  type: FormFieldType;
  helpText?: string | null;
  required?: boolean;
  width?: 'full' | 'half' | 'third' | 'quarter';
  placeholder?: string | null;
  defaultValue?: unknown;
  options?: FormFieldOption[];
  rows?: number;
  min?: number | null;
  max?: number | null;
  step?: number | null;
  unit?: string | null;
  maxLength?: number | null;
  // yesno
  yesLabel?: string;
  noLabel?: string;
  // text_duration
  durationUnits?: DurationUnit[] | null;
  defaultDurationUnit?: DurationUnit;
  // number_date
  dateLabel?: string | null;
  /**
   * Prefill this field from the patient the form was launched under. The
   * renderer resolves it against the patient context; the value is still
   * stored on the submission like any other answer.
   */
  autofill?: PatientAutofillKey | null;
}

export type FormField = FormFieldBase;

export interface FormSchema {
  fields: FormField[];
  version: number;
}

export interface UserStub {
  id: string;
  firstName: string;
  lastName: string | null;
}

export interface FormTemplate {
  id: string;
  name: string;
  description: string | null;
  category: FormCategory;
  schema: FormSchema;
  isPublished: boolean;
  version: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: UserStub;
  _count?: { hospitalForms: number };
}

export interface HospitalForm {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  category: FormCategory;
  schema: FormSchema;
  isPublished: boolean;
  version: number;
  templateId: string | null;
  archivedAt: string | null;
  archiveReason: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: UserStub;
  archivedBy?: UserStub | null;
  template?: { id: string; name: string } | null;
  _count?: { submissions: number };
  // Gap 304 — draft vs published. `schema` is what nurses fill (the published
  // snapshot once published); `draftSchema` holds unpublished edits and is
  // only sent to hospital admins.
  draftSchema?: FormSchema | null;
  publishedAt?: string | null;
  publishedById?: string | null;
  /** Server-derived; the list and the builder both show this. */
  status?: 'draft' | 'published' | 'published_with_changes' | 'archived';
  statusLabel?: string;
  hasUnpublishedChanges?: boolean;
  /** Version nurses currently see; null until first published. */
  publishedVersion?: number | null;
  /** The one form doctors use for OT consent. */
  isOtConsent?: boolean;
}

export interface FormSubmission {
  id: string;
  tenantId: string;
  formId: string;
  formVersion: number;
  formSnapshot: FormSchema;
  patientId: string;
  visitId: string | null;
  admissionId: string | null;
  appointmentId: string | null;
  submittedById: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  submittedBy?: UserStub;
  form?: { id: string; name: string; category: FormCategory; archivedAt?: string | null };
  patient?: { id: string; firstName: string; lastName: string | null; mrn: string };
}

interface PaginatedMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ──────────────────────────────────────────────────────────
// Query keys
// ──────────────────────────────────────────────────────────

export const formsKeys = {
  templates: (q?: Record<string, unknown>) => ['form-templates', 'list', q ?? {}] as const,
  template: (id: string) => ['form-templates', 'detail', id] as const,
  hospitalForms: (q?: Record<string, unknown>) => ['hospital-forms', 'list', q ?? {}] as const,
  hospitalForm: (id: string) => ['hospital-forms', 'detail', id] as const,
  submissions: (q?: Record<string, unknown>) => ['form-submissions', 'list', q ?? {}] as const,
  submission: (id: string) => ['form-submissions', 'detail', id] as const,
};

// ──────────────────────────────────────────────────────────
// Templates
// ──────────────────────────────────────────────────────────

interface ListTemplatesParams {
  page?: number;
  limit?: number;
  category?: FormCategory;
  isPublished?: boolean;
}

export function useFormTemplates(params: ListTemplatesParams = {}) {
  return useQuery({
    queryKey: formsKeys.templates(params as Record<string, unknown>),
    queryFn: async (): Promise<ApiResponse<FormTemplate[]>> => {
      return apiGet<FormTemplate[]>('/forms/templates', { params });
    },
  });
}

export function useTemplateDetail(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: formsKeys.template(id ?? ''),
    enabled: !!id && enabled,
    queryFn: async (): Promise<ApiResponse<FormTemplate>> => apiGet<FormTemplate>(`/forms/templates/${id}`),
  });
}

export interface UpsertTemplateInput {
  name: string;
  description?: string | null;
  category: FormCategory;
  schema: FormSchema;
  isPublished?: boolean;
}

export function useCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpsertTemplateInput) => apiPost<FormTemplate>('/forms/templates', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['form-templates'] });
    },
  });
}

export function useUpdateTemplate(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<UpsertTemplateInput>) => apiPut<FormTemplate>(`/forms/templates/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['form-templates'] });
    },
  });
}

export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete<{ deleted: boolean }>(`/forms/templates/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['form-templates'] });
    },
  });
}

// ──────────────────────────────────────────────────────────
// Hospital forms
// ──────────────────────────────────────────────────────────

interface ListHospitalFormsParams {
  page?: number;
  limit?: number;
  status?: 'active' | 'archived' | 'all';
  category?: FormCategory;
  isPublished?: boolean;
}

export function useHospitalForms(params: ListHospitalFormsParams = {}) {
  return useQuery({
    queryKey: formsKeys.hospitalForms(params as Record<string, unknown>),
    queryFn: async (): Promise<ApiResponse<HospitalForm[]>> => apiGet<HospitalForm[]>('/forms', { params }),
  });
}

export function useHospitalFormDetail(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: formsKeys.hospitalForm(id ?? ''),
    enabled: !!id && enabled,
    queryFn: async (): Promise<ApiResponse<HospitalForm>> => apiGet<HospitalForm>(`/forms/${id}`),
  });
}

export interface UpsertHospitalFormInput {
  name: string;
  description?: string | null;
  category: FormCategory;
  schema: FormSchema;
  isPublished?: boolean;
}

export function useCreateHospitalForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpsertHospitalFormInput) => apiPost<HospitalForm>('/forms', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hospital-forms'] });
    },
  });
}

export function useUpdateHospitalForm(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<UpsertHospitalFormInput>) => apiPut<HospitalForm>(`/forms/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hospital-forms'] });
    },
  });
}

/** Drop unpublished edits on a published form. */
export function useDiscardHospitalFormDraft(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<HospitalForm>(`/forms/${id}/discard-draft`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hospital-forms'] });
    },
  });
}

export function useCloneTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ templateId, name }: { templateId: string; name?: string }) =>
      apiPost<HospitalForm>(`/forms/clone-template/${templateId}`, { name }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hospital-forms'] });
    },
  });
}

export function useArchiveHospitalForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      apiPost<HospitalForm>(`/forms/${id}/archive`, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hospital-forms'] });
    },
  });
}

/** Choose this form as the hospital's OT consent form, or stop using it. */
export function useSetOtConsentForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      apiPut<HospitalForm>(`/forms/${id}/ot-consent`, { enabled }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hospital-forms'] });
    },
  });
}

export function useRestoreHospitalForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPost<HospitalForm>(`/forms/${id}/restore`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hospital-forms'] });
    },
  });
}

// ──────────────────────────────────────────────────────────
// Submissions
// ──────────────────────────────────────────────────────────

interface ListSubmissionsParams {
  page?: number;
  limit?: number;
  patientId?: string;
  formId?: string;
  visitId?: string;
  admissionId?: string;
  /** Gap 036 — inbox filters: IST days (YYYY-MM-DD), submitter, patient name / MRN / phone. */
  from?: string;
  to?: string;
  submittedById?: string;
  search?: string;
}

export function useFormSubmissions(params: ListSubmissionsParams) {
  return useQuery({
    queryKey: formsKeys.submissions(params as Record<string, unknown>),
    enabled: !!(params.patientId || params.formId),
    queryFn: async (): Promise<ApiResponse<FormSubmission[]>> => apiGet<FormSubmission[]>('/forms/submissions', { params }),
  });
}

/**
 * Gap 036 — the submissions inbox: every form filled in at this hospital,
 * newest first. Unlike useFormSubmissions it needs no patient or form.
 */
export function useSubmissionsInbox(params: ListSubmissionsParams) {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
  return useQuery({
    queryKey: ['form-submissions', 'inbox', clean],
    queryFn: async (): Promise<ApiResponse<FormSubmission[]>> =>
      apiGet<FormSubmission[]>('/forms/submissions', { params: clean }),
    placeholderData: (prev) => prev,
  });
}

export interface SubmissionsSummary {
  total: number;
  forms: Array<{
    formId: string;
    name: string;
    category: FormCategory | null;
    archived: boolean;
    count: number;
    lastSubmittedAt: string | null;
  }>;
}

/** Gap 036 — how many times each form was filled in over a date range. */
export function useSubmissionsSummary(params: { from?: string; to?: string }) {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => !!v));
  return useQuery({
    queryKey: ['form-submissions', 'summary', clean],
    queryFn: async () => (await apiGet<SubmissionsSummary>('/forms/submissions/summary', { params: clean })).data,
  });
}

export function useSubmissionDetail(id: string | undefined) {
  return useQuery({
    queryKey: formsKeys.submission(id ?? ''),
    enabled: !!id,
    queryFn: async (): Promise<ApiResponse<FormSubmission>> => apiGet<FormSubmission>(`/forms/submissions/${id}`),
  });
}

export interface CreateSubmissionInput {
  patientId: string;
  visitId?: string;
  admissionId?: string;
  appointmentId?: string;
  data: Record<string, unknown>;
}

export function useCreateSubmission(formId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSubmissionInput) => apiPost<FormSubmission>(`/forms/${formId}/submissions`, body),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ['form-submissions'] });
      qc.invalidateQueries({ queryKey: formsKeys.submissions({ patientId: variables.patientId }) });
    },
  });
}

// Helper for hooks above + form-renderer pagination meta typing
export type { PaginatedMeta };
