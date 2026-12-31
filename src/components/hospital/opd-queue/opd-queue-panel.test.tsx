import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QueueBoard, QueueTokenView } from '@/hooks/use-opd-queue';

/**
 * Item 024: the front desk runs one doctor's token line. Call next is held
 * while a called patient has not come in, a skipped token can be recalled,
 * and "ahead" counts only the tokens still waiting.
 */

const board = { current: null as QueueBoard | null };
const callNext = vi.fn();
const skip = vi.fn();
const recall = vi.fn();
const noShow = vi.fn();
const setStatus = vi.fn().mockResolvedValue({});

const mutation = (fn: ReturnType<typeof vi.fn>) => ({ mutateAsync: fn, isPending: false });

vi.mock('@/hooks/use-opd-queue', () => ({
  useQueueSettings: () => ({
    data: { tokenPrefix: '', issueAtCheckIn: true, updatedAt: null, doctors: [{ doctorId: 'd1', name: 'Dr Sharma', opdRoom: '3' }] },
    isLoading: false,
  }),
  useQueueBoard: () => ({ data: board.current, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() }),
  useCallNext: () => mutation(callNext),
  useSkipToken: () => mutation(skip),
  useRecallToken: () => mutation(recall),
  useNoShowToken: () => mutation(noShow),
  useTokenHistory: () => ({ data: undefined, isLoading: false, isError: false }),
}));
vi.mock('@/hooks/use-doctor', () => ({ useUpdateAppointmentStatus: () => mutation(setStatus) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { OpdQueuePanel } from './opd-queue-panel';

function token(n: string, status: QueueTokenView['status'], extra: Partial<QueueTokenView> = {}): QueueTokenView {
  return {
    id: `t${n}`,
    tokenNumber: n,
    status,
    patient: { id: `p${n}`, mrn: `MRN-${n}`, firstName: `Patient${n}`, lastName: null, phone: null },
    appointmentId: `a${n}`,
    appointmentStatus: 'checked_in',
    appointmentType: 'walk_in',
    issuedAt: '2026-12-23T04:30:00.000Z',
    calledAt: null,
    skippedAt: null,
    noShowAt: null,
    consultationStartTime: null,
    consultationEndTime: null,
    recallCount: 0,
    peopleAhead: null,
    ...extra,
  };
}

function makeBoard(partial: Partial<QueueBoard>): QueueBoard {
  const b: QueueBoard = {
    date: '2026-12-23',
    doctor: { id: 'd1', name: 'Dr Sharma', opdRoom: '3' },
    nowServing: null,
    alsoServing: [],
    waiting: [],
    skipped: [],
    done: [],
    noShow: [],
    counts: { issued: 0, waiting: 0, skipped: 0, done: 0, noShow: 0, cancelled: 0 },
    ...partial,
  };
  return b;
}

beforeEach(() => {
  vi.clearAllMocks();
  callNext.mockResolvedValue({ data: token('005', 'called') });
  skip.mockResolvedValue({});
  recall.mockResolvedValue({});
  noShow.mockResolvedValue({});
  setStatus.mockResolvedValue({});
});

describe('OpdQueuePanel (desk)', () => {
  it('calls the next token for the chosen doctor', async () => {
    board.current = makeBoard({
      waiting: [token('005', 'waiting', { peopleAhead: 0 }), token('006', 'waiting', { peopleAhead: 1 })],
      counts: { issued: 2, waiting: 2, skipped: 0, done: 0, noShow: 0, cancelled: 0 },
    });
    render(<OpdQueuePanel />);

    expect(screen.getByLabelText('Doctor')).toHaveValue('d1');
    await userEvent.click(screen.getByRole('button', { name: /call next/i }));
    expect(callNext).toHaveBeenCalledWith({ doctorId: 'd1' });
  });

  it('shows how many are ahead of each waiting token', () => {
    board.current = makeBoard({
      nowServing: token('005', 'in_consultation'),
      waiting: [token('006', 'waiting', { peopleAhead: 0, recallCount: 1 }), token('008', 'waiting', { peopleAhead: 1 })],
      noShow: [token('007', 'no_show')],
    });
    render(<OpdQueuePanel />);

    const waiting = within(screen.getByRole('region', { name: 'Waiting' }));
    expect(waiting.getByText(/Next · in at .* · recalled/)).toBeInTheDocument();
    expect(waiting.getByText(/1 ahead/)).toBeInTheDocument();
    expect(screen.getByTestId('serving-token')).toHaveTextContent('005');
  });

  it('holds Call next while a called patient has not come in', () => {
    board.current = makeBoard({
      nowServing: token('005', 'called', { calledAt: '2026-12-23T05:00:00.000Z' }),
      waiting: [token('006', 'waiting', { peopleAhead: 0 })],
    });
    render(<OpdQueuePanel />);

    const button = screen.getByRole('button', { name: /call next/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', 'Token 005 is called and not in yet');
  });

  it('skips, recalls and marks no-show by token', async () => {
    board.current = makeBoard({
      waiting: [token('007', 'waiting', { peopleAhead: 0 })],
      skipped: [token('006', 'skipped', { skippedAt: '2026-12-23T05:10:00.000Z' })],
    });
    render(<OpdQueuePanel />);

    const skipped = within(screen.getByRole('region', { name: 'Skipped' }));
    await userEvent.click(skipped.getByRole('button', { name: /recall/i }));
    expect(recall).toHaveBeenCalledWith('t006');

    const waiting = within(screen.getByRole('region', { name: 'Waiting' }));
    await userEvent.click(waiting.getByRole('button', { name: /no-show/i }));
    expect(noShow).toHaveBeenCalledWith('t007');
    await userEvent.click(waiting.getByRole('button', { name: /skip/i }));
    expect(skip).toHaveBeenCalledWith('t007');
  });
});

describe('OpdQueuePanel (doctor)', () => {
  it('starts the consultation of the called token through the appointment', async () => {
    board.current = makeBoard({ nowServing: token('005', 'called') });
    render(<OpdQueuePanel doctorId="d1" mode="doctor" />);

    expect(screen.queryByLabelText('Doctor')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /start consultation/i }));
    expect(setStatus).toHaveBeenCalledWith({ id: 'a005', status: 'in_consultation' });
  });

  it('checks a paid walk-in in before starting the consultation', async () => {
    board.current = makeBoard({ nowServing: token('005', 'called', { appointmentStatus: 'confirmed' }) });
    render(<OpdQueuePanel doctorId="d1" mode="doctor" />);

    await userEvent.click(screen.getByRole('button', { name: /start consultation/i }));
    expect(setStatus.mock.calls.map((c) => c[0].status)).toEqual(['checked_in', 'in_consultation']);
  });

  it('shows a room typed as "Room 002" once, not twice', () => {
    board.current = makeBoard({ doctor: { id: 'd1', name: 'Dr Sharma', opdRoom: 'Room 002' } });
    render(<OpdQueuePanel doctorId="d1" mode="doctor" />);
    expect(screen.getByText(/Room 002/)).toBeInTheDocument();
    expect(screen.queryByText(/Room Room/)).not.toBeInTheDocument();
  });

  it('the desk does not get the consultation buttons', () => {
    board.current = makeBoard({ nowServing: token('005', 'called') });
    render(<OpdQueuePanel />);
    expect(screen.queryByRole('button', { name: /start consultation/i })).not.toBeInTheDocument();
  });
});
