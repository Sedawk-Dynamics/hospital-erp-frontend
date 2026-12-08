import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HospitalLimit } from '@/hooks/use-hospitals';

// Gap #002: My Hospitals lets an owner add a hospital up to their plan's
// limit, with no approval; at the limit it points to the upgrade.

const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/select-hospital' }));
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return { default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => createElement('a', { href, ...props }, children) };
});

const limit = vi.fn();
vi.mock('@/hooks/use-hospitals', () => ({
  useHospitalLimit: () => ({ data: limit() }),
  useCreateHospital: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/use-subscriptions', () => ({ useMySubscription: () => ({ data: { active: true }, isLoading: false }) }));

import SelectHospitalPage from './page';
import { useAuthStore } from '@/stores/auth-store';
import { useClinicStore } from '@/stores/clinic-store';

const AKSHIT = { id: 't-a', name: 'Akshit Hospital', slug: 'akshit-hospital', hospitalCode: 'CEQJN9', isActive: true };

function setup(role: string, l: HospitalLimit | undefined, clinics = [AKSHIT]) {
  limit.mockReturnValue(l);
  const switchHospital = vi.fn();
  useAuthStore.setState({
    user: { id: 'u1', firstName: 'Akshit', lastName: 'Mehta', email: 'a@x.in', role: { slug: role, name: role } },
    switchHospital,
  } as never);
  useClinicStore.setState({
    clinics, selectedClinic: null, isLoading: false, fetchMyHospitals: vi.fn(), selectClinic: vi.fn(), clearClinic: vi.fn(),
  } as never);
  render(<SelectHospitalPage />);
  return { switchHospital };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('My Hospitals: adding a hospital', () => {
  it('an owner under the limit gets Add Hospital, which opens the form', async () => {
    setup('admin', { current: 1, max: 3, canCreate: true, reason: null });
    expect(screen.getByText('1/3 hospitals')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add Hospital' }));
    expect(await screen.findByText('Add a hospital')).toBeInTheDocument();
  });

  it('an owner at the limit is pointed to the upgrade instead', () => {
    setup('admin', { current: 3, max: 3, canCreate: false, reason: 'limit' }, [AKSHIT, { ...AKSHIT, id: 't-b', name: 'B' }, { ...AKSHIT, id: 't-c', name: 'C' }]);
    expect(screen.queryByRole('button', { name: 'Add Hospital' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Upgrade plan to add more/ })).toHaveAttribute('href', '/manage-subscription');
    expect(screen.getByText(/You have used all 3 hospitals your plan allows/)).toBeInTheDocument();
  });

  it('staff see neither, and no limit message meant for owners', () => {
    setup('receptionist', { current: 0, max: null, canCreate: false, reason: 'not_owner' }, [AKSHIT, { ...AKSHIT, id: 't-b', name: 'B' }]);
    expect(screen.queryByRole('button', { name: 'Add Hospital' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Upgrade/)).not.toBeInTheDocument();
    expect(screen.queryByText(/hospitals your plan allows/)).not.toBeInTheDocument();
  });

  it('an owner with one hospital stays on the list, so they can add another', () => {
    const { switchHospital } = setup('admin', { current: 1, max: 3, canCreate: true, reason: null });
    expect(screen.getByText('Akshit Hospital')).toBeInTheDocument();
    expect(switchHospital).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

// Gap #002: one doctor, two hospitals. An account in each with the same email
// and password shows a card for each; picking the other hospital switches this
// browser into the account there, so only that hospital's data is seen.
describe('My Hospitals: staff who work in two hospitals', () => {
  const KUNAL = { id: 't-k', name: 'Kunal Hospital', slug: 'kunal-hospital', hospitalCode: 'QS3Z9E', isActive: true };

  function staff(selectedClinic: typeof AKSHIT | null = null) {
    limit.mockReturnValue({ current: 0, max: null, canCreate: false, reason: 'not_owner' });
    const switchHospital = vi.fn().mockResolvedValue({
      accessToken: 'a', refreshToken: 'r',
      user: { id: 'u-k', tenantId: KUNAL.id, role: { slug: 'doctor', name: 'doctor' } },
      tenant: KUNAL,
    });
    const fetchMyHospitals = vi.fn();
    const selectClinic = vi.fn();
    const clearClinic = vi.fn();
    useAuthStore.setState({
      user: {
        id: 'u-a', firstName: 'Doctor', lastName: 'Test', email: 'doctor@akshit.test',
        role: { slug: 'doctor', name: 'doctor' }, tenantId: AKSHIT.id, tenant: { id: AKSHIT.id, name: AKSHIT.name },
      },
      switchHospital,
    } as never);
    useClinicStore.setState({
      clinics: [AKSHIT, KUNAL], selectedClinic, isLoading: false, fetchMyHospitals, selectClinic, clearClinic,
    } as never);
    render(<SelectHospitalPage />);
    return { switchHospital, fetchMyHospitals, selectClinic, clearClinic };
  }

  it('lists the hospitals they work in, from their own accounts', () => {
    const { fetchMyHospitals, switchHospital } = staff();
    expect(fetchMyHospitals).toHaveBeenCalled();
    expect(screen.getByText('Akshit Hospital')).toBeInTheDocument();
    expect(screen.getByText('Kunal Hospital')).toBeInTheDocument();
    // Two hospitals: they choose; nothing is opened for them.
    expect(switchHospital).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens the hospital they are signed in to without switching', async () => {
    const { switchHospital, selectClinic } = staff();
    await userEvent.setup().click(screen.getByText('Akshit Hospital'));
    expect(switchHospital).not.toHaveBeenCalled();
    expect(selectClinic).toHaveBeenCalledWith(AKSHIT);
    expect(router.push).toHaveBeenCalled();
  });

  it('switches into their account in the other hospital before opening it', async () => {
    const { switchHospital, selectClinic } = staff();
    await userEvent.setup().click(screen.getByText('Kunal Hospital'));
    expect(switchHospital).toHaveBeenCalledWith(KUNAL.id);
    expect(selectClinic).toHaveBeenCalledWith(expect.objectContaining({ id: KUNAL.id, name: 'Kunal Hospital' }));
    expect(router.push).toHaveBeenCalled();
  });

  it('forgets a hospital kept from an earlier sign-in that this session is not in', () => {
    const { clearClinic } = staff(KUNAL as typeof AKSHIT);
    expect(clearClinic).toHaveBeenCalled();
  });

  it('keeps the hospital this session is in', () => {
    const { clearClinic } = staff(AKSHIT);
    expect(clearClinic).not.toHaveBeenCalled();
  });
});
