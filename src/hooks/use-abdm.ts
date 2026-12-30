import { useMutation, useQuery } from '@tanstack/react-query';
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

// ── Login to an existing ABHA by registered mobile number ──

/** Mobile login step 1 — send the OTP to the ABHA-registered mobile. */
export function useLoginMobileRequestOtp() {
  return useMutation({
    mutationFn: async (data: { phone: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/mobile/login/request/otp', data);
      return res.data;
    },
  });
}

/** Mobile login step 2 — verify the OTP; returns a T-token and the accounts on that mobile. */
export function useLoginMobileVerifyOtp() {
  return useMutation({
    mutationFn: async (data: { otp: string; txnId: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/mobile/login/verify/otp', data);
      return res.data;
    },
  });
}

/** Mobile login step 3 — select the chosen ABHA account; returns the X-token for the profile. */
export function useLoginMobileSelectAbha() {
  return useMutation({
    mutationFn: async (data: { abhaNumber: string; abhaAddress: string; txnId: string; tToken: string; patientId?: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/mobile/profile/verify/user', data);
      return res.data;
    },
  });
}

/** Fetch the full ABHA profile (phone + address) using the X-token from verify/user. */
export function useGetAbhaProfile() {
  return useMutation({
    mutationFn: async (data: { xToken: string }) => {
      const res = await apiGet<AbdmM1Response>('/abdm/m1/profile', {
        headers: { 'x-token': data.xToken },
      });
      return res.data;
    },
  });
}

// ── Login with an ABHA number (OTP sent to the linked Aadhaar or mobile) ──

/** ABHA-number login step 1 (Aadhaar OTP) — send OTP to the Aadhaar linked to the ABHA number. */
export function useLoginAbhaNumberAadhaarOtp() {
  return useMutation({
    mutationFn: async (data: { abhaNumber: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha/login/request/aadhar-otp', data);
      return res.data;
    },
  });
}

/** ABHA-number login step 1 (mobile OTP) — send OTP to the mobile linked to the ABHA number. */
export function useLoginAbhaNumberMobileOtp() {
  return useMutation({
    mutationFn: async (data: { abhaNumber: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha/login/request/mobile-otp', data);
      return res.data;
    },
  });
}

/** ABHA-number login step 2 (mobile OTP) — verify the OTP; returns the X-token and profile. */
export function useVerifyAbhaNumberMobileOtp() {
  return useMutation({
    mutationFn: async (data: { otp: string; txnId: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha/login/verify/mobile-otp', data);
      return res.data;
    },
  });
}

/** ABHA-number login step 2 (Aadhaar OTP) — verify the OTP; returns the X-token and profile. */
export function useVerifyAbhaNumberAadhaarOtp() {
  return useMutation({
    mutationFn: async (data: { otp: string; txnId: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha/login/verify/aadhar-otp', data);
      return res.data;
    },
  });
}

// ── Login with an ABHA address (auth methods come from the address search) ──

/** ABHA-address login step 1 — search the address; returns its allowed sign-in methods. */
export function useSearchAbhaAddressAuthMethods() {
  return useMutation({
    mutationFn: async (data: { abhaAddress: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha-address/login/otp-methods', data);
      return res.data;
    },
  });
}

/** ABHA-address login step 2 (mobile OTP) — send OTP to the mobile linked to the address. */
export function useRequestAbhaAddressMobileOtp() {
  return useMutation({
    mutationFn: async (data: { abhaAddress: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha-address/login/request/mobile-otp', data);
      return res.data;
    },
  });
}

/** ABHA-address login step 2 (Aadhaar OTP) — send OTP to the Aadhaar linked to the address. */
export function useRequestAbhaAddressAadhaarOtp() {
  return useMutation({
    mutationFn: async (data: { abhaAddress: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha-address/login/request/aadhar-otp', data);
      return res.data;
    },
  });
}

/** ABHA-address login step 3 (mobile OTP) — verify the OTP; returns the X-token. */
export function useVerifyAbhaAddressMobileOtp() {
  return useMutation({
    mutationFn: async (data: { otp: string; txnId: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha-address/login/verify/mobile-otp', data);
      return res.data;
    },
  });
}

/** ABHA-address login step 3 (Aadhaar OTP) — verify the OTP; returns the X-token. */
export function useVerifyAbhaAddressAadhaarOtp() {
  return useMutation({
    mutationFn: async (data: { otp: string; txnId: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha-address/login/verify/aadhar-otp', data);
      return res.data;
    },
  });
}

/** ABHA-address login step 4 — fetch the ABHA-address profile with the X-token. */
export function useFetchAbhaAddressProfile() {
  return useMutation({
    mutationFn: async (data: { xToken: string }) => {
      const res = await apiGet<AbdmM1Response>('/abdm/m1/abha-address/mobile/profile', {
        headers: { 'x-token': data.xToken },
      });
      return res.data;
    },
  });
}

// ── Login with an Aadhaar number (OTP to the Aadhaar-linked mobile) ──

/** Aadhaar-number login step 1 — send OTP to the Aadhaar-linked mobile. */
export function useRequestAadhaarNumberOtp() {
  return useMutation({
    mutationFn: async (data: { aadharNumber: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha-address/login/request/aadhar', data);
      return res.data;
    },
  });
}

/** Aadhaar-number login step 2 — verify the OTP; returns the X-token. */
export function useVerifyAadhaarNumberOtp() {
  return useMutation({
    mutationFn: async (data: { otp: string; txnId: string }) => {
      const res = await apiPost<AbdmM1Response>('/abdm/m1/abha-address/login/verify/aadhar', data);
      return res.data;
    },
  });
}

// ============================================================
// ABDM M2 — care-context linking (HIP-initiated)
// Mirrors hospital-erp-backend/src/modules/abdm/m2/validation.ts
// ============================================================

export interface GenerateAbhaTokenData {
  abhaNumber: number;      // digits only, no dashes
  abhaAddress: string;
  name: string;            // must match the ABHA profile
  gender: string;          // M | F | O
  yearOfBirth: number;
  hipId: string;
}

export interface LinkCareContextData {
  abhaNumber?: number;
  abhaAddress?: string;    // one of abhaNumber / abhaAddress required
  hipId: string;
  linkToken?: string;      // looked up server-side; not required from the client
  patient: Array<{
    referenceNumber: string;   // HIP patient id
    display: string;
    hiType: string;            // OPConsultation | Prescription | Invoice | ...
    count: number;
    careContexts: Array<{ referenceNumber: string; display: string }>;
  }>;
}

export interface NotifyCareContextData {
  hipId: string;
  notification: {
    patient: string;           // ABHA address
    careContext: { patientReference: string; careContextReference: string };
    hiTypes: string[];
    date: string;              // ISO
  };
}

export type AbdmM2Response = Record<string, unknown>;

/** M2 step 1 — generate the link access token for a patient. */
export function useGenerateAbhaToken() {
  return useMutation({
    mutationFn: async (data: GenerateAbhaTokenData) => {
      const res = await apiPost<AbdmM2Response>('/abdm/m2/generate-token', data);
      return res.data;
    },
  });
}

/** M2 step 2 — push (link) selected care-context references to ABDM. */
export function useLinkCareContext() {
  return useMutation({
    mutationFn: async (data: LinkCareContextData) => {
      const res = await apiPost<AbdmM2Response>('/abdm/m2/link/carecontext', data);
      return res.data;
    },
  });
}

/** M2 — notify CM that an already-linked care context gained new hiTypes. */
export function useNotifyCareContext() {
  return useMutation({
    mutationFn: async (data: NotifyCareContextData) => {
      const res = await apiPost<AbdmM2Response>('/abdm/m2/link/context/notify', data);
      return res.data;
    },
  });
}

// --- M3 (HIU) — request consent to fetch a patient's records from ABHA ---

export interface RequestConsentData {
  abhaAddress: string;
  hiTypes: string[];
  purposeCode: string;   // CAREMGT | BTG | ...  (backend maps to text)
  from: string;          // ISO
  to: string;            // ISO
  dataEraseAt: string;   // ISO
  hipId?: string;        // optional scope; else backend/config default
  hiuId?: string;
  // backend fills purpose.text, accessMode, frequency, requesterId, hip/hiu defaults
}

/** M3 step 1 — request consent from the patient to view their ABHA records. */
export function useRequestConsent() {
  return useMutation({
    mutationFn: async (data: RequestConsentData) => {
      const res = await apiPost<AbdmM2Response>('/abdm/m3/req-consent', data);
      return res.data;
    },
  });
}

export type ConsentStatus = 'REQUESTED' | 'GRANTED' | 'DENIED' | 'EXPIRED' | 'REVOKED' | null;

export interface ConsentStatusResult {
  status: ConsentStatus;        // null = never requested
  requestId?: string;
  consentRequestId?: string | null;
  artefactIds?: string[];
  updatedAt?: string;
}

/** M3 — read the locally-stored consent status for a patient (reflects the on-notify callback).
 *  While the status is REQUESTED it polls every 20s so the cell flips to GRANTED/DENIED on its
 *  own once the patient acts in their PHR; polling stops for any settled status. */
export function useConsentStatus(patientId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['abdm', 'consent-status', patientId],
    enabled: !!patientId && enabled,
    queryFn: async () => {
      const res = await apiGet<ConsentStatusResult>(`/abdm/m3/consent/${patientId}/status`);
      return res.data;
    },
    // poll only while awaiting the patient's decision
    refetchInterval: (query) =>
      query.state.data?.status === 'REQUESTED' ? 20_000 : false,
  });
}

export interface DataRequestStatusResult {
  status: 'NONE' | 'REQUESTED' | 'TRANSFERRED' | string;
  transactionId?: string | null;
  received?: boolean;
  recordCount?: number;
  requestedAt?: string;
}

/** M3 — read the locally-stored health-information data-request status for a patient
 *  (reflects the /transfer callback). While REQUESTED it polls every 20s so the cell flips
 *  to TRANSFERRED once the HIP pushes the encrypted records; polling stops once received. */
export function useDataRequestStatus(patientId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['abdm', 'data-request-status', patientId],
    enabled: !!patientId && enabled,
    queryFn: async () => {
      const res = await apiGet<DataRequestStatusResult>(`/abdm/m3/data-request/status/${patientId}`);
      return res.data;
    },
    // poll only while awaiting the HIP push; stop once data lands
    refetchInterval: (query) =>
      query.state.data?.status === 'REQUESTED' && !query.state.data?.received ? 20_000 : false,
  });
}

// --- Received records (decrypted FHIR bundles) ---

export interface ReceivedBundle {
  careContextReference?: string;
  bundle: unknown; // FHIR DocumentBundle (decrypted)
}
export interface ReceivedRecordsResult {
  transactionId: string;
  patientId: string;
  count: number;
  bundles: ReceivedBundle[];
}

/** M3 — fetch + decrypt the records pushed for a transaction (backend decrypts, returns FHIR). */
export function useReceivedRecords(
  transactionId: string | null,
  patientId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: ['abdm', 'received-records', transactionId, patientId],
    enabled: !!transactionId && !!patientId && enabled,
    queryFn: async () => {
      const res = await apiGet<ReceivedRecordsResult>(
        `/abdm/m3/records/${transactionId}?patientId=${encodeURIComponent(patientId!)}`,
      );
      return res.data;
    },
  });
}

export interface RequestHealthInformationData {
  consentId?: string;                 // the GRANTED consent artefact id
  from: string;
  to: string ; // ISO, within the consent window
  hiuId?: string;                    // optional; backend/config default otherwise
}

/** M3 step 2 — after consent is GRANTED, ask ABDM for the actual records.
 *  Returns a 202 ack; the HIP then pushes the encrypted FHIR to our transfer callback. */
export function useRequestHealthInformation() {
  return useMutation({
    mutationFn: async (data: RequestHealthInformationData) => {
      const res = await apiPost<AbdmM2Response>('/abdm/m3/health-information/request', {
        consentId: data.consentId,
        hiuId: data.hiuId,
        from: data.from,
        to: data.to,
      });
      return res.data;
    },
  });
}

// --- Linkable records (what the dialog lists) ---

// One care context = one encounter (OPD visit or IPD admission).
export interface LinkableRecord {
  referenceNumber: string;   // encounter id (visit or admission)
  display: string;           // non-clinical label, e.g. "OPD records 2026-12-26"
  date: string;              // earliest record date in the encounter
  hiType: string;            // representative type: OPConsultation | DischargeSummary | …
  includes: string[];        // all content types in the encounter (display only)
  isLinked: boolean;         // already linked to the ABHA
  lastUpdated?: string;      // latest record date in the encounter
  status?: 'NEW' | 'LINKED' | 'UPDATED'; // NEW=not linked, UPDATED=changed since link, LINKED=up to date
}

export type LinkableRecordsResult = LinkableRecord[];

/** M2 — fetch a patient's linkable care contexts (one per encounter), each tagged isLinked. */
export function useLinkableRecords(patientId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['abdm', 'linkable-records', patientId],
    enabled: !!patientId && enabled,
    queryFn: async () => {
      const res = await apiGet<LinkableRecordsResult>(`/abdm/m2/linkable-records/${patientId}`);
      return res.data;
    },
  });
}
