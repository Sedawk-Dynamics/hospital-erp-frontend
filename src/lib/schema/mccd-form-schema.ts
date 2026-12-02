import { z } from 'zod/v4';

export const mccdFormSchema = z.object({
  // Deceased identifiers (top strip)
  deceasedName: z.string().trim().min(1, 'Deceased name is required'),
  age: z.number().min(0).optional(),
  gender: z.string().trim().optional(),
  uhid: z.string().trim().optional(),
  ipdAdmissionNo: z.string().trim().optional(),
  dateOfDeath: z.string().optional(),
  timeOfDeath: z.string().trim().optional(),

  // PART I — Sequence of events leading directly to death
  immediateCause: z.string().trim().optional(),
  immediateCauseInterval: z.string().trim().optional(),
  antecedentCause: z.string().trim().optional(),
  antecedentCauseInterval: z.string().trim().optional(),
  underlyingCause: z.string().trim().optional(),
  underlyingCauseInterval: z.string().trim().optional(),

  // PART II — Other contributing conditions
  otherContributingConditions: z.string().trim().optional(),

  // Legal flags
  mlcRegistered: z.boolean().optional(),
  policeIntimationSent: z.boolean().optional(),
  maternalDeath: z.boolean().optional(),

  // Certifier block
  certifyingPractitioner: z.string().trim().optional(),
  doctorRegistrationNo: z.string().trim().optional(),
  hospitalSeal: z.string().trim().optional(),
});

export type MccdFormInput = z.infer<typeof mccdFormSchema>;
