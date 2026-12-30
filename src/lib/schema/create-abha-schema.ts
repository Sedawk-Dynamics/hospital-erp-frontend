import {z} from 'zod';

export const createAbhaSchema = z.object({
  consent: z.boolean().refine((v) => v === true, 'Consent is required'),
  aadhaar: z.string().regex(/^\d{12}$/, 'Enter a 12-digit Aadhaar number'),
  mobile: z.string().regex(/^\d{10}$/, 'Enter a 10-digit mobile number'),
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
});

export type createAbhaType=z.infer<typeof createAbhaSchema>