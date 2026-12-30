import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Gap #002: one person, several hospitals. Adding someone who already works in
// another hospital of the same owner keeps the password they use there, so they
// sign in once and see a card for each hospital.

const useLinkedAccount = vi.fn();
vi.mock('@/hooks/use-users', () => ({
  useLinkedAccount: (email: string, enabled: boolean) => useLinkedAccount(email, enabled),
}));
// No waiting in tests: the email is checked as typed.
vi.mock('@/hooks/use-debounce', () => ({ useDebounce: <T,>(v: T) => v }));
vi.mock('@/lib/api', () => ({ apiGet: vi.fn().mockResolvedValue({ data: [] }) }));

import { UserFormDialog } from './user-form-dialog';

const ROLES = [{ id: 'r-doc', name: 'doctor', _count: { userRoles: 1 } }] as never;
const onSubmit = vi.fn();

function open(linkAccounts = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <UserFormDialog
        open
        onOpenChange={vi.fn()}
        user={null}
        roles={ROLES}
        isSubmitting={false}
        onSubmit={onSubmit}
        linkAccounts={linkAccounts}
      />
    </QueryClientProvider>,
  );
}

async function fill(email: string, password?: string) {
  const u = userEvent.setup();
  await u.type(screen.getByLabelText('First Name'), 'Doctor');
  await u.type(screen.getByLabelText('Last Name'), 'Test');
  if (password) await u.type(screen.getByLabelText('Password'), password);
  await u.type(screen.getByLabelText('Email'), email);
  await u.click(screen.getByRole('checkbox'));
  // A doctor now needs the issuing council and licence expiry (dev's doctor fields).
  await u.type(screen.getByLabelText('Issuing Council'), 'NMC');
  await u.type(screen.getByLabelText('License Expiry'), '2030-12-31');
  return u;
}

beforeEach(() => {
  vi.clearAllMocks();
  useLinkedAccount.mockImplementation((email: string, enabled: boolean) => ({
    data: enabled && email === 'doctor@akshit.test' ? { hospitals: ['Akshit Hospital'] } : { hospitals: [] },
  }));
});

describe('Add User: someone who already works in another hospital', () => {
  it('asks for no password, says where they work, and keeps their password', async () => {
    open();
    // A password typed before the check came back must not be sent.
    const u = await fill('doctor@akshit.test', 'something-else');

    expect(screen.getByRole('status')).toHaveTextContent('This person already works in Akshit Hospital');
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Create User' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ email: 'doctor@akshit.test', password: '', roleIds: ['r-doc'] });
  });

  it('asks a new person for a password, and says so when it is too short', async () => {
    open();
    const u = await fill('new@kunal.test', 'short');

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Create User' }));

    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the password typed for a new person', async () => {
    open();
    const u = await fill('new@kunal.test', 'long-enough-1');
    await u.click(screen.getByRole('button', { name: 'Create User' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ password: 'long-enough-1' });
  });

  it('does not check at all where the caller has not asked for it', async () => {
    open(false);
    await fill('doctor@akshit.test');
    expect(useLinkedAccount).not.toHaveBeenCalledWith('doctor@akshit.test', true);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });
});
