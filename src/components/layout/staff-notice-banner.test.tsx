import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Item 106: a notice shows after login while it runs. One that must be
 * acknowledged stays until "I have read this"; being on screen counts as seen.
 */

const read = vi.fn();
const ack = vi.fn();
let mine: unknown[] = [];
vi.mock('@/hooks/use-staff-notices', () => ({
  useMyNotices: () => ({ data: mine }),
  useMarkNoticeRead: () => ({ mutate: read, mutateAsync: read }),
  useAcknowledgeNotice: () => ({ mutateAsync: ack }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { StaffNoticeBanner, pendingNotices } from './staff-notice-banner';
import { noticeProblems } from '@/lib/staff-notices';

const notice = (over: Record<string, unknown> = {}) => ({
  id: 'n1',
  title: 'New hand-hygiene policy',
  message: 'Read the policy before your next shift.',
  startDate: '2027-01-01',
  endDate: '2027-01-07',
  mustAcknowledge: true,
  readAt: null,
  acknowledgedAt: null,
  ...over,
});

beforeEach(() => {
  read.mockReset();
  ack.mockReset();
  read.mockResolvedValue({});
  ack.mockResolvedValue({});
  mine = [];
});

describe('Staff notice banner', () => {
  it('shows a notice that must be acknowledged, records it as seen, and acknowledges on the button', async () => {
    mine = [notice()];
    render(<StaffNoticeBanner />);
    expect(screen.getByText('New hand-hygiene policy')).toBeInTheDocument();
    expect(read).toHaveBeenCalledWith('n1');
    await userEvent.click(screen.getByRole('button', { name: /I have read this/ }));
    expect(ack).toHaveBeenCalledWith('n1');
  });

  it('a plain notice has "Got it", which counts as read', async () => {
    mine = [notice({ id: 'n2', mustAcknowledge: false })];
    render(<StaffNoticeBanner />);
    expect(read).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Got it/ }));
    expect(read).toHaveBeenCalledWith('n2');
  });

  it('shows nothing once everything is acknowledged or read', () => {
    mine = [notice({ acknowledgedAt: '2027-01-03T04:00:00Z', readAt: '2027-01-03T04:00:00Z' }), notice({ id: 'n2', mustAcknowledge: false, readAt: '2027-01-03T04:00:00Z' })];
    const { container } = render(<StaffNoticeBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('a seen but unacknowledged notice is still pending', () => {
    expect(pendingNotices([notice({ readAt: '2027-01-03T04:00:00Z' })] as never)).toHaveLength(1);
  });
});

describe('noticeProblems', () => {
  const ok = { title: 'Policy', message: 'Text', targetRoles: ['nurse'], targetDepartmentIds: [], startDate: '2027-01-01', endDate: '2027-01-07', mustAcknowledge: true };
  it('accepts a notice to Nurses from 1 to 7 Jan', () => {
    expect(noticeProblems(ok)).toEqual([]);
  });
  it('needs someone to send it to and sensible dates', () => {
    expect(noticeProblems({ ...ok, targetRoles: [], endDate: '2026-12-01' })).toEqual([
      'Choose at least one role or department the notice is for',
      'The end date cannot be before the start date',
    ]);
  });
});
