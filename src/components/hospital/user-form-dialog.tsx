'use client';

import { useEffect, useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { file, z } from 'zod/v4';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useQuery } from '@tanstack/react-query';
<<<<<<< HEAD
import { apiGet, apiClient } from '@/lib/api';
import type { UserListItem, RoleOption } from '@/hooks/use-users';
=======
import { Link2 } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { useLinkedAccount, type UserListItem, type RoleOption } from '@/hooks/use-users';
import { useDebounce } from '@/hooks/use-debounce';
>>>>>>> origin/Admin-Frontend-branch
import { formatRoleName, staffRoles } from '@/lib/utils';
import { DOCTOR_SPECIALTIES, specialtyLabel } from '@/lib/constants/specialities/doctor-specialties';

interface DepartmentOption {
  id: string;
  name: string;
}

// ============================================================
// Schema
// ============================================================

const userFormSchema = z
  .object({
    firstName: z.string().min(1, 'First name is required').max(100),
    lastName: z.string().min(1, 'Last name is required').max(100),
    email: z.string().email('Invalid email address'),
    phone: z.string().optional(),
    password: z.string().optional(),
    roleIds: z.array(z.string()).min(1, 'At least one role is required'),
    departmentId: z.string().optional(),
    specialization: z.string().optional(),
    specialty: z.string().optional(),
    qualifications: z.string().optional(),
    licenseNumber: z.string().optional(),
    experienceYears: z.string().optional(),
    issuingCouncil: z.string().optional(),
    licenseExpiry: z.string().optional(),
    signatureUrl: z.file().optional() || undefined,
    hprId: z.string().optional(),
  })
  .refine(
    (data) => {
      // password required only for create mode (handled via context)
      return true;
    },
    { message: '' },
  );

type UserFormData = z.infer<typeof userFormSchema>;

const DOCTOR_FIELDS: {
  name: keyof UserFormData;
  label: string;
  placeholder: string;
  type: 'text' | 'number';
}[] = [
    { name: 'qualifications', label: 'Qualifications', placeholder: 'e.g. MBBS, MD', type: 'text' },
    { name: 'experienceYears', label: 'Experience (years)', placeholder: 'e.g. 8', type: 'number' },
    { name: 'licenseNumber', label: 'License Number', placeholder: 'Medical council license', type: 'text' },
  ];


const HPR_ROLES = [
  'doctor',
  'radiologist',
  'nurse',
  'nurse_admin',
  'pharmacist',
  'pharmacy_admin',
  'lab_technician',
  'lab_supervisor',
  'blood_bank_staff',
  'radiology_admin',
];

// ============================================================
// Props
// ============================================================

interface UserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserListItem | null; // null = create mode
  roles: RoleOption[];
  isSubmitting: boolean;
  onSubmit: (data: UserFormData) => void;
  /** Check whether the email already works in another hospital of the same
   *  owner (gap #002). Only the hospital's own Users page sets this. */
  linkAccounts?: boolean;
}

const isEmail = (value: string) => z.string().email().safeParse(value).success;

