'use client';

import { useRouter } from 'next/navigation';
import { usePermissions } from '@/hooks/use-permissions';
import { Building2, UserCog, Wrench, Layout, ChevronRight, ShieldCheck, Smartphone } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface SettingsGroup {
  title: string;
  icon: LucideIcon;
  /** adminOnly: the hospital admin and owner only, never the Hospital Manager. */
  items: { label: string; href: string; comingSoon?: boolean; adminOnly?: boolean }[];
}

const settingsGroups: SettingsGroup[] = [
  {
    title: 'Clinic Configuration',
    icon: Building2,
    items: [
      { label: 'Hospital', href: '/hospital/settings/hospital-info' },
      // Where the hospital's money is paid out: the admin's and owner's alone.
      { label: 'Bank Account', href: '/hospital/settings/bank-account', adminOnly: true },
      { label: 'Referral', href: '#', comingSoon: true },
      { label: 'Corporate', href: '#', comingSoon: true },
      { label: 'Room', href: '/hospital/settings/rooms' },
      { label: 'Insurance', href: '/hospital/settings/insurance' },
      // Gap 036: the medical records desk reads every filled-in patient form.
      { label: 'MRD (Form Submissions)', href: '/hospital/settings/forms?tab=submissions' },
      { label: 'Membership', href: '#', comingSoon: true },
      { label: 'Telemedicine', href: '#', comingSoon: true },
    ],
  },
  {
    title: 'User Configuration',
    icon: UserCog,
    items: [
      { label: 'User Access Configuration', href: '/hospital/settings/users' },
      { label: 'Doctor Schedules & Fees', href: '/hospital/settings/doctor-schedules' },
      { label: 'Doctor Leave Requests', href: '/hr/leaves' },
      { label: 'Staff Notices', href: '/hospital/settings/staff-notices' },
    ],
  },
  {
    title: 'Service Configuration',
    icon: Wrench,
    items: [
      { label: 'Service Master Configuration', href: '/hospital/settings/services' },
      { label: 'Registration Fee', href: '/hospital/settings/registration-fee' },
      { label: 'Follow-up Rules', href: '/hospital/settings/follow-up-rules' },
      { label: 'Promo Campaigns', href: '/hospital/settings/campaigns' },
      { label: 'GST Registration', href: '/hospital/settings/gst' },
      // Where the auditor maps each service to a SAC code and signs it off.
      // Until a tariff is approved its own rate is not used, so this is not
      // optional setup — it is what makes the classification take effect.
      { label: 'GST Classification', href: '/hospital/settings/gst-classification' },
    ],
  },
  {
    title: 'Layouts / Templates',
    icon: Layout,
    items: [
      { label: 'Patient Forms', href: '/hospital/settings/forms' },
      // Gap 036: the Layout and Template tiles led nowhere. Hidden until they
      // are built; form templates live under Patient Forms → Templates.
      { label: 'Card Layout Configuration', href: '#', comingSoon: true },
    ],
  },
  {
    // Item 025: the QR self-registration form (Hospital Admin and MRD).
    title: 'Mobile App',
    icon: Smartphone,
    items: [{ label: 'Registration Form (QR self-registration)', href: '/hospital/settings/self-registration' }],
  },
  {
    title: 'Compliance & Audit',
    icon: ShieldCheck,
    items: [
      { label: 'Audit Logs', href: '/hospital/audit-logs' },
      { label: 'Controlled Drugs', href: '/hospital/settings/controlled-drugs' },
    ],
  },
];

export default function SettingsPage() {
  const router = useRouter();
  const { roleSlug } = usePermissions();
  const isManager = roleSlug === 'hospital_manager';

  return (
    <div className="space-y-6 animate-fade-in-up">
      <h1 className="font-headline text-xl font-bold">Settings</h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {settingsGroups.map((group) => {
          const Icon = group.icon;
          return (
            <div key={group.title} className="bg-surface-container-lowest rounded-xl shadow-sanctuary">
              <div className="flex items-center gap-2 border-b border-surface-container px-4 py-3">
                <Icon className="h-5 w-5 text-primary" />
                <h3 className="font-headline text-lg font-bold">{group.title}</h3>
              </div>
              <div className="p-2">
                {group.items.filter((item) => !(item.adminOnly && isManager)).map((item) => {
                  const isNavigable = item.href !== '#';
                  return (
                    <button
                      key={item.label}
                      onClick={() => isNavigable && router.push(item.href)}
                      disabled={!isNavigable}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left font-label text-sm hover:bg-surface-container-low transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span>
                        {item.label}
                        {item.comingSoon && (
                          <span className="ml-2 font-label text-[10px] text-on-surface-variant">
                            (coming soon)
                          </span>
                        )}
                      </span>
                      {isNavigable && (
                        <ChevronRight className="h-4 w-4 text-on-surface-variant" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
