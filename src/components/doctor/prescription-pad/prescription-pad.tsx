'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Stethoscope, Search, Plus, Trash2, Pill, AlertTriangle,
  GripVertical, FlaskConical, ClipboardList, StickyNote,
  UserCheck, CalendarDays, Eye,
  Printer, CheckCircle2, RotateCcw, ChevronDown,
  Clock, Eye as ObservationIcon, Pin, Activity,
} from 'lucide-react';
import { useFormularySearch, useAllergyCheck, usePatientVitals, usePatientDiagnoses, usePrescriptions, useProgressNotes, useDoctorProfile, useCreateProgressNote, useUpdateProgressNote, useCreatePrescription, useUpdatePrescription, useAddDiagnosis, type FormularyDrug, useUpdateDiagnosis, useDeleteDiagnosis } from '@/hooks/use-doctor';
import { useLatestVitals } from '@/hooks/use-nurse';
import { apiGet } from '@/lib/api';
import { RecordVitalsDialog } from '@/components/shared/record-vitals-dialog';
import { useDebounce } from '@/hooks/use-debounce';
import { useValidatePrescriptionQuery, useValidatePrescription, type CdssWarning } from '@/hooks/use-cdss';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { FOLLOW_UP_PRESETS, dateAfterInterval, type FollowUpUnit } from '@/lib/follow-up';
import { cn } from '@/lib/utils';
import { ShieldAlert } from 'lucide-react';
import {
  consultationCompletionSchema,
  defaultFormValues,
  defaultMedicine,
  FREQUENCY_OPTIONS,
  TIMING_OPTIONS,
  DURATION_UNITS,

  CONSULTATION_PIN_SECTIONS,
  CONSULTATION_PIN_SECTION_LABELS,
  getDosageFormBadge,
  getDoseUnitLabel,
  type ConsultationFormData,
  type ConsultationPinSection,
  type MedicineFormData,
} from '../consultation-completion/consultation-completion-schema';
import {
  useConsultationCompletion,
  getConsultationSectionText,
} from '../consultation-completion/use-consultation-completion';
import { VoiceInputButton } from '../voice-input-button';
import { SpecialityInputs } from './speciality-inputs';
import { IcdCodeCombobox } from '@/components/clinical/icd-code-combobox';
import { DiagnosisNameField } from '@/components/clinical/diagnosis-name-field';
import { SmartSuggestionsCard } from '../smart-suggestions-card';
import { QtyCell } from '../prescription-qty-cell';
import { StockTypeBadge } from '@/components/shared/stock-type-badge';
import { formatTemperature, temperatureIn, temperatureUnitLabel, temperatureValue } from '@/lib/vitals-temperature';
import { useTemperatureUnit } from '@/stores/temperature-unit-store';
import { NurseIntakeComplaint } from '@/components/doctor/nurse-intake-complaint';
import { VitalValue } from '@/components/shared/vital-value';
import { useSetChiefComplaint, useCreateVisit } from '@/hooks/use-clinical';
import { create } from 'domain';

/** Build the localStorage key where the consultation draft is stored. */
export function getConsultationDraftKey(appointmentId: string, visitId?: string): string {
  return `consult-draft:${visitId ? `edit:${visitId}` : appointmentId || 'unknown'}`;
}

/** Remove any persisted draft for this appointment / edit session. */
export function clearConsultationDraft(appointmentId: string, visitId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getConsultationDraftKey(appointmentId, visitId));
  } catch {
    /* ignore */
  }
}

export interface TranscriptSections {
  chiefComplaint: string;
  generalExamination: string;
  investigationsSummary: string;
  impression: string;
  advice: string;
  referralNotes: string;
}

interface PrescriptionPadProps {
  patientId: string;
  patientName: string;
  patientAge?: string;
  patientGender?: string;
  patientPhone?: string;
  appointmentId: string;
  /** This encounter's visit, when one is open — carries the nurse's intake complaint. */
  visitId?: string | null;
  doctorProfileId: string;
  doctorUserId: string;
  onComplete?: () => void;
  onBack?: () => void;
  /** Hide the built-in patient header (when page already shows one) */
  hideHeader?: boolean;
  /** Pre-fill the form with existing data (used when editing a completed consultation within 24h) */
  initialValues?: Partial<ConsultationFormData>;
  /** Edit mode: update existing records in-place and don't change appointment status */
  editMode?: {
    visitId: string;
    progressNoteId?: string;
    prescriptionId?: string;
  };
  transcript?: TranscriptSections | null
}