// ============================================================
// Component
// ============================================================

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  roles,
  isSubmitting,
  onSubmit,
  linkAccounts = false,
}: UserFormDialogProps) {
  const isEditMode = !!user;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors },
  } = useForm<UserFormData>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      password: '',
      roleIds: [],
      departmentId: '',
      specialization: '',
      specialty: '',
      qualifications: '',
      licenseNumber: '',
      experienceYears: '',
      issuingCouncil: '',
      licenseExpiry: '',
      signatureUrl: undefined,
      hprId: '',
    },
  });

  const selectedRoleIds = watch('roleIds');

  // Digital signature input mode — draw on canvas vs upload a file. UI only.
  const signatureRef = useRef<SignatureCanvas>(null);
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null);

  // Show the doctor profile fields only when the "doctor" role is selected.
  const doctorRole = roles.find((r) => r.name === 'doctor');
  const isDoctorSelected =
    !!doctorRole && (selectedRoleIds ?? []).includes(doctorRole.id);

  // HPR ID applies to any clinical professional — show it when a selected role
  // is in HPR_ROLES.
  const selectedRoleNames = (selectedRoleIds ?? [])
    .map((id) => roles.find((r) => r.id === id)?.name)
    .filter(Boolean) as string[];
  const isClinicalSelected = selectedRoleNames.some((n) => HPR_ROLES.includes(n));

  // Departments for the current hospital — populate the Department dropdown.
  // Only fetched when the doctor section is shown.
  const { data: departments = [] } = useQuery({
    queryKey: ['infrastructure', 'departments'],
    queryFn: async () => {
      const res = await apiGet<DepartmentOption[]>('/infrastructure/departments', {
        params: { limit: 100 },
      });
      return res.data;
    },
    enabled: open && isDoctorSelected,
  });

  // Same person, another hospital (gap #002). If this email already works in
  // another hospital of the same owner, the new account keeps the password
  // used there: one sign-in, a card for each hospital, and each hospital still
  // sees only its own data.
  const typedEmail = (watch('email') ?? '').trim();
  const lookupEmail = useDebounce(typedEmail, 400);
  const lookupOn = open && !isEditMode && linkAccounts && isEmail(lookupEmail);
  const linked = useLinkedAccount(lookupEmail, lookupOn);
  const linkedHospitals = lookupOn && lookupEmail === typedEmail ? linked.data?.hospitals ?? [] : [];
  const isLinked = linkedHospitals.length > 0;

  const departmentId = watch('departmentId');
  const specialty = watch('specialty');

  // Reset form when dialog opens/closes or user changes
  useEffect(() => {
    if (open) {
      if (user) {
        reset({
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone || '',
          password: '',
          roleIds: user.userRoles.map((ur) => ur.role.id),
          departmentId: user.doctorProfile?.departmentId ?? '',
          specialization: user.doctorProfile?.specialization ?? '',
          specialty: user.doctorProfile?.specialty ?? '',
          qualifications: user.doctorProfile?.qualifications ?? '',
          licenseNumber: user.doctorProfile?.licenseNumber ?? '',
          experienceYears:
            user.doctorProfile?.experienceYears != null
              ? String(user.doctorProfile.experienceYears)
              : '',
          issuingCouncil: '',
          licenseExpiry: '',
          signatureUrl: undefined,
          hprId: user.hprId ?? '',
        });
      } else {
        reset({
          firstName: '',
          lastName: '',
          email: '',
          phone: '',
          password: '',
          roleIds: [],
          departmentId: '',
          specialization: '',
          specialty: '',
          qualifications: '',
          licenseNumber: '',
          experienceYears: '',
          issuingCouncil: '',
          licenseExpiry: '',
          signatureUrl: undefined,
          hprId: '',
        });
      }
    }
  }, [open, user, reset]);

  const handleFormSubmit = (data: UserFormData) => {
    if (!isEditMode && !isLinked && (!data.password || data.password.length < 8)) {
      setError('password', { message: 'Password must be at least 8 characters' });
      return;
    }
<<<<<<< HEAD
    // Issuing council + license expiry are mandatory for doctors only.
    if (isDoctorSelected) {
      let hasError = false;
      if (!data.issuingCouncil?.trim()) {
        setError('issuingCouncil', { message: 'Issuing council is required' });
        hasError = true;
      }
      if (!data.licenseExpiry?.trim()) {
        setError('licenseExpiry', { message: 'License expiry is required' });
        hasError = true;
      }
      if (hasError) return;
    }
    onSubmit(data);
=======
    // A linked account keeps the password the person already uses. Never send
    // one typed before the check came back: a different password would leave
    // the two accounts unlinked.
    onSubmit(isLinked ? { ...data, password: '' } : data);
>>>>>>> origin/Admin-Frontend-branch
  };

  const toggleRole = (roleId: string) => {
    const current = selectedRoleIds || [];
    if (current.includes(roleId)) {
      setValue(
        'roleIds',
        current.filter((id) => id !== roleId),
        { shouldValidate: true },
      );
    } else {
      setValue('roleIds', [...current, roleId], { shouldValidate: true });
    }
  };

  const assignableRoles = staffRoles(roles);

  console.log(watch('signatureUrl'));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-7xl max-h-[90vh] overflow-y-auto" >
        <DialogHeader>
          <DialogTitle>{isEditMode ? 'Edit User' : 'Add New User'}</DialogTitle>
          <DialogDescription>
            {isEditMode
              ? 'Update user details and role assignments.'
              : 'Create a new user for your hospital.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          {/* Basic Information */}
          <div className="space-y-4 rounded-md border p-4">
            <p className="text-sm font-medium">Basic Information</p>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="firstName">First Name</Label>
                <Input id="firstName" {...register('firstName')} />
                {errors.firstName && (
                  <p className="text-xs text-destructive">{errors.firstName.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lastName">Last Name</Label>
                <Input id="lastName" {...register('lastName')} />
                {errors.lastName && (
                  <p className="text-xs text-destructive">{errors.lastName.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register('email')} />
                {errors.email && (
                  <p className="text-xs text-destructive">{errors.email.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone (optional)</Label>
                <Input id="phone" {...register('phone')} />
              </div>

              {/* Password - only in create mode */}
              {!isEditMode && (
                <div className="space-y-1.5 col-span-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    {...register('password')}
                    placeholder="Min 8 characters"
                  />
                  {errors.password && (
                    <p className="text-xs text-destructive">{errors.password.message}</p>
                  )}
                </div>
              )}
            </div>
          </div>

<<<<<<< HEAD
=======
          {/* Email */}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" {...register('email')} />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>

          {isLinked && (
            <div
              role="status"
              className="flex gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs text-on-surface-variant"
            >
              <Link2 className="h-4 w-4 shrink-0 text-primary" />
              <p>
                This person already works in{' '}
                <span className="font-semibold text-on-surface">{linkedHospitals.join(', ')}</span>. They will sign
                in with the password they use there and pick which hospital to open. Each hospital sees only its
                own patients and records.
              </p>
            </div>
          )}

          {/* Phone */}
          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone (optional)</Label>
            <Input id="phone" {...register('phone')} />
          </div>

          {/* Password - only in create mode, and not for someone who already
              works in another hospital of the same owner */}
          {!isEditMode && !isLinked && (
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                {...register('password')}
                placeholder="Min 8 characters"
              />
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>
          )}

>>>>>>> origin/Admin-Frontend-branch
          {/* Roles */}
          <div className="space-y-2 rounded-md border p-4">
            <Label>Roles</Label>
            <div className="max-h-56 overflow-y-auto grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {assignableRoles.map((role) => {
                const checked = selectedRoleIds?.includes(role.id) || false;
                return (
                  <label
                    key={role.id}
                    className={`flex items-center gap-2 rounded-md border p-2 cursor-pointer text-sm transition-colors ${checked ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                      }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRole(role.id)}
                      className="h-4 w-4 rounded border-input accent-primary"
                    />
                    <span className="truncate">{formatRoleName(role.name)}</span>
                    <span className="text-xs text-muted-foreground ml-auto">
                      {role._count.userRoles}
                    </span>
                  </label>
                );
              })}
            </div>
            {errors.roleIds && (
              <p className="text-xs text-destructive">{errors.roleIds.message}</p>
            )}
          </div>

          {isClinicalSelected && (
            <div className="space-y-1.5">
              <Label htmlFor="hprId">HPR ID (optional)</Label>
              <Input
                id="hprId"
                {...register('hprId')}
                placeholder="ABDM Healthcare Professional Registry ID"
              />
            </div>
          )}

          {/* Doctor-only profile fields — shown only when "doctor" role selected */}
          {isDoctorSelected && (
            <div className="space-y-4 rounded-md border p-4">
              <p className="text-sm font-medium">Doctor Profile Details</p>

              <div className="grid grid-cols-3 gap-3">
                {/* Department — dropdown of this hospital's departments; stores the id */}
                <div className="space-y-1.5">
                  <Label htmlFor="departmentId">Department</Label>
                  <Select
                    value={departmentId || undefined}
                    onValueChange={(v) =>
                      setValue('departmentId', v ?? '', { shouldValidate: true })
                    }
                  >
                    <SelectTrigger id="departmentId" className="w-full">
                      <SelectValue placeholder="Select a department" />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="specialty">Specialization</Label>
                  <Select
                    value={specialty || undefined}
                    onValueChange={(v) => {
                      setValue('specialty', v ?? '', { shouldValidate: true });
                      setValue('specialization', specialtyLabel(v), { shouldValidate: true });
                    }}
                  >
                    <SelectTrigger id="specialty" className="w-full">
                      <SelectValue placeholder="Select a specialization" />
                    </SelectTrigger>
                    <SelectContent className="max-h-40 overflow-y-auto">
                      {DOCTOR_SPECIALTIES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {DOCTOR_FIELDS.map((field) => (
                  <div key={field.name} className="space-y-1.5">
                    <Label htmlFor={field.name}>{field.label}</Label>
                    <Input
                      id={field.name}
                      type={field.type}
                      {...(field.type === 'number' ? { min: 0 } : {})}
                      {...register(field.name)}
                      placeholder={field.placeholder}
                    />
                  </div>
                ))}
                

                <div className="space-y-1.5">
                  <Label htmlFor="issuingCouncil">Issuing Council</Label>
                  <Input
                    id="issuingCouncil"
                    {...register('issuingCouncil')}
                    placeholder="e.g. NMC / State Medical Council"
                  />
                  {errors.issuingCouncil && (
                    <p className="text-xs text-destructive">{errors.issuingCouncil.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="licenseExpiry">License Expiry</Label>
                  <Input id="licenseExpiry" type="date" {...register('licenseExpiry')} />
                  {errors.licenseExpiry && (
                    <p className="text-xs text-destructive">{errors.licenseExpiry.message}</p>
                  )}
                </div>
              </div>

              {/* Digital Signature — toggle between draw and upload (UI only) */}
              <div className="space-y-2">
                <Label>Digital Signature</Label>
                  <Input
                    id="signatureUpload"
                    type="file"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) {
                        setSignaturePreview(null);
                        setValue('signatureUrl',e.target.files?.[0]);
                        return;
                      }
                      // Show a local preview immediately.
                      setSignaturePreview(URL.createObjectURL(file));
                      setValue('signatureUrl',e.target.files?.[0]);
                    }}
                    accept="image/png,image/jpeg"
                    className="cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted/80"
                  />
              </div>
              {signaturePreview && <img src={signaturePreview} className="h-24 rounded-md border bg-white" />}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  {isEditMode ? 'Saving...' : 'Creating...'}
                </span>
              ) : isEditMode ? (
                'Save Changes'
              ) : (
                'Create User'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}




























































































