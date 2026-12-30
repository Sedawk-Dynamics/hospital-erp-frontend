'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BarChart3, Building2, Copy } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useMyHospitals } from '@/hooks/use-hospitals';
import { useMySubscription } from '@/hooks/use-subscriptions';

/**
 * Where a hospital owner lands after signing in (gap #002): open one hospital,
 * see all of them together, or copy masters between them.
 */
export default function OwnerHomePage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { data: hospitals } = useMyHospitals();
  const { data: subData, isLoading: subLoading } = useMySubscription();

  const roleSlug = user?.role?.slug || user?.roles?.[0];
  const roleName = user?.role?.name || '';
  const isSuperAdmin = roleSlug === 'super_admin' || roleName === 'super_admin';
  const isOwner = roleSlug === 'admin' || roleName === 'admin';

  // Same gates as My Hospitals: the platform panel for the super admin, the
  // plain hospital list for staff, and the renewal page for a lapsed plan.
  useEffect(() => {
    if (!user) return;
    if (isSuperAdmin) router.replace('/super-admin');
    else if (!isOwner) router.replace('/select-hospital');
    else if (!subLoading && subData && !subData.active) router.replace('/subscription-expired');
  }, [user, isSuperAdmin, isOwner, subLoading, subData, router]);

  const count = hospitals?.length;
  const firstName = user?.firstName?.trim();

  const cards = [
    {
      href: '/select-hospital',
      icon: Building2,
      title: 'Select Hospital',
      body: 'Open one hospital to run its patients, billing, wards and staff, or add a new hospital.',
      foot: count === undefined ? 'Your hospitals' : `${count} hospital${count === 1 ? '' : 's'}`,
    },
    {
      href: '/combined-kpis',
      icon: BarChart3,
      title: 'Combined KPIs',
      body: 'Collections, bed occupancy, OPD visits and admissions across all your hospitals.',
      foot: 'All hospitals together',
    },
    {
      href: '/copy-masters',
      icon: Copy,
      title: 'Copy Masters',
      body: 'Copy services, tariffs, rooms and roles from one of your hospitals to another, after a preview.',
      foot: 'Group settings',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8 animate-fade-in-up">
        <h1 className="font-headline text-2xl font-extrabold">
          {firstName ? `Welcome, ${firstName}` : 'Welcome'}
        </h1>
        <p className="mt-1 font-label text-sm text-on-surface-variant">What would you like to do?</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {cards.map(({ href, icon: Icon, title, body, foot }, index) => (
          <Link
            key={href}
            href={href}
            className="group flex flex-col bg-surface-container-lowest rounded-xl shadow-sanctuary p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 animate-fade-in-up"
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mb-4">
              <Icon className="h-6 w-6" />
            </div>
            <h2 className="font-headline text-lg font-bold">{title}</h2>
            <p className="mt-1 font-label text-sm text-on-surface-variant flex-1">{body}</p>
            <div className="mt-5 pt-3 border-t border-surface-container flex items-center justify-between font-label text-sm">
              <span className="text-on-surface-variant">{foot}</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-primary">
                Open
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
