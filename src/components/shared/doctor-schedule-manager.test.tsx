import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// A new doctor starts with every day off. Saving before adding a shift used to
// send an empty weekly pattern, which the server refuses, so the admin saw a
// validation error and no timings were set. Now the fee is saved on its own and
// the screen says to add a shift.

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const saveSchedule = vi.fn();
const saveProfile = vi.fn();
let profile: { consultationFee: number | null; schedules: unknown[] };
let elsewhere: { hospitals: { hospital: string | null; weekly: { dayOfWeek: number; startTime: string; endTime: string }[] }[] };
vi.mock('@/hooks/use-doctor-schedule', () => ({
  useDoctorProfileWithSchedules: () => ({ data: profile, isLoading: false }),
  useOtherHospitalTimings: () => ({ data: elsewhere }),
  useUpdateDoctorSchedule: () => ({ mutateAsync: saveSchedule, isPending: false }),
  useUpdateDoctorProfile: () => ({ mutateAsync: saveProfile, isPending: false }),
}));
vi.mock('@/hooks/use-schedule-overrides', () => ({
  useScheduleOverrides: () => ({ data: [] }),
  useDeleteScheduleOverride: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/components/hospital/schedule-override-editor', () => ({ ScheduleOverrideEditor: () => null }));
vi.mock('@/components/hospital/follow-up-rule-form', () => ({ DoctorFollowUpRuleCard: () => null }));

import { DoctorScheduleManager } from './doctor-schedule-manager';

beforeEach(() => {
  vi.clearAllMocks();
  saveSchedule.mockResolvedValue([]);
  saveProfile.mockResolvedValue({});
  profile = { consultationFee: null, schedules: [] };
  elsewhere = { hospitals: [] };
});

const save = () => screen.getByRole('button', { name: /Save Weekly Pattern/ });

describe('doctor timings: saving', () => {
  it('saves the fee and asks for a shift when no day has one', async () => {
    const u = userEvent.setup();
    render(<DoctorScheduleManager doctorId="d-1" />);

    await u.type(screen.getByPlaceholderText('0'), '500');
    await u.click(save());

    await waitFor(() => expect(saveProfile).toHaveBeenCalledWith({ consultationFee: 500 }));
    expect(saveSchedule).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/^Fee saved\. Add at least one shift/));
  });

  it('sends the weekly pattern once a shift is added', async () => {
    const u = userEvent.setup();
    render(<DoctorScheduleManager doctorId="d-1" />);

    await u.click(screen.getAllByTitle('Add Morning shift (09:00 - 13:00)')[0]);
    await u.click(save());

    await waitFor(() => expect(saveSchedule).toHaveBeenCalled());
    expect(saveSchedule.mock.calls[0][0]).toEqual([
      expect.objectContaining({ dayOfWeek: 1, startTime: '09:00', endTime: '13:00', slotDurationMinutes: 15, isActive: true }),
    ]);
    expect(toast.success).toHaveBeenCalledWith('Weekly pattern & fee saved');
  });
});

// Gap #002: one doctor, two hospitals. The screen shows when the doctor is
// busy at the other hospital and marks a shift that overlaps it. The server
// decides what may be saved, and its refusal is shown.
describe('doctor timings: the same doctor at another hospital', () => {
  beforeEach(() => {
    elsewhere = {
      hospitals: [{ hospital: 'Akshit Hospital', weekly: [{ dayOfWeek: 1, startTime: '09:00', endTime: '13:00' }] }],
    };
  });

  it('shows when the doctor is busy there, on that day only', () => {
    render(<DoctorScheduleManager doctorId="d-1" />);
    expect(screen.getAllByText('Busy at Akshit Hospital: 09:00–13:00')).toHaveLength(1);
  });

  it('marks an overlapping shift, and shows the refusal when it is saved', async () => {
    const refusal =
      "Monday 09:00–13:00 clashes with this doctor's timings at Akshit Hospital (09:00–13:00). Choose a time when the doctor is free there.";
    saveSchedule.mockRejectedValue({ response: { data: { message: refusal } } });
    const u = userEvent.setup();
    render(<DoctorScheduleManager doctorId="d-1" />);

    // Monday Morning is 09:00–13:00: the doctor is at Akshit then.
    await u.click(screen.getAllByTitle('Add Morning shift (09:00 - 13:00)')[0]);
    expect(screen.getByRole('alert')).toHaveTextContent('Clashes with Akshit Hospital (09:00–13:00)');

    await u.click(save());
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(refusal));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('sends an evening on the same day, when the doctor is free there', async () => {
    const u = userEvent.setup();
    render(<DoctorScheduleManager doctorId="d-1" />);

    await u.click(screen.getAllByTitle('Add Evening shift (18:00 - 21:00)')[0]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await u.click(save());

    await waitFor(() => expect(saveSchedule).toHaveBeenCalled());
    expect(saveSchedule.mock.calls[0][0]).toEqual([expect.objectContaining({ dayOfWeek: 1, startTime: '18:00', endTime: '21:00' })]);
  });

  it('calls a hospital another owner runs just another hospital', () => {
    elsewhere = { hospitals: [{ hospital: null, weekly: [{ dayOfWeek: 3, startTime: '17:00', endTime: '20:00' }] }] };
    render(<DoctorScheduleManager doctorId="d-1" />);
    expect(screen.getByText('Busy at another hospital: 17:00–20:00')).toBeInTheDocument();
  });
});
