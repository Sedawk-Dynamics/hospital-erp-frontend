import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPatch, apiPut, apiDelete } from '@/lib/api';
import type { Patient, Appointment, DoctorProfile } from '@/types';
import type { HospitalBranding } from '@/hooks/use-hospital-branding';

// ============================================================
// Types
// ============================================================

// Structured SOAP payload shape — matches the `subjective/objective/
// assessment/plan` JSON columns written by the backend. Each section
// carries an array of typed entries the form understands.
export interface SoapSectionPayload {
  entries?: Array<{
    source?: 'catalog' | 'free_text';
    catalogId?: string;
    value: string;
    /** System/category — only populated for physical observations */
    system?: string;
  }>;
  free?: string;
}

export interface ProgressNoteAmendmentEntry {
  id: string;
  noteId: string;
  editorId: string;
  editor?: { id: string; firstName: string; lastName?: string };
  fieldName: string;
  previousValue: string | null;
  newValue: string | null;
  reason: string | null;
  createdAt: string;
}

export interface ProgressNotePinEntry {
  id: string;
  dischargeSection:
    | 'diagnosis'
    | 'hospital_course'
    | 'procedure'
    | 'medication'
    | 'follow_up'
    | 'advice'
    | 'general'
    | 'chief_complaint'
    | 'examination'
    | 'investigation'
    | 'impression'
    | 'vitals';
  content: string;
  createdAt: string;
}

export interface ProgressNote {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  doctorId: string;
  doctor?: {
    id: string;
    user?: { firstName: string; lastName: string };
  };
  visitId?: string;
  admissionId?: string;
  noteType?: string;
  noteTitle?: string | null;
  hospitalDay?: number | null;
  // Doctor-entered hospital day + date/time (independent of createdAt).
  noteDay?: number | null;
  noteAt?: string | null;
  content?: string;
  impressions?: string | null;
  discussions?: string | null;
  conclusions?: string | null;
  // Structured SOAP JSON (backend columns)
  subjective?: SoapSectionPayload | null;
  objective?: SoapSectionPayload | null;
  assessment?: SoapSectionPayload | null;
  plan?: SoapSectionPayload | null;
  // Backend fields
  pinToDischargeSummary?: boolean;
  status?: 'active' | 'finalized' | 'archived';
  isAutoFilled?: boolean;
  // Signature / lock
  signedAt?: string | null;
  signedById?: string | null;
  signer?: { id: string; firstName: string; lastName?: string } | null;
  lockedAt?: string | null;
  // Relations
  pins?: ProgressNotePinEntry[];
  amendments?: ProgressNoteAmendmentEntry[];
  _count?: { amendments?: number };
  createdAt: string;
  updatedAt: string;
}

export interface PhysicalObservationCatalogEntry {
  id: string;
  tenantId: string | null;
  system:
    | 'general'
    | 'cardiovascular'
    | 'respiratory'
    | 'gastrointestinal'
    | 'neurological'
    | 'musculoskeletal'
    | 'skin'
    | 'ent'
    | 'eye'
    | 'genitourinary'
    | 'psychiatric'
    | 'other';
  name: string;
  description?: string | null;
  isGlobal: boolean;
  isActive: boolean;
}