export function PrescriptionPad({
  patientId,
  patientName,
  patientAge,
  patientGender,
  patientPhone,
  appointmentId,
  visitId,
  doctorProfileId,
  doctorUserId,
  onComplete,
  onBack,
  hideHeader,
  initialValues,
  editMode,
  transcript,
}: PrescriptionPadProps) {
  const [tempUnit] = useTemperatureUnit();
  // Draft key — persists in-progress form state across navigation so the
  // doctor doesn't lose work when they hit Back or accidentally unmount.
  const draftKey = useMemo(
    () => getConsultationDraftKey(appointmentId, editMode?.visitId),
    [appointmentId, editMode?.visitId],
  );

  // Lazy read draft from localStorage (runs once on mount). In edit mode
  // we DISCARD the draft so the server prefill is authoritative — the
  // doctor's saved values always win over any stale WIP that might have
  // accumulated from a previous session. For fresh consultations the
  // draft protects against unmount / back-navigation data loss.
  const draft = useMemo<Partial<ConsultationFormData> | null>(() => {
    if (typeof window === 'undefined') return null;
    if (editMode?.visitId) {
      // Editing a saved visit — nuke any leftover draft for this key
      // before it has a chance to override initialValues.
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        /* ignore */
      }
      return null;
    }
    try {
      const raw = window.localStorage.getItem(draftKey);
      return raw ? (JSON.parse(raw) as Partial<ConsultationFormData>) : null;
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, editMode?.visitId]);

  // In edit mode the prefill is the source of truth. For fresh notes the
  // draft protects WIP across unmounts. We also merge seed onto defaults
  // *field-by-field* so that a seed with missing keys (e.g. older API
  // responses) doesn't overwrite sensible defaults with undefined.
  const seed = editMode?.visitId ? initialValues : (draft ?? initialValues);

  // Derive pinned-section toggles from a seed's persisted pins (when editing
  // an existing consultation, the backend returns the pin rows; we surface
  // each row's section as a toggled-on switch in the form).
  const seedPinnedSections: ConsultationPinSection[] =
    Array.isArray(seed?.pinnedSections) && seed!.pinnedSections!.length > 0
      ? (seed!.pinnedSections as ConsultationPinSection[])
      : Array.from(
        new Set(
          (seed?.pins ?? [])
            .map((p: any) => p.dischargeSection as ConsultationPinSection)
            .filter((s: any): s is ConsultationPinSection =>
              CONSULTATION_PIN_SECTIONS.includes(s),
            ),
        ),
      );

  const form = useForm<ConsultationFormData>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(consultationCompletionSchema) as any,
    defaultValues: {
      ...defaultFormValues,
      ...(seed ?? {}),
      diagnoses:
        seed?.diagnoses && seed.diagnoses.length > 0
          ? seed.diagnoses
          : defaultFormValues.diagnoses,
      medicines:
        seed?.medicines && seed.medicines.length > 0
          ? seed.medicines.map((m: any) => ({ ...defaultMedicine, ...m }))
          : defaultFormValues.medicines,
      physicalObservations:
        seed?.physicalObservations && seed.physicalObservations.length > 0
          ? seed.physicalObservations
          : defaultFormValues.physicalObservations,
      investigationsSummary: (seed as any)?.investigationsSummary ?? '',
      pinnedSections: seedPinnedSections,
      pins: defaultFormValues.pins,
    },
  });

  const { register, watch, setValue, formState: { errors } } = form;
  const { submitConsultation, isSubmitting, error: submitError, currentStep } = useConsultationCompletion();

  // Seed the form from the AI voice transcript. The text boxes are uncontrolled
  // (register), so per-field setValue updates state without re-painting them
  // (needed a manual refresh). form.reset re-renders and fills them live. We
  // merge with current values and skip empty AI fields so nothing typed is lost.
  useEffect(() => {
    if (!transcript) return;
    const filled = Object.fromEntries(
      Object.entries(transcript).filter(([, v]) => typeof v === 'string' && v.trim()),
    );
    if (Object.keys(filled).length === 0) return;
    form.reset({ ...form.getValues(), ...filled }, { keepDefaultValues: true });
  }, [transcript, form]);


  const { data: doctorProfile } = useDoctorProfile();

  // Persist form state to localStorage (debounced) so the draft survives
  // Back navigation, remounts, and accidental tab closes.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const subscription = form.watch((value) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          window.localStorage.setItem(draftKey, JSON.stringify(value));
        } catch {
          /* quota / serialization errors — ignore */
        }
      }, 400);
    });
    return () => {
      subscription.unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [form, draftKey]);

  const clearDraft = useCallback(() => {
    if (typeof window === 'undefined') return;
    try { window.localStorage.removeItem(draftKey); } catch { /* ignore */ }
  }, [draftKey]);

  // Section collapse state
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggleSection = (key: string) => setCollapsed((p) => ({ ...p, [key]: !p[key] }));

  // Past data hooks
  const { data: pastVitals } = usePatientVitals(patientId);
  const { data: pastDiagnoses } = usePatientDiagnoses(patientId);
  const { data: pastPrescriptions } = usePrescriptions({ patientId, limit: 5 });
  const { data: pastNotes } = useProgressNotes({ patientId, limit: 5 });
  const { data: latestVitalsResp } = useLatestVitals(patientId);
  const latestVital = (latestVitalsResp as any)?.data ?? null;
  const [recordVitalsOpen, setRecordVitalsOpen] = useState(false);

  const impression = watch('impression') ?? '';
  const investigationsSummary = watch('investigationsSummary') ?? '';
  const pinnedSections = (watch('pinnedSections') ?? []) as ConsultationPinSection[];
  const watchedMeds = (useWatch({ control: form.control, name: 'medicines' }) ?? []) as MedicineFormData[];
  const cdssItems = useMemo(
    () =>
      watchedMeds
        .filter((m) => m?.drugName?.trim())
        .map((m) => ({
          drugName: m.drugName,
          dosage: [m.dose, m.strength].filter(Boolean).join(' ') || m.dosage || undefined,
          frequency: m.frequency || undefined,
          route: m.route || undefined,
        })),
    [watchedMeds],
  );
  const cdssSig = JSON.stringify(cdssItems);
  const debouncedCdssSig = useDebounce(cdssSig, 500);
  const debouncedCdssItems = useMemo(() => {
    try {
      return JSON.parse(debouncedCdssSig) as typeof cdssItems;
    } catch {
      return [] as typeof cdssItems;
    }
  }, [debouncedCdssSig]);
  const { data: cdss } = useValidatePrescriptionQuery(patientId, debouncedCdssItems);
  const cdssBlockers = cdss?.blockers ?? [];
  const cdssWarnings = cdss?.warnings ?? [];
  const validateRx = useValidatePrescription();
  // Sign-time override dialog state — set when every blocker is an
  // overridable interaction contraindication.
  const [cdssOverrideBlockers, setCdssOverrideBlockers] = useState<CdssWarning[] | null>(null);
  const [cdssOverrideReason, setCdssOverrideReason] = useState('');

  const isPinned = useCallback(
    (section: ConsultationPinSection) => pinnedSections.includes(section),
    [pinnedSections],
  );
  const togglePin = useCallback(
    (section: ConsultationPinSection) => {
      const current = (form.getValues('pinnedSections') ?? []) as ConsultationPinSection[];
      const next = current.includes(section)
        ? current.filter((s) => s !== section)
        : [...current, section];
      setValue('pinnedSections', next, { shouldDirty: true });
    },
    [form, setValue],
  );

  // SOAP-letter badge shown next to each section title. Keeps the
  // doctor oriented inside a flat vertical scroll without forcing a
  // tabbed UI. `s/o/a/p` map to the SOAP category each field belongs to.
  const SoapBadge = ({ letter }: { letter: 'S' | 'O' | 'A' | 'P' }) => (
    <span
      className={cn(
        'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold',
        'bg-primary/10 text-primary',
      )}
      title={
        { S: 'Subjective', O: 'Objective', A: 'Assessment', P: 'Plan' }[letter]
      }
    >
      {letter}
    </span>
  );

  // Ids of rows autosave created this session; declared here so doSubmit can
  // depend on them and update (not duplicate) those rows at Finish.
  const [ensuredVisitId, setEnsuredVisitId] = useState<string>();
  const [ensuredProgressNoteId, setEnsuredProgressNoteId] = useState<string>();
  const [ensuredPrescriptionId, setEnsuredPrescriptionId] = useState<string>();

  // ── Handle Submit ──
  const doSubmit = useCallback(async () => {
    try {
      await submitConsultation({
        formData: form.getValues(),
        patientId,
        appointmentId,
        doctorProfileId,
        doctorUserId,
        editMode,
        ensured: { visitId: ensuredVisitId, progressNoteId: ensuredProgressNoteId, prescriptionId: ensuredPrescriptionId }

      });
      clearDraft();
      onComplete?.();
    } catch {
      // error is set in hook
    }
  }, [submitConsultation, form, patientId, appointmentId, doctorProfileId, doctorUserId, editMode, ensuredVisitId, ensuredProgressNoteId, ensuredPrescriptionId, clearDraft, onComplete]);

  const handleFinish = useCallback(async () => {
    const valid = await form.trigger();
    if (!valid) {
      const firstError = Object.values(form.formState.errors)
        .map((e) => (e as { message?: string })?.message)
        .find(Boolean);
      toast.error(firstError || 'Please fix the highlighted fields before signing');
      return;
    }

    // CDSS safety gate — re-validate fresh (never trust a stale "all clear")
    // and hard-block on contraindications: a severe/life-threatening allergy or
    // a contraindicated drug interaction. Interaction contraindications may be
    // overridden with a documented clinical reason; severe allergies may not.
    if (cdssItems.length > 0) {
      try {
        const result = await validateRx.mutateAsync({ patientId, items: cdssItems });
        if (result.blockers.length > 0) {
          if (result.blockers.every((b) => b.overridable)) {
            setCdssOverrideBlockers(result.blockers);
            setCdssOverrideReason('');
            return; // dialog takes over; sign continues via handleOverrideAndSign
          }
          toast.error(
            `Cannot sign — ${result.blockers.length} safety alert${result.blockers.length > 1 ? 's' : ''}: ${result.blockers
              .map((b) => b.message)
              .join('; ')}`,
            { duration: 9000 },
          );
          return;
        }
        // Clean (or warnings only) — persist major findings for the CDSS
        // review dashboard, fire-and-forget.
        if (result.warnings.length > 0) {
          validateRx.mutate({ patientId, items: cdssItems, persist: true });
        }
      } catch {
        // CDSS unavailable — fail open so the consult can still be signed.
      }
    }

    await doSubmit();
  }, [form, patientId, cdssItems, validateRx, doSubmit]);

  // ── CDSS override-and-sign (interaction blockers only) ──
  const handleOverrideAndSign = useCallback(async () => {
    const reason = cdssOverrideReason.trim();
    if (reason.length < 5) {
      toast.error('Override reason must be at least 5 characters');
      return;
    }
    try {
      const result = await validateRx.mutateAsync({
        patientId,
        items: cdssItems,
        persist: true,
        overrideReason: reason,
      });
      if (result.blockers.length > 0) {
        toast.error(
          `Still blocked — ${result.blockers.map((b) => b.message).join('; ')}`,
          { duration: 9000 },
        );
        return;
      }
    } catch {
      // CDSS unavailable — fail open.
    }
    setCdssOverrideBlockers(null);
    await doSubmit();
  }, [cdssOverrideReason, validateRx, patientId, cdssItems, doSubmit]);

  // ── Handle Clear ──
  const handleClear = useCallback(() => {
    form.reset(defaultFormValues);
    clearDraft();
  }, [form, clearDraft]);


  const chiefcomplaintRef = useRef(watch('chiefComplaint'));
  const setChiefComplaint = useSetChiefComplaint();
  const createVisit = useCreateVisit();
  const creatingVisitRef = useRef(false);
  const examinationFindingRef = useRef(watch('generalExamination'))
  const createProgressNote = useCreateProgressNote();
  const updateProgressNote = useUpdateProgressNote();
  const creatingNoteRef = useRef(false);
  const investigationSummaryRef = useRef(watch('investigationsSummary'));
  const impressionRef = useRef(watch('impression'));
  const adviceRef = useRef(watch('advice'));
  const referralRef = useRef(watch('referralNotes'));
  const followUpRef = useRef(JSON.stringify([watch('followUpDate'), watch('followUpNotes')]));

  const chiefComplaintBlur = async () => {
    const text = watch('chiefComplaint') ?? '';
    if (text === chiefcomplaintRef.current) return;
    const visId = visitId ?? editMode?.visitId ?? ensuredVisitId ?? '';
    if (visId) {
      try {
        await setChiefComplaint.mutateAsync({ visitId: visId, text });
        chiefcomplaintRef.current = text;
      } catch (error) {
        toast.error('Error in saving the chief complaint')
      }
    }
    else {
      if (creatingVisitRef.current) return;
      creatingVisitRef.current = true;
      try {
        const visit = await createVisit.mutateAsync({
          patientId,
          doctorId: doctorProfileId,
          appointmentId,
          visitType: 'op',
          visitDate: new Date().toISOString(),
          chiefComplaint: text,
        });
        setEnsuredVisitId(visit.id);
        chiefcomplaintRef.current = text;
      } catch (error) {
        toast.error('Error in saving the chief complaint')
      } finally {
        creatingVisitRef.current = false;
      }
    }
  }

  const saveNote = async () => {
    const visId = visitId ?? editMode?.visitId ?? ensuredVisitId ?? '';
    if (!visId) return;
    const generalExamination = watch('generalExamination') || '';
    const investigations = watch('investigationsSummary') || '';
    const impression = watch('impression') || '';
    const advice = watch('advice') || '';
    const objective = { vitalsSummary: '', generalExamination, investigations } as any;
    const plan = {
      advice,
      followUpDate: watch('followUpDate') || '',
      followUpNotes: watch('followUpNotes') || '',
      referralNotes: watch('referralNotes') || '',
    } as any;
    const impressions = impression || null;
    const noteId = editMode?.progressNoteId ?? ensuredProgressNoteId;

    try {
      if (noteId) {
        await updateProgressNote.mutateAsync({ id: noteId, data: { objective, impressions, plan } });
      } else {
        if (creatingNoteRef.current) return;
        creatingNoteRef.current = true;
        const note = await createProgressNote.mutateAsync({
          visitId: visId,
          patientId,
          content: generalExamination || investigations || impression || advice || 'Consultation in progress',
          objective,
          impressions,
          plan,
        });
        setEnsuredProgressNoteId(note.id);
      }
      examinationFindingRef.current = generalExamination;
      investigationSummaryRef.current = investigations;
      impressionRef.current = impression;
      adviceRef.current = advice;
    } catch (error) {
      toast.error('Error in saving consultation notes')
    } finally {
      creatingNoteRef.current = false;
    }
  }

  const examinationFindingBlur = async () => {
    if ((watch('generalExamination') ?? '') === examinationFindingRef.current) return;
    await saveNote();
  }

  const investigationsSummaryBlur = async () => {
    if ((watch('investigationsSummary') ?? '') === investigationSummaryRef.current) return;
    await saveNote();
  }

  const impressionBlur = async () => {
    if ((watch('impression') ?? '') === impressionRef.current) return;
    await saveNote();
  }

  const adviceBlur = async () => {
    if ((watch('advice') ?? '') === adviceRef.current) return;
    await saveNote();
  }

  const referralBlur = async () => {
    if ((watch('referralNotes') ?? '') === referralRef.current) return;
    referralRef.current = watch('referralNotes') ?? '';
    await saveNote();
  }

  const followUpBlur = async () => {
    const snap = JSON.stringify([watch('followUpDate'), watch('followUpNotes')]);
    if (snap === followUpRef.current) return;
    followUpRef.current = snap;
    await saveNote();
  }


  return (
    <div className="bg-background">
      {/* ── Patient Header (only if not hidden by parent page) ── */}
      {!hideHeader && (
        <div className="flex items-center gap-4 px-5 py-3 border-b bg-card sticky top-0 z-20 rounded-t-xl">
          {onBack && (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onBack}>
              <ChevronDown className="h-4 w-4 rotate-90" />
            </Button>
          )}
          <div className="flex items-center gap-3 flex-1">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              <span className="text-sm font-bold text-primary">
                {patientName?.charAt(0)?.toUpperCase() || 'P'}
              </span>
            </div>
            <div>
              <h2 className="text-sm font-bold">{patientName}</h2>
              <p className="text-xs text-muted-foreground">
                {[patientAge, patientGender, patientPhone].filter(Boolean).join(' | ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── CDSS override dialog (interaction blockers only) ── */}
      <Dialog
        open={!!cdssOverrideBlockers}
        onOpenChange={(open) => { if (!open) setCdssOverrideBlockers(null); }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-error" />
              Contraindicated interaction — override?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <ul className="rounded-lg bg-error/10 border border-error/30 p-3 space-y-1.5">
              {(cdssOverrideBlockers ?? []).map((b, i) => (
                <li key={i} className="text-xs text-error font-medium">{b.message}</li>
              ))}
            </ul>
            <div>
              <label className="text-xs font-medium">Clinical justification *</label>
              <Textarea
                value={cdssOverrideReason}
                onChange={(e) => setCdssOverrideReason(e.target.value)}
                placeholder="Why is it clinically appropriate to proceed despite this interaction?"
                rows={3}
              />
              <p className="text-[10px] text-muted-foreground mt-1">
                The override is recorded on the CDSS dashboard with your name, reason and time.
                Severe allergies can never be overridden.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCdssOverrideBlockers(null)}>
              Go back and change drugs
            </Button>
            <Button
              variant="destructive"
              disabled={validateRx.isPending || cdssOverrideReason.trim().length < 5}
              onClick={handleOverrideAndSign}
            >
              Override & sign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Sections (SOAP flow top → bottom) ── */}
      <div className="space-y-4 pb-4">
        {/* ─── S · Subjective ─── */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pt-1">
            <SoapBadge letter="S" />
            <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant font-semibold">
              Subjective · what the patient reports
            </span>
          </div>
          <PadSection
            icon={<Stethoscope className="h-4 w-4" />}
            title="Chief Complaints"
            badge="Symptoms"
            collapsed={collapsed.symptoms}
            onToggle={() => toggleSection('symptoms')}
            color="text-primary-container"
            actions={
              <div onClick={(e) => e.stopPropagation()} className="contents">
                {(setChiefComplaint.isPending || createVisit.isPending) ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                    Saving…
                  </span>
                ) : (setChiefComplaint.isSuccess || createVisit.isSuccess) ? (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
                    Saved
                  </span>
                ) : null}
                <PinToggle
                  pinned={isPinned('chief_complaint')}
                  onToggle={() => togglePin('chief_complaint')}
                  sectionLabel="Chief Complaints"
                />
                <VoiceInputButton
                  value={watch('chiefComplaint') ?? ''}
                  onChange={(v) => setValue('chiefComplaint', v, { shouldDirty: true })}
                  fieldLabel="Chief Complaints"
                />
              </div>
            }
          >
            <NurseIntakeComplaint
              visitId={visitId ?? editMode?.visitId}
              currentValue={watch('chiefComplaint') ?? ''}
              onUse={(text) => setValue('chiefComplaint', text, { shouldDirty: true })}
              className="mb-2"
            />
            <textarea
              {...register('chiefComplaint')}
              onBlur={(e) => { register('chiefComplaint').onBlur(e); chiefComplaintBlur() }}
              placeholder="e.g. Fever × 3 days, dry cough, fatigue · chronology, severity, related history…"
              rows={6}
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 resize-y"
            />
            {errors.chiefComplaint && (
              <p className="text-xs text-error mt-1">{errors.chiefComplaint.message}</p>
            )}
          </PadSection>

        </div>

        {/* ─── O · Objective ─── */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pt-1">
            <SoapBadge letter="O" />
            <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant font-semibold">
              Objective · what you measure & observe
            </span>
          </div>
          {/* VITALS — latest reading (nurse or doctor) + inline capture */}
          <PadSection
            icon={<Activity className="h-4 w-4" />}
            title="Vital Signs"
            badge={latestVital ? 'Latest' : 'None yet'}
            collapsed={false}
            onToggle={() => { }}
            color="text-secondary"
          >
            <div className="flex flex-wrap items-center gap-2">
              {latestVital ? (
                // Chips rather than one joined string, so an out-of-range
                // reading can be marked. These are the numbers the doctor
                // reads while consulting; they were plain text.
                [
                  latestVital.bloodPressureSystolic && latestVital.bloodPressureDiastolic ? (
                    <span key="bp" className="inline-flex items-baseline gap-0.5">
                      BP&nbsp;
                      <VitalValue vitalKey="bloodPressureSystolic" value={latestVital.bloodPressureSystolic} />
                      <span className="text-muted-foreground">/</span>
                      <VitalValue vitalKey="bloodPressureDiastolic" value={latestVital.bloodPressureDiastolic} />
                    </span>
                  ) : null,
                  (latestVital.pulseRate ?? latestVital.heartRate) ? (
                    <span key="pulse">
                      Pulse <VitalValue vitalKey="pulseRate" value={latestVital.pulseRate ?? latestVital.heartRate} />
                    </span>
                  ) : null,
                  latestVital.temperature ? (
                    <span key="temp">
                      Temp <VitalValue vitalKey="temperature" value={latestVital.temperature} showUnit />
                    </span>
                  ) : null,
                  latestVital.respiratoryRate ? (
                    <span key="rr">
                      RR <VitalValue vitalKey="respiratoryRate" value={latestVital.respiratoryRate} />
                    </span>
                  ) : null,
                  latestVital.oxygenSaturation ? (
                    <span key="spo2">
                      SpO₂ <VitalValue vitalKey="oxygenSaturation" value={latestVital.oxygenSaturation} showUnit />
                    </span>
                  ) : null,
                  // Blood sugar has no single adult normal worth asserting —
                  // fasting and post-meal are judged differently — so it is
                  // shown without a flag rather than flagged wrongly.
                  latestVital.bloodSugar ? <span key="bgl">BGL {latestVital.bloodSugar}</span> : null,
                ]
                  .filter(Boolean)
                  .map((chip, i) => (
                    <span
                      key={i}
                      className="rounded-md bg-muted px-2 py-1 font-label text-xs font-semibold"
                    >
                      {chip}
                    </span>
                  ))
              ) : (
                <span className="font-label text-xs text-muted-foreground">
                  No vitals recorded for this patient yet.
                </span>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-auto h-7 gap-1 text-[11px]"
                onClick={() => setRecordVitalsOpen(true)}
              >
                <Plus className="h-3 w-3" />
                Record Vitals
              </Button>
            </div>
          </PadSection>

          <RecordVitalsDialog
            open={recordVitalsOpen}
            onOpenChange={setRecordVitalsOpen}
            patientId={patientId}
            appointmentId={appointmentId}
            visitId={editMode?.visitId}
          />

          {/* PHYSICAL OBSERVATIONS */}
          {/* <PadSection
              icon={<ObservationIcon className="h-4 w-4" />}
              title="Physical Observations"
              badge="Catalog"
              collapsed={collapsed.physObs}
              onToggle={() => toggleSection('physObs')}
              color="text-primary-container"
            >
              <PhysicalObservationsPicker
                value={physicalObservations}
                onChange={(next) => setValue('physicalObservations', next, { shouldDirty: true })}
              />
            </PadSection> */}

          {/* EXAMINATION FINDINGS */}
          <PadSection
            icon={<Search className="h-4 w-4" />}
            title="Examination Findings"
            badge="O/E"
            collapsed={collapsed.exam}
            onToggle={() => toggleSection('exam')}
            color="text-primary"
            actions={
              <div onClick={(e) => e.stopPropagation()} className="contents">
                <PinToggle
                  pinned={isPinned('examination')}
                  onToggle={() => togglePin('examination')}
                  sectionLabel="Examination Findings"
                />
                <div onClick={(e) => e.stopPropagation()} className="contents">
                  {(updateProgressNote.isPending || createProgressNote.isPending) ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                      Saving…
                    </span>
                  ) : (updateProgressNote.isSuccess || createProgressNote.isSuccess) ? (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
                      Saved
                    </span>
                  ) : null}
                </div>
              </div>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-1 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-muted-foreground">General Examination</label>
                  <VoiceInputButton
                    value={watch('generalExamination') ?? ''}
                    onChange={(v) => setValue('generalExamination', v, { shouldDirty: true })}
                    fieldLabel="General Examination"
                  />
                </div>
                <textarea
                  {...register('generalExamination')}
                  onBlur={(e) => { register('generalExamination').onBlur(e); examinationFindingBlur(); }}
                  placeholder="General appearance, consciousness, pallor, icterus..."
                  rows={3}
                  className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 resize-none"
                />
              </div>
            </div>
          </PadSection>

          {/* LAB INVESTIGATIONS — short narrative summary; real orders are
                placed via Order Lab / Order Imaging in the top bar. */}
          <PadSection
            icon={<FlaskConical className="h-4 w-4" />}
            title="Investigations Summary"
            collapsed={collapsed.lab}
            onToggle={() => toggleSection('lab')}
            color="text-tertiary"
            actions={
              <div onClick={(e) => e.stopPropagation()} className="contents">
                <PinToggle
                  pinned={isPinned('investigation')}
                  onToggle={() => togglePin('investigation')}
                  sectionLabel="Investigations Summary"
                />
                <VoiceInputButton
                  value={investigationsSummary}
                  onChange={(v) =>
                    setValue('investigationsSummary', v, { shouldDirty: true })
                  }
                  fieldLabel="Investigations Summary"
                />
              </div>
            }
          >
            <textarea
              value={investigationsSummary}
              onChange={(e) =>
                setValue('investigationsSummary', e.target.value, { shouldDirty: true })
              }
              onBlur={(e) => { register('investigationsSummary').onBlur(e); investigationsSummaryBlur }}
              placeholder="Notable labs / imaging already done — key results, dates, who interpreted…"
              rows={3}
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 resize-y"
            />
            <p className="text-xs text-muted-foreground mt-2">
              Use <strong>Order Lab</strong> / <strong>Order Imaging</strong> in the top bar to
              place new orders — they flow back into the Orders panel.
            </p>
          </PadSection>

        </div>

        {/* ─── A · Assessment ─── */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pt-1">
            <SoapBadge letter="A" />
            <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant font-semibold">
              Assessment · diagnosis & clinical judgement
            </span>
          </div>
          <DiagnosisSection
            form={form}
            patientId={patientId}
            visitId={visitId ?? editMode?.visitId ?? ensuredVisitId ?? ''}
            doctorProfileId={doctorProfileId}
            appointmentId={appointmentId}
            onVisitCreated={setEnsuredVisitId}
            pinSlot={
              <PinToggle
                pinned={isPinned('diagnosis')}
                onToggle={() => togglePin('diagnosis')}
                sectionLabel="Diagnosis"
              />
            }
          />

          <PadSection
            icon={<StickyNote className="h-4 w-4" />}
            title="Impression"
            badge="Clinical Note"
            collapsed={collapsed.impression}
            onToggle={() => toggleSection('impression')}
            color="text-secondary"
            actions={
              <div onClick={(e) => e.stopPropagation()} className="contents">
                <PinToggle
                  pinned={isPinned('impression')}
                  onToggle={() => togglePin('impression')}
                  sectionLabel="Impression"
                />
                {(updateProgressNote.isPending || createProgressNote.isPending) ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                    Saving…
                  </span>
                ) : (updateProgressNote.isSuccess || createProgressNote.isSuccess) ? (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
                    Saved
                  </span>
                ) : null}
                <VoiceInputButton
                  value={impression}
                  onChange={(v) => setValue('impression', v, { shouldDirty: true })}
                  fieldLabel="Impression"
                />
              </div>
            }
          >
            <textarea
              value={impression}
              onChange={(e) => setValue('impression', e.target.value, { shouldDirty: true })}
              onBlur={impressionBlur}
              placeholder="Clinical impression — serves as the official narrative note…"
              rows={4}
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 resize-y"
            />
          </PadSection>

        </div>

        {/* ─── P · Plan ─── */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pt-1">
            <SoapBadge letter="P" />
            <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant font-semibold">
              Plan · treatment, advice & next steps
            </span>
          </div>
          {/* AI Smart Suggestions sit at the top of P so the doctor can use
               them to guide treatment/next-step choices below. */}
          <div className="rounded-xl border bg-card p-3">
            <SmartSuggestionsCard
              buildInput={() => ({
                chiefComplaints: watch('chiefComplaint') || undefined,
                presentIllness: watch('generalExamination') || undefined,
                vitalsSummary: (() => {
                  // Latest reading on file, whoever recorded it.
                  const v = latestVital;
                  if (!v) return undefined;
                  const parts: string[] = [];
                  if (v.bloodPressureSystolic && v.bloodPressureDiastolic)
                    parts.push(`BP ${v.bloodPressureSystolic}/${v.bloodPressureDiastolic}`);
                  const hr = v.pulseRate ?? v.heartRate;
                  if (hr) parts.push(`HR ${hr}`);
                  if (v.temperature) parts.push(`T ${formatTemperature(v.temperature, tempUnit)}`);
                  if (v.respiratoryRate) parts.push(`RR ${v.respiratoryRate}`);
                  if (v.oxygenSaturation) parts.push(`SpO2 ${v.oxygenSaturation}%`);
                  return parts.join(' · ') || undefined;
                })(),
                /* physicalObservations: physicalObservations.map((po) => ({
                  value: po.value,
                  system: po.system,
                })), */
                diagnosis: (watch('diagnoses') ?? [])
                  .map((d: any) => d.diagnosisName)
                  .filter(Boolean)
                  .join(', ') || undefined,
                medications: (watch('medicines') ?? [])
                  .map((m: any) => m.drugName)
                  .filter(Boolean)
                  .join(', ') || undefined,
                advice: watch('advice') || undefined,
              })}
              onAdopt={(s) => {
                const current = watch('advice') ?? '';
                const next = current ? `${current}\n- ${s}` : `- ${s}`;
                setValue('advice', next, { shouldDirty: true });
              }}
            />
          </div>

          <CdssSafetyPanel warnings={cdssWarnings} blockers={cdssBlockers} />

          <MedicationsSection form={form} patientId={patientId} visitId={visitId ?? editMode?.visitId ?? ensuredVisitId} doctorProfileId={doctorProfileId} appointmentId={appointmentId} prescriptionId={editMode?.prescriptionId} onPrescriptionCreated={setEnsuredPrescriptionId} onVisitCreated={setEnsuredVisitId} />

          <PadSection
            icon={<StickyNote className="h-4 w-4" />}
            title="Notes for Patient"
            badge="Treatment / Surgical / Other"
            collapsed={collapsed.notes}
            onToggle={() => toggleSection('notes')}
            color="text-primary"
            actions={
              <div onClick={(e) => e.stopPropagation()} className="contents">
                <PinToggle
                  pinned={isPinned('advice')}
                  onToggle={() => togglePin('advice')}
                  sectionLabel="Notes / Advice"
                />
                {(updateProgressNote.isPending || createProgressNote.isPending) ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                    Saving…
                  </span>
                ) : (updateProgressNote.isSuccess || createProgressNote.isSuccess) ? (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
                    Saved
                  </span>
                ) : null}
                <VoiceInputButton
                  value={watch('advice') ?? ''}
                  onChange={(v) => setValue('advice', v, { shouldDirty: true })}
                  fieldLabel="Notes / Advice"
                />
              </div>
            }
          >
            <textarea
              {...register('advice')}
              onBlur={(e) => { register('advice').onBlur(e); adviceBlur(); }}
              placeholder="Add notes…"
              rows={4}
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 resize-y"
            />
          </PadSection>

          <FollowUpSection
            form={form}
            onFieldBlur={followUpBlur}
            saving={updateProgressNote.isPending || createProgressNote.isPending}
            saved={updateProgressNote.isSuccess || createProgressNote.isSuccess}
            pinSlot={
              <PinToggle
                pinned={isPinned('follow_up')}
                onToggle={() => togglePin('follow_up')}
                sectionLabel="Follow-up"
              />
            }
          />

          <PadSection
            icon={<UserCheck className="h-4 w-4" />}
            title="Refer to a Doctor"
            collapsed={collapsed.refer}
            onToggle={() => toggleSection('refer')}
            color="text-tertiary"
            actions={
              <div onClick={(e) => e.stopPropagation()} className="contents">
                {(updateProgressNote.isPending || createProgressNote.isPending) ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                    Saving…
                  </span>
                ) : (updateProgressNote.isSuccess || createProgressNote.isSuccess) ? (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
                    Saved
                  </span>
                ) : null}
                <VoiceInputButton
                  value={watch('referralNotes') ?? ''}
                  onChange={(v) => setValue('referralNotes', v, { shouldDirty: true })}
                  fieldLabel="Referral"
                />
              </div>
            }
          >
            <textarea
              {...register('referralNotes')}
              onBlur={(e) => { register('referralNotes').onBlur(e); referralBlur(); }}
              placeholder="Start typing doctor name or speciality / Add referral notes…"
              rows={2}
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 resize-none"
            />
          </PadSection>

          {/* Consultation Summary roll-up — surfaces every pinned section
                so the doctor can audit what the patient will actually see. */}
          <ConsultationSummaryPreview
            pinnedSections={pinnedSections}
            form={form}
          />

          {doctorProfile?.specialty && (
            <SpecialityInputs speciality={doctorProfile.specialty} visitId={visitId ?? undefined} />
          )}
        </div>
      </div>

      {/* ── Sticky Bottom Action Bar ── */}
      <div className="sticky bottom-0 z-20 flex items-center gap-3 px-4 py-3 border-t bg-card/95 backdrop-blur-sm rounded-b-xl">
        <Button variant="ghost" size="sm" onClick={handleClear} className="text-muted-foreground">
          <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
          Clear
        </Button>
        <Button variant="outline" size="sm">
          <Eye className="h-3.5 w-3.5 mr-1.5" />
          Preview
        </Button>

        <div className="flex-1" />

        {submitError && (
          <span className="text-xs text-error mr-2">{submitError}</span>
        )}
        {isSubmitting && (
          <span className="text-xs text-muted-foreground mr-2">{currentStep}</span>
        )}

        <Button variant="outline" size="sm">
          <Printer className="h-3.5 w-3.5 mr-1.5" />
          Print
        </Button>
        <Button
          size="sm"
          className="gap-1.5 bg-primary hover:bg-primary/90 min-w-[160px]"
          onClick={handleFinish}
          disabled={isSubmitting}
        >
          <CheckCircle2 className="h-4 w-4" />
          {isSubmitting ? 'Saving...' : editMode ? 'Save Changes' : 'Finish Prescription'}
        </Button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// Pin toggle — used inside section headers to flag a section
// as "include in the Consultation Summary the patient sees"
// ═══════════════════════════════════════════════════════════

function PinToggle({
  pinned,
  onToggle,
  sectionLabel,
}: {
  pinned: boolean;
  onToggle: () => void;
  sectionLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      title={
        pinned
          ? `Pinned to consultation summary — click to unpin`
          : `Pin "${sectionLabel}" to consultation summary`
      }
      aria-pressed={pinned}
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-all border',
        pinned
          ? 'bg-primary/10 text-primary border-primary/30 hover:bg-primary/15'
          : 'border-transparent text-muted-foreground hover:bg-muted hover:text-primary',
      )}
    >
      <Pin
        className={cn(
          'h-3.5 w-3.5 transition-transform',
          pinned ? 'fill-current rotate-0' : '-rotate-45',
        )}
      />
      {pinned ? 'Pinned' : 'Pin'}
    </button>
  );
}

// ═══════════════════════════════════════════════════════════
// Section wrapper component (eka.care-style card)
// ═══════════════════════════════════════════════════════════

function PadSection({
  icon,
  title,
  badge,
  children,
  collapsed,
  onToggle,
  color = 'text-primary',
  actions,
}: {
  icon: React.ReactNode;
  title: string;
  badge?: string;
  children: React.ReactNode;
  collapsed?: boolean;
  onToggle?: () => void;
  color?: string;
  actions?: React.ReactNode;

}) {
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div
        className="flex items-center gap-2 px-4 py-3 cursor-pointer select-none hover:bg-muted/30 transition-colors"
        onClick={onToggle}
      >
        <div className={cn('shrink-0', color)}>{icon}</div>
        <h3 className="text-sm font-bold flex-1">{title}</h3>
        {badge && (
          <Badge variant="secondary" className="text-[10px] font-medium">
            {badge}
          </Badge>
        )}
        {actions}
        {onToggle && (
          <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', collapsed && '-rotate-90')} />
        )}
      </div>
      {!collapsed && (
        <div className="px-4 pb-4">
          {children}
        </div>
      )}
    </div>
  );
}


// ═══════════════════════════════════════════════════════════
// Diagnosis Section (with ICD-10 badge)
// ═══════════════════════════════════════════════════════════

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function DiagnosisSection({ form, pinSlot, visitId, patientId, doctorProfileId, appointmentId, onVisitCreated }: { form: any; pinSlot?: React.ReactNode, visitId: string, patientId: string, doctorProfileId?: string, appointmentId?: string, onVisitCreated?: (id: string) => void }) {
  const { register, control, formState: { errors } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'diagnoses' });

  const addDiagnosis = useAddDiagnosis();
  const updateDiagnosis = useUpdateDiagnosis();
  const deleteDDiagnosis = useDeleteDiagnosis();
  const createVisit = useCreateVisit();
  const diagnosisRef = useRef(JSON.stringify(form.watch('diagnoses') ?? []));

  const diagnosisBlur = async () => {
    const current = JSON.stringify(form.watch('diagnoses') ?? []);
    if (current === diagnosisRef.current) return;
    const rows = ((form.watch('diagnoses') ?? []) as { icdCode?: string; diagnosisName?: string; diagnosisType?: 'primary' | 'secondary' | 'differential' }[])
      .filter((d) => d.diagnosisName && d.diagnosisName.trim());
    try {
      // No visit yet (fresh consult) — create it inline, then save diagnoses to it.
      let vId = visitId;
      if (!vId) {
        if (rows.length === 0) return; // nothing to save, don't create an empty visit
        const v = await createVisit.mutateAsync({
          patientId,
          doctorId: doctorProfileId,
          appointmentId,
          visitType: 'op',
          visitDate: new Date().toISOString(),
        } as any);
        vId = v.id;
        onVisitCreated?.(v.id);
      }
      const existing = await apiGet<Array<{ id: string }>>('/clinical/diagnoses', {
        params: { visitId: vId, limit: 100 },
      });
      for (const d of existing.data ?? []) {
        await deleteDDiagnosis.mutateAsync({ id: d.id, patientId });
      }
      for (const row of rows) {
        await addDiagnosis.mutateAsync({
          patientId,
          visitId: vId,
          code: row.icdCode || undefined,
          description: row.diagnosisName!.trim(),
          type: row.diagnosisType,
        });
      }
      diagnosisRef.current = current;
    } catch (error) {
      toast.error('Error in saving diagnosis');
    }
  };

  return (
    // `overflow-hidden` is safe here: the ICD-10 suggestions under each
    // diagnosis field are portalled to the body, so this card cannot clip them.
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3">
        <ClipboardList className="h-4 w-4 text-error shrink-0" />
        <h3 className="text-sm font-bold flex-1">Diagnosis</h3>
        {addDiagnosis.isPending ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
            Saving…
          </span>
        ) : addDiagnosis.isSuccess ? (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
            Saved
          </span>
        ) : null}
        <Badge variant="secondary" className="text-[10px] font-medium">ICD-10</Badge>
        {pinSlot}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 text-xs gap-1"
          onClick={() => append({ icdCode: '', diagnosisName: '', diagnosisType: 'secondary' })}
        >
          <Plus className="h-3 w-3" /> Add
        </Button>
      </div>
      <div className="px-4 pb-4 space-y-2" onBlur={diagnosisBlur}>
        {errors.diagnoses?.message && (
          <p className="text-xs text-error">{errors.diagnoses.message}</p>
        )}
        {fields.map((field, index) => (
          <div key={field.id} className="flex items-center gap-2">
            {/* Search by CODE. Searching by NAME is the field beside it, which
                is what a doctor actually reaches for. */}
            <IcdCodeCombobox
              triggerSize="sm"
              className="w-40 shrink-0"
              value={form.watch(`diagnoses.${index}.icdCode`) || null}
              onSelect={(icd) => {
                form.setValue(`diagnoses.${index}.icdCode`, icd?.code ?? '');
                if (icd) form.setValue(`diagnoses.${index}.diagnosisName`, icd.title);
              }}
              placeholder="ICD code"
            />
            <DiagnosisNameField form={form} index={index} />
            <select
              className="flex h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/30 w-28 shrink-0"
              {...register(`diagnoses.${index}.diagnosisType`)}
            >
              <option value="primary">Primary</option>
              <option value="secondary">Secondary</option>
              <option value="differential">Differential</option>
            </select>
            {fields.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-error"
                onClick={() => remove(index)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// CDSS Safety Panel — allergy / interaction / dosage alerts
// ═══════════════════════════════════════════════════════════

const CDSS_KIND_LABEL: Record<string, string> = {
  allergy: 'Allergy',
  interaction: 'Interaction',
  dosage: 'Dosage',
  recall: 'Recall',
};

function CdssSafetyPanel({ warnings, blockers }: { warnings: CdssWarning[]; blockers: CdssWarning[] }) {
  if (warnings.length === 0 && blockers.length === 0) return null;

  return (
    <div className="space-y-2">
      {blockers.length > 0 && (
        <div className="rounded-xl border border-error/40 bg-error/10 overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-2 border-b border-error/20">
            <ShieldAlert className="h-4 w-4 text-error shrink-0" />
            <h3 className="text-sm font-bold text-error flex-1">
              Prescribing blocked — {blockers.length} contraindication{blockers.length !== 1 ? 's' : ''}
            </h3>
          </div>
          <ul className="px-4 py-2 space-y-1.5">
            {blockers.map((b, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <Badge className="bg-error/15 text-error border-error/30 shrink-0 text-[10px]">
                  {CDSS_KIND_LABEL[b.kind] ?? b.kind}
                </Badge>
                <div className="min-w-0">
                  <p className="font-medium text-error">{b.message}</p>
                  {b.detail && <p className="text-[11px] text-error/80">{b.detail}</p>}
                </div>
              </li>
            ))}
          </ul>
          <p className="px-4 pb-2 text-[11px] text-error/80">
            {blockers.some((b) => b.overridable)
              ? 'Remove or change the flagged drug(s). Interaction contraindications may be overridden at sign time with a documented clinical reason; severe allergies cannot.'
              : 'Remove or change the flagged drug(s) — the consultation can’t be signed while a contraindication stands.'}
          </p>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-2 border-b border-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <h3 className="text-sm font-bold text-amber-800 flex-1">
              {warnings.length} clinical warning{warnings.length !== 1 ? 's' : ''} — review before signing
            </h3>
          </div>
          <ul className="px-4 py-2 space-y-1.5">
            {warnings.map((w, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <Badge
                  variant="outline"
                  className={cn(
                    'shrink-0 text-[10px] capitalize',
                    w.severity === 'major'
                      ? 'border-amber-400 text-amber-700'
                      : 'border-muted-foreground/30 text-muted-foreground',
                  )}
                >
                  {CDSS_KIND_LABEL[w.kind] ?? w.kind}
                </Badge>
                <div className="min-w-0">
                  <p className="font-medium text-amber-900">{w.message}</p>
                  {w.detail && <p className="text-[11px] text-amber-700">{w.detail}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// Medications Section (inline table)
// ═══════════════════════════════════════════════════════════

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function MedicationsSection({ form, patientId, visitId, doctorProfileId, appointmentId, prescriptionId, onPrescriptionCreated, onVisitCreated }: { form: any; patientId: string; visitId?: string; doctorProfileId?: string; appointmentId?: string; prescriptionId?: string; onPrescriptionCreated?: (id: string) => void; onVisitCreated?: (id: string) => void }) {
  const { control, watch, setValue } = form;
  const medicines = watch('medicines');
  const { fields, append, remove } = useFieldArray({ control, name: 'medicines' });

  const createPrescription = useCreatePrescription();
  const updatePrescription = useUpdatePrescription();
  const createVisit = useCreateVisit();
  const [ensuredPrescriptionId, setEnsuredPrescriptionId] = useState<string>();
  const medicationsRef = useRef(JSON.stringify(watch('medicines') ?? []));

  const medicationsBlur = async () => {
    const current = JSON.stringify(watch('medicines') ?? []);
    if (current === medicationsRef.current) return;

    // Build items from the current medicine rows (drop blank rows; fall back
    // to safe values for the backend's required dosage/frequency).
    const items = ((watch('medicines') ?? []) as MedicineFormData[])
      .filter((m) => m.drugName && m.drugName.trim())
      .map((m) => ({
        drugId: m.drugId || undefined,
        drugName: m.drugName.trim(),
        dosage: m.dose || m.strength || m.dosage || '1',
        frequency: m.frequency || 'As directed',
        duration: m.durationValue ? `${m.durationValue} ${m.durationUnit || ''}`.trim() : undefined,
        route: m.route || 'oral',
        instructions: m.instructions || undefined,
        quantity: typeof m.quantity === 'number' && m.quantity > 0 ? Math.round(m.quantity) : undefined,
      })) as any[];
    if (items.length === 0) return;

    try {
      // No visit yet (fresh consult) — create it inline, then save the Rx to it.
      let vId = visitId;
      if (!vId) {
        const v = await createVisit.mutateAsync({
          patientId,
          doctorId: doctorProfileId,
          appointmentId,
          visitType: 'op',
          visitDate: new Date().toISOString(),
        } as any);
        vId = v.id;
        onVisitCreated?.(v.id);
      }

      const rxId = prescriptionId ?? ensuredPrescriptionId;
      if (rxId) {
        await updatePrescription.mutateAsync({ id: rxId, items });
      } else {
        const rx = await createPrescription.mutateAsync({
          patientId,
          doctorId: doctorProfileId ?? '',
          visitId: vId,
          items,
        });
        setEnsuredPrescriptionId(rx.id);
        onPrescriptionCreated?.(rx.id);
      }
      medicationsRef.current = current;
    } catch (error) {
      toast.error('Error in saving medications');
    }
  };

  const [drugSearch, setDrugSearch] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const debouncedSearch = useDebounce(drugSearch, 100);
  const { data: formularyResults } = useFormularySearch(debouncedSearch);

  // A drug already on the prescription used to be filtered OUT of the search
  // results, so the doctor could not add it a second time — and worse, could
  // not find it at all, which reads as "this drug does not exist" rather than
  // "you already have it".
  //
  // The same medicine legitimately appears twice with different frequencies: a
  // STAT dose now plus the regular course from tonight. Nothing downstream
  // objected — PrescriptionItem has no uniqueness constraint, and eMAR
  // generates schedules per ITEM, so two lines produce two independent
  // schedules. The block was only ever in this filter.
  //
  // Results are no longer filtered; they are marked instead, so adding a second
  // line is a deliberate act rather than an accident.
  const filteredResults = formularyResults ?? [];
  const isAlreadyAdded = (d: FormularyDrug) =>
    d.id != null && medicines.some((m: MedicineFormData) => m.drugId === d.id);

  // Two lines of the same medicine are legitimate when the frequencies differ —
  // a STAT dose alongside the regular course. Two lines at the SAME frequency
  // are a double dose, which is the thing that made hiding the drug feel safe
  // in the first place. Now that the search allows it, name it explicitly.
  //
  // Matched on the formulary id where there is one, and on the trimmed name
  // otherwise, so free-text lines are covered too.
  const duplicateDoseNames = useMemo(() => {
    const seen = new Map<string, number>();
    const dupes = new Set<string>();
    for (const m of (medicines ?? []) as MedicineFormData[]) {
      const name = (m.drugName ?? '').trim();
      if (!name) continue;
      // A blank frequency is still being filled in — warning then would fire at
      // every doctor mid-edit, which is how a warning gets ignored.
      const freq = (m.frequency ?? '').trim().toLowerCase();
      if (!freq) continue;
      const key = `${m.drugId ?? name.toLowerCase()}|${freq}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
      if ((seen.get(key) ?? 0) > 1) dupes.add(name);
    }
    return Array.from(dupes);
  }, [medicines]);

  const handleSelectDrug = useCallback((drug: FormularyDrug) => {
    append({
      ...defaultMedicine,
      // Catalog-only drugs (source 'master') have no formulary id → leave
      // drugId unset so the item is saved as free-text.
      drugId: drug.id ?? undefined,
      drugName: drug.drugName,
      genericName: drug.genericName || '',
      dosageForm: drug.dosageForm || '',
      strength: drug.strength || '',
      dosage: drug.strength || '',
    });
    setDrugSearch('');
    setShowDropdown(false);
  }, [append]);

  const handleAddCustom = useCallback(() => {
    if (!drugSearch.trim()) return;
    append({ ...defaultMedicine, drugName: drugSearch.trim() });
    setDrugSearch('');
    setShowDropdown(false);
  }, [drugSearch, append]);

  const updateField = useCallback(
    (index: number, field: keyof MedicineFormData, value: any) => {
      setValue(`medicines.${index}.${field}` as any, value, { shouldDirty: true });
    },
    [setValue],
  );

  return (
    // No `overflow-hidden` here — it would clip the drug-search dropdown that
    // renders absolutely below the search input at the bottom of this card.
    <div className="rounded-xl border bg-card">
      <div className="flex items-center gap-2 px-4 py-3">
        <Pill className="h-4 w-4 text-error shrink-0" />
        <h3 className="text-sm font-bold flex-1">Medications</h3>
        {(createPrescription.isPending || updatePrescription.isPending) ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
            Saving…
          </span>
        ) : (createPrescription.isSuccess || updatePrescription.isSuccess) ? (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
            Saved
          </span>
        ) : null}
        <span className="text-xs text-muted-foreground">{fields.length} medicine{fields.length !== 1 ? 's' : ''}</span>
      </div>

      <div className="px-4 pb-4 space-y-3">
        {/* Medication table */}
        {fields.length > 0 && (
          <div className="rounded-lg border overflow-hidden" onBlur={medicationsBlur}>
            <div className="grid grid-cols-[minmax(160px,2fr)_90px_95px_105px_95px_64px_1fr_32px] gap-0 border-b bg-muted/50 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              <div className="px-3 py-2">Medicine</div>
              <div className="px-2 py-2" title="Units taken per intake (default 1)">Dose</div>
              <div className="px-2 py-2">Frequency</div>
              <div className="px-2 py-2">Timing</div>
              <div className="px-2 py-2">Duration</div>
              <div className="px-2 py-2" title="Total units = dose pattern × duration × dose">Qty</div>
              <div className="px-2 py-2">Instructions</div>
              <div className="px-1 py-2" />
            </div>
            {fields.map((field, index) => (
              <MedRow
                key={field.id}
                index={index}
                med={medicines[index]}
                patientId={patientId}
                onUpdate={updateField}
                onRemove={() => remove(index)}
              />
            ))}
          </div>
        )}

        {/* Warned, not blocked. There are real reasons to repeat a line — a
            dose change written as two entries, a split course — and a doctor
            who means it should not have to fight the form. But it must never
            happen silently. */}
        {duplicateDoseNames.length > 0 && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50/60 px-3 py-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p className="text-xs text-amber-900">
              <span className="font-semibold">
                {duplicateDoseNames.join(', ')}
              </span>{' '}
              {duplicateDoseNames.length === 1 ? 'appears' : 'appear'} twice at the same frequency —
              that is a double dose. Change one frequency (e.g. STAT vs the regular course), or
              remove the extra line.
            </p>
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Start typing Medicines..."
            className="pl-9 h-10 text-sm"
            value={drugSearch}
            onChange={(e) => { setDrugSearch(e.target.value); setShowDropdown(true); }}
            onFocus={() => drugSearch.length >= 2 && setShowDropdown(true)}
            onBlur={() => { setTimeout(() => setShowDropdown(false), 200); medicationsBlur(); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                filteredResults.length > 0 ? handleSelectDrug(filteredResults[0]) : drugSearch.trim() && handleAddCustom();
              }
            }}
          />
          {showDropdown && drugSearch.length >= 2 && (
            <div className="absolute top-full left-0 right-0 z-50 mt-1 max-h-48 overflow-y-auto rounded-lg border bg-popover shadow-lg">
              {filteredResults.map((drug) => {
                const badge = getDosageFormBadge(drug.dosageForm ?? undefined);
                const already = isAlreadyAdded(drug);
                return (
                  <button
                    key={drug.id ?? drug.drugMasterId ?? drug.drugName}
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent transition-colors border-b last:border-b-0"
                    onClick={() => handleSelectDrug(drug)}
                  >
                    {badge && (
                      <Badge variant="outline" className={cn('text-[10px] font-bold px-1.5 py-0',
                        drug.dosageForm === 'tablet' && 'bg-primary-container/10 text-primary-container border-primary-container/30',
                        drug.dosageForm === 'capsule' && 'bg-primary/10 text-primary border-primary/30',
                        drug.dosageForm === 'injection' && 'bg-error/10 text-error border-error/30',
                      )}>
                        {badge}
                      </Badge>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="flex items-center gap-1.5 font-medium">
                        <span className="truncate">{drug.drugName}</span>
                        {/* Non-medicine stock the hospital carries. */}
                        <StockTypeBadge category={drug.category} />
                        {/* Already on this prescription. Said out loud so a
                            second line is chosen, not stumbled into — the
                            legitimate reason is a different frequency (a STAT
                            dose alongside the regular course). */}
                        {already && (
                          <Badge
                            variant="outline"
                            className="shrink-0 border-secondary/40 bg-secondary/10 px-1.5 py-0 text-[9px] text-secondary"
                          >
                            already added
                          </Badge>
                        )}
                      </p>
                      <p className="text-[10px] text-muted-foreground uppercase">
                        {[drug.genericName, drug.strength && `(${drug.strength})`].filter(Boolean).join(' ')}
                      </p>
                    </div>
                    {/* Availability in this hospital's pharmacy */}
                    <div className="ml-auto shrink-0">
                      {drug.source === 'master' ? (
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0 text-muted-foreground border-muted-foreground/30">
                          catalog · not stocked
                        </Badge>
                      ) : drug.source === 'inventory' ? (
                        // The hospital's own non-medicine stock (consumable /
                        // surgical / equipment) — stocked here, not a catalog drug.
                        <Badge variant="outline" className="border-sky-500/30 px-1.5 py-0 text-[9px] text-sky-700">
                          {(drug.category ?? 'supply').replace('_', ' ')} · {drug.availableStock ?? 0} in stock
                        </Badge>
                      ) : (drug.availableStock ?? 0) > 0 ? (
                        <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          {drug.availableStock} in stock
                        </span>
                      ) : (
                        <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          out of stock
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
              {filteredResults.length === 0 && (
                <button type="button" className="flex w-full items-center gap-2 px-3 py-2.5 text-sm hover:bg-accent" onClick={handleAddCustom}>
                  <Pill className="h-4 w-4 text-muted-foreground" />
                  <span>Add &quot;{drugSearch}&quot; as custom medicine</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Medication row
function MedRow({ index, med, patientId, onUpdate, onRemove }: {
  index: number; med: MedicineFormData; patientId: string;
  onUpdate: (i: number, f: keyof MedicineFormData, v: any) => void; onRemove: () => void;
}) {
  const { data: allergyResult } = useAllergyCheck(patientId, med?.drugName);
  const badge = getDosageFormBadge(med?.dosageForm);
  if (!med) return null;

  return (
    <div className="group">
      {allergyResult?.hasAllergy && (
        <div className="flex items-center gap-2 bg-error/10 border-b border-error/30 px-3 py-1">
          <AlertTriangle className="h-3 w-3 text-error" />
          <span className="text-[11px] text-error font-medium">
            Allergy: {allergyResult.matchedAllergies.map((a) => a.allergen).join(', ')}
          </span>
        </div>
      )}
      <div className="grid grid-cols-[minmax(160px,2fr)_90px_95px_105px_95px_64px_1fr_32px] gap-0 border-b last:border-b-0 hover:bg-accent/20 transition-colors">
        <div className="px-3 py-2 flex items-start gap-1.5 min-w-0">
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground/20 shrink-0 mt-1 cursor-grab" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium truncate">{med.drugName}</span>
              {badge && <Badge variant="secondary" className="text-[8px] font-bold px-1 py-0">{badge}</Badge>}
            </div>
            {med.genericName && (
              <p className="text-[9px] text-muted-foreground uppercase truncate">
                {med.genericName} {med.strength && `(${med.strength})`}
              </p>
            )}
          </div>
        </div>
        <div className="px-1 py-1.5">
          <div className="flex items-center gap-0.5">
            <Input
              type="number"
              min={0}
              step="0.5"
              placeholder="1"
              title="Units per intake (default 1) — multiplied into Qty"
              className="h-7 w-11 px-1 text-center text-[11px] border-dashed"
              value={med.doseQuantity ?? 1}
              onChange={(e) => {
                const raw = e.target.value;
                onUpdate(index, 'doseQuantity', raw === '' ? 1 : Number(raw));
              }}
            />
            <span className="text-[9px] uppercase tracking-wide text-muted-foreground">
              {getDoseUnitLabel(med.dosageForm)}
            </span>
          </div>
        </div>
        <div className="px-1 py-1.5">
          <select className="flex h-7 w-full rounded-md border border-dashed border-input bg-background px-1 text-[11px]" value={med.frequency || ''} onChange={(e) => { onUpdate(index, 'frequency', e.target.value); onUpdate(index, 'isPrn', e.target.value === 'SOS'); }}>
            <option value="">--</option>
            {FREQUENCY_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div className="px-1 py-1.5">
          <select className="flex h-7 w-full rounded-md border border-dashed border-input bg-background px-1 text-[11px]" value={med.timing || ''} onChange={(e) => onUpdate(index, 'timing', e.target.value)}>
            <option value="">--</option>
            {TIMING_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="px-1 py-1.5 flex gap-0.5">
          <Input placeholder="7" type="number" className="h-7 text-[11px] border-dashed w-10 px-1" value={med.durationValue || ''} onChange={(e) => onUpdate(index, 'durationValue', e.target.value)} />
          <select className="flex h-7 rounded-md border border-dashed border-input bg-background px-0.5 text-[10px] w-12" value={med.durationUnit || 'days'} onChange={(e) => onUpdate(index, 'durationUnit', e.target.value)}>
            {DURATION_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <div className="px-1 py-1.5">
          <QtyCell index={index} med={med} onUpdate={onUpdate} compact />
        </div>
        <div className="px-1 py-1.5">
          <Input placeholder="Instructions" className="h-7 text-[11px] border-dashed" value={med.instructions || ''} onChange={(e) => onUpdate(index, 'instructions', e.target.value)} />
        </div>
        <div className="px-0.5 py-1.5 flex items-center">
          <Button type="button" variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-error" onClick={onRemove}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// Follow Up Section (duration ↔ date interconnected)
// ═══════════════════════════════════════════════════════════

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function FollowUpSection({ form, pinSlot, onFieldBlur, saving, saved }: { form: any; pinSlot?: React.ReactNode; onFieldBlur?: () => void; saving?: boolean; saved?: boolean }) {
  const { watch, setValue, register } = form;
  const followUpDate = watch('followUpDate');
  const followUpDuration = watch('followUpDuration');
  const followUpDurationUnit = watch('followUpDurationUnit') || 'days';

  /** Calculate date from duration */
  const handleDurationChange = useCallback(
    (dur: string, unit: string) => {
      setValue('followUpDuration', dur, { shouldDirty: true });
      setValue('followUpDurationUnit', unit, { shouldDirty: true });
      // Shared with the discharge summary, which asks the same question and
      // used to have no answer for it. Same maths, one definition.
      const resolved = dateAfterInterval(dur, unit as FollowUpUnit);
      if (!resolved) return;
      setValue('followUpDate', resolved, { shouldDirty: true });
    },
    [setValue],
  );

  /** Calculate duration from date */
  const handleDateChange = useCallback(
    (dateStr: string) => {
      setValue('followUpDate', dateStr, { shouldDirty: true });
      if (!dateStr) {
        setValue('followUpDuration', '', { shouldDirty: true });
        return;
      }
      const target = new Date(dateStr);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      target.setHours(0, 0, 0, 0);
      const diffMs = target.getTime() - today.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays <= 0) {
        setValue('followUpDuration', '', { shouldDirty: true });
        return;
      }
      // Pick the most natural unit
      if (diffDays % 30 === 0 && diffDays >= 30) {
        setValue('followUpDuration', String(diffDays / 30), { shouldDirty: true });
        setValue('followUpDurationUnit', 'months', { shouldDirty: true });
      } else if (diffDays % 7 === 0 && diffDays >= 7) {
        setValue('followUpDuration', String(diffDays / 7), { shouldDirty: true });
        setValue('followUpDurationUnit', 'weeks', { shouldDirty: true });
      } else {
        setValue('followUpDuration', String(diffDays), { shouldDirty: true });
        setValue('followUpDurationUnit', 'days', { shouldDirty: true });
      }
    },
    [setValue],
  );

  /** Handle preset click */
  const handlePreset = useCallback(
    (preset: { value: number; unit: string }) => {
      handleDurationChange(String(preset.value), preset.unit);
    },
    [handleDurationChange],
  );

  /** Clear follow-up */
  const handleClear = useCallback(() => {
    setValue('followUpDate', '', { shouldDirty: true });
    setValue('followUpDuration', '', { shouldDirty: true });
    setValue('followUpDurationUnit', 'days', { shouldDirty: true });
    setValue('followUpNotes', '', { shouldDirty: true });
  }, [setValue]);

  // Compute display date string for the info box
  const displayDate = followUpDate
    ? new Date(followUpDate).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  const hasFollowUp = !!(followUpDate || followUpDuration);

  return (
    <PadSection
      icon={<CalendarDays className="h-4 w-4" />}
      title="Follow Up"
      collapsed={false}
      color="text-secondary"
      actions={
        <div onClick={(e) => e.stopPropagation()} className="contents">
          {saving ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
              Saving…
            </span>
          ) : saved ? (
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
              Saved
            </span>
          ) : null}
          {pinSlot}
          {hasFollowUp ? (
            <button
              type="button"
              className="text-[10px] text-muted-foreground hover:text-error transition-colors mr-1"
              onClick={(e) => { e.stopPropagation(); handleClear(); }}
            >
              Clear
            </button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-3">
        {/* Quick presets */}
        <div className="flex flex-wrap gap-1.5">
          {FOLLOW_UP_PRESETS.map((preset) => {
            const isActive =
              followUpDuration === String(preset.value) &&
              followUpDurationUnit === preset.unit;
            return (
              <button
                key={preset.label}
                type="button"
                className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-medium border transition-all',
                  isActive
                    ? 'bg-secondary/10 text-secondary border-secondary/30 ring-1 ring-secondary/30'
                    : 'bg-muted/40 text-muted-foreground border-transparent hover:bg-muted hover:text-foreground',
                )}
                onClick={() => handlePreset(preset)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Duration + Date inputs row */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr_1.5fr] gap-2 items-end">
          {/* Duration number */}
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">After</label>
            <div className="flex gap-1">
              <Input
                type="number"
                min={1}
                placeholder="e.g. 7"
                className="h-9 text-sm w-20"
                value={followUpDuration || ''}
                onChange={(e) => handleDurationChange(e.target.value, followUpDurationUnit)}
                onBlur={() => onFieldBlur?.()}
              />
              <select
                className="flex h-9 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/30"
                value={followUpDurationUnit}
                onChange={(e) => handleDurationChange(followUpDuration || '', e.target.value)}
              >
                <option value="days">Days</option>
                <option value="weeks">Weeks</option>
                <option value="months">Months</option>
              </select>
            </div>
          </div>

          {/* Arrow connector */}
          <div className="hidden sm:flex items-center justify-center pb-1">
            <span className="text-xs text-muted-foreground/50">⟷</span>
          </div>

          {/* Date picker */}
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Date</label>
            <Input
              type="date"
              className="h-9 text-sm"
              value={followUpDate || ''}
              min={new Date().toISOString().split('T')[0]}
              onChange={(e) => handleDateChange(e.target.value)}
              onBlur={() => onFieldBlur?.()}
            />
          </div>

          {/* Notes */}
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Notes</label>
            <Input
              placeholder="e.g. Review with blood reports"
              className="h-9 text-sm"
              {...register('followUpNotes')}
              onBlur={(e) => { register('followUpNotes').onBlur(e); onFieldBlur?.(); }}
            />
          </div>
        </div>

        {/* Follow-up confirmation banner */}
        {hasFollowUp && displayDate && (
          <div className="flex items-center gap-2 rounded-lg bg-secondary/10 border border-secondary/30 px-3 py-2">
            <CalendarDays className="h-4 w-4 text-secondary shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-secondary">
                Follow-up scheduled for {displayDate}
              </p>
              <p className="text-[10px] text-secondary/80">
                Patient will see a follow-up reminder in their portal and can book the appointment themselves.
              </p>
            </div>
          </div>
        )}
      </div>
    </PadSection>
  );
}

// ═══════════════════════════════════════════════════════════
// Patient History Section — Unified (all details per visit)
// ═══════════════════════════════════════════════════════════

/** Parse a progress note's markdown content into sections */
function parseNoteContent(content?: string): Record<string, string> {
  if (!content) return {};
  const sections: Record<string, string> = {};
  const blocks = content.split(/\n\n/);
  let currentKey = '';
  for (const block of blocks) {
    const headerMatch = block.match(/^\*\*(.+?):\*\*\s*([\s\S]*)/);
    if (headerMatch) {
      currentKey = headerMatch[1].trim();
      sections[currentKey] = headerMatch[2]?.trim() || '';
    } else if (currentKey) {
      sections[currentKey] = (sections[currentKey] ? sections[currentKey] + '\n' : '') + block.trim();
    }
  }
  return sections;
}

/** Section label → color mapping */
const SECTION_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  'Chief Complaint': { bg: 'bg-primary-container/10', text: 'text-primary-container', border: 'border-primary-container/30' },
  'Diagnosis': { bg: 'bg-error/10', text: 'text-error', border: 'border-error/30' },
  'Prescription': { bg: 'bg-primary/10', text: 'text-primary', border: 'border-primary/30' },
  'Vitals': { bg: 'bg-secondary/10', text: 'text-secondary', border: 'border-secondary/30' },
  'Advice': { bg: 'bg-tertiary/10', text: 'text-tertiary', border: 'border-tertiary/30' },
  'Follow-up': { bg: 'bg-primary-container/10', text: 'text-primary-container', border: 'border-primary-container/30' },
  'General Examination': { bg: 'bg-primary/10', text: 'text-primary', border: 'border-primary/30' },
  'Systemic Examination': { bg: 'bg-primary/10', text: 'text-primary', border: 'border-primary/30' },
  'Referral': { bg: 'bg-tertiary/10', text: 'text-tertiary', border: 'border-tertiary/30' },
  'Additional Notes': { bg: 'bg-surface-container-high', text: 'text-on-surface-variant', border: 'border-outline-variant/30' },
};

function PatientHistorySection({
  pastNotes,
  pastPrescriptions,
  pastDiagnoses,
  pastVitals,
  collapsed,
  onToggle,
}: {
  pastNotes: any;
  pastPrescriptions: any;
  pastDiagnoses: any;
  pastVitals: any;
  collapsed?: boolean;
  onToggle?: () => void;
}) {
  const notesList: any[] = pastNotes?.data || pastNotes || [];
  const rxList: any[] = pastPrescriptions?.data || pastPrescriptions || [];
  const diagList: any[] = pastDiagnoses?.data || pastDiagnoses || [];
  const vitalsList: any[] = pastVitals?.data || pastVitals || [];
  const [expandedVisit, setExpandedVisit] = useState<number | null>(0);

  // Merge visits: notes-based + standalone prescriptions
  const standaloneRx = rxList.filter((rx: any) => !notesList.some((n: any) => n.visitId === rx.visitId));
  const totalVisits = notesList.length + standaloneRx.length;

  return (
    <PadSection
      icon={<Clock className="h-4 w-4" />}
      title="Patient History"
      badge={totalVisits > 0 ? `${totalVisits} visit${totalVisits !== 1 ? 's' : ''}` : undefined}
      collapsed={collapsed}
      onToggle={onToggle}
      color="text-on-surface-variant"
    >
      {totalVisits === 0 ? (
        <div className="text-center py-6">
          <Clock className="h-5 w-5 text-muted-foreground/30 mx-auto mb-1.5" />
          <p className="text-xs text-muted-foreground">No past visits found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {/* ── Visit cards from progress notes ── */}
          {notesList.map?.((note: any, i: number) => {
            const sections = parseNoteContent(note.content);
            const sectionKeys = Object.keys(sections);
            const isExpanded = expandedVisit === i;
            const dateStr = note.createdAt
              ? new Date(note.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
              : 'Visit';
            const matchingRx = rxList.find?.((rx: any) => rx.visitId === note.visitId);
            const matchingDiags = diagList.filter((d: any) => d.visitId === note.visitId);

            // Build a flat list of display items
            const items: { label: string; color: string; content: React.ReactNode }[] = [];

            // Chief Complaint
            if (sections['Chief Complaint']) {
              items.push({ label: 'Symptoms', color: 'text-primary-container', content: <span className="text-[11px]">{sections['Chief Complaint']}</span> });
            }

            // Diagnosis (from note or API)
            if (sections['Diagnosis']) {
              items.push({ label: 'Diagnosis', color: 'text-error', content: <DiagnosisList content={sections['Diagnosis']} /> });
            } else if (matchingDiags.length > 0) {
              items.push({
                label: 'Diagnosis', color: 'text-error',
                content: (
                  <div className="flex flex-wrap gap-1.5">
                    {matchingDiags.map((d: any, idx: number) => (
                      <span key={d.id || idx} className="text-[11px]">
                        {d.diagnosisName}{d.icdCode ? ` (${d.icdCode})` : ''}{idx < matchingDiags.length - 1 ? ',' : ''}
                      </span>
                    ))}
                  </div>
                ),
              });
            }

            // Prescription (from note or API)
            const rxItems = matchingRx?.items || matchingRx?.prescriptionItems || [];
            if (sections['Prescription']) {
              items.push({ label: `Medicines`, color: 'text-primary', content: <PrescriptionLines content={sections['Prescription']} /> });
            } else if (rxItems.length > 0) {
              items.push({
                label: `Medicines (${rxItems.length})`, color: 'text-primary',
                content: (
                  <div className="space-y-0.5">
                    {rxItems.map((item: any, idx: number) => (
                      <span key={idx} className="text-[11px] block">
                        {idx + 1}. <span className="font-medium">{item.drugName}</span>
                        <span className="text-muted-foreground"> {[item.dosage, item.frequency, item.duration].filter(Boolean).join(' · ')}</span>
                      </span>
                    ))}
                  </div>
                ),
              });
            }

            // Vitals (from note text)
            if (sections['Vitals']) {
              items.push({ label: 'Vitals', color: 'text-secondary', content: <VitalsGrid content={sections['Vitals']} /> });
            }

            // Other sections: Advice, Follow-up, Exam, Referral
            for (const key of ['Advice', 'Follow-up', 'General Examination', 'Systemic Examination', 'Referral']) {
              if (sections[key]) {
                const c = SECTION_COLORS[key] || { text: 'text-on-surface-variant' };
                items.push({ label: key, color: c.text, content: <span className="text-[11px]">{sections[key]}</span> });
              }
            }

            return (
              <div key={note.id || i} className="rounded-lg border overflow-hidden">
                {/* Visit header */}
                <button
                  type="button"
                  className="w-full flex items-center gap-2 px-3 py-2 bg-muted/30 hover:bg-muted/50 transition-colors text-left"
                  onClick={() => setExpandedVisit(isExpanded ? null : i)}
                >
                  <CalendarDays className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-xs font-bold text-primary flex-1">{dateStr}</span>
                  {note.doctor?.user && (
                    <span className="text-[10px] text-muted-foreground">
                      Dr. {note.doctor.user.firstName}
                    </span>
                  )}
                  <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform ml-1', isExpanded && 'rotate-180')} />
                </button>

                {/* Collapsed: one-line summary */}
                {!isExpanded && items.length > 0 && (
                  <div className="px-3 py-1.5 border-t border-dashed text-[11px] text-muted-foreground truncate">
                    {items.slice(0, 3).map((item, idx) => (
                      <span key={item.label}>
                        {idx > 0 && <span className="mx-1.5">·</span>}
                        <span className={cn('font-semibold', item.color)}>{item.label}</span>
                      </span>
                    ))}
                    {items.length > 3 && <span className="ml-1.5 text-muted-foreground/50">+{items.length - 3} more</span>}
                  </div>
                )}

                {/* Expanded: clean flat list */}
                {isExpanded && (
                  <div className="divide-y">
                    {items.map((item) => (
                      <div key={item.label} className="px-3 py-2">
                        <span className={cn('text-[10px] font-bold uppercase tracking-wide', item.color)}>{item.label}</span>
                        <div className="mt-0.5 text-foreground/80 leading-relaxed">{item.content}</div>
                      </div>
                    ))}
                    {items.length === 0 && note.content && (
                      <div className="px-3 py-2">
                        <p className="text-[11px] text-muted-foreground whitespace-pre-line">{note.content}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          }) || null}

          {/* ── Standalone prescriptions (no matching note) ── */}
          {standaloneRx.map?.((rx: any, i: number) => {
            const rxDate = rx.createdAt
              ? new Date(rx.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
              : 'Prescription';
            const rxItems = rx.items || rx.prescriptionItems || [];
            const rxDiags = diagList.filter((d: any) => d.visitId === rx.visitId);

            return (
              <div key={`rx-${rx.id || i}`} className="rounded-lg border overflow-hidden">
                <div className="flex items-center gap-2 px-3 py-2 bg-muted/30">
                  <CalendarDays className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-xs font-bold text-primary flex-1">{rxDate}</span>
                  <Badge variant="outline" className="text-[9px] capitalize">{rx.status}</Badge>
                </div>
                <div className="divide-y">
                  {rxDiags.length > 0 && (
                    <div className="px-3 py-2">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-error">Diagnosis</span>
                      <div className="mt-0.5 text-[11px]">
                        {rxDiags.map((d: any) => d.diagnosisName).join(', ')}
                      </div>
                    </div>
                  )}
                  {rxItems.length > 0 && (
                    <div className="px-3 py-2">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-primary">Medicines ({rxItems.length})</span>
                      <div className="mt-0.5 space-y-0.5">
                        {rxItems.map((item: any, idx: number) => (
                          <span key={idx} className="text-[11px] block">
                            {idx + 1}. <span className="font-medium">{item.drugName}</span>
                            <span className="text-muted-foreground"> {[item.dosage, item.frequency, item.duration].filter(Boolean).join(' · ')}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          }) || null}
        </div>
      )}
    </PadSection>
  );
}

/** Render prescription lines from progress note content */
function PrescriptionLines({ content }: { content: string }) {
  const lines = content.split('\n').filter((l) => l.trim().startsWith('-'));
  if (lines.length === 0) return <span className="text-[11px]">{content}</span>;

  return (
    <div className="space-y-0.5">
      {lines.map((line, idx) => {
        const cleaned = line.replace(/^-\s*/, '');
        const parts = cleaned.split(' | ');
        const drugName = parts[0] || cleaned;
        const rest = parts.slice(1).join(' · ');
        return (
          <span key={idx} className="text-[11px] block">
            {idx + 1}. <span className="font-medium">{drugName}</span>
            {rest && <span className="text-muted-foreground"> {rest}</span>}
          </span>
        );
      })}
    </div>
  );
}

/** Render vitals in a compact inline format (from progress note text) */
function VitalsGrid({ content }: { content: string }) {
  const lines = content.split('\n').filter((l) => l.trim());
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-0.5">
      {lines.map((line, idx) => {
        const [label, value] = line.split(':').map((s) => s.trim());
        return (
          <span key={idx} className="text-[11px]">
            <span className="text-muted-foreground">{label}:</span> <span className="font-semibold">{value}</span>
          </span>
        );
      })}
    </div>
  );
}

/** Render diagnosis list with badges */
function DiagnosisList({ content }: { content: string }) {
  const lines = content.split('\n').filter((l) => l.trim().startsWith('-'));
  if (lines.length === 0) return <span className="text-[11px]">{content}</span>;

  return (
    <div className="flex flex-wrap gap-1.5">
      {lines.map((line, idx) => {
        const cleaned = line.replace(/^-\s*/, '');
        const typeMatch = cleaned.match(/\[(\w+)\]$/);
        const diagType = typeMatch?.[1];
        const nameOnly = cleaned.replace(/\s*\[\w+\]\s*$/, '');

        return (
          <span key={idx} className="text-[11px]">
            {nameOnly}
            {diagType && (
              <Badge variant="outline" className={cn(
                'text-[8px] px-1 py-0 capitalize ml-1',
                diagType === 'primary' ? 'border-error/30 text-error' : 'border-outline-variant/30 text-on-surface-variant',
              )}>
                {diagType}
              </Badge>
            )}
            {idx < lines.length - 1 && ','}
          </span>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// Consultation Summary live preview
// ═══════════════════════════════════════════════════════════
//
// Mirrors what the patient will see once the doctor signs the note. Built
// from the per-section pin toggles + the latest field text. Shown inline at
// the bottom of the consultation form so the doctor can audit before saving.
function ConsultationSummaryPreview({
  pinnedSections,
  form,
}: {
  pinnedSections: ConsultationPinSection[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: any;
}) {
  // useWatch subscribes the preview to every form field so pinned-section
  // text stays in sync as the doctor types — `form.watch()` from a child
  // does not subscribe, so we wire `useWatch` against `form.control`.
  const all = useWatch({ control: form.control }) as ConsultationFormData;
  const ordered = CONSULTATION_PIN_SECTIONS.filter((s) => pinnedSections.includes(s));

  return (
    <div className="rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-primary/15 bg-primary/10">
        <Pin className="h-4 w-4 text-primary fill-current" />
        <h3 className="text-sm font-bold text-primary flex-1">Consultation Summary</h3>
        <Badge variant="secondary" className="text-[10px] font-medium">
          {ordered.length} pinned
        </Badge>
      </div>
      <div className="px-4 py-3 space-y-3">
        <p className="text-[11px] text-muted-foreground">
          Pin sections above to compose the summary the patient will see after you sign and
          finalize this consultation.
        </p>
        {ordered.length === 0 ? (
          <p className="text-xs italic text-muted-foreground">
            No sections pinned yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {ordered.map((section) => {
              const text = getConsultationSectionText(all, section);
              return (
                <li
                  key={section}
                  className="rounded-lg bg-background/70 border border-primary/20 p-3"
                >
                  <p className="font-label text-[10px] uppercase tracking-widest text-primary font-bold mb-1">
                    {CONSULTATION_PIN_SECTION_LABELS[section]}
                  </p>
                  {text ? (
                    <p className="text-xs whitespace-pre-wrap leading-relaxed text-foreground/90">
                      {text}
                    </p>
                  ) : (
                    <p className="text-[11px] italic text-muted-foreground">
                      Section is pinned but currently empty — fill it in above.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}


















