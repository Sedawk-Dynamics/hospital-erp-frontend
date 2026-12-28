import { z } from 'zod';

// Health-information data request (HIU → ABDM).
// Only the date range comes from the frontend; consentId, dataPushUrl and
// key material are added by the backend.
export const requestDataSchema = z
  .object({
    from: z.string().min(1, 'From date is required'), // yyyy-mm-dd
    to: z.string().min(1, 'To date is required'),     // yyyy-mm-dd
  })
  .refine((v) => v.from <= v.to, { path: ['to'], message: 'To must be on or after From' });

export type RequestDataType = z.infer<typeof requestDataSchema>;