export interface Prescription {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  doctorId: string;
  doctor?: {
    id: string;
    user?: { firstName: string; lastName: string };
  };
  visitId?: string;
  items: PrescriptionItem[];
  notes?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrescriptionItem {
  id?: string;
  drugName: string;
  genericName?: string;
  dosage: string;
  frequency: string;
  duration: string;
  route?: string;
  instructions?: string;
  quantity?: number;
}

export interface Vital {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  visitId?: string;
  temperature?: number;
  bloodPressureSystolic?: number;
  bloodPressureDiastolic?: number;
  // Backend field: pulseRate — aliased as heartRate for frontend convenience
  pulseRate?: number;
  heartRate?: number;
  respiratoryRate?: number;
  oxygenSaturation?: number;
  // Backend fields: weightKg, heightCm
  weightKg?: number;
  heightCm?: number;
  weight?: number;
  height?: number;
  bmi?: number;
  bloodSugar?: number;
  notes?: string;
  recordedBy?: string;
  // Set when the reading was captured alongside a progress note.
  progressNoteId?: string | null;
  recordedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Diagnosis {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  doctorId?: string;
  visitId?: string;
  // Backend fields
  icdCode?: string;
  diagnosisName?: string;
  diagnosisType?: 'primary' | 'secondary' | 'differential';
  // Frontend aliases
  code?: string;
  description?: string;
  type?: 'primary' | 'secondary' | 'differential';
  status?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LabOrderItem {
  id: string;
  testId: string;
  status?: string;
  test?: { id: string; testName: string; testCode?: string };
}

export interface LabOrder {
  id: string;
  orderNumber?: string;
  patientId: string;
  visitId?: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  doctorId?: string;
  doctor?: {
    id: string;
    user?: { firstName: string; lastName: string };
  };
  orderedBy?: string;
  orderer?: { id: string; firstName: string; lastName: string };
  labOrderItems?: LabOrderItem[];
  urgency?: 'routine' | 'urgent' | 'stat';
  isThirdParty?: boolean;
  thirdPartyLabName?: string;
  status: string;
  notes?: string;
  clinicalNotes?: string;
  createdAt: string;
  updatedAt: string;
  // Set by patient self-completion flow (got tested elsewhere).
  completedExternallyAt?: string | null;
  externalReportUrl?: string | null;
  externalNotes?: string | null;
  // Lab-signed report (when present, link is shown as "Lab Report").
  labReport?: {
    id: string;
    status: string;
    pdfUrl?: string | null;
    publishedAt?: string | null;
    signedAt?: string | null;
  } | null;
  // Legacy/denormalized fields surfaced by some list endpoints or consumers.
  tests?: { id: string; name: string; code?: string; category?: string }[];
  priority?: string;
}

export interface NutritionPlan {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  dietType: string;
  specialInstructions?: string;
  startDate: string;
  endDate?: string;
  meals?: MealPlan[];
  status?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MealPlan {
  day: number;
  morning: MealSlot;
  afternoon: MealSlot;
  night: MealSlot;
}

export interface MealSlot {
  time?: string;
  items: MealItem[];
}

export interface MealItem {
  name: string;
  quantity: number;
  unit: string;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ============================================================
// Query Keys
// ============================================================

export const doctorKeys = {
  all: ['doctor'] as const,
  appointments: {
    all: ['doctor', 'appointments'] as const,
    list: (params?: Record<string, unknown>) => ['doctor', 'appointments', 'list', params] as const,
    detail: (id: string) => ['doctor', 'appointments', 'detail', id] as const,
  },
  admissions: {
    all: ['doctor', 'admissions'] as const,
    list: (params?: Record<string, unknown>) => ['doctor', 'admissions', 'list', params] as const,
  },
  progressNotes: {
    all: ['doctor', 'progress-notes'] as const,
    list: (params?: Record<string, unknown>) => ['doctor', 'progress-notes', 'list', params] as const,
    // Nested under `all` on purpose: signing a note invalidates
    // progressNotes.all, which clears this list too.
    awaitingSignature: () => ['doctor', 'progress-notes', 'awaiting-signature'] as const,
  },
  prescriptions: {
    all: ['doctor', 'prescriptions'] as const,
    list: (params?: Record<string, unknown>) => ['doctor', 'prescriptions', 'list', params] as const,
    detail: (id: string) => ['doctor', 'prescriptions', 'detail', id] as const,
  },
  vitals: {
    all: ['doctor', 'vitals'] as const,
    patient: (patientId: string) => ['doctor', 'vitals', patientId] as const,
  },
  diagnoses: {
    all: ['doctor', 'diagnoses'] as const,
    patient: (patientId: string) => ['doctor', 'diagnoses', patientId] as const,
  },
  labOrders: {
    all: ['doctor', 'lab-orders'] as const,
    list: (params?: Record<string, unknown>) => ['doctor', 'lab-orders', 'list', params] as const,
  },
  imagingRequests: {
    all: ['doctor', 'imaging-requests'] as const,
    list: (params?: Record<string, unknown>) => ['doctor', 'imaging-requests', 'list', params] as const,
  },
  patients: {
    all: ['doctor', 'patients'] as const,
    search: (query: string) => ['doctor', 'patients', 'search', query] as const,
    detail: (id: string) => ['doctor', 'patients', 'detail', id] as const,
  },
  otRequests: {
    all: ['doctor', 'ot-requests'] as const,
    list: (params?: Record<string, unknown>) => ['doctor', 'ot-requests', 'list', params] as const,
  },
  dischargeSummary: {
    all: ['doctor', 'discharge-summary'] as const,
    byAdmission: (admissionId: string) => ['doctor', 'discharge-summary', 'admission', admissionId] as const,
    detail: (id: string) => ['doctor', 'discharge-summary', 'detail', id] as const,
  },
  formulary: {
    search: (query: string) => ['doctor', 'formulary', 'search', query] as const,
  },
  tickets: {
    all: ['doctor', 'tickets'] as const,
    list: (params?: Record<string, unknown>) => ['doctor', 'tickets', 'list', params] as const,
  },
  profile: ['doctor', 'profile'] as const,
};

// ============================================================
// Appointment Hooks
// ============================================================

interface DoctorAppointmentsParams {
  page?: number;
  limit?: number;
  status?: string;
  doctorId?: string;
  doctorUserId?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  type?: 'consultation' | 'follow_up' | 'emergency' | 'procedure' | 'telemedicine';
}

export function useDoctorAppointments(params?: DoctorAppointmentsParams) {
  return useQuery({
    queryKey: doctorKeys.appointments.list(params as Record<string, unknown>),
    queryFn: async () => {
      const response = await apiGet<Appointment[]>('/appointments', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export interface DoctorAppointmentStats {
  all: number;
  booked: number;
  ipAppointments: number;
  arrived: number;
  withDoctor: number;
  completed: number;
  cancelled: number;
  newPatients: number;
  reviewPatients: number;
  oldPatients: number;
}

export function useDoctorAppointmentStats(doctorUserId?: string, date?: string) {
  return useQuery({
    queryKey: ['doctor', 'appointment-stats', doctorUserId, date],
    queryFn: async () => {
      // Fetch all appointments for the doctor on this date (max 100 per page, paginate if needed)
      let allAppointments: Appointment[] = [];
      let page = 1;
      let hasMore = true;
      while (hasMore) {
        const response = await apiGet<Appointment[]>('/appointments', {
          params: { doctorUserId, date, limit: 100, page },
        });
        const batch = response.data;
        allAppointments = allAppointments.concat(batch);
        const total = (response.meta as any)?.total ?? 0;
        hasMore = allAppointments.length < total;
        page++;
      }
      const appointments = allAppointments;

      // Track unique patients and categorize using visitType + patient.isNew
      const seen = new Set<string>();
      let newPatients = 0;
      let reviewPatients = 0;
      let oldPatients = 0;
      for (const a of appointments) {
        if (!a.patientId || seen.has(a.patientId)) continue;
        seen.add(a.patientId);
        const visitType = (a as any).visitType as string | undefined;
        const isNew = (a as any).patient?.isNew as boolean | undefined;
        if (visitType === 'revisit') {
          reviewPatients++;
        } else if (isNew === true) {
          newPatients++;
        } else {
          oldPatients++;
        }
      }

      return {
        all: appointments.length,
        booked: appointments.filter((a) => a.status === 'booked' || a.status === 'confirmed').length,
        ipAppointments: 0,
        arrived: appointments.filter((a) => a.status === 'checked_in').length,
        withDoctor: appointments.filter((a) => a.status === 'in_consultation').length,
        completed: appointments.filter((a) => a.status === 'completed').length,
        cancelled: appointments.filter((a) => a.status === 'cancelled').length,
        newPatients,
        reviewPatients,
        oldPatients,
      } as DoctorAppointmentStats;
    },
    enabled: !!doctorUserId,
  });
}

export function useUpdateAppointmentStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await apiPatch<Appointment>(`/appointments/${id}/status`, { status });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.appointments.all });
    },
  });
}

// ============================================================
// Admission Hooks (Doctor's IP Patients)
// ============================================================

interface DoctorAdmissionsParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  doctorId?: string;
  /** Logged-in user's ID — backend resolves the matching DoctorProfile. */
  doctorUserId?: string;
  wardId?: string;
  date?: string;
  admissionType?: string;
  /**
   * With doctorUserId: also return admissions that have no consultant yet.
   * The front desk opens an emergency admission without naming one, so without
   * this those patients belong to nobody and appear on nobody's list.
   */
  includeUnassigned?: boolean;
}

export function useDoctorAdmissions(params?: DoctorAdmissionsParams) {
  return useQuery({
    queryKey: doctorKeys.admissions.list(params as Record<string, unknown>),
    queryFn: async () => {
      const response = await apiGet('/clinical/admissions', { params });
      return {
        data: (response.data || []) as Array<{
          id: string;
          patientId: string;
          patient?: { id: string; firstName: string; lastName: string; uhid?: string; gender?: string; dateOfBirth?: string; phone?: string; mrn?: string };
          admissionDate: string;
          dischargeDate?: string;
          wardId?: string;
          ward?: { id: string; name: string };
          bedId?: string;
          bed?: { id: string; bedNumber: string };
          doctorId?: string;
          doctor?: { id: string; user?: { firstName: string; lastName: string } };
          admissionType?: string;
          diagnosis?: string;
          procedure?: string;
          status: string;
          /**
           * Derived, not an AdmissionStatus: the discharge summary is published
           * but the patient is still in the bed waiting on the cash counter.
           * They stay `admitted` server-side so eMAR, pharmacy, indents, OT and
           * room charges all keep working.
           */
          dischargeReady?: boolean;
          notes?: string;
          ipNumber?: string;
          complaints?: string;
          medicoLegal?: string;
          tag?: string;
          createdAt: string;
          updatedAt: string;
        }>,
        meta: response.meta as PaginationMeta,
      };
    },
  });
}

export function useDischargePatient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, notes, dischargeDate }: { id: string; notes?: string; dischargeDate?: string }) => {
      const response = await apiPatch(`/clinical/admissions/${id}/discharge`, {
        notes,
        dischargeDate: dischargeDate || new Date().toISOString(),
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.admissions.all });
    },
  });
}

