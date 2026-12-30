import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  requests: [] as unknown[],
  theaters: [] as unknown[],
  schedule: vi.fn(),
  userId: 'user-a',
}));

vi.mock('@/hooks/use-ot', () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useOTRequests: () => ({ data: { data: mocks.requests }, isLoading: false, isError: false }),
    useOperatingTheaters: () => ({ data: mocks.theaters, isLoading: false }),
    useOTRequest: () => ({ data: undefined }),
    useCreateOTRequest: idle,
    useApproveOTRequest: idle,
    useUpdateOTRequest: idle,
    useScheduleOT: () => ({ mutate: mocks.schedule, isPending: false }),
    otConflictsFromError: (e: { info?: unknown }) => e.info ?? null,
  };
});
vi.mock('@/hooks/use-hospital', () => ({ useDoctorsList: () => ({ data: [] }) }));
vi.mock('@/hooks/use-clinical', () => ({ useAdmissions: () => ({ data: { data: [] } }) }));
vi.mock('@/hooks/use-permissions', () => ({ usePermissions: () => ({ runsHospital: () => false }) }));
vi.mock('@/hooks/use-ot-calendar', () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useOtRoomCalendar: () => ({ data: undefined }),
    useSetOtRoomHours: idle,
    useCreateOtBlock: idle,
    useRemoveOtBlock: idle,
  };
});
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { id: mocks.userId } }),
}));

import { OtScheduleBoard } from './ot-schedule-board';

const REQUEST = {
  id: 'ot-1',
  patientId: 'p-1',
  patient: { id: 'p-1', firstName: 'Sample', lastName: 'Patient' },
  doctorId: 'doc-a',
  doctor: { id: 'doc-a', user: { id: 'user-a', firstName: 'Asha', lastName: 'Rao' } },
  otId: 'room-1',
  surgeryName: 'Appendectomy',
  procedureName: 'Appendectomy',
  preferredDate: '2026-12-20T00:00:00.000Z',
  preferredTime: '1970-01-01T09:00:00.000Z',
  status: 'requested',
  priority: 'routine',
};

/** Opens the dialog and moves the case off the doctor's preferred 09:00. */
function moveCase() {
  render(<OtScheduleBoard title="OT Scheduling" canManageTheatres={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
  const time = document.querySelector('input[name="scheduledStartTime"]') as HTMLInputElement;
  fireEvent.change(time, { target: { value: '14:00' } });
}

describe('OtScheduleBoard for doctors', () => {
  beforeEach(() => {
    mocks.schedule.mockReset();
    mocks.requests = [REQUEST];
    mocks.theaters = [{ id: 'room-1', name: 'OT-1', status: 'available' }];
    mocks.userId = 'user-a';
  });

  it('offers the same booking and scheduling actions as the OT desk', () => {
    render(<OtScheduleBoard title="OT Scheduling" canManageTheatres={false} />);
    expect(screen.getByRole('heading', { name: 'OT Scheduling' })).toBeInTheDocument();
    for (const name of ['Book OT', 'Approve', 'Reschedule', 'Cancel']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    // The patient signs in the portal: a doctor only sees the status.
    expect(screen.getByText('Consent pending')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /consent/i })).not.toBeInTheDocument();
  });

  it('does not book until planned or emergency is chosen', async () => {
    render(<OtScheduleBoard title="OT Scheduling" canManageTheatres={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Book OT' }));
    const choice = screen.getByRole('button', { name: /No family consent/ });
    expect(choice).toHaveAttribute('aria-pressed', 'false');
    fireEvent.submit(document.querySelector('form')!);
    expect(await screen.findByText('Choose Planned, Urgent or Emergency')).toBeInTheDocument();
    fireEvent.click(choice);
    expect(choice).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.queryByText('Choose Planned, Urgent or Emergency')).not.toBeInTheDocument());
  });

  it('lets a doctor move their own case without a reason', async () => {
    moveCase();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm schedule' }));
    await waitFor(() => expect(mocks.schedule).toHaveBeenCalled());
    expect(mocks.schedule.mock.calls[0][0]).toMatchObject({ id: 'ot-1', scheduledStartTime: '14:00' });
  });

  it("requires a reason to move a colleague's case", async () => {
    mocks.userId = 'user-b';
    moveCase();
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule & notify doctor' }));
    await new Promise((r) => setTimeout(r, 50));
    expect(mocks.schedule).not.toHaveBeenCalled();
  });

  describe('when the chosen time is busy', () => {
    const busy = { conflicts: [{ kind: 'theatre', message: 'OT-1 is already booked 14:00–15:00' }] };
    const submitInto = async (info: object) => {
      mocks.schedule.mockImplementationOnce((_v, o) => o.onError({ info: { ...busy, ...info } }));
      moveCase();
      fireEvent.click(screen.getByRole('button', { name: 'Confirm schedule' }));
      await screen.findByText(/already booked 14:00/);
    };

    it('gives planned surgery no way to book anyway', async () => {
      await submitInto({ canOverride: false, reasonRequired: true });
      expect(screen.getByText(/Pick another time/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Book a/ })).not.toBeInTheDocument();
    });

    it('lets an emergency take the slot only with a reason', async () => {
      await submitInto({ canOverride: true, reasonRequired: true });
      const book = screen.getByRole('button', { name: 'Book as emergency' });
      expect(book).toBeDisabled();
      fireEvent.change(screen.getByLabelText(/Reason for taking this slot/), { target: { value: 'Ruptured appendix' } });
      fireEvent.click(book);
      await waitFor(() => expect(mocks.schedule).toHaveBeenCalledTimes(2));
      expect(mocks.schedule.mock.calls[1][0]).toMatchObject({ overrideConflicts: true, overrideReason: 'Ruptured appendix' });
    });
  });

  it('does not send doctors to the admin-only OT Settings', () => {
    mocks.theaters = [];
    render(<OtScheduleBoard title="OT Scheduling" canManageTheatres={false} />);
    expect(screen.getByText(/Ask the hospital admin to add one/)).toBeInTheDocument();
  });
});
