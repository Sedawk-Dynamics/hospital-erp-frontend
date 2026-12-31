import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPut } from '@/lib/api';

// Item 025: the hospital's patient self-registration form (the QR form). The
// Hospital Admin or MRD sets it in Settings → Mobile App → Registration Form.

export type FieldMode = 'hidden' | 'optional' | 'required';

export type SelfRegFieldKey =
  | 'dateOfBirth'
  | 'email'
  | 'address'
  | 'bloodGroup'
  | 'idProof'
  | 'abhaNumber'
  | 'consent'
  | 'insurance';

export interface SelfRegField {
  key: SelfRegFieldKey;
  label: string;
  group: string;
  default: FieldMode;
}

export type FieldSettings = Record<SelfRegFieldKey, FieldMode>;

export interface SelfRegForm {
  enabled: boolean;
  fields: FieldSettings;
  consentText: string;
  updatedAt: string | null;
  updatedByName: string | null;
  hospitalName: string;
  slug: string;
  fieldList: SelfRegField[];
}

export interface SelfRegFormInput {
  enabled: boolean;
  fields: FieldSettings;
  consentText: string;
}

const KEY = ['self-registration-form'];

export function useSelfRegistrationForm() {
  return useQuery({ queryKey: KEY, queryFn: async () => (await apiGet<SelfRegForm>('/self-registration/form')).data });
}

export function useSaveSelfRegistrationForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: SelfRegFormInput) => (await apiPut<SelfRegForm>('/self-registration/form', data)).data,
    onSuccess: (form) => qc.setQueryData(KEY, form),
  });
}

/** The address a patient's phone opens from the QR code. */
export function selfRegistrationUrl(slug: string, origin = typeof window === 'undefined' ? '' : window.location.origin) {
  return `${origin}/r/register/${encodeURIComponent(slug)}`;
}
