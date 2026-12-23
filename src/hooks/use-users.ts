import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';

// ============================================================
// Types
// ============================================================

export interface UserListItem {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  hprId: string | null;
  isActive: boolean;
  is2faEnabled: boolean;
  createdAt: string;
  updatedAt: string;
  userRoles: Array<{ role: { id: string; name: string } }>;
  doctorProfile?: {
    departmentId: string | null;
    specialization: string | null;
    specialty: string | null;
    qualifications: string | null;
    licenseNumber: string | null;
    experienceYears: number | null;
    issuingCouncil: string | null;
    licenseExpiry: string | null;
    signatureUrl: string | null;
  } | null;
}

export interface RoleOption {
  id: string;
  name: string;
  description: string | null;
  isSystemRole: boolean;
  _count: { userRoles: number; rolePermissions: number };
}

export interface UserStats {
  activeCount: number;
  totalCount: number;
  maxUsers: number | null;
}

interface UserListParams {
  page?: number;
  limit?: number;
  search?: string;
  roleId?: string;
  isActive?: string;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ============================================================
// Query Keys
// ============================================================

export const userKeys = {
  all: ['users'] as const,
  list: (params?: UserListParams) => ['users', 'list', params] as const,
  detail: (id: string) => ['users', 'detail', id] as const,
  roles: ['users', 'roles'] as const,
  stats: ['users', 'stats'] as const,
};

// ============================================================
// Query Hooks
// ============================================================

export function useUsersList(params?: UserListParams) {
  return useQuery({
    queryKey: userKeys.list(params),
    queryFn: async () => {
      const response = await apiGet<UserListItem[]>('/users', { params });
      return { data: response.data, meta: response.meta as PaginationMeta };
    },
  });
}

export function useUserDetail(id: string) {
  return useQuery({
    queryKey: userKeys.detail(id),
    queryFn: async () => {
      const response = await apiGet<UserListItem>(`/users/${id}`);
      return response.data;
    },
    enabled: !!id,
  });
}

export function useRolesList() {
  return useQuery({
    queryKey: userKeys.roles,
    queryFn: async () => {
      const response = await apiGet<RoleOption[]>('/roles');
      return response.data;
    },
  });
}

export function useUserStats() {
  return useQuery({
    queryKey: userKeys.stats,
    queryFn: async () => {
      const response = await apiGet<UserStats>('/users/stats');
      return response.data;
    },
  });
}

// ============================================================
// Mutation Hooks
// ============================================================

// Doctor-only profile fields — sent when creating/updating a user with the
// doctor role. All optional; backend creates/updates the DoctorProfile.
// NOTE: hprId is NOT here — it's a top-level User field (all clinical roles).
export interface DoctorProfileInput {
  departmentId?: string;
  specialization?: string;
  specialty?: string;
  qualifications?: string;
  licenseNumber?: string;
  experienceYears?: number;
  issuingCouncil?: string;
  licenseExpiry?: Date;
  signatureUrl?: File;
}

// Build a multipart FormData body for a user create/update payload when the
// doctor profile carries a signature File. Scalars are appended as strings,
// arrays/objects are JSON-stringified, and the File is appended separately
// under `signature` (so JSON.stringify never drops its bytes).
function buildUserFormData(payload: Record<string, unknown>): FormData {
  const fd = new FormData();
  const { doctorProfile, roleIds, ...rest } = payload as {
    doctorProfile?: DoctorProfileInput;
    roleIds?: string[];
    [k: string]: unknown;
  };

  Object.entries(rest).forEach(([key, value]) => {
    if (value !== undefined && value !== null) fd.append(key, String(value));
  });

  if (roleIds) fd.append('roleIds', JSON.stringify(roleIds));

  if (doctorProfile) {
    const { signatureUrl, ...dp } = doctorProfile;
    if (signatureUrl instanceof File) fd.append('signature', signatureUrl);
    fd.append('doctorProfile', JSON.stringify(dp));
  }

  return fd;
}

// True when the payload has a signature File that must go over multipart.
function hasSignatureFile(payload: { doctorProfile?: DoctorProfileInput }): boolean {
  return payload.doctorProfile?.signatureUrl instanceof File;
}

/**
 * Other hospitals of the same owner where this email already works (gap #002).
 * A new account with that email keeps the password used there, so the person
 * signs in once and picks which hospital to open.
 */
export function useLinkedAccount(email: string, enabled: boolean) {
  return useQuery({
    queryKey: [...userKeys.all, 'linked-account', email] as const,
    queryFn: async () => {
      const res = await apiGet<{ hospitals: string[] }>('/users/linked-account', { params: { email } });
      return res.data;
    },
    enabled: enabled && !!email,
    staleTime: 30_000,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      email: string;
      /** Left out when the person already works in another hospital of the
       *  same owner: their account there keeps its password. */
      password?: string;
      firstName: string;
      lastName: string;
      phone?: string;
      roleIds: string[];
      hprId?: string;
      doctorProfile?: DoctorProfileInput;
    }) => {
      const body = hasSignatureFile(data) ? buildUserFormData(data) : data;
      const config = hasSignatureFile(data)
        ? { headers: { 'Content-Type': 'multipart/form-data' } }
        : undefined;
      const response = await apiPost<UserListItem>('/users', body, config);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...data
    }: {
      id: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
      email?: string;
      isActive?: boolean;
      roleIds?: string[];
      hprId?: string;
      doctorProfile?: DoctorProfileInput;
    }) => {
      const body = hasSignatureFile(data) ? buildUserFormData(data) : data;
      const config = hasSignatureFile(data)
        ? { headers: { 'Content-Type': 'multipart/form-data' } }
        : undefined;
      const response = await apiPut<UserListItem>(`/users/${id}`, body, config);
      return response.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
      queryClient.invalidateQueries({ queryKey: userKeys.detail(variables.id) });
    },
  });
}

export function useDeactivateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiDelete<UserListItem>(`/users/${id}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}