// ============================================================
// Progress Notes Hooks
// ============================================================

interface ProgressNotesParams {
  page?: number;
  limit?: number;
  patientId?: string;
  visitId?: string;
  admissionId?: string;
  doctorId?: string;
  search?: string;
}

export function useProgressNotes(params?: ProgressNotesParams) {
  return useQuery({
    queryKey: doctorKeys.progressNotes.list(params as Record<string, unknown>),
    queryFn: async () => {
      const response = await apiGet<ProgressNote[]>('/progress-notes', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export interface AwaitingSignatureNote {
  id: string;
  status: string;
  createdAt: string;
  patient?: { id: string; firstName: string; lastName: string | null; mrn: string } | null;
  visit?: {
    id: string;
    visitDate: string;
    chiefComplaint: string | null;
    /** Needed to deep-link the consultation page, which keys off the appointment. */
    appointmentId: string | null;
  } | null;
  _count?: { pins: number };
}

/**
 * The caller's own OP consultations that carry pins but were never signed.
 *
 * A pinned section is meant for the patient, and pins only reach the portal
 * once the note is signed — so anything in this list is finished work the
 * patient cannot see.
 */
export function useConsultationsAwaitingSignature(enabled = true) {
  return useQuery({
    queryKey: doctorKeys.progressNotes.awaitingSignature(),
    queryFn: async () => {
      const response = await apiGet<AwaitingSignatureNote[]>('/progress-notes/awaiting-signature');
      return response.data ?? [];
    },
    enabled,
  });
}

export type GeneralCondition =
  | 'improving'
  | 'stable'
  | 'unchanged'
  | 'deteriorating'
  | 'critical';

export interface CreateProgressNoteInput {
  /** How the patient is doing on this round — the same words nursing uses. */
  generalCondition?: GeneralCondition | null;
  patientId: string;
  visitId: string;
  admissionId?: string | null;
  // Optional link to a prescription — the note then rides along with it.
  prescriptionId?: string | null;
  noteType?: string;
  content: string;
  impressions?: string | null;
  discussions?: string | null;
  conclusions?: string | null;
  subjective?: SoapSectionPayload | null;
  objective?: SoapSectionPayload | null;
  assessment?: SoapSectionPayload | null;
  plan?: SoapSectionPayload | null;
  pinToDischargeSummary?: boolean;
  pins?: Array<{ dischargeSection: ProgressNotePinEntry['dischargeSection']; content: string }>;
  // @mentioned doctors (User ids) — they get a notification linking to the patient.
  mentionedUserIds?: string[];
  noteTitle?:string;
  /** Hospital day this note is for (Day 1 = admission day). */
  noteDay?: number | null;
  /** Doctor-entered date + time for the note ("YYYY-MM-DDTHH:MM", local). */
  noteAt?: string | null;
}

export interface UpdateProgressNoteInput extends Partial<CreateProgressNoteInput> {
  amendmentReason?: string;
}

export function useCreateProgressNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateProgressNoteInput) => {
      const response = await apiPost<ProgressNote>('/progress-notes', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.progressNotes.all });
    },
  });
}

