import {
  Building2,
  ConciergeBell,
  ListOrdered,
  FileSpreadsheet,
  FlaskConical,
  ScanLine,
  Pill,
  PackagePlus,
  Database,
  Scissors,
  UserRound,
  BedDouble,
  Home,
  Users,
  CalendarClock,
  Receipt,
  ArrowLeftRight,
  BarChart3,
  Settings,
  LayoutDashboard,
  ClipboardList,
  Package,
  ShoppingCart,
  FileText,
  Stethoscope,
  UtensilsCrossed,
  FileBarChart,
  FolderArchive,
  HeartPulse,
  ClipboardPlus,
  FileCheck,
  Activity,
  PillBottle,
  ArrowRightLeft,
  ClipboardCheck,
  ShieldCheck,
  ShieldAlert,
  UserCog,
  Percent,
  Sparkles,
  History,
  ShieldOff,
  MessageSquare,
  type LucideIcon,
  Calculator,
  Syringe,
} from 'lucide-react';
import type { ModuleKey } from '@/stores/module-store';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /**
   * Optional allowlist of normalized role slugs (snake_case) permitted to see
   * this item. When omitted, the item is visible to every role that can
   * access the module. `admin` and `super_admin` always pass.
   */
  restrictTo?: string[];
}

export interface ModuleConfig {
  key: ModuleKey;
  label: string;
  icon: LucideIcon;
  baseRoute: string;
  sidebarItems: NavItem[];
}

