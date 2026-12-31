import type { ModuleKey } from '@/stores/module-store';
import { MODULE_REGISTRY } from '@/config/modules';

/**
 * Maps user role slugs to allowed modules.
 *
 * Role hierarchy:
 *   super_admin — SaaS platform owner (tenant owner). Has access to ALL modules
 *                 and bypasses permission checks on the backend.
 *   admin      — Hospital administrator who purchased a subscription. Manages
 *                 their hospital's operations across all standard modules.
 *   hospital_manager — Runs one hospital with the same modules as the admin;
 *                 staff accounts and roles are view-only (the backend refuses
 *                 changes), and owner-only features are not offered.
 *
 * If a role has exactly one module, the user is auto-routed to it (skipping module selection).
 * If a role is not listed, they see the default admin modules.
 */

// All modules (for super_admin — SaaS platform owner)
export const ALL_MODULES: ModuleKey[] = [
  'hospital',
  'laboratory',
  'radiology',
  'pharmacy',
  'inventory',
  'ot',
  'counsellor',
  'doctor',
  'nurse',
  'nurse-admin',
  'insurance',
  'hr',
];

// Standard admin modules (for admin — hospital subscription owner)
export const ADMIN_MODULES: ModuleKey[] = [
  'hospital',
  'laboratory',
  'radiology',
  'pharmacy',
  'inventory',
  'ot',
  'counsellor',
  'insurance',
  'hr',
];

// Doctor specializations all map to the single 'doctor' module
const DOCTOR_ROLE_SLUGS = [
  'doctor',
  'general_physician',
  'ent',
  'diabetologist',
  'obstetrics_gynaecologist',
  'cardiologist',
  'dermatologist',
  'neurologist',
  'ophthalmologist',
  'orthopedic',
  'pediatrician',
  'psychiatrist',
  'pulmonologist',
  'surgeon',
  'urologist',
  'opt',
  'physiotherapist',
];

// Role-to-modules mapping for non-doctor, non-admin roles
const ROLE_MODULE_MAP: Record<string, ModuleKey[]> = {
  // Lab staff → laboratory only
  lab_technician: ['laboratory'],
  lab_supervisor: ['laboratory'],

  // Radiology staff → radiology only
  radiologist: ['radiology'],
  radiology_admin: ['radiology'],

  // Two pharmacy roles: pharmacist (counter) → pharmacy; pharmacy_admin
  // (management) → pharmacy + the inventory module (suppliers, POs, stock).
  pharmacist: ['pharmacy'],
  pharmacy_admin: ['pharmacy', 'inventory'],

  // Nursing staff → dedicated nurse module
  nurse: ['nurse'],

  // Single nursing-management role: assignment, ward setup, rosters, handover
  nurse_admin: ['nurse-admin'],

  // Front desk → hospital (OP/IP, billing, appointments)
  front_desk: ['hospital','insurance'],

  // Billing & finance → hospital (billing, transactions, credit settlement)
  billing_admin: ['hospital'],
  cashier: ['hospital'],
  insurance_staff: ['insurance', 'hospital'],

  // Inventory → dedicated inventory module + cross-module read access
  inventory_manager: ['inventory', 'pharmacy', 'laboratory', 'ot'],

  // Blood bank → hospital
  blood_bank_staff: ['hospital'],

  // HR → dedicated HR module
  hr_staff: ['hr'],

  // Counsellor → the Counsellor portal only. `counsellor` is the exact system
  // role name the backend seeds (role-permissions.ts, gap #200/#298) and sends
  // back as role.slug, so it lands here instead of on every admin module (gap 178).
  counsellor: ['counsellor'],

  // Item 025: Medical Records → the hospital portal (patients, merge, the
  // self-registration form).
  mrd_staff: ['hospital'],

  // Patient role → no module access (future patient portal)
  patient: [],
};

/**
 * Get allowed modules for a user role.
 * Returns the list of ModuleKeys the user can access.
 */
export function getModulesForRole(roleSlug?: string): ModuleKey[] {
  if (!roleSlug) return ADMIN_MODULES;

  const normalized = roleSlug.toLowerCase().replace(/[\s-]+/g, '_');

  // Doctor specializations → doctor module
  if (DOCTOR_ROLE_SLUGS.includes(normalized)) {
    return ['doctor'];
  }

  // super_admin (SaaS platform owner) → has own panel, not hospital modules
  if (normalized === 'super_admin') {
    return [];
  }

  // admin (hospital subscription owner) and the Hospital Manager, who runs the
  // hospital with the same screens → all standard admin modules
  if (normalized === 'admin' || normalized === 'hospital_manager') {
    return ADMIN_MODULES;
  }

  // Check role-specific mapping
  if (normalized in ROLE_MODULE_MAP) {
    return ROLE_MODULE_MAP[normalized];
  }

  // Default: show admin modules — minus any module restricted to named roles
  // (gap 178: an unmapped role must not be offered the Counsellor portal).
  return ADMIN_MODULES.filter((m) => canOpenModule(normalized, m));
}