export function useUpdateProgressNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateProgressNoteInput }) => {
      const response = await apiPut<ProgressNote>(`/progress-notes/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.progressNotes.all });
    },
  });
}

export function useSignProgressNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiPatch<ProgressNote>(`/progress-notes/${id}/sign`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.progressNotes.all });
    },
  });
}

export function useProgressNoteAmendments(noteId: string | null | undefined) {
  return useQuery({
    queryKey: ['doctor', 'progress-notes', 'amendments', noteId],
    queryFn: async () => {
      const response = await apiGet<ProgressNoteAmendmentEntry[]>(
        `/progress-notes/${noteId}/amendments`,
      );
      return response.data ?? [];
    },
    enabled: !!noteId,
  });
}

export interface SmartSuggestionsInput {
  chiefComplaints?: string;
  presentIllness?: string;
  vitalsSummary?: string;
  physicalObservations?: Array<{ value: string; system?: string }>;
  investigations?: string;
  diagnosis?: string;
  certainty?: 'provisional' | 'confirmed';
  medications?: string;
  advice?: string;
  /**
   * Lets the server pull this patient's published lab results into the prompt.
   * Without it the model only sees what the doctor typed, which is why
   * suggestions never referred to the report on the same screen.
   */
  patientId?: string;
  patientAge?: number | null;
  patientSex?: string | null;
  knownAllergies?: string[];
}

export function useSmartSuggestions() {
  return useMutation({
    mutationFn: async (input: SmartSuggestionsInput) => {
      const response = await apiPost<{ suggestions: string[]; model: string }>(
        '/progress-notes/ai/suggest',
        input,
      );
      return response.data;
    },
  });
}

export function usePhysicalObservationCatalog(params?: {
  system?: PhysicalObservationCatalogEntry['system'];
  search?: string;
}) {
  return useQuery({
    queryKey: ['doctor', 'physical-observation-catalog', params],
    queryFn: async () => {
      const response = await apiGet<PhysicalObservationCatalogEntry[]>(
        '/progress-notes/physical-observations',
        { params },
      );
      return response.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

// ============================================================
// Prescription Hooks
// ============================================================

interface PrescriptionParams {
  page?: number;
  limit?: number;
  patientId?: string;
  doctorId?: string;
  search?: string;
}

// The API returns prescription lines under Prisma's relation name
// `prescriptionItems`, but every consumer reads `items`. Normalize so the
// `items` contract is always populated regardless of which key the API sends.
function normalizeRxItems<T extends { items?: unknown[]; prescriptionItems?: unknown[] }>(rx: T): T {
  return { ...rx, items: rx.items ?? rx.prescriptionItems ?? [] } as T;
}

export function usePrescriptions(params?: PrescriptionParams) {
  return useQuery({
    queryKey: doctorKeys.prescriptions.list(params as Record<string, unknown>),
    queryFn: async () => {
      const response = await apiGet<Prescription[]>('/prescriptions', { params });
      return { data: (response.data ?? []).map(normalizeRxItems), meta: response.meta as PaginationMeta };
    },
  });
}

export function useCreatePrescription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      doctorId: string;
      visitId: string;
      prescriptionType?: 'op' | 'ip';
      items: PrescriptionItem[];
      notes?: string;
    }) => {
      const response = await apiPost<Prescription>('/prescriptions', {
        patientId: data.patientId,
        doctorId: data.doctorId,
        visitId: data.visitId,
        prescriptionType: data.prescriptionType ?? 'op',
        notes: data.notes,
        items: data.items.map((item) => ({
          drugName: item.drugName,
          dosage: item.dosage,
          frequency: item.frequency,
          duration: item.duration,
          // Backend enum accepts lowercase routes only ('oral', 'iv', ...);
          // UI option labels are capitalized ('Oral', 'IV'), so normalize here.
          route: (item.route ?? 'oral').toLowerCase(),
          instructions: item.instructions,
          quantity: item.quantity,
        })),
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.prescriptions.all });
    },
  });
}

// ============================================================
// Vitals Hooks
// ============================================================

export function usePatientVitals(patientId: string) {
  return useQuery({
    queryKey: doctorKeys.vitals.patient(patientId),
    queryFn: async () => {
      const response = await apiGet<Vital[]>(`/clinical/vitals/${patientId}`);
      return response.data;
    },
    enabled: !!patientId,
  });
}

// `useRecordVitals` was intentionally removed: vitals are nursing-owned and
// the backend rejects writes from the doctor role. Doctor pages should read
// vitals via `usePatientVitals` / `useLatestVitals` and surface them as
// read-only. If a doctor needs a reading captured they ask the assigned nurse.

// ============================================================
// Diagnosis Hooks
// ============================================================

export function usePatientDiagnoses(patientId: string) {
  return useQuery({
    queryKey: doctorKeys.diagnoses.patient(patientId),
    queryFn: async () => {
      const response = await apiGet<Diagnosis[]>(`/clinical/diagnoses/${patientId}`);
      return response.data;
    },
    enabled: !!patientId,
  });
}

export function useAddDiagnosis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      visitId: string;
      code?: string;
      description: string;
      type?: 'primary' | 'secondary' | 'differential';
      notes?: string;
    }) => {
      // Map frontend field names to backend field names
      const response = await apiPost<Diagnosis>('/clinical/diagnoses', {
        patientId: data.patientId,
        visitId: data.visitId,
        icdCode: data.code,
        diagnosisName: data.description,
        diagnosisType: data.type ?? 'primary',
        notes: data.notes,
      });
      return response.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.diagnoses.patient(variables.patientId) });
    },
  });
}

export function useUpdateDiagnosis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      id: string;
      patientId: string;
      code?: string;
      description?: string;
      type?: 'primary' | 'secondary' | 'differential';
      notes?: string;
    }) => {
      const response = await apiPut<Diagnosis>(`/clinical/diagnoses/${data.id}`, {
        icdCode: data.code,
        diagnosisName: data.description,
        diagnosisType: data.type,
        notes: data.notes,
      });
      return response.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.diagnoses.patient(variables.patientId) });
    },
  });
}

export function useDeleteDiagnosis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { id: string; patientId: string }) => {
      await apiDelete(`/clinical/diagnoses/${data.id}`);
      return data.id;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.diagnoses.patient(variables.patientId) });
    },
  });
}

// ============================================================
// Lab Order Hooks
// ============================================================

interface LabOrderParams {
  page?: number;
  limit?: number;
  doctorId?: string;
  patientId?: string;
  status?: string;
  search?: string;
}

export function useLabOrders(params?: LabOrderParams) {
  return useQuery({
    queryKey: doctorKeys.labOrders.list(params as Record<string, unknown>),
    queryFn: async () => {
      const response = await apiGet<LabOrder[]>('/lab/orders', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export function useCreateLabOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      visitId: string;
      items: { testId: string }[];
      urgency?: 'routine' | 'urgent' | 'stat';
      notes?: string;
      isThirdParty?: boolean;
      thirdPartyLabName?: string;
    }) => {
      const response = await apiPost<LabOrder>('/lab/orders', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.labOrders.all });
    },
  });
}

export function useCancelLabOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) => {
      const response = await apiPatch<LabOrder>(`/lab/orders/${id}/cancel`, { reason });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.labOrders.all });
    },
  });
}

export function useCancelImagingRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const response = await apiPatch<ImagingRequest>(`/imaging/requests/${id}/cancel`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.imagingRequests.all });
    },
  });
}

// ============================================================
// Patient Hooks
// ============================================================

export function usePatientSearch(query: string) {
  return useQuery({
    queryKey: doctorKeys.patients.search(query),
    queryFn: async () => {
      const response = await apiGet<Patient[]>('/patients/search', {
        params: { search: query, limit: 20 },
      });
      return response.data;
    },
    enabled: query.length >= 2,
  });
}

export function usePatientDetail(id: string) {
  return useQuery({
    queryKey: doctorKeys.patients.detail(id),
    queryFn: async () => {
      const response = await apiGet<Patient>(`/patients/${id}`);
      return response.data;
    },
    enabled: !!id,
  });
}

// ============================================================
// OT Request Hooks (Doctor-specific)
// ============================================================

export interface DoctorOTRequest {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  surgeryName: string;
  surgeryType?: string;
  speciality?: string;
  ot?: { id: string; name: string } | null;
  surgeonId?: string;
  surgeon?: {
    id: string;
    user?: { firstName: string; lastName: string };
  };
  anaesthetistId?: string;
  anaesthetist?: {
    id: string;
    user?: { firstName: string; lastName: string };
  };
  /** What the doctor asked for when raising the request. */
  preferredDate?: string | null;
  preferredTime?: string | null;
  scheduledDate?: string;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  status: string;
  priority?: string;
  estimatedDuration?: number;
  preOpDiagnosis?: string;
  notes?: string;
  billingAmount?: number;
  billingStatus?: string;
  cancellationReason?: string | null;
  // Reschedule ↔ doctor-confirmation loop. `awaiting_doctor` means the OT
  // admin booked a slot other than the requested one and this doctor has to
  // accept it, ask for another time, or cancel.
  scheduleState?: 'awaiting_doctor' | 'confirmed' | null;
  rescheduleReason?: string | null;
  rescheduledAt?: string | null;
  previousScheduledDate?: string | null;
  previousScheduledTime?: string | null;
  doctorResponse?: 'accepted' | 'rejected' | null;
  doctorResponseNote?: string | null;
  rescheduleCount?: number;
  /** The patient's latest signed decision; null when not taken yet. */
  consent?: import('@/hooks/use-ot-consent').OtConsentSummary | null;
  /** The latest anaesthesia check; null when none is submitted. */
  anaesthesia?: import('@/hooks/use-ot-anaesthesia').AnaesthesiaSummary | null;
  createdAt: string;
  updatedAt: string;
}

interface OTRequestParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  date?: string;
  surgeonId?: string;
  /** Restrict to the calling doctor's own requests (server-resolved profile). */
  mine?: boolean;
  scheduleState?: 'awaiting_doctor' | 'confirmed';
}

export function useDoctorOTRequests(params?: OTRequestParams) {
  return useQuery({
    queryKey: doctorKeys.otRequests.list(params as Record<string, unknown>),
    queryFn: async () => {
      const response = await apiGet<DoctorOTRequest[]>('/compliance/ot-requests', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export function useCreateOTRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      surgeryName: string;
      surgeryType?: string;
      speciality?: string;
      surgeonId?: string;
      anaesthetistId?: string;
      // A doctor states a *preference*; the OT admin owns the real schedule.
      // Sending scheduledDate here would self-approve the booking and skip the
      // OT desk entirely, which is why the doctor form only sends preferred*.
      preferredDate?: string;
      preferredTime?: string;
      scheduledDate?: string;
      scheduledStartTime?: string;
      scheduledEndTime?: string;
      estimatedDuration?: number;
      priority?: string;
      preOpDiagnosis?: string;
      notes?: string;
    }) => {
      const response = await apiPost<DoctorOTRequest>('/compliance/ot-requests', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.otRequests.all });
    },
  });
}

// ============================================================
// Doctor Profile Hook
// ============================================================

export function useDoctorProfile() {
  return useQuery({
    queryKey: doctorKeys.profile,
    queryFn: async () => {
      const response = await apiGet<DoctorProfile>('/auth/me/doctor-profile');
      return response.data;
    },
  });
}

// ============================================================
// MRD Hooks
// ============================================================

export interface MRDDocument {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName' | 'phone'>;
  requestedTo: string;
  requestedBy?: string;
  locationFrom?: string;
  wardRoom?: string;
  status: 'Initiated' | 'In Progress' | 'Completed' | 'Rejected';
  direction: 'inbound' | 'outbound';
  createdAt: string;
  updatedAt: string;
}

interface MRDParams {
  page?: number;
  limit?: number;
  direction?: string;
  search?: string;
  status?: string;
}

export function useMRDDocuments(params?: MRDParams) {
  return useQuery({
    queryKey: ['doctor', 'mrd', params],
    queryFn: async () => {
      try {
        const response = await apiGet<MRDDocument[]>('/mrd/documents', { params });
        return { data: response.data, meta: response.meta as PaginationMeta };
      } catch {
        // MRD endpoint may not be available yet, return empty
        return {
          data: [] as MRDDocument[],
          meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
        };
      }
    },
  });
}

export function useCreateMRDRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      locationFrom: string;
      wardRoom: string;
      doctorId?: string;
    }) => {
      const response = await apiPost<MRDDocument>('/mrd/documents', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor', 'mrd'] });
    },
  });
}

// ============================================================
// Formulary Search & Allergy Check Hooks
// ============================================================

export interface FormularyDrug {
  // `id` is the tenant formulary row id (usable as PrescriptionItem.drugId) for
  // source==='formulary'; it is null for platform-catalog matches the hospital
  // hasn't stocked yet (source==='master'), which carry `drugMasterId` instead.
  id: string | null;
  drugName: string;
  genericName?: string | null;
  dosageForm?: string | null;
  strength?: string | null;
  manufacturer?: string | null;
  price?: number | string | null;
  // 'formulary' = stocked medicine (has id) · 'inventory' = the hospital's own
  // non-medicine stock (consumable/surgical/equipment — id null, free-text line)
  // · 'master' = platform catalog drug not stocked yet (id null).
  source?: 'formulary' | 'master' | 'inventory';
  drugMasterId?: string;
  inventoryItemId?: string;
  // Inventory-item extras (source==='inventory').
  category?: string | null;
  unitOfMeasurement?: string | null;
  // Live available stock in this hospital's pharmacy (Σ active batch qty). 0 for
  // master-catalog drugs the hospital hasn't stocked yet.
  availableStock?: number;
}

export function useFormularySearch(search: string) {
  return useQuery({
    queryKey: doctorKeys.formulary.search(search),
    queryFn: async () => {
      const response = await apiGet<FormularyDrug[]>('/prescriptions/formulary-search', {
        params: { search },
      });
      return response.data;
    },
    enabled: search.length >= 2,
  });
}

export interface AllergyCheckResult {
  hasAllergy: boolean;
  matchedAllergies: Array<{
    id: string;
    allergen: string;
    reaction?: string;
    severity: string;
  }>;
  drug?: {
    drugName: string;
    genericName?: string;
    contraindications?: string;
  };
}

export function useAllergyCheck(patientId: string, drugName: string) {
  return useQuery({
    queryKey: ['doctor', 'allergy-check', patientId, drugName],
    queryFn: async () => {
      const response = await apiGet<AllergyCheckResult>('/prescriptions/allergy-check', {
        params: { patientId, drugName },
      });
      return response.data;
    },
    enabled: !!patientId && !!drugName && drugName.length >= 2,
  });
}

// ============================================================
// Prescription Detail Hook
// ============================================================

export function usePrescriptionDetail(id: string) {
  return useQuery({
    queryKey: doctorKeys.prescriptions.detail(id),
    queryFn: async () => {
      const response = await apiGet<Prescription>(`/prescriptions/${id}`);
      return response.data ? normalizeRxItems(response.data) : response.data;
    },
    enabled: !!id,
  });
}

export function useUpdatePrescription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; status?: string; notes?: string; followUpDate?: string | null; items?: unknown[] }) => {
      const response = await apiPut<Prescription>(`/prescriptions/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.prescriptions.all });
    },
  });
}