export const MODULE_REGISTRY: Record<ModuleKey, ModuleConfig> = {
  hospital: {
    key: 'hospital',
    label: 'Hospital',
    icon: Building2,
    baseRoute: '/hospital',
    sidebarItems: [
      { label: 'Home', href: '/hospital', icon: Home },
      { label: 'Patients', href: '/hospital/patients', icon: Users },
      { label: 'Patient Home', href: '/hospital/ip', icon: BedDouble },
      { label: 'Walk In', href: '/hospital/walkin', icon: Users },
      // Item 028: search → book / walk-in → token → bill → print on one screen.
      // The front desk also gets it as their Home; the cashier and the hospital
      // admin reach it here (admin roles always pass restrictTo).
      { label: 'Front Desk', href: '/hospital/front-desk', icon: ConciergeBell, restrictTo: ['front_desk', 'cashier'] },
      // Item 024: run the OPD token line (call next, skip, recall, no-show).
      // Only roles that may run it (appointments:update); the cashier and
      // nurse admin cannot, so the page would only show buttons that fail.
      // Admins and the Hospital Manager always pass restrictTo.
      { label: 'OPD Queue', href: '/hospital/queue', icon: ListOrdered, restrictTo: ['front_desk', 'nurse'] },
      { label: 'Hospital Billing', href: '/hospital/billing', icon: Receipt },
      { label: 'Billing Transaction', href: '/hospital/transactions', icon: ArrowLeftRight },
      // Item 224: the Hospital Admin and Hospital Manager only (they always pass
      // restrictTo); cashier, front desk and other staff do not see Reports.
      { label: 'Reports', href: '/hospital/reports', icon: BarChart3, restrictTo: ['admin', 'hospital_manager', 'super_admin'] },
      // The accounts/GST team owns these; the endpoints are gated on
      // billing:approve, which is why the entry is not shown to a doctor.
      // Item 224: the Hospital Admin and Hospital Manager only.
      { label: 'GST Reports', href: '/hospital/gst-reports', icon: FileSpreadsheet, restrictTo: ['admin', 'hospital_manager', 'super_admin'] },
      // #262: Finance has no inventory module, so it gets the same screen here.
      // Item 224: the Hospital Admin and Hospital Manager only (the Inventory
      // module keeps its own copy for the pharmacy admin and inventory manager).
      { label: 'Retired GST rates', href: '/hospital/retired-gst', icon: Percent, restrictTo: ['admin', 'hospital_manager', 'super_admin'] },
      { label: 'Settings', href: '/hospital/settings', icon: Settings },
      { label: 'PDF Builder', href: '/hospital/pdf-builder', icon: FileText, restrictTo: ['admin', 'hospital_manager', 'super_admin'] },
      { label: 'Dashboard', href: '/hospital/dashboard', icon: LayoutDashboard },
    ],
  },

  laboratory: {
    key: 'laboratory',
    label: 'Laboratory',
    icon: FlaskConical,
    baseRoute: '/laboratory',
    sidebarItems: [
      // Home is the technician's primary surface: orders, samples, result entry.
      { label: 'Home', href: '/laboratory', icon: Home },
      // Everything below is supervisor-only per SOW (review/approve/sign/publish,
      // staff/outsource/test-catalog management, financials, analytics).
      { label: 'Reports', href: '/laboratory/reports', icon: BarChart3, restrictTo: ['lab_supervisor', 'pathologist'] },
      { label: 'Billing', href: '/laboratory/billing', icon: Receipt, restrictTo: ['lab_supervisor', 'pathologist'] },
      // Item 054: outside labs, their agreed prices and the monthly settlement.
      { label: 'Partner labs', href: '/laboratory/partners', icon: Building2, restrictTo: ['lab_supervisor', 'pathologist'] },
      { label: 'Settings', href: '/laboratory/settings', icon: Settings, restrictTo: ['lab_supervisor', 'pathologist'] },
    ],
  },

  radiology: {
    key: 'radiology',
    label: 'Radiology',
    icon: ScanLine,
    baseRoute: '/radiology',
    sidebarItems: [
      // Home + Worklist are the radiologist's primary surface.
      { label: 'Home', href: '/radiology', icon: Home },
      { label: 'Worklist', href: '/radiology/worklist', icon: ClipboardList },
      // Below: radiology_admin-only per SOW (analytics, billing, inventory,
      // vendor purchases, modality catalog/tariffs). Sidebar hides them for
      // radiologists; the RadiologyAdminGuard also gates the routes.
      { label: 'Dashboard', href: '/radiology/dashboard', icon: LayoutDashboard, restrictTo: ['radiology_admin'] },
      { label: 'Reports', href: '/radiology/reports', icon: BarChart3, restrictTo: ['radiology_admin'] },
      { label: 'Billing', href: '/radiology/billing', icon: Receipt, restrictTo: ['radiology_admin'] },
      { label: 'Settings', href: '/radiology/settings', icon: Settings, restrictTo: ['radiology_admin'] },
    ],
  },

  pharmacy: {
    key: 'pharmacy',
    label: 'Pharmacy',
    icon: Pill,
    baseRoute: '/pharmacy',
    sidebarItems: [
      // Pharmacist surface (operational counter).
      { label: 'Billing', href: '/pharmacy', icon: Receipt },
      { label: 'Prescription Queue', href: '/pharmacy/queue', icon: ClipboardList },
      { label: 'Pre-Pack Holds', href: '/pharmacy/pre-pack', icon: PackagePlus },
      { label: 'Returns', href: '/pharmacy/returns', icon: ArrowLeftRight },
      // Deliberately NOT restricted to pharmacy_admin: a recall blocks the
      // pharmacist's own dispensing, so the counter has to be able to see what
      // is recalled and who already received it. Declaring/lifting still needs
      // pharmacy:approve, which the page hides and the server enforces.
      { label: 'Recalled Stock', href: '/pharmacy/recalls', icon: ShieldOff },
      // pharmacy_admin only (management + financials). admin/super_admin bypass.
      { label: 'Billing Transaction', href: '/pharmacy/transactions', icon: ArrowLeftRight, restrictTo: ['pharmacy_admin'] },
      { label: 'Reports', href: '/pharmacy/reports', icon: BarChart3, restrictTo: ['pharmacy_admin'] },
      { label: 'Audit Trail', href: '/pharmacy/audit-trail', icon: History, restrictTo: ['pharmacy_admin'] },
      { label: 'Statutory Reports', href: '/pharmacy/statutory-reports', icon: FileText, restrictTo: ['pharmacy_admin'] },
      // Every movement of a scheduled or narcotic medicine, in one ledger —
      // the view a drug inspector reads during an audit.
      { label: 'Controlled Register', href: '/pharmacy/controlled-register', icon: ShieldCheck, restrictTo: ['pharmacy_admin'] },
      // Ward stock is a tab on Inventory → Stock Transfer now, beside the
      // transfers that fill the shelf. The old route redirects there.

      // All medicines dispensed to IP patients (billed to the hospital IP bill).
      { label: 'IP Medicines', href: '/pharmacy/ip-medicines', icon: Pill },
      { label: 'OT Kits', href: '/pharmacy/ot-kits', icon: Package },
      { label: 'Stock Ledger', href: '/pharmacy/stock-ledger', icon: ClipboardList, restrictTo: ['pharmacy_admin'] },
      { label: 'Discount Policy', href: '/pharmacy/discount-policy', icon: Percent, restrictTo: ['pharmacy_admin'] },
    ],
  },

  ot: {
    key: 'ot',
    label: 'OT',
    icon: Scissors,
    baseRoute: '/ot',
    sidebarItems: [
      { label: 'Home', href: '/ot', icon: Home },
      { label: 'Surgical Kits', href: '/ot/kits', icon: Package },
      { label: 'Billing Transaction', href: '/ot/transactions', icon: ArrowLeftRight },
      { label: 'Reports', href: '/ot/reports', icon: BarChart3 },
      { label: 'Settings', href: '/ot/settings', icon: Settings },
    ],
  },

  counsellor: {
    key: 'counsellor',
    label: 'Counsellor',
    icon: UserRound,
    baseRoute: '/counsellor',
    sidebarItems: [
      { label: 'Home', href: '/counsellor', icon: Home },
      // Reports and Settings are hidden until those pages are built — the links
      // returned 404 (gap items 178, 179). next.config.ts redirects old
      // bookmarks to /counsellor.
    ],
  },

  doctor: {
    key: 'doctor',
    label: 'Doctor',
    icon: Stethoscope,
    baseRoute: '/doctor',
    sidebarItems: [
      { label: 'Home', href: '/doctor', icon: Home },
      { label: 'IP Home', href: '/doctor/ip', icon: BedDouble },
      { label: 'Schedule & Leaves', href: '/doctor/schedule', icon: CalendarClock },
      { label: 'Discharge Summary', href: '/doctor/discharge-summary', icon: FileCheck },
      { label: 'Nutrition Chart', href: '/doctor/nutrition-chart', icon: UtensilsCrossed },
      { label: 'Registry', href: '/doctor/registry', icon: FileBarChart },
      { label: 'MRD', href: '/doctor/mrd', icon: FolderArchive },
      { label: 'OT List', href: '/doctor/ot-list', icon: HeartPulse },
      // The OT desk's scheduling screen: book, approve, (re)schedule any case.
      { label: 'OT Scheduling', href: '/doctor/ot-schedule', icon: Scissors },
      // Surgeries that name this doctor as the anaesthetist.
      { label: 'My Anaesthesia Cases', href: '/doctor/anaesthesia', icon: Syringe },
      // The request endpoint was always open to doctors, but the only way in
      // was a row icon inside an OT-case dialog — so QA reported the action as
      // missing. This is its entry point.
      { label: 'OT Kits', href: '/doctor/ot-kits', icon: Package },
      { label: 'CDSS Alerts', href: '/doctor/cdss', icon: Activity },
      { label: 'Calculators', href: '/doctor/calculators', icon: Calculator },
      { label: 'AI Assistant', href: '/doctor/ai-assistant', icon: Sparkles },
      { label: 'Settings', href: '/doctor/settings', icon: Settings },
    ],
  },

  nurse: {
    key: 'nurse',
    label: 'Nurse',
    icon: Activity,
    baseRoute: '/nurse',
    sidebarItems: [
      { label: 'Dashboard', href: '/nurse', icon: Home },
      { label: 'IP Patients', href: '/nurse/ip', icon: BedDouble },
      { label: 'My Schedule', href: '/nurse/schedule', icon: CalendarClock },
      // Answering "who has arrived, who still needs vitals" used to mean
      // opening Patient Vitals, switching to the OPD tab and picking patients
      // one at a time. The data was there; the list was not.
      { label: 'OPD Queue', href: '/nurse/opd', icon: ClipboardList },
      { label: 'Patient Vitals', href: '/nurse/vitals', icon: HeartPulse },
      { label: 'Clinical Charting', href: '/nurse/charting', icon: ClipboardList },
      { label: 'eMAR', href: '/nurse/emar', icon: PillBottle },
      { label: 'Patient Forms', href: '/nurse/forms', icon: FileText },
      { label: 'Shift Handover', href: '/nurse/handover', icon: ArrowRightLeft },
      { label: 'Orders & Ward', href: '/nurse/orders', icon: ClipboardCheck },
      // The ward's own medicine shelf. The only ward-stock screen used to sit
      // inside the Pharmacy module behind a pharmacy-admin guard, so the nurses
      // who actually work the shelf could never open it.
      { label: 'Ward Inventory', href: '/nurse/ward-stock', icon: PillBottle },
      // The ward nurse usually raises the pre-op kit for the surgeon. The
      // request endpoint was always open to them; the OT module that hosted the
      // only screen for it is not (admin / inventory_manager), so they had no
      // way in until this page.
      { label: 'OT Kits', href: '/nurse/ot-kits', icon: Package },
      { label: 'Settings', href: '/nurse/settings', icon: Settings },
    ],
  },

  inventory: {
    key: 'inventory',
    label: 'Inventory',
    icon: Package,
    baseRoute: '/inventory',
    sidebarItems: [
      // Stock Register + Drug Batches are merged into ONE storage list: a row is a
      // medicine (batch-tracked) or any other supply; medicines expand to batches.
      { label: 'Storage', href: '/inventory', icon: ClipboardList },
      { label: 'Stock Out', href: '/inventory/stock-out', icon: ArrowRightLeft },
      { label: 'Stock Transfer', href: '/inventory/stock-transfer', icon: ArrowLeftRight },
      { label: 'Purchase Orders', href: '/inventory/purchase-orders', icon: ShoppingCart },
      { label: 'Vendors', href: '/inventory/suppliers', icon: Building2 },
      // Pharmacy drug-stock management (backed by /pharmacy/* endpoints).
      { label: 'Drug Catalog', href: '/inventory/drug-catalog', icon: Database },
      // Drug Formulary is merged into "Storage" (/inventory) — drugs live in the
      // one list there with all their operations, so it's no longer a nav item.
      // Batches are also part of "Storage" (each medicine expands to its batches).
      // Narcotics no longer has a page of its own. Moving narcotic stock is a
      // stock transfer like any other — one board for every schedule — and the
      // statutory records (Form 3C / 3E / 3H, disposal, sub-stores) live with
      // the Controlled-Drug Register, which is the inspector's view.
      { label: 'Drug Orders', href: '/inventory/drug-purchase-orders', icon: ShoppingCart },
      { label: 'Drug GST', href: '/inventory/drug-gst', icon: FileText },
      // #262: medicines on a GST rate that is no longer legal, and the rate-list import.
      { label: 'Retired GST rates', href: '/inventory/retired-gst', icon: Percent, restrictTo: ['admin', 'hospital_manager', 'super_admin', 'pharmacy_admin', 'inventory_manager'] },
      { label: 'Reports', href: '/inventory/reports', icon: BarChart3 },
      { label: 'Audit Logs', href: '/inventory/audit-logs', icon: FileCheck },
      { label: 'Settings', href: '/inventory/settings', icon: Settings },
    ],
  },

  insurance: {
    key: 'insurance',
    label: 'Insurance & TPA',
    icon: ShieldCheck,
    baseRoute: '/insurance',
    sidebarItems: [
      { label: 'Dashboard', href: '/insurance', icon: LayoutDashboard, },
      { label: 'Claims', href: '/insurance/claims', icon: FileCheck},
      { label: 'Pre-Authorization', href: '/insurance/pre-auth', icon: ShieldAlert },
      { label: 'Policies', href: '/insurance/policies', icon: ClipboardCheck },
      { label: 'Insurers', href: '/insurance/insurers', icon: Building2 },
      { label: 'TPA Providers', href: '/insurance/tpa', icon: Users },
      { label: 'TPA Communications', href: '/insurance/tpa-logs', icon: MessageSquare },
      { label: 'Reports', href: '/insurance/reports', icon: BarChart3 },
      { label: 'Settings', href: '/insurance/settings', icon: Settings},
    ],
  },

  hr: {
    key: 'hr',
    label: 'HR & Payroll',
    icon: UserCog,
    baseRoute: '/hr',
    sidebarItems: [
      { label: 'Dashboard', href: '/hr', icon: LayoutDashboard },
      { label: 'Staff', href: '/hr/staff', icon: Users },
      { label: 'Duty Rosters', href: '/hr/rosters', icon: CalendarClock },
      { label: 'Attendance', href: '/hr/attendance', icon: ClipboardCheck },
      { label: 'Leaves', href: '/hr/leaves', icon: FileText },
      { label: 'Payroll', href: '/hr/payroll', icon: Receipt },
      { label: 'Licenses', href: '/hr/licenses', icon: FileCheck },
      { label: 'Reports', href: '/hr/reports', icon: BarChart3 },
    ],
  },

  'nurse-admin': {
    key: 'nurse-admin',
    label: 'Nursing Admin',
    icon: ShieldCheck,
    baseRoute: '/nurse-admin',
    sidebarItems: [
      { label: 'Dashboard', href: '/nurse-admin', icon: Home },
      { label: 'Nurse ↔ Doctor', href: '/nurse-admin/nurse-doctor', icon: UserCog },
      { label: 'Patient Assignments', href: '/nurse-admin/assignments', icon: ClipboardCheck },
      { label: 'Shift Handover', href: '/nurse-admin/handover', icon: ArrowRightLeft },
      { label: 'Ward Orders', href: '/nurse-admin/orders', icon: ClipboardPlus },
      // nurse_admin holds full floors/wards/beds permissions; the manager for
      // them only existed under the Hospital module, which this role cannot
      // enter.
      { label: 'Floors & Wards', href: '/nurse-admin/wards', icon: BedDouble },
      { label: 'Roster Planning', href: '/nurse-admin/roster', icon: CalendarClock },
      { label: 'Staffing', href: '/nurse-admin/staffing', icon: Users },
      { label: 'eMAR Settings', href: '/nurse/emar/settings', icon: PillBottle },
      { label: 'Settings', href: '/nurse-admin/settings', icon: Settings },
    ],
  },
};

export const MODULE_KEYS = Object.keys(MODULE_REGISTRY) as ModuleKey[];

/**
 * Derive the active ModuleKey from a pathname.
 * E.g. "/hospital/billing" → "hospital", "/doctor/ip" → "doctor"
 * Returns null if the pathname doesn't match any module.
 */
export function getModuleFromPathname(pathname: string): ModuleKey | null {
  const segment = pathname.split('/').filter(Boolean)[0];
  if (segment && segment in MODULE_REGISTRY) {
    return segment as ModuleKey;
  }
  return null;
}
