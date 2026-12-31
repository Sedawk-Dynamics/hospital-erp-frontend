'use client';

import { useBookingChargePreview } from '@/hooks/use-follow-up-rules';
import {
  consultationFeeText, followUpNote, isWaivedFollowUp, ruleHint, rupees, WAIVED_LABEL,
} from '@/lib/follow-up-fee';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod/v4';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { toInputDateStr, formatDate, getCurrentISTTime, getCurrentISTDate, isFutureDate, formatAge } from '@/lib/date-utils';
import {
  UserPlus, Search, Loader2, UserRound, Clock,
  CreditCard, Banknote, Smartphone, Building2,
  ChevronLeft, CheckCircle2, ArrowRight, Download,
  CalendarCheck, AlertTriangle,
} from 'lucide-react';
import {
  ID_PROOF_TYPES, ID_PROOF_VALUES, abhaProblem, formatAbhaInput, idNumberProblem, idProofLabel,
  type IdProofType,
} from '@/lib/identity-documents';
import { useInsurers } from '@/hooks/use-insurance';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { PanelShell, PanelShellContent, type PanelPresentation } from '@/components/shared/panel-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import {
  usePatientSearch,
  useDoctorsList,
  useAvailableSlots,
} from '@/hooks/use-hospital';
import { withPastFlag } from '@/lib/slots';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { apiPost, apiPatch, apiGet } from '@/lib/api';
import { checkInAppointment } from '@/hooks/use-front-desk';
import { useAuthStore } from '@/stores/auth-store';
import type { Patient, Appointment, DoctorProfile } from '@/types';
import { EmergencyIntakeDialog, type EmergencyIntakeDetails } from './emergency-intake-dialog';
import { CreateAbhaDialog } from './abha/create-abha-dialog';
import type { AbdmM1Response } from '@/hooks/use-abdm';
import { VerifyAbhaDialog } from './abha/verify-abha-dialog';

// ============================================================
// Schemas
// ============================================================

const patientSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().min(1, 'Last name is required').max(100),
  gender: z.enum(['male', 'female', 'other'], { error: 'Gender is required' }),
  // Gap 329: no future DOB (today is fine — a newborn).
  dateOfBirth: z.string().optional().refine((v) => !v || !isFutureDate(v), 'Date of birth cannot be in the future'),
  phone: z
    .string()
    .min(1, 'Phone number is required')
    .regex(/^[+]?[\d\s()-]{7,15}$/, 'Invalid phone number'),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zipCode: z.string().optional(),
  // ABHA data-sharing consent (ABDM), optional and separate from the treatment consent.
  consentDataSharing: z.boolean().optional(),
  relationship: z
    .enum(['self', 'spouse', 'child', 'parent', 'sibling', 'guardian', 'other'])
    .optional(),
  // Item 025: identity, consent and insurance, captured with the registration.
  idProofType: z.enum(ID_PROOF_VALUES).optional(),
  nationalId: z.string().optional(),
  abhaNumber: z.string().optional(),
  abhaAddress: z.string().optional(),
  consentGiven: z.boolean(),
  consentBy: z.enum(['patient', 'guardian']),
  guardianName: z.string().optional(),
  hasInsurance: z.boolean(),
  insurerId: z.string().optional(),
  policyNumber: z.string().optional(),
  policyValidFrom: z.string().optional(),
  policyValidTo: z.string().optional(),
}).superRefine((d, ctx) => {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  // Same number rules as the API (lib/identity-documents mirrors them).
  if (d.idProofType) {
    const problem = idNumberProblem(d.idProofType, d.nationalId ?? '');
    if (problem) issue('nationalId', problem);
  } else if (d.nationalId?.trim()) {
    issue('idProofType', 'Choose the type of ID');
  }
  if (d.abhaNumber?.trim()) {
    const problem = abhaProblem(d.abhaNumber);
    if (problem) issue('abhaNumber', problem);
  }
  if (!d.consentGiven) issue('consentGiven', 'The patient, or their guardian, has to agree before they are registered');
  if (d.consentBy === 'guardian' && !d.guardianName?.trim()) issue('guardianName', "Enter the guardian's name");
  if (d.hasInsurance) {
    if (!d.insurerId) issue('insurerId', 'Choose the insurance company');
    if (!d.policyNumber?.trim()) issue('policyNumber', 'Enter the policy number');
    if (!d.policyValidFrom) issue('policyValidFrom', 'Enter the date the policy starts');
    if (!d.policyValidTo) issue('policyValidTo', 'Enter the date the policy ends');
    else if (d.policyValidFrom && d.policyValidTo < d.policyValidFrom) {
      issue('policyValidTo', 'The end date must be on or after the start date');
    }
  }
});

type PatientFormData = z.infer<typeof patientSchema>;

/** Where the API names a field, which form field shows the message. */
const SERVER_FIELD: Record<string, keyof PatientFormData> = {
  firstName: 'firstName',
  lastName: 'lastName',
  phone: 'phone',
  email: 'email',
  dateOfBirth: 'dateOfBirth',
  idProofType: 'idProofType',
  nationalId: 'nationalId',
  abhaNumber: 'abhaNumber',
  'consent.guardianName': 'guardianName',
  'insurance.insurerId': 'insurerId',
  'insurance.tpaId': 'insurerId',
  'insurance.policyNumber': 'policyNumber',
  'insurance.validFrom': 'policyValidFrom',
  'insurance.validTo': 'policyValidTo',
};

const RELATIONSHIPS = [
  { value: 'self', label: 'Self (Account Holder)' },
  { value: 'spouse', label: 'Spouse' },
  { value: 'child', label: 'Child' },
  { value: 'parent', label: 'Parent' },
  { value: 'sibling', label: 'Sibling' },
  { value: 'guardian', label: 'Guardian / Ward' },
  { value: 'other', label: 'Other' },
] as const;

type AccountHolder = {
  id: string;
  firstName: string;
  lastName?: string | null;
  email: string;
  phone?: string | null;
  tenantId: string;
  tenant?: { id: string; name: string; slug: string } | null;
  _count?: { patients: number };
  // Patient profiles under this account (across hospitals); used to tell whether
  // the account already has a patient registered in the CURRENT hospital.
  patients?: {
    id: string;
    tenantId: string;
    mrn?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
    addressLine1?: string | null;
    addressLine2?: string | null;
  }[];
};

type ExistingProfile = {
  id: string;
  mrn: string;
  firstName: string;
  lastName?: string | null;
  phone?: string | null;
  gender?: string | null;
  relationship?: string | null;
  isSelf?: boolean;
  tenant?: { id: string; name: string } | null;
};

const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
] as const;

// Values must match the backend PaymentMethod enum exactly — the old list used
// 'card' / 'bank_transfer' / 'insurance', which no validator accepted.
const PAYMENT_MODES = [
  { value: 'cash', label: 'Cash', icon: Banknote, color: 'text-green-600 bg-green-100 dark:bg-green-900/30' },
  { value: 'upi', label: 'UPI', icon: Smartphone, color: 'text-purple-600 bg-purple-100 dark:bg-purple-900/30' },
  { value: 'credit_card', label: 'Credit Card', icon: CreditCard, color: 'text-blue-600 bg-blue-100 dark:bg-blue-900/30' },
  { value: 'debit_card', label: 'Debit Card', icon: CreditCard, color: 'text-sky-600 bg-sky-100 dark:bg-sky-900/30' },
  { value: 'net_banking', label: 'Net Banking', icon: Building2, color: 'text-indigo-600 bg-indigo-100 dark:bg-indigo-900/30' },
  { value: 'other', label: 'Other', icon: CheckCircle2, color: 'text-teal-600 bg-teal-100 dark:bg-teal-900/30' },
] as const;

/** Non-cash takings should carry a txn/reference so the day-end sheet reconciles. */
const NEEDS_REFERENCE = new Set(['upi', 'credit_card', 'debit_card', 'net_banking']);

/** Shape returned by POST /appointments/:id/frontdesk-checkout */
interface FrontdeskCheckoutResult {
  billId: string;
  billNumber: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: string;
  paymentId: string | null;
  receiptNumber: string | null;
  isFreeFollowUp?: boolean;
  feeLabel?: string | null;
}

const QUICK_DATES = [
  { label: 'Today', getValue: () => toInputDateStr() },
  { label: 'Tomorrow', getValue: () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toInputDateStr(d);
  }},
  { label: 'Day After', getValue: () => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return toInputDateStr(d);
  }},
];

// ============================================================
// Props
// ============================================================

/** The record a duplicate-registration conflict matched, as the API returns it. */
interface DuplicateMatch {
  id: string;
  mrn: string;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  phone: string | null;
  /**
   * What matched: the same name and date of birth, an ABHA number, an ID
   * proof, or (gap 031) a name spelt another way with the same date of birth.
   */
  matchedOn: 'name_dob' | 'abha' | 'id_proof' | 'similar_name' | 'phone';
  /**
   * Two people can share a name and a birthday; they cannot share an ABHA or
   * Aadhaar number. When false the only ways on are "use this patient" or
   * correcting the number.
   */
  canRegisterAnyway: boolean;
}

const DUPLICATE_REASON: Record<DuplicateMatch['matchedOn'], string> = {
  name_dob:
    'Someone with the same name and date of birth is already registered at this hospital. Registering again would give one person a second file.',
  abha: 'This ABHA number is already on this patient’s file at this hospital. If it was typed wrong, go back and correct it.',
  id_proof: 'This ID number is already on this patient’s file at this hospital. If it was typed wrong, go back and correct it.',
  similar_name:
    'A patient with a similar name and the same date of birth is already registered here. If it is the same person, use their record; registering again would give them a second file.',
  phone:
    'This phone number is already on a patient’s file at this hospital. If it is the same person, use their record. If it is a family member, add them to that account instead.',
};

