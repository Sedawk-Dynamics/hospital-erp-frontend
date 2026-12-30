import { z } from 'zod';

// the 8 ABDM HI types
export const HI_TYPES = [
  'OPConsultation',
  'Prescription',
  'DiagnosticReport',
  'DischargeSummary',
  'Invoice',
  'WellnessRecord',
  'ImmunizationRecord',
  'HealthDocumentRecord',
] as const;

// purpose code → text (ABDM requires the matching pair)
export const PURPOSES = [
  { code: 'CAREMGT', text: 'Care Management' },
  { code: 'BTG', text: 'Break the Glass' },
  { code: 'PUBHLTH', text: 'Public Health' },
  { code: 'HPAYMT', text: 'Healthcare Payment' },
  { code: 'DSRCH', text: 'Disease Specific Healthcare Research' },
  { code: 'PATRQT', text: 'Self Requested' },
] as const;

export const fetchFromAbhaSchema = z
  .object({
    hiTypes: z.array(z.enum(HI_TYPES)).min(1, 'Select at least one record type'),
    purpose: z.enum(PURPOSES.map((p) => p.code) as [string, ...string[]]),
    from: z.string().min(1, 'From date is required'),        // yyyy-mm-dd
    to: z.string().min(1, 'To date is required'),            // yyyy-mm-dd
    dataEraseAt: z.string().min(1, 'Expiry date is required'), // yyyy-mm-dd
  })
  .refine((v) => v.from <= v.to, { path: ['to'], message: 'To must be on or after From' })
  .refine((v) => v.dataEraseAt > v.to, { path: ['dataEraseAt'], message: 'Expiry must be after the date range' });

export type FetchFromAbhaType = z.infer<typeof fetchFromAbhaSchema>;