export function useUpdatePrescriptionItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      prescriptionId,
      itemId,
      ...data
    }: {
      prescriptionId: string;
      itemId: string;
      drugName?: string;
      dosage?: string;
      frequency?: string;
      duration?: string;
      route?: string;
      instructions?: string;
      quantity?: number;
      isPrn?: boolean;
    }) => {
      const response = await apiPut<PrescriptionItem>(
        `/prescriptions/${prescriptionId}/items/${itemId}`,
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.prescriptions.all });
    },
  });
}

export function useAddPrescriptionItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      prescriptionId,
      ...data
    }: {
      prescriptionId: string;
      drugId?: string;
      drugName: string;
      dosage: string;
      frequency: string;
      duration?: string;
      route?: string;
      instructions?: string;
      quantity?: number;
      isPrn?: boolean;
    }) => {
      const response = await apiPost<PrescriptionItem>(
        `/prescriptions/${prescriptionId}/items`,
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.prescriptions.all });
    },
  });
}

export function useRemovePrescriptionItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ prescriptionId, itemId }: { prescriptionId: string; itemId: string }) => {
      const response = await apiDelete<{ id: string; deleted: boolean }>(
        `/prescriptions/${prescriptionId}/items/${itemId}`,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.prescriptions.all });
    },
  });
}

