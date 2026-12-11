import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

// Item 028: the front desk workspace opens these with the patient it already
// has, as a side panel, and needs to hear who was registered or booked.

vi.mock('@/hooks/use-hospital', () => ({
  usePatientSearch: () => ({ data: [], isLoading: false }),
  useDoctorsList: () => ({ data: [], isLoading: false }),
  useAvailableSlots: () => ({ data: [], isLoading: false }),
  useGlobalPatientSearch: () => ({ data: [], isLoading: false }),
  useProvisionLocalPatient: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/components/hospital/doctor-calendar-picker', () => ({ DoctorCalendarPicker: () => null }));
vi.mock('@/components/hospital/booking-fee-note', () => ({ BookingFeeNote: () => null }));

const apiPost = vi.fn();
const apiGet = vi.fn();
vi.mock('@/lib/api', () => ({
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import { FrontDeskRegisterDialog } from './frontdesk-register-dialog';
import { CreateAppointmentDialog } from './create-appointment-dialog';
import type { Patient } from '@/types';

const ASHA = { id: 'p1', mrn: 'MRN-1', firstName: 'Asha', lastName: 'Menon' } as Patient;

function wrap(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('FrontDeskRegisterDialog from the desk', () => {
  beforeEach(() => {
    apiPost.mockReset();
    apiGet.mockReset();
    apiGet.mockResolvedValue({ data: [] });
  });

  it('opens on the doctor step for the patient the desk already has', async () => {
    wrap(
      <FrontDeskRegisterDialog
        open
        onOpenChange={vi.fn()}
        initialMode="existing"
        initialPatient={ASHA}
        presentation="sheet"
      />,
    );

    const panel = await screen.findByRole('dialog');
    expect(panel).toHaveAttribute('data-slot', 'sheet-content');
    expect(await screen.findByText('Book Appointment')).toBeInTheDocument();
    expect(screen.getByText('Asha Menon')).toBeInTheDocument();
    expect(screen.getByText('· MRN-1')).toBeInTheDocument();
  });

  it('stays a popup everywhere else', async () => {
    wrap(<FrontDeskRegisterDialog open onOpenChange={vi.fn()} initialMode="new" />);
    expect(await screen.findByRole('dialog')).not.toHaveAttribute('data-slot', 'sheet-content');
    expect(screen.getByText('Patient Details')).toBeInTheDocument();
  });

  it('tells the desk who was registered', async () => {
    const user = userEvent.setup({ delay: null });
    const onRegistered = vi.fn();
    apiPost.mockResolvedValue({ data: ASHA });
    wrap(<FrontDeskRegisterDialog open onOpenChange={vi.fn()} initialMode="new" onRegistered={onRegistered} />);

    await user.type(screen.getByLabelText(/first name/i), 'Asha');
    await user.type(screen.getByLabelText(/last name/i), 'Menon');
    await user.type(screen.getByLabelText(/phone/i), '9876543210');
    await user.click(screen.getByRole('checkbox', { name: /^consent/i }));
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(onRegistered).toHaveBeenCalledWith(ASHA));
  });
});

describe('CreateAppointmentDialog from the desk', () => {
  beforeEach(() => {
    apiGet.mockReset();
    apiGet.mockResolvedValue({ data: null });
  });

  it('fills in the patient the desk already has', async () => {
    wrap(
      <CreateAppointmentDialog open onOpenChange={vi.fn()} initialPatient={ASHA} presentation="sheet" />,
    );
    expect(await screen.findByLabelText(/patient \*/i)).toHaveValue('Asha Menon (MRN-1)');
    expect(screen.getByRole('dialog')).toHaveAttribute('data-slot', 'sheet-content');
  });

  it('starts empty when opened without one', async () => {
    wrap(<CreateAppointmentDialog open onOpenChange={vi.fn()} />);
    expect(await screen.findByLabelText(/patient \*/i)).toHaveValue('');
  });
});
