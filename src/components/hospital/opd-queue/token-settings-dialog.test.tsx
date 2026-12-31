import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Item 024: each doctor's line starts at 001, so each doctor gets their own
 * prefix. Two doctors with the same prefix would call the same token.
 */

const save = vi.fn();
vi.mock('@/hooks/use-opd-queue', () => ({
  useQueueSettings: () => ({
    isLoading: false,
    isError: false,
    data: {
      tokenPrefix: '',
      issueAtCheckIn: true,
      updatedAt: null,
      doctors: [
        { doctorId: 'd1', name: 'Dr Asha Rao', opdRoom: 'Room 001', tokenPrefix: 'A' },
        { doctorId: 'd2', name: 'Dr Vikram Mehta', opdRoom: '', tokenPrefix: '' },
      ],
    },
  }),
  useSaveQueueSettings: () => ({ mutateAsync: save, isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TokenSettingsDialog, clashingPrefixes } from './token-settings-dialog';

beforeEach(() => {
  save.mockReset();
  save.mockResolvedValue({});
});

describe('Token settings: a prefix per doctor', () => {
  it('saves only the doctor that changed, with their prefix in capitals', async () => {
    render(<TokenSettingsDialog open onOpenChange={() => {}} />);
    await userEvent.type(screen.getByLabelText('Token prefix for Dr Vikram Mehta'), 'b');
    expect(screen.getByText('B-001')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(save).toHaveBeenCalledWith({
      tokenPrefix: '',
      issueAtCheckIn: true,
      rooms: [{ doctorId: 'd2', tokenPrefix: 'B' }],
    });
  });

  it('will not save two doctors with the same prefix', async () => {
    render(<TokenSettingsDialog open onOpenChange={() => {}} />);
    await userEvent.type(screen.getByLabelText('Token prefix for Dr Vikram Mehta'), 'a');

    expect(screen.getByRole('alert')).toHaveTextContent(/same prefix/);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(save).not.toHaveBeenCalled();
  });

  it('finds clashes only among doctors who have their own prefix', () => {
    expect(
      clashingPrefixes({ d1: { opdRoom: '', tokenPrefix: 'A' }, d2: { opdRoom: '', tokenPrefix: '' }, d3: { opdRoom: '', tokenPrefix: '' } }),
    ).toEqual(new Set());
    expect(clashingPrefixes({ d1: { opdRoom: '', tokenPrefix: 'A' }, d2: { opdRoom: '', tokenPrefix: 'A' } })).toEqual(new Set(['d1', 'd2']));
  });
});
