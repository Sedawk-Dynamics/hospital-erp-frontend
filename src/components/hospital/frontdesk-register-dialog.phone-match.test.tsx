import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type React from 'react';

// #025: a number already on file here must be shown as a possible duplicate the
// desk answers (open that patient, or confirm a different person), and a refusal
// must be readable on the form, not only in a toast.

vi.mock('@/hooks/use-hospital', () => ({
  usePatientSearch: () => ({ data: [], isLoading: false }),
  useDoctorsList: () => ({ data: [], isLoading: false }),
  useAvailableSlots: () => ({ data: [], isLoading: false }),
  useGlobalPatientSearch: () => ({ data: [], isLoading: false }),
  useProvisionLocalPatient: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/components/hospital/doctor-calendar-picker', () => ({ DoctorCalendarPicker: () => null }));
vi.mock('@/components/hospital/booking-fee-note', () => ({ BookingFeeNote: () => null }));
// The design-system dropdown does not open in jsdom; a native <select> stands in
// so the test can make the choice the desk makes.
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }: { value?: string | null; onValueChange?: (v: string | null) => void; children: React.ReactNode }) => (
    <select value={value ?? ''} onChange={(e) => onValueChange?.(e.target.value || null)}>
      <option value="">—</option>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectGroup: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectLabel: () => null,
  SelectSeparator: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => <option value={value}>{children}</option>,
}));

const apiPost = vi.fn();
const apiGet = vi.fn();
vi.mock('@/lib/api', () => ({
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));
const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    error: (...a: unknown[]) => toastError(...a),
    success: (...a: unknown[]) => toastSuccess(...a),
    info: vi.fn(),
  },
}));

import { FrontDeskRegisterDialog } from './frontdesk-register-dialog';
import { useAuthStore } from '@/stores/auth-store';

const HOSPITAL = 'hospital-1';
const RAVI_ACCOUNT = {
  id: 'acct-ravi',
  firstName: 'GSTR2',
  lastName: 'Ravi',
  email: 'phone-9999012152@auto.hospital.local',
  phone: '9999012152',
  tenantId: 'platform',
  patients: [{ id: 'p-ravi', tenantId: HOSPITAL, mrn: 'MRN-20261215-0001' }],
};
const RAVI_HERE = {
  id: 'p-ravi',
  mrn: 'MRN-20261215-0001',
  firstName: 'GSTR2',
  lastName: 'Ravi',
  gender: 'male',
  relationship: 'self',
  isSelf: true,
};

function renderDialog() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FrontDeskRegisterDialog open onOpenChange={vi.fn()} initialMode="new" />
    </QueryClientProvider>,
  );
}

async function fillNewPerson(user: ReturnType<typeof userEvent.setup>, phone: string) {
  await user.type(screen.getByLabelText(/first name/i), 'Sita');
  await user.type(screen.getByLabelText(/last name/i), 'Ravi');
  await user.type(screen.getByLabelText(/phone/i), phone);
  await user.click(screen.getByRole('checkbox', { name: /^consent/i }));
}

describe('FrontDeskRegisterDialog — number already on file (#025)', () => {
  beforeEach(() => {
    apiPost.mockReset();
    apiGet.mockReset();
    toastError.mockReset();
    toastSuccess.mockReset();
    useAuthStore.setState({ user: { tenantId: HOSPITAL } } as never);
    apiGet.mockImplementation(async (url: string) => {
      if (url === '/users/by-contact') return { data: [RAVI_ACCOUNT] };
      if (url === `/patients/by-user/${RAVI_ACCOUNT.id}`) return { data: [RAVI_HERE] };
      return { data: [] };
    });
  });

  it('shows who already has the number, typed with +91 and a space', async () => {
    const user = userEvent.setup({ delay: null });
    renderDialog();
    await user.type(screen.getByLabelText(/phone/i), '+91 9999012152');

    expect(await screen.findByText(/possible duplicate: this number is already on file here/i)).toBeInTheDocument();
    expect(screen.getByText('MRN-20261215-0001 · male · self')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open existing patient/i })).toBeInTheDocument();
    // Never the "new number" promise for a number that is not new.
    expect(screen.queryByText(/new number\./i)).not.toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith('/users/by-contact', { params: { phone: '+919999012152' } });
  });

  it('will not save a second record until the desk answers the question', async () => {
    const user = userEvent.setup({ delay: null });
    renderDialog();
    await fillNewPerson(user, '9999012152');
    await screen.findByText(/possible duplicate/i);

    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/choose how this person is related/i);
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('asks for "This is a different person" once a relationship is chosen', async () => {
    const user = userEvent.setup({ delay: null });
    renderDialog();
    await fillNewPerson(user, '9999012152');
    await screen.findByText(/possible duplicate/i);

    const relationship = screen
      .getAllByRole('combobox')
      .find((el) => Array.from((el as HTMLSelectElement).options).some((o) => o.value === 'spouse'));
    await user.selectOptions(relationship!, 'spouse');
    await user.click(screen.getByRole('button', { name: /register patient/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/this is a different person/i);
    expect(apiPost).not.toHaveBeenCalled();

    apiPost.mockResolvedValue({ data: { id: 'p-sita', mrn: 'MRN-NEW' } });
    await user.click(screen.getByRole('checkbox', { name: /this is a different person/i }));
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        '/patients',
        expect.objectContaining({ userId: RAVI_ACCOUNT.id, relationship: 'spouse' }),
      ),
    );
  });

  it('opens the existing patient instead of registering', async () => {
    const user = userEvent.setup({ delay: null });
    renderDialog();
    await user.type(screen.getByLabelText(/phone/i), '9999012152');
    await user.click(await screen.findByRole('button', { name: /open existing patient/i }));

    expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('MRN-20261215-0001'));
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('shows a refusal on the form, not only in a toast', async () => {
    const user = userEvent.setup({ delay: null });
    apiGet.mockResolvedValue({ data: [] }); // nobody owns the number
    apiPost.mockRejectedValue({ response: { status: 500, data: { message: 'Database is busy, try again' } } });
    renderDialog();
    await fillNewPerson(user, '9123456780');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Database is busy, try again');
  });

  it('turns a phone clash from the server into the duplicate question', async () => {
    const user = userEvent.setup({ delay: null });
    apiGet.mockResolvedValue({ data: [] });
    apiPost.mockRejectedValue({
      response: {
        status: 409,
        data: {
          message: "This phone number is already on GSTR2 Ravi's file (MRN-20261215-0001) at this hospital.",
          code: 'DUPLICATE_PATIENT',
          details: { matchedOn: 'phone', canRegisterAnyway: false, patient: { ...RAVI_HERE, phone: '9999012152', dateOfBirth: null } },
        },
      },
    });
    renderDialog();
    await fillNewPerson(user, '9999012152');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText(/did you mean this patient\?/i)).toBeInTheDocument();
    expect(screen.getByText(/this phone number is already on a patient’s file at this hospital/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /register anyway/i })).not.toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
  });
});