export function useCancelPrescription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiPatch<Prescription>(`/prescriptions/${id}/cancel`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.prescriptions.all });
    },
  });
}

// ============================================================
// Imaging Request Hooks
// ============================================================

export interface ImagingRequest {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  visitId?: string;
  orderedBy?: string;
  orderedByUser?: { id: string; firstName: string; lastName: string };
  imagingType: string;
  bodyPart?: string;
  clinicalIndication?: string;
  urgency?: string;
  status: string;
  notes?: string;
  scheduledDate?: string;
  createdAt: string;
  updatedAt: string;
  completedExternallyAt?: string | null;
  externalReportUrl?: string | null;
  externalNotes?: string | null;
  // Radiology-signed report ("Imaging Report" link when present).
  //
  // Withheld until the radiology admin approves it: outside the department the
  // API returns null here and sets `awaitingApproval` instead, so a doctor
  // cannot open a study the radiologist is still working on. Same rule the lab
  // has applied to unpublished reports since the supervisor gate went in.
  imagingResult?: {
    id: string;
    status: string;
    pdfReportUrl?: string | null;
    signedAt?: string | null;
  } | null;
  /** True once the report is published and readable. */
  released?: boolean;
  /** A report exists but radiology has not signed it off yet. */
  awaitingApproval?: boolean;
}

interface ImagingRequestParams {
  page?: number;
  limit?: number;
  patientId?: string;
  status?: string;
  search?: string;
}

export function useImagingRequests(params?: ImagingRequestParams) {
  return useQuery({
    queryKey: doctorKeys.imagingRequests.list(params as Record<string, unknown>),
    queryFn: async () => {
      const response = await apiGet<ImagingRequest[]>('/imaging/requests', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export function useCreateImagingRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      visitId: string;
      imagingType: string;
      bodyPart?: string;
      clinicalIndication?: string;
      urgency?: string;
      notes?: string;
      /** Set when ordering a study picked from the imaging catalog (exact pricing). */
      serviceTariffId?: string;
    }) => {
      const response = await apiPost<ImagingRequest>('/imaging/requests', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.imagingRequests.all });
    },
  });
}

// ============================================================
// Discharge Summary Hooks
// ============================================================

export interface DischargeSummary {
  id: string;
  admissionId: string;
  visitId: string;
  patientId: string;
  doctorId: string;
  // Set on the publish response. Publishing is the CLINICAL sign-off only:
  // `dischargeReady` means the patient now sits on the Billing / Front Desk
  // clearance queue, still admitted and holding their bed, until the counter
  // settles the final bill. `discharged` only reports an already-closed
  // admission (e.g. a re-publish after the counter completed the discharge).
  discharged?: boolean;
  dischargeReady?: boolean;
  admissionDate?: string;
  dischargeDate?: string;
  chiefComplaint?: string;
  examination?: string;
  investigation?: string;
  impression?: string;
  diagnosesSummary?: string;
  proceduresSummary?: string;
  labResultsSummary?: string;
  vitalsSummary?: string;
  radiologySummary?: string;
  medicationReconciliation?: string;
  dischargeInstructions?: string;
  followUpDate?: string;
  /** "After 3 months" — an interval instead of a fixed calendar day. */
  followUpAfterValue?: number | null;
  followUpAfterUnit?: 'days' | 'weeks' | 'months' | null;
  followUpInstructions?: string;
  status: 'draft' | 'finalized' | 'published';
  signedBy?: string;
  signedAt?: string;
  eSignatureUrl?: string;
  pdfUrl?: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName' | 'phone' | 'gender' | 'dateOfBirth'>;
  doctor?: {
    id: string;
    user?: { firstName: string; lastName: string };
    specialization?: string;
    department?: { name: string };
  };
  admission?: {
    id: string;
    admissionDate: string;
    dischargeDate?: string;
    admissionReason?: string;
    ward?: { name: string };
    bed?: { bedNumber: string };
  };
  signer?: { id: string; firstName: string; lastName: string };
  createdAt: string;
  updatedAt: string;
}

export function useGenerateDischargeSummary(admissionId: string) {
  return useQuery({
    queryKey: doctorKeys.dischargeSummary.byAdmission(admissionId),
    queryFn: async () => {
      const response = await apiGet<DischargeSummary>('/mrd/discharge-summary/generate', {
        params: { admissionId },
      });
      return response.data;
    },
    enabled: !!admissionId,
  });
}

export function useDischargeSummaryDetail(id: string) {
  return useQuery({
    queryKey: doctorKeys.dischargeSummary.detail(id),
    queryFn: async () => {
      const response = await apiGet<DischargeSummary>(`/mrd/discharge-summary/${id}`);
      return response.data;
    },
    enabled: !!id,
  });
}

// ---- Fully-detailed discharge document (for the print / preview view) ----

export interface DischargeVitalRow {
  at: string | null;
  bp: string | null;
  pulse: number | null;
  temp: number | null;
  rr: number | null;
  spo2: number | null;
  weight: number | null;
  height: number | null;
  bmi: number | null;
  sugar: number | null;
}

export interface DischargeDocument {
  hospital: HospitalBranding;
  meta: { id: string; status: string; signedAt: string | null; signerName: string | null; attestation: string | null; generatedAt: string,signatureUrl:string };
  patient: { name: string; mrn: string | null; age: number | null; gender: string | null; dob: string | null; bloodGroup: string | null; phone: string | null; address: string | null; maritalStatus: string | null; nationality: string | null };
  emergencyContact: { name: string; relationship: string; phone: string } | null;
  admission: { admissionDate: string | null; dischargeDate: string | null; lengthOfStayDays: number | null; ward: string | null; bed: string | null; reason: string | null; chiefComplaint: string | null; attendingDoctor: string; specialization: string | null };
  allergies: Array<{ allergen: string; reaction: string | null }>;
  diagnoses: Array<{ name: string; type: string; icdCode: string | null }>;
  vitals: DischargeVitalRow[];
  procedures: Array<{ name: string; type: string | null; date: string | null; status: string; surgeon: string | null }>;
  imaging: Array<{ study: string; indication: string | null; impression: string | null; date: string | null }>;
  sections: {
    /** Free text on the header column, incl. "general" pins. */
    headerNotes: string | null;
    chiefComplaint: string | null;
    examination: string | null;
    investigation: string | null;
    diagnosesText: string | null;
    impression: string | null;
    hospitalCourse: string | null;
    keyLabs: string | null;
    labResults: string | null;
    radiologyText: string | null;
    medicationsText: string | null;
    dischargeInstructions: string | null;
    followUpDate: string | null;
    followUpInstructions: string | null;
  };
  medications: Array<{ drug: string; dosage: string; frequency: string; duration: string | null; route: string; instructions: string | null }>;
}