/**
 * Modules a user may not open by URL unless their role is listed (admin and
 * super_admin always pass).
 *
 * Gap 178/179: the sidebar only HIDES modules a role is not given, so a Front
 * Desk user typing /counsellor got Counsellor Home and its session data. The
 * (modules) layout now checks this before rendering a page.
 *
 * Only modules with no legitimate cross-portal entry points are listed. Other
 * portals are reached by links from outside their own role (global search →
 * /hospital/patients/:id for every role, the IP discharge dialog →
 * /doctor/discharge-summary, a payer case → /insurance/cases/:id, …), so
 * enforcing getModulesForRole for those would break working flows; they need
 * per-route allowances first.
 */
const MODULE_ROLE_ALLOWLIST: Partial<Record<ModuleKey, string[]>> = {
  counsellor: ['counsellor'],
};

/** Whether this role may open the module's pages (see MODULE_ROLE_ALLOWLIST). */
export function canOpenModule(roleSlug: string | null | undefined, moduleKey: ModuleKey): boolean {
  const normalized = (roleSlug ?? '').toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'admin' || normalized === 'hospital_manager' || normalized === 'super_admin') return true;
  const allowed = MODULE_ROLE_ALLOWLIST[moduleKey];
  return allowed ? allowed.includes(normalized) : true;
}

/**
 * Map of role slug → portal display label shown in headers/sidebars
 * (e.g. "Doctor Portal", "Lab Supervisor Portal"). Keys are normalized
 * snake_case slugs; doctor specializations all collapse to "Doctor Portal".
 */
const ROLE_PORTAL_LABEL: Record<string, string> = {
  super_admin: 'Super Admin Portal',
  admin: 'Admin Portal',
  hospital_manager: 'Hospital Manager Portal',

  // Lab
  lab_technician: 'Lab Technician Portal',
  lab_supervisor: 'Lab Supervisor Portal',

  // Radiology
  radiologist: 'Radiologist Portal',
  radiology_admin: 'Radiology Admin Portal',

  // Pharmacy
  pharmacist: 'Pharmacist Portal',
  pharmacy_admin: 'Pharmacy Admin Portal',

  // Nursing
  nurse: 'Nurse Portal',
  nurse_admin: 'Nurse Admin Portal',

  // Front office / finance
  front_desk: 'Front Desk Portal',
  billing_admin: 'Billing Portal',
  cashier: 'Cashier Portal',
  insurance_staff: 'Insurance Portal',

  // Operations
  inventory_manager: 'Inventory Portal',
  blood_bank_staff: 'Blood Bank Portal',
  hr_staff: 'HR Portal',
  counsellor: 'Counsellor Portal',
  mrd_staff: 'Medical Records Portal',

  // Patient
  patient: 'Patient Portal',
};

function toTitleCase(slug: string): string {
  return slug
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Get the portal display label for a role (e.g. "Doctor Portal").
 * Used in headers/sidebars to show the active role instead of generic "Admin".
 */
export function getRolePortalLabel(roleSlug?: string | null): string {
  if (!roleSlug) return 'Admin Portal';
  const normalized = roleSlug.toLowerCase().replace(/[\s-]+/g, '_');
  if (DOCTOR_ROLE_SLUGS.includes(normalized)) return 'Doctor Portal';
  if (normalized in ROLE_PORTAL_LABEL) return ROLE_PORTAL_LABEL[normalized];
  return `${toTitleCase(normalized)} Portal`;
}

/**
 * Get the auto-route path for a role.
 * Always returns the first permitted module's base route (no module selection step).
 * Returns null only for roles with no modules (e.g. patient).
 */
export function getAutoRouteForRole(roleSlug?: string): string | null {
  if (!roleSlug) return MODULE_REGISTRY['hospital'].baseRoute;

  const normalized = roleSlug.toLowerCase().replace(/[\s-]+/g, '_');

  // Super admin has its own dedicated panel
  if (normalized === 'super_admin') {
    return '/super-admin';
  }

  // Patient has its own portal
  if (normalized === 'patient') {
    return '/patient-portal';
  }

  const modules = getModulesForRole(roleSlug);
  if (modules.length === 0) return null;

  // Always route to first permitted module
  return MODULE_REGISTRY[modules[0]].baseRoute;
}