interface FrontDeskRegisterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  /** Pre-select patient mode: 'new' for registration, 'existing' for walk-in search */
  initialMode?: 'new' | 'existing';
  /**
   * After a new patient is registered, offer to book their OP visit (doctor,
   * token, fee) on the same screen. Off where the next step is something else —
   * the in-patient list goes on to admit them instead.
   */
  offerBookingAfterRegister?: boolean;
  /**
   * Open on the booking step for this patient — the front desk workspace has
   * already found them, so the desk is not asked to search again.
   */
  initialPatient?: Patient | null;
  /** 'sheet' opens from the right, keeping the workspace's patient header in view. */
  presentation?: PanelPresentation;
  /** A new (or temporary) patient is on file. */
  onRegistered?: (patient: Patient) => void;
  /** A visit was booked for this patient. */
  onBooked?: (patient: Patient) => void;
}

// ============================================================
// Component
// ============================================================

export function FrontDeskRegisterDialog({
  open,
  onOpenChange,
  onSuccess,
  initialMode = 'new',
  offerBookingAfterRegister = true,
  initialPatient = null,
  presentation = 'dialog',
  onRegistered,
  onBooked,
}: FrontDeskRegisterDialogProps) {
  const queryClient = useQueryClient();

  // Steps: 0 = Patient, 1 = Appointment, 2 = Payment
  const [step, setStep] = useState(0);

  // Patient state
  const [mode, setMode] = useState<'new' | 'existing'>(initialMode);
  const [patientQuery, setPatientQuery] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [showPatientDropdown, setShowPatientDropdown] = useState(false);
  const [isTemporary, setIsTemporary] = useState(false);
  // ABHA lookup (UI only for now) — number the desk types to verify an
  // existing ABHA before registering. Wiring comes in a later step.
  const [abhaLookup, setAbhaLookup] = useState('');
  // Which content step 0 shows: the register form, or the create-ABHA flow.
  const [view, setView] = useState<'register' | 'create-abha' | 'select-abha' | 'verify-abha'>('register');
  // When the ABHA consent was given in the link flow, persisted at register.
  const [abhaConsentAt, setAbhaConsentAt] = useState<string | null>(null);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [emergencyDetails, setEmergencyDetails] = useState<EmergencyIntakeDetails | null>(null);
  const [matchedUser, setMatchedUser] = useState<AccountHolder | null>(null);
  const [phoneLookupLoading, setPhoneLookupLoading] = useState(false);
  const [existingProfiles, setExistingProfiles] = useState<ExistingProfile[]>([]);

  // Current hospital. An account can exist (and be registered at other hospitals)
  // without having a patient profile here — that's the "exists, not registered
  // here" case the register flow handles specially.
  const currentTenantId = useAuthStore((s) => s.user?.tenantId);
  const registeredHere = !!matchedUser?.patients?.some((p) => p.tenantId === currentTenantId);
  const [profilesLoading, setProfilesLoading] = useState(false);

  // Appointment state
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(toInputDateStr());
  const [selectedSlot, setSelectedSlot] = useState<{ start: string; end: string } | null>(null);
  const [appointmentType, setAppointmentType] = useState<'consultation' | 'follow_up' | 'procedure'>('consultation');
  const [reason, setReason] = useState('');

  // Payment state
  const [paymentMode, setPaymentMode] = useState('cash');
  // Whether the counter takes the money now, or raises the bill to be settled
  // later (the row then stays in the queue's "Collect Payment" state).
  const [collectNow, setCollectNow] = useState(true);
  const [paymentReference, setPaymentReference] = useState('');

  // Submission
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Registration matched somebody already on file. Rather than handing the desk
  // an MRN inside a toast and leaving them to go and search for it, the matched
  // record is shown and they choose: use that patient, or register a second
  // person who genuinely does share a name and date of birth.
  const [duplicate, setDuplicate] = useState<DuplicateMatch | null>(null);
  // #025: the number already belongs to patients here. The desk must either open
  // one of them or say, in so many words, that this is a different person.
  const [confirmCreateNew, setConfirmCreateNew] = useState(false);
  // A refusal the desk can read on the form itself, not only in a passing toast.
  const [formError, setFormError] = useState<string | null>(null);
  // Read synchronously on retry, so "Register anyway" does not depend on a
  // state update having landed first.
  const allowDuplicateRef = useRef(false);
  // Re-runs whichever submit raised the conflict — registering on its own and
  // registering as part of a booking are different calls.
  const retryRef = useRef<(() => void) | null>(null);

  /** Shows the match and returns true; false if this was an ordinary error. */
  const captureDuplicate = (err: any, retry: () => void): boolean => {
    const body = err?.response?.data;
    const match = body?.code === 'DUPLICATE_PATIENT' ? body?.details?.patient : null;
    if (!match?.id) return false;
    retryRef.current = retry;
    setDuplicate({
      ...match,
      matchedOn: body.details.matchedOn ?? 'name_dob',
      canRegisterAnyway: body.details.canRegisterAnyway ?? true,
    } as DuplicateMatch);
    return true;
  };

  // A new patient was just registered: offer the visit (doctor, token, fee)
  // on the same screen instead of closing and making the desk search for them.
  const [registered, setRegistered] = useState<Patient | null>(null);

  const bookForRegistered = () => {
    if (!registered) return;
    setSelectedPatient(registered);
    setPatientQuery(`${[registered.firstName, registered.lastName].filter(Boolean).join(' ')} (${registered.mrn})`);
    setMode('existing');
    setRegistered(null);
    setStep(1);
  };

  /** Carry on with the record that already exists. */
  const useExistingPatient = () => {
    if (!duplicate) return;
    setSelectedPatient({
      id: duplicate.id,
      mrn: duplicate.mrn,
      firstName: duplicate.firstName ?? '',
      lastName: duplicate.lastName ?? '',
      phone: duplicate.phone ?? '',
      gender: duplicate.gender ?? '',
      dateOfBirth: duplicate.dateOfBirth ?? '',
    } as unknown as Patient);
    // The booking flow reads selectedPatient before it creates anything, so the
    // next submit books for this person instead of registering another.
    setMode('existing');
    setDuplicate(null);
    toast.success(`Using ${[duplicate.firstName, duplicate.lastName].filter(Boolean).join(' ')} (${duplicate.mrn})`);
  };

  /** #025: the number matched patients already here — carry on with one of them. */
  const openExistingProfile = (p: ExistingProfile) => {
    setSelectedPatient({
      id: p.id,
      mrn: p.mrn,
      firstName: p.firstName ?? '',
      lastName: p.lastName ?? '',
      phone: p.phone ?? phoneValue,
      gender: p.gender ?? '',
    } as unknown as Patient);
    setPatientQuery(`${[p.firstName, p.lastName].filter(Boolean).join(' ')} (${p.mrn})`);
    setMode('existing');
    setFormError(null);
    toast.success(`Using ${[p.firstName, p.lastName].filter(Boolean).join(' ')} (${p.mrn})`);
  };

  /** Two people really do share a name and a date of birth. */
  const registerAnyway = () => {
    allowDuplicateRef.current = true;
    setDuplicate(null);
    retryRef.current?.();
  };

  // Queries
  const { data: patients, isLoading: patientsLoading } = usePatientSearch(patientQuery);
  const { data: doctorsRaw, isLoading: doctorsLoading } = useDoctorsList();
  const { data: slotsData, isLoading: slotsLoading } = useAvailableSlots(selectedDoctorId, appointmentDate);

  const doctors = useMemo(
    () =>
      (doctorsRaw || []).map((d: DoctorProfile) => ({
        id: d.id || d.userId,
        name: `Dr. ${d.user?.firstName || ''} ${d.user?.lastName || ''}`.trim(),
        specialization: d.specialization,
        consultationFee: d.consultationFee,
        department: d.department?.name,
      })),
    [doctorsRaw]
  );

  // Show all slots but mark past/booked status
  const slots = withPastFlag(slotsData?.slots ?? [], appointmentDate, getCurrentISTDate(), getCurrentISTTime());
  const selectedDoctor = doctors.find((d) => d.id === selectedDoctorId);

  // Patient form
  const {
    register,
    handleSubmit: handlePatientSubmit,
    setValue: setPatientValue,
    setError: setPatientError,
    watch: watchPatient,
    reset: resetPatientForm,
    formState: { errors: patientErrors },
  } = useForm<PatientFormData>({
    resolver: zodResolver(patientSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      gender: 'male',
      dateOfBirth: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      state: '',
      zipCode: '',
      relationship: 'self',
      idProofType: undefined,
      nationalId: '',
      abhaNumber: '',
      abhaAddress: '',
      consentGiven: false,
      consentBy: 'patient',
      guardianName: '',
      hasInsurance: false,
      insurerId: '',
      policyNumber: '',
      policyValidFrom: '',
      policyValidTo: '',
    },
  });

  const genderValue = watchPatient('gender');
  const phoneValue = watchPatient('phone') ?? '';
  const relationshipValue = watchPatient('relationship');
  const idProofType = watchPatient('idProofType');
  const abhaValue = watchPatient('abhaNumber') ?? '';
  const abhaAddress = watchPatient('abhaAddress') ?? '';
  const consentBy = watchPatient('consentBy');
  const hasInsurance = watchPatient('hasInsurance');
  const insurerId = watchPatient('insurerId') ?? '';

  // Only fetched once the desk says the patient is insured.
  const { data: insurersPage, isLoading: insurersLoading } = useInsurers(
    { isActive: true, limit: 500 },
    { enabled: open && hasInsurance },
  );
  const insurers = insurersPage?.data ?? [];

  /**
   * Put an API refusal next to the field it is about. Returns true when at
   * least one message found its field, so the caller can keep the toast short.
   */
  const showServerFieldErrors = (err: unknown): boolean => {
    const body = (err as {
      response?: {
        data?: {
          message?: string;
          errors?: { field?: string; message?: string }[];
          details?: { field?: string };
        };
      };
    })?.response?.data;
    const named: { field: string; message: string }[] = [
      ...(body?.errors ?? []).map((e) => ({
        field: (e.field ?? '').replace(/^body\./, ''),
        message: e.message ?? '',
      })),
      ...(body?.details?.field ? [{ field: body.details.field, message: body.message ?? '' }] : []),
    ];
    let placed = false;
    for (const { field, message } of named) {
      const target = SERVER_FIELD[field];
      if (target && message) {
        setPatientError(target, { type: 'server', message });
        placed = true;
      }
    }
    return placed;
  };

  // Reset everything on close
  useEffect(() => {
    if (!open) {
      setStep(0);
      setMode(initialMode);
      setDuplicate(null);
      setRegistered(null);
      allowDuplicateRef.current = false;
      retryRef.current = null;
      setPatientQuery('');
      setSelectedPatient(null);
      setShowPatientDropdown(false);
      setSelectedDoctorId('');
      setAppointmentDate(toInputDateStr());
      setSelectedSlot(null);
      setAppointmentType('consultation');
      setReason('');
      setPaymentMode('cash');
      setCollectNow(true);
      setPaymentReference('');
      setIsSubmitting(false);
      setIsTemporary(false);
      setEmergencyOpen(false);
      setEmergencyDetails(null);
      setMatchedUser(null);
      setPhoneLookupLoading(false);
      setExistingProfiles([]);
      resetPatientForm();
    }
  }, [open, resetPatientForm, initialMode]);

  // Opened for a patient the desk has already found: straight to the doctor.
  // Keyed on the id, so a refetch of the same patient does not reset the step.
  useEffect(() => {
    if (!open || !initialPatient) return;
    setSelectedPatient(initialPatient);
    setPatientQuery(
      `${[initialPatient.firstName, initialPatient.lastName].filter(Boolean).join(' ')}${initialPatient.mrn ? ` (${initialPatient.mrn})` : ''}`,
    );
    setMode('existing');
    setStep(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPatient?.id]);

  const handleClick=()=>{
    if (!registeredHere) {
      setPatientValue('relationship', 'self');
      setPatientValue('firstName', matchedUser?.firstName ?? '');
      if (matchedUser?.lastName) setPatientValue('lastName', matchedUser?.lastName);
      const profile = matchedUser?.patients?.[0];
      if (profile) {
        if (profile.dateOfBirth) setPatientValue('dateOfBirth', profile.dateOfBirth.slice(0, 10));
        if (profile.gender) setPatientValue('gender', profile.gender as 'male' | 'female' | 'other');
        const addr = [profile.addressLine1, profile.addressLine2].filter(Boolean).join(', ');
        if (addr) setPatientValue('address', addr);
      }
    } else if (!watchPatient('relationship') || watchPatient('relationship') === 'self') {
      setPatientValue('relationship', 'child');
    }
  }

  useEffect(() => {
    if (mode !== 'new') {
      setMatchedUser(null);
      return;
    }
    const normalized = phoneValue.replace(/[\s()\-.]/g, '').trim();
    const digits = normalized.replace(/\D/g, '');
    if (digits.length < 7) {
      setMatchedUser(null);
      setPhoneLookupLoading(false);
      // Phone fully cleared → wipe the form (including any details fetched from a
      // matched account) so the next entry starts clean.
      if (normalized === '') resetPatientForm();
      return;
    }
    let cancelled = false;
    setPhoneLookupLoading(true);
    const timer = setTimeout(async () => {
      try {
        const resp = await apiGet<AccountHolder[]>('/users/by-contact', {
          params: { phone: normalized },
        });
        if (!cancelled) setMatchedUser(resp.data?.[0] ?? null);
      } catch {
        if (!cancelled) setMatchedUser(null);
      } finally {
        if (!cancelled) setPhoneLookupLoading(false);
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phoneValue, mode, resetPatientForm]);


  useEffect(() => {
    if (!matchedUser) {
      setExistingProfiles([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setProfilesLoading(true);
      try {
        const resp = await apiGet<ExistingProfile[]>(`/patients/by-user/${matchedUser.id}`);
        if (!cancelled) setExistingProfiles(resp.data ?? []);
      } catch {
        if (!cancelled) setExistingProfiles([]);
      } finally {
        if (!cancelled) setProfilesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [matchedUser, registeredHere]);

  // Someone under this account is already registered here as the holder.
  const selfTaken = existingProfiles.some((p) => p.isSelf || (p.relationship ?? 'self') === 'self');

  // #025: a different number is a different question — ask it again.
  useEffect(() => {
    setConfirmCreateNew(false);
    setFormError(null);
  }, [phoneValue, matchedUser?.id]);

  // The account already has patients here, so "self" is almost always taken and
  // was the silent default the desk did not notice. Make them choose.
  useEffect(() => {
    if (registeredHere && selfTaken && watchPatient('relationship') === 'self') {
      setPatientValue('relationship', undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registeredHere, selfTaken, matchedUser?.id]);

  // Clear slot when doctor or date changes
  useEffect(() => {
    setSelectedSlot(null);
  }, [selectedDoctorId, appointmentDate]);

  // ── Patient handlers ──

  const handleSelectPatient = useCallback((patient: Patient) => {
    setSelectedPatient(patient);
    setPatientQuery(`${[patient.firstName, patient.lastName].filter(Boolean).join(' ')} (${patient.mrn})`);
    setShowPatientDropdown(false);
  }, []);

  const handlePatientInputChange = useCallback((value: string) => {
    setPatientQuery(value);
    setShowPatientDropdown(value.length >= 2);
    if (selectedPatient) setSelectedPatient(null);
  }, [selectedPatient]);

  // ── Step navigation ──

  const goToStep1Existing = () => {
    if (!selectedPatient) {
      toast.error('Please select a patient');
      return;
    }
    setStep(1);
  };

  /** What POST /patients is sent for a new registration. */
  const buildPatientPayload = (data: PatientFormData): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      firstName: data.firstName,
      lastName: data.lastName,
      gender: data.gender,
      phone: data.phone,
    };
    if (data.dateOfBirth) payload.dateOfBirth = data.dateOfBirth;
    if (data.email) payload.email = data.email;
    if (data.address) payload.address = data.address;
    if (data.city) payload.city = data.city;
    if (data.state) payload.state = data.state;
    if (data.zipCode) payload.zipCode = data.zipCode;
    if (data.idProofType && data.nationalId?.trim()) {
      payload.idProofType = data.idProofType;
      payload.nationalId = data.nationalId.trim();
    }
    if (data.abhaNumber?.trim()) payload.abhaNumber = data.abhaNumber.trim();
    if (data.consentDataSharing) payload.consentDataSharing = true;
    if (data.abhaAddress?.trim()) payload.abhaAddress = data.abhaAddress.trim();
    // ABHA enrollment consent captured in the Link-ABHA flow (ABDM v1.4).
    if (abhaConsentAt) payload.abhaConsent = { version: '1.4', agreedAt: abhaConsentAt };
    payload.consent =
      data.consentBy === 'guardian'
        ? { givenBy: 'guardian', guardianName: data.guardianName?.trim() }
        : { givenBy: 'patient' };
    if (data.hasInsurance) {
      payload.insurance = {
        insurerId: data.insurerId,
        policyNumber: data.policyNumber?.trim(),
        validFrom: data.policyValidFrom,
        validTo: data.policyValidTo,
      };
    }
    // If the number already belongs to an account holder, add this patient
    // under them with the chosen relationship. Otherwise the backend creates
    // a new account holder from the phone number automatically.
    if (matchedUser) {
      payload.userId = matchedUser.id;
      payload.relationship = data.relationship ?? 'other';
    }
    // Single use: the desk authorised THIS registration, not every later
    // one in the same dialog. Consumed on read, so a retry that fails for
    // some other reason cannot leave the duplicate guard disarmed.
    if (allowDuplicateRef.current) {
      allowDuplicateRef.current = false;
      payload.allowDuplicate = true;
    }
    return payload;
  };

  // Registers the patient, then offers the next steps (doctor, token, fee) on
  // this same screen — see `registered` below.
  const handleRegisterNewPatient = async (data: PatientFormData) => {
    setFormError(null);
    // #025: the number is already on file here. Saving a new record needs the
    // desk to say who this is and that it is not one of the people shown.
    if (matchedUser && registeredHere) {
      if (!data.relationship || (data.relationship === 'self' && selfTaken)) {
        setFormError('Choose how this person is related to the account holder, or open the existing patient above.');
        return;
      }
      if (existingProfiles.length > 0 && !confirmCreateNew) {
        setFormError('This number is already on file here. Open the existing patient, or tick "This is a different person" to create a new one.');
        return;
      }
    }
    try {
      setIsSubmitting(true);
      const resp = await apiPost<Patient>('/patients', buildPatientPayload(data));
      queryClient.invalidateQueries({ queryKey: ['hospital'] });
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      toast.success(
        matchedUser
          ? `Patient registered under ${[matchedUser.firstName, matchedUser.lastName].filter(Boolean).join(' ')}'s account`
          : 'Patient registered successfully',
      );
      onSuccess?.();
      if (resp.data?.id) onRegistered?.(resp.data);
      if (offerBookingAfterRegister && resp.data?.id) setRegistered(resp.data);
      else onOpenChange(false);
    } catch (e: any) {
      // A duplicate is a question for the desk, not an error to dismiss.
      if (captureDuplicate(e, () => void handleRegisterNewPatient(data))) return;
      const placed = showServerFieldErrors(e);
      const message = placed
        ? 'Some details need correcting — see the highlighted fields'
        : getApiErrorMessage(e, 'Failed to register patient');
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const [savingTemp, setSavingTemp] = useState(false);
  const handleSaveAsTemporary = async () => {
    const v = watchPatient();
    if (!emergencyDetails) { setEmergencyOpen(true); return; }
    try {
      setSavingTemp(true);
      const resp = await apiPost<Patient>('/patients/temporary', {
        firstName: v.firstName?.trim() || undefined,
        lastName: v.lastName?.trim() || undefined,
        gender: v.gender || undefined,
        dateOfBirth: v.dateOfBirth || undefined,
        phone: v.phone?.trim() || undefined,
        email: v.email?.trim() || undefined,
        address: v.address?.trim() || undefined,
        city: v.city?.trim() || undefined,
        state: v.state?.trim() || undefined,
        zipCode: v.zipCode?.trim() || undefined,
        emergency:emergencyDetails ?? undefined,
        userId: matchedUser?.id ?? undefined,
        relationship: matchedUser ? (v.relationship || 'other') : undefined,
      });
      queryClient.invalidateQueries({ queryKey: ['hospital'] });
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      toast.success(
        matchedUser
          ? `Temporary patient created (${resp.data?.mrn ?? 'TEMP'}) under ${matchedUser.firstName}'s account`
          : `Temporary patient created (${resp.data?.mrn ?? 'TEMP'})`,
      );
      onOpenChange(false);
      onSuccess?.();
      if (resp.data?.id) onRegistered?.(resp.data);
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? 'Failed to create temporary patient');
    } finally {
      setSavingTemp(false);
    }
  };

  const goToStep2 = () => {
    if (!selectedDoctorId) {
      toast.error('Please select a doctor');
      return;
    }
    if (!selectedSlot) {
      toast.error('Please select a time slot');
      return;
    }
    setStep(2);
  };

  // ── Final submit ──

  const handleFinalSubmit = async () => {
    setIsSubmitting(true);

    try {
      // The patient is on file by now: picked from search, or registered on
      // step 0 first — registration is where ID proof, consent and insurance
      // are captured and checked, so it is never skipped on the way here.
      const patientId = selectedPatient?.id;
      if (!patientId) throw new Error('Select or register the patient first');

      // Step 2: Create appointment
      const aptResp = await apiPost<Appointment>('/appointments', {
        patientId,
        doctorId: selectedDoctorId,
        appointmentDate,
        startTime: selectedSlot!.start,
        endTime: selectedSlot!.end,
        type: appointmentType,
        priority: 'normal',
        reason: reason || undefined,
        paymentMode,
      });

      const appointment = aptResp.data;
      if (!appointment?.id) throw new Error('Failed to create appointment');

      // Step 3: Generate queue token
      let tokenNumber: string | number = '';
      try {
        const queueResp = await apiPost<{ tokenNumber: string | number }>(
          `/appointments/${appointment.id}/queue`
        );
        tokenNumber = queueResp.data?.tokenNumber ?? '';
      } catch {
        // Queue token is optional
      }

      // Step 5: Billing — raise the consultation bill and, when the counter is
      // taking the money now, record the payment against it.
      //
      // This used to POST /billing directly, which creates a DRAFT bill and no
      // Payment row at all: counter takings never reached billing, transactions
      // or the day-end sheet, and the failure was swallowed so the desk still
      // saw "booked successfully". The checkout endpoint mirrors the patient
      // portal (bill → payment → advance status) so both routes settle alike.
      let checkout: FrontdeskCheckoutResult | null = null;
      try {
        const res = await apiPost<FrontdeskCheckoutResult>(
          `/appointments/${appointment.id}/frontdesk-checkout`,
          {
            collectNow,
            paymentMethod: collectNow ? paymentMode : undefined,
            referenceNumber:
              collectNow && paymentReference.trim() ? paymentReference.trim() : undefined,
          },
        );
        checkout = res.data ?? null;
      } catch (billErr: unknown) {
        // Surfaced, not swallowed — the appointment exists, but the desk must
        // know the money was not taken so they can collect it from the queue.
        const why = getApiErrorMessage(billErr, '');
        toast.error(
          `Appointment booked, but the bill could not be raised${why ? `: ${why}` : ' — collect payment from the queue.'}`,
          { duration: 12000 },
        );
      }

      // Step 4: a walk-in for today is here now — check them in. It runs after
      // billing: before it the appointment is "booked", and booked cannot go
      // straight to checked in, so this used to fail silently and every
      // walk-in stayed "confirmed". Step through from wherever it is now
      // (paid → confirmed, unpaid → booked), as the front desk does.
      if (appointmentDate === toInputDateStr()) {
        try {
          await checkInAppointment(appointment.id, appointment.status);
        } catch (checkInErr) {
          // The booking, token and bill stand; the desk can check them in from the list.
          toast.warning(`Booked, but the check-in did not go through: ${getApiErrorMessage(checkInErr, 'check them in from the list')}`);
        }
      }

      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ['hospital'] });
      queryClient.invalidateQueries({ queryKey: ['front-desk'] });
      queryClient.invalidateQueries({ queryKey: ['patients'] });

      const tokenPart = tokenNumber ? ` — Token #${tokenNumber}` : '';
      if (checkout?.paymentId) {
        toast.success(
          `Booked${tokenPart} · ${rupees(checkout.amountPaid)} collected · Receipt ${checkout.receiptNumber ?? '—'}`,
        );
      } else if (checkout && checkout.totalAmount <= 0) {
        // Nothing owed (e.g. a waived follow-up) — say so, not "₹0 payable".
        const why = checkout.isFreeFollowUp
          ? `${WAIVED_LABEL}${checkout.feeLabel ? ` — ${checkout.feeLabel}` : ''}`
          : 'nothing to collect';
        toast.success(`Booked${tokenPart} · Bill ${checkout.billNumber} · ${rupees(0)} · ${why}`);
      } else if (checkout) {
        toast.success(
          `Booked${tokenPart} · Bill ${checkout.billNumber} raised · ${rupees(checkout.balanceDue)} payable at the counter`,
        );
      } else {
        toast.success(`Appointment booked${tokenPart}`);
      }

      onOpenChange(false);
      onSuccess?.();
      if (selectedPatient) onBooked?.(selectedPatient);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, 'Failed to book the appointment'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasDoctorAndDate = !!selectedDoctorId && !!appointmentDate;
  const listFee = Number(selectedDoctor?.consultationFee ?? 0);

  // Gap 331: the payment step showed the doctor's list fee ("Collect ₹500 &
  // Book") for a follow-up that billing then waived to ₹0. Ask the server what
  // the bill will carry — the same rules the bill is raised with.
  // The follow-up days are counted to the day of the visit, so the date is part
  // of the question (gap 019).
  const { data: preview, isLoading: previewLoading } = useBookingChargePreview({
    doctorId: selectedDoctorId,
    patientId: selectedPatient?.id,
    type: appointmentType,
    date: appointmentDate,
    enabled: step === 2,
  });
  // Without the preview the amount is not known — a follow-up may be free or
  // chargeable — so none is promised; the bill the server raises decides.
  const consultationFee = preview?.consultationFee ?? null;
  const amountDue = preview?.total ?? null;
  const isWaived = consultationFee !== null && isWaivedFollowUp(consultationFee, preview?.followUp);
  const feeNote =
    consultationFee === null ? null : (followUpNote(consultationFee, preview?.followUp) ?? ruleHint(preview?.followUp));
  const hasConsultationFee = listFee > 0 || (consultationFee ?? 0) > 0;


  const handleAbhaAccountData = (data: AbdmM1Response, consentAt?: string | null) => {
    const d = data as {
      ABHAProfile?: {
        firstName?: string; lastName?: string; gender?: string; dob?: string;
        address?: string; pinCode?: string; ABHANumber?: string; phrAddress?: string[];
        districtName?: string; stateName?: string;
      };
      preferredAbhaAddress?: string; healthIdNumber?: string; enteredMobile?: string;
    };
    const p = d.ABHAProfile ?? {};

    if (p.firstName) setPatientValue('firstName', p.firstName);
    if (p.lastName) setPatientValue('lastName', p.lastName);
    if (p.gender) {
      setPatientValue('gender', p.gender === 'M' ? 'male' : p.gender === 'F' ? 'female' : 'other');
    }
    // ABDM dob is DD-MM-YYYY; the date input needs YYYY-MM-DD.
    if (p.dob) {
      const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(p.dob);
      setPatientValue('dateOfBirth', m ? `${m[3]}-${m[2]}-${m[1]}` : p.dob);
    }
    if (p.address) setPatientValue('address', p.address);
    if (p.pinCode) setPatientValue('zipCode', p.pinCode);
    if (p.districtName) setPatientValue('city', p.districtName);
    if (p.stateName) setPatientValue('state', p.stateName);
    if (d.enteredMobile) setPatientValue('phone', d.enteredMobile);

    const abhaNumber = p.ABHANumber ?? d.healthIdNumber;
    if (abhaNumber) setPatientValue('abhaNumber', abhaNumber);

    const addr = d.preferredAbhaAddress ?? (Array.isArray(p.phrAddress) ? p.phrAddress[0] : undefined);
    if (addr) setPatientValue('abhaAddress', addr);
    if (consentAt) setAbhaConsentAt(consentAt);

    setView('register');
  };


  const handleProfile = (data: AbdmM1Response) => {
    const a = data as {
      firstName?: string; lastName?: string; name?: string; gender?: string;
      dayOfBirth?: string; monthOfBirth?: string; yearOfBirth?: string;
      mobile?: string; address?: string; pincode?: string;
      districtName?: string; stateName?: string;
      ABHANumber?: string; preferredAbhaAddress?: string;
    };

    if (a.firstName) setPatientValue('firstName', a.firstName);
    if (a.lastName) setPatientValue('lastName', a.lastName);
    if (!a.firstName && a.name) {
      const [first, ...rest] = a.name.trim().split(/\s+/);
      if (first) setPatientValue('firstName', first);
      if (rest.length) setPatientValue('lastName', rest.join(' '));
    }
    if (a.gender) {
      setPatientValue('gender', a.gender === 'M' ? 'male' : a.gender === 'F' ? 'female' : 'other');
    }
    // Profile DOB comes split; the date input needs YYYY-MM-DD.
    if (a.yearOfBirth && a.monthOfBirth && a.dayOfBirth) {
      setPatientValue('dateOfBirth', `${a.yearOfBirth}-${a.monthOfBirth.padStart(2, '0')}-${a.dayOfBirth.padStart(2, '0')}`);
    }
    // Profile mobile may be masked (e.g. ******0903) — only prefill a real number.
    if (a.mobile && !a.mobile.includes('*')) setPatientValue('phone', a.mobile);
    if (a.address) setPatientValue('address', a.address);
    if (a.pincode) setPatientValue('zipCode', a.pincode);
    if (a.districtName) setPatientValue('city', a.districtName);
    if (a.stateName) setPatientValue('state', a.stateName);
    if (a.ABHANumber) setPatientValue('abhaNumber', a.ABHANumber);
    if (a.preferredAbhaAddress) setPatientValue('abhaAddress', a.preferredAbhaAddress);

    setView('register');
  }

  return (
    <>
    <PanelShell presentation={presentation} open={open} onOpenChange={onOpenChange}>
      <PanelShellContent
        presentation={presentation}
        className="sm:max-w-2xl max-h-[90vh] overflow-y-auto backdrop-blur-sm bg-background/95"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            {registered
              ? 'Patient Registered'
              : step === 0
                ? 'Patient Details'
                : step === 1
                  ? 'Book Appointment'
                  : 'Payment'}
          </DialogTitle>
          <DialogDescription>
            {registered
              ? 'Book their visit now, or finish here'
              : step === 0
                ? initialMode === 'new'
                  ? 'Fill in the new patient details below'
                  : 'Register a new patient or select an existing one'
                : step === 1
                  ? 'Choose doctor, date, and time for the appointment'
                  : 'Select payment mode for the consultation'}
          </DialogDescription>
        </DialogHeader>

        {/* Registration matched a patient already on file here — by name and
            date of birth, ABHA number or ID proof. Raised on step 0, where new
            patients are registered. */}
        {duplicate && (
          <div className="space-y-2.5 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-3">
            <div className="flex items-start gap-2.5">
              <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface">Did you mean this patient?</p>
                <p className="mt-0.5 text-[11px] text-on-surface-variant">
                  {DUPLICATE_REASON[duplicate.matchedOn]}
                </p>
              </div>
            </div>

            <div className="rounded-md bg-surface-container px-2.5 py-2 text-[11px]">
              <p className="font-medium text-on-surface">
                {[duplicate.firstName, duplicate.lastName].filter(Boolean).join(' ')}
              </p>
              <p className="text-on-surface-variant">
                {duplicate.mrn}
                {duplicate.dateOfBirth ? ` · ${formatDate(duplicate.dateOfBirth)}` : ''}
                {duplicate.phone ? ` · ${duplicate.phone}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setDuplicate(null)}>
                Back to form
              </Button>
              {/* Twins, or a father and son sharing a birthday, do exist. Two
                  people sharing an ABHA or Aadhaar number do not. */}
              {duplicate.canRegisterAnyway && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={registerAnyway}
                  disabled={isSubmitting}
                >
                  Register anyway
                </Button>
              )}
              <Button type="button" size="sm" onClick={useExistingPatient}>
                Use this patient
              </Button>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════ */}
        {/* Registered: what happens next, on the same screen */}
        {/* ════════════════════════════════════════════════ */}
        {registered && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div className="min-w-0">
                <p className="font-label text-sm font-bold text-on-surface">
                  {[registered.firstName, registered.lastName].filter(Boolean).join(' ')} is registered
                </p>
                <p className="font-label text-xs text-on-surface-variant">
                  MRN {registered.mrn}
                  {registered.phone ? ` · ${registered.phone}` : ''}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Next</p>
              <button
                type="button"
                onClick={bookForRegistered}
                className="flex w-full items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-left transition-colors hover:bg-primary/10"
              >
                <CalendarCheck className="h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="font-label text-sm font-bold text-on-surface">Book a doctor</p>
                  <p className="font-label text-xs text-on-surface-variant">
                    Choose the doctor and time, issue the queue token and collect the consultation fee
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
              </button>
            </div>

            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════ */}
        {/* STEP 0: Patient */}
        {/* ════════════════════════════════════════════════ */}
        {step === 0 && !registered && (
          <div className="space-y-4">
            {/* Toggle: New / Existing — only shown for walk-in mode */}
            {initialMode === 'existing' && (
              <div className="flex gap-2 p-1 rounded-xl bg-surface-container">
                <button
                  type="button"
                  onClick={() => { setMode('new'); setSelectedPatient(null); setPatientQuery(''); }}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-semibold transition-all ${
                    mode === 'new'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  New Patient
                </button>
                <button
                  type="button"
                  onClick={() => setMode('existing')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-semibold transition-all ${
                    mode === 'existing'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Existing Patient
                </button>
              </div>
            )}

            {mode === 'existing' ? (
              <div className="space-y-3">
                {/* Patient Search */}
                <div className="space-y-1.5">
                  <Label className="font-label text-xs font-semibold text-on-surface-variant">
                    Search Patient
                  </Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/60" />
                    <Input
                      placeholder="Search by name, MRN, or phone..."
                      value={patientQuery}
                      onChange={(e) => handlePatientInputChange(e.target.value)}
                      onFocus={() => {
                        if (patientQuery.length >= 2 && !selectedPatient) {
                          setShowPatientDropdown(true);
                        }
                      }}
                      className="pl-9"
                      autoComplete="off"
                    />
                    {patientsLoading && patientQuery.length >= 2 && (
                      <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                    )}

                    {showPatientDropdown && (
                      <div className="absolute z-50 mt-1 w-full rounded-xl border border-surface-container bg-surface-container-lowest shadow-lg max-h-48 overflow-y-auto">
                        {patientsLoading ? (
                          <div className="flex items-center justify-center py-4">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                          </div>
                        ) : !patients || patients.length === 0 ? (
                          <p className="px-4 py-3 font-label text-sm text-on-surface-variant">
                            No patients found
                          </p>
                        ) : (
                          patients.map((patient) => (
                            <button
                              key={patient.id}
                              type="button"
                              onClick={() => handleSelectPatient(patient)}
                              className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-container-low transition-colors"
                            >
                              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary font-label text-xs font-bold">
                                {patient.firstName?.[0]}{patient.lastName?.[0]}
                              </div>
                              <div className="min-w-0">
                                <p className="font-label text-sm font-semibold truncate">
                                  {patient.firstName} {patient.lastName}
                                </p>
                                <p className="font-label text-[10px] text-on-surface-variant">
                                  {patient.mrn} &middot; {patient.phone}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Selected patient chip */}
                {selectedPatient && (
                  <div className="flex items-center gap-3 rounded-xl bg-primary/5 border border-primary/10 px-4 py-3">
                    <UserRound className="h-5 w-5 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="font-label text-sm font-bold flex items-center gap-2">
                        {selectedPatient.firstName} {selectedPatient.lastName}
                        <PatientTypeBadgeInline patientId={selectedPatient.id} />
                      </p>
                      <p className="font-label text-[10px] text-on-surface-variant">
                        MRN: {selectedPatient.mrn} &middot; {selectedPatient.phone}
                        {selectedPatient.gender ? ` · ${selectedPatient.gender}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setSelectedPatient(null); setPatientQuery(''); }}
                      className="text-on-surface-variant/60 hover:text-on-surface-variant text-lg"
                    >
                      &times;
                    </button>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button onClick={goToStep1Existing} disabled={!selectedPatient} className="gap-2">
                    Next: Book Appointment
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePatientSubmit(handleRegisterNewPatient)} className="space-y-4">
                {/* Temporary-patient tickmark — relaxes all fields to optional */}
                <label className="flex items-start gap-3 rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTemporary}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsTemporary(checked);
                      // Ticking Temporary opens the emergency-intake modal;
                      // unticking discards whatever was captured.
                      if (checked) setEmergencyOpen(true);
                      else setEmergencyDetails(null);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-input accent-primary cursor-pointer"
                  />
                  <div>
                    <p className="text-sm font-semibold text-on-surface">Temporary patient</p>
                    <p className="text-xs text-on-surface-variant">
                      Save now with whatever details you have — all fields become optional and no
                      appointment is booked. Register the full record or connect it to an existing
                      patient later from the Patients page.
                    </p>
                  </div>
                </label>

                {/* ABHA — verify an existing ABHA to prefill, or create a new
                    one. Hidden for temporary/emergency patients. UI only. */}
                {!isTemporary && (
                  <div className="rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      ABHA (Ayushman Bharat Health Account)
                    </p>

                    {abhaValue ? (
                      /* Linked — created or verified above; details are prefilled. */
                      <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-sm">
                        <span className="mt-0.5 text-primary">✓</span>
                        <div className="min-w-0">
                          <p className="font-semibold text-on-surface">ABHA linked</p>
                          <p className="truncate text-xs text-on-surface-variant">
                            {abhaValue}{abhaAddress ? ` · ${abhaAddress}` : ''}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-lg bg-primary/10 p-3">
                        <Button
                          type="button"
                          className="w-full"
                          onClick={() => setView('select-abha')}
                        >
                          Link ABHA
                        </Button>
                        <p className="text-xs text-on-surface-variant">
                          Verify with Aadhaar to link an existing ABHA or create a new one.
                        </p>
                      </div>
                    )}
                  </div>
                )}


                {/* Basic Info */}
                <div className="rounded-lg border border-dashed border-muted-foreground/30 p-3 space-y-3">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Basic Info
                  </p>
                  {/* Phone is the account key — captured first, before anything else */}
                  <div className="space-y-1.5">
                    <Label htmlFor="fd-phone">Phone *</Label>
                    <Input id="fd-phone" placeholder="Enter phone number" {...register('phone')} />
                    {patientErrors.phone && (
                      <p className="text-xs text-destructive">{patientErrors.phone.message}</p>
                    )}
                  </div>

                  {/* Phone-driven account resolution. The number is the account
                      key: if it already belongs to someone the patient is added
                      under that account; otherwise a new account is created. */}
                  {phoneValue.replace(/\D/g, '').length >= 7 && (
                    <div className="pt-1">
                      {phoneLookupLoading ? (
                        <div className="flex items-center gap-2 rounded-lg bg-surface-container/60 px-3 py-2.5 text-xs text-on-surface-variant">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Checking this number…
                        </div>
                      ) : matchedUser ? (
                        <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
                              {matchedUser.firstName?.[0]}{matchedUser.lastName?.[0] ?? ''}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-on-surface">
                                This number belongs to{' '}
                                {[matchedUser.firstName, matchedUser.lastName].filter(Boolean).join(' ')}
                              </p>
                              <p className="text-[11px] text-on-surface-variant">
                                {registeredHere
                                  ? 'The new patient will be added under this account'
                                  : 'Account exists but is not registered at this hospital yet'}
                                {matchedUser.phone ? ` · ${matchedUser.phone}` : ''}
                              </p>
                            </div>
                            {!registeredHere && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="shrink-0 gap-1.5"
                                onClick={handleClick}
                              >
                                <Download className="h-3.5 w-3.5" />
                                Fetch Details
                              </Button>
                            )}
                          </div>

                          {/* Relationship selector only applies when adding a NEW
                              family member to an account already active here. When
                              the account holder isn't registered here, we register
                              them as self (prefilled), so no relationship is asked. */}
                          {registeredHere && (
                            <div className="space-y-1.5">
                              <Label className="text-xs">Relationship to account holder *</Label>
                              <Select
                                value={relationshipValue && !(relationshipValue === 'self' && selfTaken) ? relationshipValue : null}
                                onValueChange={(v: string | null) => {
                                  if (v) setPatientValue('relationship', v as PatientFormData['relationship']);
                                }}
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue placeholder="Select relationship" />
                                </SelectTrigger>
                                <SelectContent>
                                  {RELATIONSHIPS.filter((r) => r.value !== 'self' || !selfTaken).map((r) => (
                                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}

                          {/* #025: patients already on file here with this number.
                              Shown as a possible duplicate the desk must answer:
                              open one of them, or confirm a different person. */}
                          {profilesLoading ? (
                            <div className="flex items-center gap-2 text-[11px] text-on-surface-variant">
                              <Loader2 className="h-3 w-3 animate-spin" /> Checking who already has this number…
                            </div>
                          ) : existingProfiles.length > 0 ? (
                            <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5">
                              <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Possible duplicate: this number is already on file here ({existingProfiles.length})
                              </p>
                              <ul className="space-y-1.5">
                                {existingProfiles.map((p) => (
                                  <li
                                    key={p.id}
                                    className="flex items-center justify-between gap-2 rounded-md bg-surface px-2.5 py-1.5"
                                  >
                                    <div className="min-w-0 text-xs">
                                      <p className="truncate font-semibold text-on-surface">
                                        {[p.firstName, p.lastName].filter(Boolean).join(' ')}
                                      </p>
                                      <p className="text-[11px] text-on-surface-variant">
                                        {p.mrn}
                                        {p.gender ? ` · ${p.gender}` : ''}
                                        {` · ${p.relationship ?? 'self'}`}
                                      </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      <a
                                        href={`/hospital/patients/${p.id}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-[11px] font-medium text-primary underline-offset-2 hover:underline"
                                      >
                                        View file
                                      </a>
                                      <Button type="button" size="sm" variant="outline" onClick={() => openExistingProfile(p)}>
                                        Open existing patient
                                      </Button>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                              {registeredHere && (
                                <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-xs text-on-surface">
                                  <input
                                    type="checkbox"
                                    className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                                    checked={confirmCreateNew}
                                    onChange={(e) => { setConfirmCreateNew(e.target.checked); setFormError(null); }}
                                  />
                                  <span>
                                    <span className="font-semibold">This is a different person</span> — create a new
                                    patient under this account (for example a family member sharing the number).
                                  </span>
                                </label>
                              )}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2.5">
                          <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <p className="text-[11px] text-on-surface-variant">
                            <span className="font-semibold text-on-surface">New number.</span>{' '}
                            {isTemporary
                              // No account is minted for someone nobody has
                              // identified yet — saying one will be would be a
                              // lie, and an unidentified patient must not get a
                              // login in their name off a relative's number.
                              ? 'No account is created for a temporary record. Connect it to a patient later from the Patients page.'
                              : 'A new patient account will be created for this person automatically.'}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="fd-firstName">First Name *</Label>
                      <Input id="fd-firstName" placeholder="Enter first name" {...register('firstName')} />
                      {patientErrors.firstName && (
                        <p className="text-xs text-destructive">{patientErrors.firstName.message}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fd-lastName">Last Name *</Label>
                      <Input id="fd-lastName" placeholder="Enter last name" {...register('lastName')} />
                      {patientErrors.lastName && (
                        <p className="text-xs text-destructive">{patientErrors.lastName.message}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Gender *</Label>
                      <Select
                        value={genderValue}
                        onValueChange={(value: string | null) => {
                          if (value) setPatientValue('gender', value as 'male' | 'female' | 'other');
                        }}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select gender" />
                        </SelectTrigger>
                        <SelectContent>
                          {GENDERS.map((g) => (
                            <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {patientErrors.gender && (
                        <p className="text-xs text-destructive">{patientErrors.gender.message}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fd-dob">
                        Date of Birth
                        {watchPatient('dateOfBirth') && formatAge(watchPatient('dateOfBirth')) !== '—' && (
                          <span className="ml-1.5 font-normal text-muted-foreground">
                            ({formatAge(watchPatient('dateOfBirth'))})
                          </span>
                        )}
                      </Label>
                      <Input id="fd-dob" type="date" max={getCurrentISTDate()} {...register('dateOfBirth')} />
                      {patientErrors.dateOfBirth && (
                        <p className="text-xs text-destructive">{patientErrors.dateOfBirth.message}</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="fd-email">Email</Label>
                    <Input id="fd-email" type="email" placeholder="Optional" {...register('email')} />
                  </div>
                </div>

                {/* ID proof & ABHA — optional, but checked when given, and both
                    are matched against patients already on file. */}
                {!isTemporary && (
                  <div className="rounded-lg border border-dashed border-muted-foreground/30 p-3 space-y-3">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      ID Proof &amp; ABHA (Optional)
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>ID proof</Label>
                        <Select
                          value={idProofType ?? 'none'}
                          onValueChange={(v: string | null) => {
                            if (!v || v === 'none') {
                              setPatientValue('idProofType', undefined, { shouldValidate: true });
                              setPatientValue('nationalId', '');
                            } else {
                              setPatientValue('idProofType', v as IdProofType, { shouldValidate: !!patientErrors.nationalId });
                            }
                          }}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>
                              {(v: string) => (!v || v === 'none' ? 'None' : idProofLabel(v as IdProofType))}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            {ID_PROOF_TYPES.map((t) => (
                              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {patientErrors.idProofType && (
                          <p className="text-xs text-destructive">{patientErrors.idProofType.message}</p>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="fd-nationalId">
                          {idProofType ? `${idProofLabel(idProofType)} number` : 'ID number'}
                        </Label>
                        <Input
                          id="fd-nationalId"
                          disabled={!idProofType}
                          autoComplete="off"
                          placeholder={
                            idProofType
                              ? ID_PROOF_TYPES.find((t) => t.value === idProofType)?.placeholder
                              : 'Choose the ID type first'
                          }
                          {...register('nationalId')}
                        />
                        {patientErrors.nationalId && (
                          <p className="text-xs text-destructive">{patientErrors.nationalId.message}</p>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fd-abha">ABHA number</Label>
                      <Input
                        id="fd-abha"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="12-3456-7890-1234"
                        value={abhaValue}
                        onChange={(e) =>
                          setPatientValue('abhaNumber', formatAbhaInput(e.target.value), {
                            shouldValidate: !!patientErrors.abhaNumber,
                          })
                        }
                      />
                      {patientErrors.abhaNumber ? (
                        <p className="text-xs text-destructive">{patientErrors.abhaNumber.message}</p>
                      ) : (
                        <p className="text-[11px] text-on-surface-variant">
                          The 14-digit Ayushman Bharat Health Account number, if the patient has one.
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fd-abha-address">ABHA address</Label>
                      <Input
                        id="fd-abha-address"
                        autoComplete="off"
                        placeholder="username@sbx"
                        {...register('abhaAddress')}
                      />
                      <p className="text-[11px] text-on-surface-variant">
                        The patient&apos;s ABHA address (PHR address), e.g. username@sbx.
                      </p>
                    </div>
                  </div>
                )}

                {/* Address (collapsed) */}
                <div className="rounded-lg border border-dashed border-muted-foreground/30 p-3 space-y-3">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Address (Optional)
                  </p>
                  <div className="space-y-1.5">
                    <Input placeholder="Address" {...register('address')} />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <Input placeholder="City" {...register('city')} />
                    <Input placeholder="State" {...register('state')} />
                    <Input placeholder="Zip Code" {...register('zipCode')} />
                  </div>
                </div>

                {/* Insurance — saved as the patient's policy, so billing and the
                    insurance desk see it without asking again. */}
                {!isTemporary && (
                  <div className="rounded-lg border border-dashed border-muted-foreground/30 p-3 space-y-3">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-input accent-primary"
                        {...register('hasInsurance')}
                      />
                      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        Patient has health insurance
                      </span>
                    </label>

                    {hasInsurance && (
                      insurersLoading ? (
                        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading insurance companies…
                        </div>
                      ) : insurers.length === 0 ? (
                        <p className="rounded-lg bg-surface-container/60 px-3 py-2.5 text-xs text-on-surface-variant">
                          No insurance companies are set up for this hospital yet. Untick this to register
                          the patient now, and ask a hospital admin to add the insurer under Insurance →
                          Insurers so the policy can be added to the patient&apos;s file.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="col-span-2 space-y-1.5 sm:col-span-1">
                            <Label>Insurance company *</Label>
                            <Select
                              value={insurerId}
                              onValueChange={(v: string | null) =>
                                setPatientValue('insurerId', v ?? '', { shouldValidate: !!patientErrors.insurerId })
                              }
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Choose insurer">
                                  {insurers.find((i) => i.id === insurerId)?.name}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {insurers.map((i) => (
                                  <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {patientErrors.insurerId && (
                              <p className="text-xs text-destructive">{patientErrors.insurerId.message}</p>
                            )}
                          </div>
                          <div className="col-span-2 space-y-1.5 sm:col-span-1">
                            <Label htmlFor="fd-policyNumber">Policy number *</Label>
                            <Input id="fd-policyNumber" autoComplete="off" {...register('policyNumber')} />
                            {patientErrors.policyNumber && (
                              <p className="text-xs text-destructive">{patientErrors.policyNumber.message}</p>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="fd-policyFrom">Valid from *</Label>
                            <Input id="fd-policyFrom" type="date" {...register('policyValidFrom')} />
                            {patientErrors.policyValidFrom && (
                              <p className="text-xs text-destructive">{patientErrors.policyValidFrom.message}</p>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="fd-policyTo">Valid to *</Label>
                            <Input id="fd-policyTo" type="date" {...register('policyValidTo')} />
                            {patientErrors.policyValidTo && (
                              <p className="text-xs text-destructive">{patientErrors.policyValidTo.message}</p>
                            )}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* Consent — required for a full registration. A temporary
                    record is often someone who cannot consent yet. */}
                {!isTemporary && (
                  <div
                    className={cn(
                      'rounded-lg border p-3 space-y-2.5',
                      patientErrors.consentGiven ? 'border-destructive/60' : 'border-primary/30',
                    )}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                        {...register('consentGiven')}
                      />
                      <div>
                        <p className="text-sm font-semibold text-on-surface">Consent *</p>
                        <p className="text-xs text-on-surface-variant">
                          The patient agrees to be examined and treated at this hospital, and to the
                          hospital keeping their health record.
                        </p>
                      </div>
                    </label>
                    <div className="flex flex-wrap items-center gap-4 pl-7 text-xs text-on-surface-variant">
                      <span>Given by</span>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="radio" value="patient" className="accent-primary" {...register('consentBy')} />
                        The patient
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="radio" value="guardian" className="accent-primary" {...register('consentBy')} />
                        A guardian (child, or patient unable to consent)
                      </label>
                    </div>
                    {consentBy === 'guardian' && (
                      <div className="space-y-1.5 pl-7">
                        <Input placeholder="Guardian's full name" {...register('guardianName')} />
                        {patientErrors.guardianName && (
                          <p className="text-xs text-destructive">{patientErrors.guardianName.message}</p>
                        )}
                      </div>
                    )}
                    {/* ABHA data sharing (ABDM) — separate from treatment consent, and optional. */}
                    <label className="flex cursor-pointer items-start gap-3 pl-7 text-xs text-on-surface-variant">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                        {...register('consentDataSharing')}
                      />
                      <span>The patient also agrees to share their records through ABHA (optional).</span>
                    </label>
                    {patientErrors.consentGiven && (
                      <p className="pl-7 text-xs text-destructive">{patientErrors.consentGiven.message}</p>
                    )}
                  </div>
                )}

                {formError && (
                  <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-xs text-destructive">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {isTemporary ? (
                    <Button
                      type="button"
                      className="gap-2"
                      onClick={handleSaveAsTemporary}
                      disabled={savingTemp}
                    >
                      {savingTemp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
                      Admit Patient
                    </Button>
                  ) : (
                    <Button type="submit" className="gap-2" disabled={isSubmitting}>
                      {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Register Patient
                    </Button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════ */}
        {/* STEP 1: Appointment (Doctor + Date + Slot) */}
        {/* ════════════════════════════════════════════════ */}
        {step === 1 && (
          <div className="space-y-4">
            {/* Who this booking is for — the search is a step behind. */}
            {selectedPatient && (
              <div className="flex items-center gap-2 rounded-lg bg-surface-container-low px-3 py-2 font-label text-xs">
                <UserRound className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="text-on-surface-variant">For</span>
                <span className="font-semibold text-on-surface">
                  {[selectedPatient.firstName, selectedPatient.lastName].filter(Boolean).join(' ')}
                </span>
                {selectedPatient.mrn && <span className="text-on-surface-variant">· {selectedPatient.mrn}</span>}
              </div>
            )}

            {/* Doctor Selection */}
            <div className="space-y-1.5">
              <Label className="font-label text-xs font-semibold text-on-surface-variant">
                Select Doctor *
              </Label>
              <Select
                value={selectedDoctorId}
                onValueChange={(value: string | null) => setSelectedDoctorId(value ?? '')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={doctorsLoading ? 'Loading doctors...' : 'Choose a doctor'} />
                </SelectTrigger>
                <SelectContent>
                  {doctors.map((doc) => (
                    <SelectItem key={doc.id} value={doc.id}>
                      <span className="font-label text-sm">
                        {doc.name}
                        {doc.specialization && (
                          <span className="text-on-surface-variant ml-1">({doc.specialization})</span>
                        )}
                        {doc.consultationFee != null && doc.consultationFee > 0 && (
                          <span className="text-primary ml-1 font-bold">
                            — Rs.{doc.consultationFee}
                          </span>
                        )}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Selected Doctor Info Card */}
            {selectedDoctor && (
              <div className="flex items-center gap-3 rounded-xl bg-primary/5 border border-primary/10 px-4 py-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <UserRound className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p className="font-label text-sm font-bold">{selectedDoctor.name}</p>
                  <p className="font-label text-[10px] text-on-surface-variant">
                    {selectedDoctor.specialization || 'General'}
                    {selectedDoctor.department ? ` · ${selectedDoctor.department}` : ''}
                  </p>
                </div>
                {selectedDoctor.consultationFee != null && selectedDoctor.consultationFee > 0 && (
                  <div className="text-right">
                    <p className="font-label text-lg font-bold text-primary">
                      Rs.{selectedDoctor.consultationFee}
                    </p>
                    <p className="font-label text-[10px] text-on-surface-variant">Consultation Fee</p>
                  </div>
                )}
              </div>
            )}

            {/* Quick Date Buttons + Custom Date */}
            <div className="space-y-1.5">
              <Label className="font-label text-xs font-semibold text-on-surface-variant">
                Appointment Date *
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                {QUICK_DATES.map((qd) => {
                  const val = qd.getValue();
                  const isActive = appointmentDate === val;
                  return (
                    <Button
                      key={qd.label}
                      type="button"
                      variant={isActive ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setAppointmentDate(val)}
                      className={isActive ? '' : 'hover:bg-primary/10 hover:text-primary hover:border-primary'}
                    >
                      {qd.label}
                    </Button>
                  );
                })}
                <Input
                  type="date"
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="w-[160px]"
                  min={toInputDateStr()}
                />
              </div>
            </div>

            {/* Available Slots */}
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 font-label text-xs font-semibold text-on-surface-variant">
                <Clock className="h-3.5 w-3.5" />
                Time Slot *
              </Label>

              {!hasDoctorAndDate && (
                <p className="text-sm text-muted-foreground">
                  Select a doctor and date to view available slots.
                </p>
              )}

              {hasDoctorAndDate && slotsLoading && (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  <span className="ml-2 text-sm text-muted-foreground">Loading slots...</span>
                </div>
              )}

              {hasDoctorAndDate && !slotsLoading && slots.length === 0 && (
                <div className="rounded-md border border-dashed p-4 text-center">
                  <p className="text-sm text-muted-foreground">
                    No slots available for the selected doctor on this date.
                  </p>
                </div>
              )}

              {hasDoctorAndDate && !slotsLoading && slots.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-md border p-2">
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
                    {slots.map((slot) => {
                      const isSelected = selectedSlot?.start === slot.startTime;
                      const isDisabled = !slot.available || slot.isPast;
                      return (
                        <Button
                          key={slot.startTime}
                          type="button"
                          variant={isSelected ? 'default' : 'outline'}
                          size="sm"
                          disabled={isDisabled}
                          className={
                            !slot.available
                              ? 'opacity-60 cursor-not-allowed bg-red-50 text-red-400 border-red-200 line-through dark:bg-red-950/20 dark:text-red-400/60 dark:border-red-900/30'
                              : slot.isPast
                                ? 'opacity-40 cursor-not-allowed text-muted-foreground'
                                : isSelected
                                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                                  : 'hover:bg-primary/10 hover:text-primary hover:border-primary'
                          }
                          onClick={() => setSelectedSlot({ start: slot.startTime, end: slot.endTime })}
                        >
                          <span className="flex flex-col items-center leading-tight">
                            <span>{slot.startTime}</span>
                            {!slot.available && (
                              <span className="text-[9px] font-bold">Booked</span>
                            )}
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Appointment Type + Reason */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="font-label text-xs font-semibold text-on-surface-variant">Type</Label>
                <Select
                  value={appointmentType}
                  onValueChange={(v: string | null) => setAppointmentType((v ?? 'consultation') as typeof appointmentType)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="consultation">Consultation</SelectItem>
                    <SelectItem value="follow_up">Follow Up</SelectItem>
                    <SelectItem value="procedure">Procedure</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="font-label text-xs font-semibold text-on-surface-variant">Reason</Label>
                <Input
                  placeholder="Reason for visit..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            </div>

            {/* Navigation */}
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(0)} className="gap-2">
                <ChevronLeft className="h-4 w-4" />
                Back
              </Button>
              <Button onClick={goToStep2} disabled={!selectedDoctorId || !selectedSlot} className="gap-2">
                Next: Payment
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════ */}
        {/* STEP 2: Payment */}
        {/* ════════════════════════════════════════════════ */}
        {step === 2 && (
          <div className="space-y-5">
            {/* Summary Card */}
            <div className="rounded-xl bg-surface-container-low p-4 space-y-3">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Appointment Summary
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="font-label text-[10px] text-on-surface-variant">Patient</p>
                  <p className="font-semibold">
                    {selectedPatient
                      ? [selectedPatient.firstName, selectedPatient.lastName].filter(Boolean).join(' ')
                      : `${watchPatient('firstName')} ${watchPatient('lastName')}`.trim()}
                  </p>
                </div>
                <div>
                  <p className="font-label text-[10px] text-on-surface-variant">Doctor</p>
                  <p className="font-semibold">{selectedDoctor?.name}</p>
                </div>
                <div>
                  <p className="font-label text-[10px] text-on-surface-variant">Date</p>
                  <p className="font-semibold">
                    {formatDate(new Date(appointmentDate + 'T00:00:00'))}
                  </p>
                </div>
                <div>
                  <p className="font-label text-[10px] text-on-surface-variant">Time</p>
                  <p className="font-semibold">{selectedSlot?.start} - {selectedSlot?.end}</p>
                </div>
              </div>
              {(hasConsultationFee || (preview?.registration.applies ?? false)) && (
                <div className="space-y-1.5 border-t border-surface-container pt-3">
                  <div className="flex items-center justify-between">
                    <p className="font-label text-sm text-on-surface-variant">Consultation Fee</p>
                    {consultationFee === null ? (
                      <p className="font-label text-sm">—</p>
                    ) : isWaived ? (
                      <p className="font-label text-sm font-bold text-emerald-700">
                        {listFee > 0 && (
                          <span className="mr-2 font-normal text-on-surface-variant line-through">
                            {rupees(listFee)}
                          </span>
                        )}
                        {consultationFeeText(0, preview?.followUp)}
                      </p>
                    ) : (
                      <p className="font-label text-sm font-bold">{rupees(consultationFee)}</p>
                    )}
                  </div>
                  {feeNote && (
                    <p className="font-label text-[11px] text-on-surface-variant">{feeNote}</p>
                  )}
                  {preview?.registration.applies && (
                    <div className="flex items-center justify-between">
                      <p className="font-label text-sm text-on-surface-variant">{preview.registration.label}</p>
                      <p className="font-label text-sm font-bold">
                        {rupees(preview.registration.totalAmount)}
                      </p>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <p className="font-label text-sm font-semibold text-on-surface-variant">Total</p>
                    <p className="font-headline text-xl font-bold text-primary">
                      {amountDue !== null ? (
                        rupees(amountDue)
                      ) : previewLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <span className="font-label text-sm font-normal text-on-surface-variant">
                          Shown on the bill
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Collect now, or bill it and take the money later. Mirrors the
                patient portal's "pay online" vs "pay at front desk" choice. */}
            <div className="space-y-2">
              <Label className="font-label text-xs font-semibold text-on-surface-variant">
                Collection
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCollectNow(true)}
                  className={cn(
                    'rounded-xl border-2 px-4 py-3 text-left transition-all',
                    collectNow
                      ? 'border-primary bg-primary/5 shadow-sm'
                      : 'border-surface-container hover:border-primary/30',
                  )}
                >
                  <p className={cn('font-label text-sm font-bold', collectNow && 'text-primary')}>
                    Collect now
                  </p>
                  <p className="font-label text-[11px] text-on-surface-variant">
                    Record the payment and mark the bill paid
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setCollectNow(false)}
                  className={cn(
                    'rounded-xl border-2 px-4 py-3 text-left transition-all',
                    !collectNow
                      ? 'border-primary bg-primary/5 shadow-sm'
                      : 'border-surface-container hover:border-primary/30',
                  )}
                >
                  <p className={cn('font-label text-sm font-bold', !collectNow && 'text-primary')}>
                    Pay at counter
                  </p>
                  <p className="font-label text-[11px] text-on-surface-variant">
                    Raise the bill — collect from the queue later
                  </p>
                </button>
              </div>
            </div>

            {/* Payment Mode Selection */}
            <div className={cn('space-y-2', !collectNow && 'pointer-events-none opacity-40')}>
              <Label className="font-label text-xs font-semibold text-on-surface-variant">
                Payment Mode
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PAYMENT_MODES.map((pm) => {
                  const isActive = paymentMode === pm.value;
                  return (
                    <button
                      key={pm.value}
                      type="button"
                      onClick={() => setPaymentMode(pm.value)}
                      className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition-all ${
                        isActive
                          ? 'border-primary bg-primary/5 shadow-sm'
                          : 'border-surface-container hover:border-primary/30 hover:bg-surface-container-low'
                      }`}
                    >
                      <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${pm.color}`}>
                        <pm.icon className="h-4.5 w-4.5" />
                      </div>
                      <div>
                        <p className={`font-label text-sm font-bold ${isActive ? 'text-primary' : ''}`}>
                          {pm.label}
                        </p>
                      </div>
                      {isActive && (
                        <CheckCircle2 className="ml-auto h-5 w-5 text-primary" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Txn reference for non-cash, so the day-end sheet reconciles. */}
              {NEEDS_REFERENCE.has(paymentMode) && (
                <div className="space-y-1.5 pt-1">
                  <Label
                    htmlFor="payment-reference"
                    className="font-label text-xs font-semibold text-on-surface-variant"
                  >
                    Transaction / Reference No.
                  </Label>
                  <Input
                    id="payment-reference"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="UPI ref, card approval code, UTR..."
                  />
                </div>
              )}
            </div>

            {!hasConsultationFee && !isWaived && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 font-label text-[11px] text-amber-800">
                No consultation fee is set on this doctor&apos;s profile, so the bill
                will be raised at ₹0. Set the fee under Doctor Profile to charge for
                this visit.
              </p>
            )}

            {/* Navigation */}
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)} className="gap-2">
                <ChevronLeft className="h-4 w-4" />
                Back
              </Button>
              <Button
                onClick={handleFinalSubmit}
                disabled={isSubmitting || previewLoading}
                className="gap-2 bg-primary text-white font-bold px-8"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Booking...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    {collectNow && amountDue !== null && amountDue > 0
                      ? `Collect ${rupees(amountDue)} & Book`
                      : 'Confirm & Book'}
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </PanelShellContent>
    </PanelShell>

    <EmergencyIntakeDialog
      open={emergencyOpen}
      setOpen={setEmergencyOpen}
      onSave={(details) => setEmergencyDetails(details)}
    />

    <SelectAbhaDialog
      open={view === 'select-abha'}
      onOpenChange={(o) => setView(o ? 'select-abha' : 'register')}
      onCreate={() => setView('create-abha')}
      onVerify={() => setView('verify-abha')}
    />

    <CreateAbhaDialog
      onProfile={handleAbhaAccountData}
      open={view === 'create-abha'}
      onOpenChange={(o) => setView(o ? 'create-abha' : 'register')}
    />

    <VerifyAbhaDialog
      onProfile={handleProfile}
        open={view === 'verify-abha'}
        onOpenChange={(o) => setView(o ? 'verify-abha' : 'register')}
      />
    </>
  );
}

// ── Select ABHA dialog: create new vs verify existing (inline) ──

function SelectAbhaDialog({
  open,
  onOpenChange,
  onCreate,
  onVerify,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: () => void;
  onVerify: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Link ABHA</DialogTitle>
          <DialogDescription>
            Create a new ABHA for this patient, or verify one they already have.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-1">
             <button
            type="button"
            onClick={onCreate}
            className="flex flex-col items-start gap-2 rounded-lg border border-border bg-surface p-4 text-left transition hover:border-primary hover:bg-primary/5"
          >
            <div className='flex items-center justify-center gap-4'>
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UserPlus className="size-5" />
            </span>
            <div className='flex-col flex justify-center'>
              <span className="font-medium">Create new ABHA</span>
            <span className="text-xs text-on-surface-variant">
              Register a brand-new ABHA using the patient&apos;s Aadhaar and an OTP.
            </span>
            </div>
            </div>
          </button>
         

          <button
            type="button"
            onClick={onVerify}
            className="flex flex-col items-start gap-2 rounded-lg border border-border bg-surface p-4 text-left transition hover:border-primary hover:bg-primary/5"
          >
            <div className='flex items-center justify-center gap-4'>
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Search className="size-5" />
              </span>
              <div className='flex-col flex justify-center'>
                <span className="font-medium">Verify existing ABHA</span>
                <span className="text-xs text-on-surface-variant">
                  Link an ABHA the patient already has, by ABHA number or mobile number.
                </span>
              </div>
            </div>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Patient Type Badge (inline) ────────────────────────────

function PatientTypeBadgeInline({ patientId }: { patientId: string }) {
  const { data } = useQuery({
    queryKey: ['patient-type-check', patientId],
    queryFn: async () => {
      const res = await apiGet<Array<{ appointmentDate: string }>>('/appointments', {
        params: { patientId, status: 'completed', limit: 1 },
      });
      const appointments = res.data ?? [];
      if (appointments.length === 0) return 'new' as const;
      const lastDate = new Date(appointments[0].appointmentDate);
      const days = Math.floor((Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
      return days <= 30 ? ('review' as const) : ('old' as const);
    },
    enabled: !!patientId,
    staleTime: 60_000,
  });

  if (!data) return null;

  const config = {
    new: { label: 'New', className: 'bg-red-100 text-red-700' },
    review: { label: 'Review', className: 'bg-blue-100 text-blue-700' },
    old: { label: 'Old', className: 'bg-purple-100 text-purple-700' },
  }[data];

  return (
    <span className={`inline-flex rounded-full px-1.5 py-0 text-[9px] font-bold ${config.className}`}>
      {config.label}
    </span>
  );
}
