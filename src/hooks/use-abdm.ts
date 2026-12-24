import { useMutation } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api';

// ============================================================
// ABDM M1 — ABHA creation (Aadhaar) request/response types
// Mirrors hospital-erp-backend/src/modules/abdm/m1/validation.ts
// ============================================================

export interface SendAadhaarOtpData {
  aadhaar: string; // 12 digits
  consent?: true; // ABDM enrollment consent — must be true
  txnId: string;
}

export interface VerifyAadhaarOtpData {
  otp: string; // 6 digits
  txnId: string;
  mobile: string; // 10 digits, from the registration form
  patientId?: string; // which patient to attach the ABHA number to
}

export interface SendMobileOtpData {
  mobile: string; // 10 digits
  txnId: string;
}

export interface VerifyMobileOtpData {
  otp: string; // 6 digits
  txnId: string;
}

export interface CreateAbhaAddressData {
  abhaAddress: string;
  txnId: string;
  patientId?: string;
}

// Responses vary per ABDM step; keep them loose but always surface txnId.
export type AbdmM1Response = { txnId?: string } & Record<string, unknown>;

// ============================================================
// Hooks
// ============================================================

/** Step 1 — send OTP to the Aadhaar-linked mobile (requires consent=true). */
export function useSendAadhaarOtp() {
  return useMutation({
    mutationFn: async (data: SendAadhaarOtpData) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/enroll/aadhaar/send-otp', data);
      return res.data;
    },
  });
}

/** Step 2 — verify Aadhaar OTP → creates the ABHA number. */
export function useVerifyAadhaarOtp() {
  return useMutation({
    mutationFn: async (data: VerifyAadhaarOtpData) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/enroll/aadhaar/verify-otp', data);
      return res.data;
    },
  });
}

/** Step 3 — send OTP to verify a different communication mobile. */
export function useSendMobileOtp() {
  return useMutation({
    mutationFn: async (data: SendMobileOtpData) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/enroll/mobile/send-otp', data);
      return res.data;
    },
  });
}

/** Step 4 — verify the communication mobile OTP. */
export function useVerifyMobileOtp() {
  return useMutation({
    mutationFn: async (data: VerifyMobileOtpData) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/enroll/mobile/verify-otp', data);
      return res.data;
    },
  });
}

/** Step 5 — ABHA address suggestions for the given txnId. */
export function useAbhaAddressSuggestions() {
  return useMutation({
    mutationFn: async (txnId: string) => {
      const res = await apiGet<AbdmM1Response>('/abdm/m1/enroll/address/suggestions', {
        params: { txnId },
      });
      return res.data;
    },
  });
}

/** Step 6 — create the chosen ABHA address. */
export function useCreateAbhaAddress() {
  return useMutation({
    mutationFn: async (data: CreateAbhaAddressData) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/enroll/address', data);
      return res.data;
    },
  });
}
