'use client';

import { toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { useClinicStore } from '@/stores/clinic-store';
import { formatDate } from '@/lib/date-utils';
import { printTokenSlip, type TokenSlip } from '@/lib/print-slip';
import { doctorLabel, shortTime, tokenOf, type DeskAppointment, type DeskPatient } from '@/hooks/use-front-desk';

/** The hospital the desk belongs to, for the top of a slip. */
export function useDeskHospitalName(): string {
  const clinic = useClinicStore((s) => s.selectedClinic);
  const tenantName = useAuthStore((s) => s.user?.tenant?.name);
  return clinic?.name || tenantName || 'Hospital';
}

export function tokenSlipFor(
  apt: DeskAppointment,
  patient: DeskPatient,
  hospitalName: string,
  tokenNumber?: string | null,
): TokenSlip | null {
  const token = tokenNumber ?? tokenOf(apt);
  if (!token) return null;
  const who = apt.patient ?? patient;
  return {
    hospitalName,
    tokenNumber: token,
    patientName: [who.firstName, who.lastName].filter(Boolean).join(' '),
    mrn: who.mrn ?? patient.mrn ?? null,
    doctorName: apt.doctor ? doctorLabel(apt) : null,
    date: formatDate(apt.appointmentDate),
    time: shortTime(apt.startTime) || null,
  };
}

/** Print the slip, or say why it could not be. */
export function printSlipFor(
  apt: DeskAppointment,
  patient: DeskPatient,
  hospitalName: string,
  tokenNumber?: string | null,
): void {
  const slip = tokenSlipFor(apt, patient, hospitalName, tokenNumber);
  if (!slip) {
    toast.error('There is no token to print yet — issue one first');
    return;
  }
  try {
    printTokenSlip(slip);
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Could not print the slip');
  }
}
