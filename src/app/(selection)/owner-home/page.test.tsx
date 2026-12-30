import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// Where a hospital owner lands after signing in (gap #002).

const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/owner-home' }));
// The shared setup renders a Link as bare children; these cards are links.
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) =>
      createElement('a', { href, ...props }, children),
  };
});

const sub = vi.fn();
vi.mock('@/hooks/use-subscriptions', () => ({ useMySubscription: () => sub() }));
vi.mock('@/hooks/use-hospitals', () => ({ useMyHospitals: () => ({ data: [{ id: 't-a' }, { id: 't-b' }] }) }));

import OwnerHomePage from './page';
import { useAuthStore } from '@/stores/auth-store';

const as = (slug: string) =>
  useAuthStore.setState({ user: { id: 'u1', firstName: 'Akshit', lastName: 'Mehta', email: 'a@x.in', role: { slug, name: slug } } as never });

beforeEach(() => {
  vi.clearAllMocks();
  sub.mockReturnValue({ data: { active: true }, isLoading: false });
});

describe('owner home', () => {
  it('offers the ways in: one hospital, all of them together, or copying masters', () => {
    as('admin');
    render(<OwnerHomePage />);
    expect(screen.getByText('Welcome, Akshit')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Select Hospital/ })).toHaveAttribute('href', '/select-hospital');
    expect(screen.getByRole('link', { name: /Combined KPIs/ })).toHaveAttribute('href', '/combined-kpis');
    expect(screen.getByRole('link', { name: /Copy Masters/ })).toHaveAttribute('href', '/copy-masters');
    expect(screen.getByText('2 hospitals')).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('sends a lapsed plan to the renewal page', () => {
    as('admin');
    sub.mockReturnValue({ data: { active: false }, isLoading: false });
    render(<OwnerHomePage />);
    expect(router.replace).toHaveBeenCalledWith('/subscription-expired');
  });

  it('sends staff to their hospital list and the super admin to the platform panel', () => {
    as('receptionist');
    const { unmount } = render(<OwnerHomePage />);
    expect(router.replace).toHaveBeenCalledWith('/select-hospital');
    unmount();

    as('super_admin');
    render(<OwnerHomePage />);
    expect(router.replace).toHaveBeenCalledWith('/super-admin');
  });
});
