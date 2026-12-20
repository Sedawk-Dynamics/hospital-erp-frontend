import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ data: undefined as unknown, block: vi.fn(), hours: vi.fn(), remove: vi.fn() }));

vi.mock('@/hooks/use-ot', () => ({
  useOperatingTheaters: () => ({ data: [{ id: 'room-1', name: 'OT-1', status: 'available' }] }),
}));
vi.mock('@/hooks/use-ot-calendar', () => ({
  useOtRoomCalendar: () => ({ data: mocks.data, isError: false, refetch: vi.fn() }),
  useCreateOtBlock: () => ({ mutate: mocks.block, isPending: false }),
  useSetOtRoomHours: () => ({ mutate: mocks.hours, isPending: false }),
  useRemoveOtBlock: () => ({ mutate: mocks.remove, isPending: false }),
}));
vi.mock('@/lib/date-utils', async (original) => ({
  ...(await original<typeof import('@/lib/date-utils')>()),
  toInputDateStr: () => '2026-11-18',
}));

import { OtRoomCalendar, RoomDaySummary, visibleHours, weekStart } from './ot-room-calendar';

const HOURS = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: day !== 0, start: '09:00', end: '17:00' }));
const DATA = {
  room: { id: 'room-1', name: 'OT-1', status: 'available' },
  weeklyHours: HOURS,
  blocks: [{ id: 'b-1', startDate: '2026-11-19', endDate: '2026-11-20', startTime: '12:00', endTime: '13:00', reason: 'Cleaning' }],
  bookings: [
    {
      id: 'ot-1', status: 'scheduled', urgency: 'elective', procedureName: 'Hernia repair', patientName: 'Sample Patient',
      surgeonName: 'Dr. Asha Rao', date: '2026-11-18', startTime: '10:00', endTime: '11:00',
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.data = DATA;
});

describe('OT calendar dates', () => {
  it('starts every week on Monday, Sunday included', () => {
    expect(weekStart('2026-11-18')).toBe('2026-11-16');
    expect(weekStart('2026-11-22')).toBe('2026-11-16');
    expect(weekStart('2026-11-16')).toBe('2026-11-16');
  });

  it('stretches the day to show an early case', () => {
    const early = { ...DATA, bookings: [{ ...DATA.bookings[0], startTime: '05:30', endTime: '06:30' }] };
    expect(visibleHours(early as never)).toEqual({ from: 5, to: 20 });
  });
});

describe('OtRoomCalendar', () => {
  it('puts surgeries, blocks and closed days on the right day', () => {
    render(<OtRoomCalendar canManage={false} />);
    expect(within(screen.getByTestId('ot-day-2026-11-18')).getByText('Hernia repair')).toBeInTheDocument();
    for (const day of ['2026-11-19', '2026-11-20']) {
      expect(within(screen.getByTestId(`ot-day-${day}`)).getByText('Cleaning')).toBeInTheDocument();
    }
    expect(within(screen.getByTestId('ot-day-2026-11-22')).getByText('Closed')).toBeInTheDocument();
  });

  it('is view-only for doctors', () => {
    render(<OtRoomCalendar canManage={false} />);
    expect(screen.queryByRole('button', { name: 'Block time' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Working hours' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Remove block/)).not.toBeInTheDocument();
  });

  it('asks the admin for times and a reason before blocking', () => {
    render(<OtRoomCalendar canManage />);
    fireEvent.click(screen.getByRole('button', { name: 'Block time' }));
    const dialog = within(screen.getByRole('dialog'));
    const submit = dialog.getByRole('button', { name: 'Block time' });

    fireEvent.click(submit);
    expect(dialog.getByRole('alert')).toHaveTextContent(/start time/);
    fireEvent.click(dialog.getByLabelText('Whole day'));
    fireEvent.click(submit);
    expect(dialog.getByRole('alert')).toHaveTextContent(/reason/);
    expect(mocks.block).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByLabelText('Reason *'), { target: { value: 'Repair' } });
    fireEvent.click(submit);
    expect(mocks.block.mock.calls[0][0]).toMatchObject({
      otId: 'room-1', startDate: '2026-11-18', endDate: '2026-11-18', startTime: undefined, reason: 'Repair',
    });
  });

  it('saves changed working hours for all seven days', () => {
    render(<OtRoomCalendar canManage />);
    fireEvent.click(screen.getByRole('button', { name: 'Working hours' }));
    fireEvent.change(screen.getByLabelText('Friday closes'), { target: { value: '14:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const sent = mocks.hours.mock.calls[0][0].weeklyHours;
    expect(sent).toHaveLength(7);
    expect(sent[5]).toEqual({ day: 5, open: true, start: '09:00', end: '14:00' });
  });
});

describe('RoomDaySummary', () => {
  it('lists what is busy, leaving out the case being moved', () => {
    const { rerender } = render(<RoomDaySummary otId="room-1" date="2026-11-18" />);
    expect(screen.getByText(/Busy 10:00–11:00 Hernia repair/)).toBeInTheDocument();
    rerender(<RoomDaySummary otId="room-1" date="2026-11-18" excludeId="ot-1" />);
    expect(screen.queryByText(/Hernia repair/)).not.toBeInTheDocument();
  });
});
