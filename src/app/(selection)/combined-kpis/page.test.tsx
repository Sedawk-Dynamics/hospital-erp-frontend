import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GroupKpis } from '@/hooks/use-hospitals';

// Combined KPIs (gap #002, step 3): the owner's hospitals together, each one
// opening its own dashboard.

const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/combined-kpis' }));

const kpis = vi.fn();
vi.mock('@/hooks/use-hospitals', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-hospitals')>()),
  useGroupKpis: (period: string) => kpis(period),
}));

const enter = vi.fn();
vi.mock('@/hooks/use-enter-hospital', () => ({ useEnterHospital: () => ({ enter, enteringId: null }) }));

import CombinedKpisPage from './page';
import { useAuthStore } from '@/stores/auth-store';

const hospital = (over: Partial<GroupKpis['hospitals'][number]>) => ({
  id: 't-a', name: 'Akshit Hospital', slug: 'akshit-hospital', hospitalCode: 'HB6BE8', city: 'Dehradun', isActive: true,
  collections: 0, advances: 0, opdVisits: 0, admittedNow: 0, newAdmissions: 0,
  beds: { total: 0, occupied: 0, occupancyPercent: null }, ...over,
});

const DATA: GroupKpis = {
  period: 'today', from: '2026-12-04', to: '2026-12-04',
  totals: {
    hospitals: 2, collections: 125000.5, advances: 2000, opdVisits: 42, admittedNow: 7, newAdmissions: 3,
    beds: { total: 40, occupied: 10, occupancyPercent: 25 },
  },
  hospitals: [
    hospital({ collections: 100000.5, opdVisits: 30, admittedNow: 7, newAdmissions: 2, beds: { total: 30, occupied: 10, occupancyPercent: 33.3 } }),
    hospital({ id: 't-b', name: 'Kunal Hospital', hospitalCode: 'EPWX8L', city: null, collections: 25000, advances: 2000, opdVisits: 12, newAdmissions: 1, beds: { total: 10, occupied: 0, occupancyPercent: 0 } }),
  ],
};

const asOwner = () =>
  useAuthStore.setState({ user: { id: 'u1', firstName: 'Akshit', lastName: 'Mehta', email: 'a@x.in', role: { slug: 'admin', name: 'admin' } } as never });

beforeEach(() => {
  vi.clearAllMocks();
  asOwner();
  kpis.mockReturnValue({ data: DATA, isLoading: false, isError: false, refetch: vi.fn() });
});

describe('combined KPIs page', () => {
  it('shows the four totals across every hospital', () => {
    render(<CombinedKpisPage />);
    expect(screen.getByText('2 hospitals · 4 Dec 2026')).toBeInTheDocument();

    const tile = (label: string) => screen.getByText(label, { selector: 'p' }).closest('div.rounded-xl') as HTMLElement;
    expect(within(tile('Collections')).getByText('₹1,25,000.50')).toBeInTheDocument();
    expect(within(tile('Collections')).getByText(/plus ₹2,000.00 in advances held/)).toBeInTheDocument();
    expect(within(tile('Occupancy')).getByText('25%')).toBeInTheDocument();
    expect(within(tile('Occupancy')).getByText('10 of 40 beds occupied now')).toBeInTheDocument();
    expect(within(tile('OPD Visits')).getByText('42')).toBeInTheDocument();
    expect(within(tile('Admissions')).getByText('7')).toBeInTheDocument();
    expect(within(tile('Admissions')).getByText('Admitted now · 3 new today')).toBeInTheDocument();
  });

  it('lists each hospital with its own figures', () => {
    render(<CombinedKpisPage />);
    const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;
    expect(within(row('Akshit Hospital')).getByText('₹1,00,000.50')).toBeInTheDocument();
    expect(within(row('Akshit Hospital')).getByText('33.3%')).toBeInTheDocument();
    expect(within(row('Akshit Hospital')).getByText('10/30 beds')).toBeInTheDocument();
    expect(within(row('Kunal Hospital')).getByText('+ ₹2,000.00 advances')).toBeInTheDocument();
    expect(within(row('Kunal Hospital')).getByText('12')).toBeInTheDocument();
  });

  it('opens the hospital\'s own dashboard', async () => {
    const user = userEvent.setup();
    render(<CombinedKpisPage />);
    await user.click(screen.getByRole('button', { name: 'Open Kunal Hospital dashboard' }));
    expect(enter).toHaveBeenCalledWith('t-b', '/hospital/dashboard');
  });

  it('does not open an inactive hospital', () => {
    kpis.mockReturnValue({
      data: { ...DATA, hospitals: [hospital({ isActive: false })] }, isLoading: false, isError: false, refetch: vi.fn(),
    });
    render(<CombinedKpisPage />);
    expect(screen.getByText('Inactive')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Akshit Hospital dashboard' })).toBeDisabled();
  });

  it('asks for the chosen period', async () => {
    const user = userEvent.setup();
    render(<CombinedKpisPage />);
    expect(kpis).toHaveBeenLastCalledWith('today');
    await user.click(screen.getByRole('button', { name: 'This month' }));
    expect(kpis).toHaveBeenLastCalledWith('month');
    expect(screen.getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows a dash, not 0%, when no beds are set up', () => {
    kpis.mockReturnValue({
      data: { ...DATA, totals: { ...DATA.totals, beds: { total: 0, occupied: 0, occupancyPercent: null } } },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    render(<CombinedKpisPage />);
    expect(screen.getByText('No beds set up yet')).toBeInTheDocument();
  });

  it('sends staff who are not owners to their hospital list', () => {
    useAuthStore.setState({ user: { id: 'u2', firstName: 'N', lastName: 'S', email: 'n@x.in', role: { slug: 'nurse', name: 'nurse' } } as never });
    render(<CombinedKpisPage />);
    expect(router.replace).toHaveBeenCalledWith('/select-hospital');
  });
});