export function useDischargeDocument(id: string | null, enabled = true) {
  return useQuery({
    queryKey: ['doctor', 'discharge-summary', 'document', id],
    queryFn: async () => {
      const response = await apiGet<DischargeDocument>(`/mrd/discharge-summary/${id}/document`);
      return response.data;
    },
    enabled: !!id && enabled,
  });
}

export function useUpdateDischargeSummary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: {
      id: string;
      chiefComplaint?: string;
      examination?: string;
      investigation?: string;
      impression?: string;
      diagnosesSummary?: string;
      proceduresSummary?: string;
      labResultsSummary?: string;
      vitalsSummary?: string;
      radiologySummary?: string;
      medicationReconciliation?: string;
      dischargeInstructions?: string;
      followUpDate?: string;
      /** "After 3 months" — an interval instead of a fixed calendar day. */
      followUpAfterValue?: number | null;
      followUpAfterUnit?: 'days' | 'weeks' | 'months' | null;
      followUpInstructions?: string;
    }) => {
      const response = await apiPatch<DischargeSummary>(`/mrd/discharge-summary/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.dischargeSummary.all });
    },
  });
}

export function useSignDischargeSummary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: string | { id: string; signatureName?: string }) => {
      const id = typeof input === 'string' ? input : input.id;
      const signatureName = typeof input === 'string' ? undefined : input.signatureName;
      const response = await apiPost<DischargeSummary>(
        `/mrd/discharge-summary/${id}/sign`,
        signatureName ? { signatureName } : undefined,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.dischargeSummary.all });
    },
  });
}

export function usePublishDischargeSummary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiPost<DischargeSummary>(`/mrd/discharge-summary/${id}/publish`);
      return response.data;
    },
    onSuccess: () => {
      // Publishing puts the patient on the counter's discharge-clearance queue
      // (it no longer discharges them). Refresh the admission lists and the
      // IP billing worklist, which is where the "Ready for discharge" flag and
      // the Clear & Discharge action live.
      queryClient.invalidateQueries({ queryKey: doctorKeys.dischargeSummary.all });
      queryClient.invalidateQueries({ queryKey: doctorKeys.admissions.all });
      queryClient.invalidateQueries({ queryKey: ['hospital', 'admissions'] });
      queryClient.invalidateQueries({ queryKey: ['hospital', 'ip-bills'] });
      queryClient.invalidateQueries({ queryKey: ['discharge-summary', 'by-admission'] });
    },
  });
}

// ============================================================
// Patient Transfer Hooks (doctor-to-doctor)
// ============================================================

export interface PatientTransfer {
  id: string;
  patientId: string;
  visitId: string;
  transferType: 'doctor_to_doctor' | 'ward_to_ward' | 'bed_to_bed';
  fromDoctorId?: string;
  toDoctorId?: string;
  reason?: string;
  status: 'requested' | 'approved' | 'completed' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export function useCreateDoctorTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      visitId: string;
      fromDoctorId: string;
      toDoctorId: string;
      reason?: string;
    }) => {
      const response = await apiPost<PatientTransfer>('/clinical/transfers', {
        patientId: data.patientId,
        visitId: data.visitId,
        transferType: 'doctor_to_doctor',
        fromDoctorId: data.fromDoctorId,
        toDoctorId: data.toDoctorId,
        reason: data.reason,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor', 'transfers'] });
    },
  });
}

// ============================================================
// Clinical OT Request Hooks (new endpoints)
// ============================================================

export interface ClinicalOTRequest {
  id: string;
  patientId: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  visitId: string;
  doctorId: string;
  doctor?: { id: string; user?: { firstName: string; lastName: string } };
  procedureName: string;
  procedureDetails?: string;
  urgency: 'elective' | 'urgent' | 'emergency';
  preferredDate?: string;
  preferredTime?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  durationMinutes?: number;
  requiredEquipment?: string[];
  status: string;
  createdAt: string;
  updatedAt: string;
}

export function useClinicalOTRequests(params?: { page?: number; limit?: number; status?: string; doctorId?: string }) {
  return useQuery({
    queryKey: ['doctor', 'clinical-ot-requests', params],
    queryFn: async () => {
      // The OT module, the doctor's OT list and OT-kit issue all read from
      // /compliance/ot-requests. Requests raised from the consultation dialog
      // used to go to /clinical/ot-requests, a parallel path nothing reads —
      // which is why an OT request never showed up anywhere.
      const response = await apiGet<ClinicalOTRequest[]>('/compliance/ot-requests', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export function useCreateClinicalOTRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      visitId?: string;
      doctorId: string;
      procedureName: string;
      procedureDetails?: string;
      urgency?: string;
      preferredDate?: string;
      preferredTime?: string;
      durationMinutes?: number;
      requiredEquipment?: string[];
    }) => {
      const response = await apiPost<ClinicalOTRequest>('/compliance/ot-requests', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor', 'clinical-ot-requests'] });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'ot-requests'] });
      queryClient.invalidateQueries({ queryKey: ['ot'] });
    },
  });
}

// ============================================================
// Admission Request Hooks (doctor → front desk OP→IP handoff)
// ============================================================

export interface AdmissionRequest {
  id: string;
  patientId: string;
  patient?: { id: string; mrn?: string; firstName: string; lastName: string; phone?: string };
  doctorId: string;
  doctor?: { id: string; user?: { firstName: string; lastName: string } };
  visitId?: string | null;
  visit?: { id: string; visitType: string; visitDate: string } | null;
  reason: string;
  provisionalDiagnosis?: string | null;
  urgency: 'routine' | 'urgent' | 'emergency';
  preferredWardType?: string | null;
  expectedAdmissionDate?: string | null;
  notes?: string | null;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  reservationId?: string | null;
  admissionId?: string | null;
  rejectionReason?: string | null;
  requestedBy?: { id: string; firstName: string; lastName?: string } | null;
  processedBy?: { id: string; firstName: string; lastName?: string } | null;
  processedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export function useCreateAdmissionRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      patientId: string;
      visitId?: string;
      doctorId: string;
      reason: string;
      provisionalDiagnosis?: string;
      urgency?: 'routine' | 'urgent' | 'emergency';
      preferredWardType?: string;
      expectedAdmissionDate?: string;
      notes?: string;
    }) => {
      const response = await apiPost<AdmissionRequest>('/clinical/admission-requests', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admission-requests'] });
    },
  });
}

export function useAdmissionRequests(params: {
  status?: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  urgency?: 'routine' | 'urgent' | 'emergency';
  search?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ['admission-requests', params],
    queryFn: async () => {
      const response = await apiGet<AdmissionRequest[]>('/clinical/admission-requests', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export function useAcceptAdmissionRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        createReservation?: boolean;
        directAdmit?: boolean;
        wardId?: string;
        bedId?: string;
        reservedDate?: string;
        expectedAdmission?: string;
        admissionDate?: string;
        expectedDischargeDate?: string;
        admissionReason?: string;
        depositAmount?: number;
        advanceAmount?: number;
        notes?: string;
      };
    }) => {
      const response = await apiPost<AdmissionRequest>(
        `/clinical/admission-requests/${id}/accept`,
        payload,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admission-requests'] });
      queryClient.invalidateQueries({ queryKey: ['hospital', 'reservations'] });
      queryClient.invalidateQueries({ queryKey: ['hospital', 'admissions'] });
      queryClient.invalidateQueries({ queryKey: ['hospital', 'occupancy'] });
      queryClient.invalidateQueries({ queryKey: ['infrastructure', 'beds'] });
    },
  });
}

export function useAdmitReservation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        bedId?: string;
        admissionDate?: string;
        expectedDischargeDate?: string;
        admissionReason?: string;
        depositAmount?: number;
      };
    }) => {
      const response = await apiPost<{ id: string }>(
        `/clinical/reservations/${id}/admit`,
        payload,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hospital', 'reservations'] });
      queryClient.invalidateQueries({ queryKey: ['hospital', 'admissions'] });
      queryClient.invalidateQueries({ queryKey: ['hospital', 'occupancy'] });
      queryClient.invalidateQueries({ queryKey: ['infrastructure', 'beds'] });
      queryClient.invalidateQueries({ queryKey: ['admission-requests'] });
    },
  });
}

export function useRejectAdmissionRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, rejectionReason }: { id: string; rejectionReason: string }) => {
      const response = await apiPost<AdmissionRequest>(
        `/clinical/admission-requests/${id}/reject`,
        { rejectionReason },
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admission-requests'] });
    },
  });
}

export function useCancelAdmissionRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiPost<AdmissionRequest>(
        `/clinical/admission-requests/${id}/cancel`,
        {},
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admission-requests'] });
    },
  });
}

// ============================================================
// Ticket Hooks
// ============================================================

export interface Ticket {
  id: string;
  ticketNumber: string;
  raisedBy: string;
  raiser?: { id: string; firstName: string; lastName: string };
  assignedTo?: string;
  assignee?: { id: string; firstName: string; lastName: string };
  ticketType: string;
  subject: string;
  description?: string;
  priority: string;
  status: string;
  patientId?: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  departmentId?: string;
  department?: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

export function useTickets(params?: { page?: number; limit?: number; status?: string; ticketType?: string }) {
  return useQuery({
    queryKey: doctorKeys.tickets.list(params as Record<string, unknown>),
    queryFn: async () => {
      const response = await apiGet<Ticket[]>('/communication/tickets', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export function useCreateTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      ticketType: string;
      subject: string;
      description?: string;
      priority?: string;
      patientId?: string;
      departmentId?: string;
      assignedTo?: string;
    }) => {
      const response = await apiPost<Ticket>('/communication/tickets', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: doctorKeys.tickets.all });
    },
  });
}

// ============================================================
// Unlocked Progress Notes
// ============================================================

export interface UnlockedProgressNote {
  id: string;
  visitId: string;
  patientId: string;
  doctorId: string;
  noteType?: string | null;
  content?: string | null;
  status: string;
  unlockedUntil: string;
  updatedAt: string;
  createdAt: string;
  patient?: Pick<Patient, 'id' | 'mrn' | 'firstName' | 'lastName'>;
  doctor?: { id: string; user?: { firstName: string; lastName: string } };
  visit?: { id: string; visitType: string; visitDate: string };
}

export function useUnlockedProgressNotes(mine: boolean = true) {
  return useQuery({
    queryKey: ['doctor', 'progress-notes', 'unlocked', { mine }],
    queryFn: async () => {
      const response = await apiGet<UnlockedProgressNote[]>('/progress-notes/unlocked', {
        params: { mine: mine ? 'true' : undefined },
      });
      return response.data ?? [];
    },
    refetchOnWindowFocus: true,
  });
}

export function useUnlockProgressNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, hours }: { id: string; hours?: number }) => {
      const response = await apiPost<{ note: UnlockedProgressNote; unlockedUntil: string }>(
        `/progress-notes/${id}/unlock`,
        hours ? { hours } : undefined,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor', 'progress-notes'] });
    },
  });
}

export function useRelockProgressNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiPost(`/progress-notes/${id}/relock`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor', 'progress-notes'] });
    },
  });
}

// ============================================================
// Inbound Doctor Requests (assigned tickets + inbound transfers)
// ============================================================

export function useInboundTransfers(toDoctorId?: string, status: string = 'requested') {
  return useQuery({
    queryKey: ['doctor', 'transfers', 'inbound', { toDoctorId, status }],
    queryFn: async () => {
      const response = await apiGet<PatientTransfer[]>('/clinical/transfers', {
        params: {
          toDoctorId,
          status,
          transferType: 'doctor_to_doctor',
          limit: 50,
        },
      });
      return { data: response.data ?? [], meta: response.meta as PaginationMeta };
    },
    enabled: !!toDoctorId,
  });
}

export function useApproveTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, notes }: { id: string; status: 'approved' | 'rejected'; notes?: string }) => {
      const response = await apiPatch<PatientTransfer>(`/clinical/transfers/${id}/approve`, {
        status,
        notes,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor', 'transfers'] });
    },
  });
}

export function useAssignedTickets(assignedTo?: string, status?: string) {
  return useQuery({
    queryKey: ['doctor', 'tickets', 'assigned', { assignedTo, status }],
    queryFn: async () => {
      const response = await apiGet<Ticket[]>('/communication/tickets', {
        params: { assignedTo, status, limit: 50 },
      });
      return { data: response.data ?? [], meta: response.meta as PaginationMeta };
    },
    enabled: !!assignedTo,
  });
}
