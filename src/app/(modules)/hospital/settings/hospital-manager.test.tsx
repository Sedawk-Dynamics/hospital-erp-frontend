import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactElement } from 'react';
import { render as rtlRender, renderHook, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth-store';
import { usePermissions } from '@/hooks/use-permissions';

// Gap #002: the Hospital Manager runs one hospital with the admin's screens,
// but staff accounts are view-only and the bank account stays with the admin.

const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/hospital/settings' }));

const STAFF = {
  id: 'u-2', firstName: 'Asha', lastName: 'Rao', email: 'asha@kunal.test', phone: null, isActive: true,
  is2faEnabled: false, createdAt: '2026-12-01T00:00:00.000Z',
  userRoles: [{ role: { id: 'r-doc', name: 'doctor' } }],
};
vi.mock('@/hooks/use-users', () => ({
  useUsersList: () => ({ data: { data: [STAFF], meta: { page: 1, totalPages: 1, total: 1 } }, isLoading: false }),
  useRolesList: () => ({ data: [] }),
  useUserStats: () => ({ data: { activeCount: 1, maxUsers: null } }),
  useCreateUser: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateUser: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useLinkedAccount: () => ({ data: undefined, isFetching: false }),
}));

import UsersPage from './users/page';
import SettingsPage from './page';

const render = (ui: ReactElement) =>
  rtlRender(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>,
  );

const signIn = (role: string) =>
  useAuthStore.setState({ user: { id: 'u-1', firstName: 'M', lastName: 'G', email: 'm@kunal.test', role: { id: 'r', name: role } } } as never);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Hospital Manager permissions', () => {
  it('match the admin, with staff accounts and roles view-only', () => {
    signIn('hospital_manager');
    const { result } = renderHook(() => usePermissions());
    const { canAccess, runsHospital, isAdmin } = result.current;

    expect(canAccess('users', 'read')).toBe(true);
    for (const action of ['create', 'update', 'delete'] as const) {
      expect(canAccess('users', action), `users:${action}`).toBe(false);
      expect(canAccess('roles', action), `roles:${action}`).toBe(false);
    }
    expect(canAccess('billing', 'approve')).toBe(true);
    expect(canAccess('patients', 'create')).toBe(true);
    // Runs the hospital, but is not the owner.
    expect(runsHospital()).toBe(true);
    expect(isAdmin()).toBe(false);
  });
});

describe('Users page', () => {
  it('shows the staff list to the manager, view only', () => {
    signIn('hospital_manager');
    render(<UsersPage />);

    expect(screen.getByText('asha@kunal.test')).toBeInTheDocument();
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add User/ })).not.toBeInTheDocument();
    // No row menu: no Edit, no Deactivate.
    expect(screen.queryByRole('button', { name: 'Actions for Asha Rao' })).not.toBeInTheDocument();
  });

  it('still lets the admin add and change staff', () => {
    signIn('admin');
    render(<UsersPage />);

    expect(screen.getByRole('button', { name: /Add User/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions for Asha Rao' })).toBeInTheDocument();
    expect(screen.queryByText('View only')).not.toBeInTheDocument();
  });
});

describe('Settings', () => {
  it('does not offer the bank account to the manager', () => {
    signIn('hospital_manager');
    render(<SettingsPage />);
    expect(screen.queryByText('Bank Account')).not.toBeInTheDocument();
    expect(screen.getByText('User Access Configuration')).toBeInTheDocument();
    expect(screen.getByText('GST Registration')).toBeInTheDocument();
  });

  it('offers it to the admin', () => {
    signIn('admin');
    render(<SettingsPage />);
    expect(screen.getByText('Bank Account')).toBeInTheDocument();
  });
});
