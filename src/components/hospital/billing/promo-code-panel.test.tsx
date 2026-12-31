import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Item 096: the billing counter enters an offer code on a bill before it is
 * paid; a refusal is shown in words, and an applied code can be removed.
 */

const apply = vi.fn();
const remove = vi.fn();
let promo: unknown = null;
vi.mock('@/hooks/use-campaigns', () => ({
  useBillPromo: () => ({ data: promo, isLoading: false }),
  useApplyPromoCode: () => ({ mutateAsync: apply, isPending: false }),
  useRemovePromoCode: () => ({ mutateAsync: remove, isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { PromoCodePanel } from './promo-code-panel';
import { campaignProblems } from '@/lib/campaigns';

beforeEach(() => {
  apply.mockReset();
  remove.mockReset();
  promo = null;
});

describe('Offer code on a bill', () => {
  it('sends the code in capitals', async () => {
    apply.mockResolvedValue({ code: 'HEALTH20', discountAmount: 400 });
    render(<PromoCodePanel bill={{ id: 'b1', status: 'pending' }} />);
    await userEvent.type(screen.getByLabelText('Offer code'), 'health20');
    await userEvent.click(screen.getByRole('button', { name: /apply/i }));
    expect(apply).toHaveBeenCalledWith({ billId: 'b1', code: 'HEALTH20' });
  });

  it("shows the server's reason when the code is refused", async () => {
    apply.mockRejectedValue(Object.assign(new Error('Offer code HEALTH20 ended on 31 Jan 2027'), { response: { data: { message: 'Offer code HEALTH20 ended on 31 Jan 2027' } } }));
    render(<PromoCodePanel bill={{ id: 'b1', status: 'pending' }} />);
    await userEvent.type(screen.getByLabelText('Offer code'), 'HEALTH20');
    await userEvent.click(screen.getByRole('button', { name: /apply/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ended on 31 Jan 2027');
  });

  it('shows the applied code and lets the counter remove it while the bill is open', async () => {
    promo = { code: 'HEALTH20', campaignName: 'New Year health check', discountType: 'percentage', discountValue: 20, eligibleAmount: 2000, discountAmount: 400 };
    remove.mockResolvedValue({ billTotal: 2000 });
    render(<PromoCodePanel bill={{ id: 'b1', status: 'pending' }} />);
    expect(screen.getByText('HEALTH20')).toBeInTheDocument();
    expect(screen.getByText('₹400 off')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove offer code' }));
    expect(remove).toHaveBeenCalledWith('b1');
  });

  it('offers no code box on a paid bill, but still shows a code already used', () => {
    const { container, rerender } = render(<PromoCodePanel bill={{ id: 'b1', status: 'paid' }} />);
    expect(container).toBeEmptyDOMElement();
    promo = { code: 'HEALTH20', campaignName: 'x', discountType: 'percentage', discountValue: 20, eligibleAmount: 2000, discountAmount: 400 };
    rerender(<PromoCodePanel bill={{ id: 'b1', status: 'paid' }} />);
    expect(screen.getByText('HEALTH20')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove offer code' })).not.toBeInTheDocument();
  });
});

describe('campaignProblems', () => {
  const ok = { name: 'Jan', code: 'HEALTH20', startDate: '2027-01-01', endDate: '2027-01-31', discountType: 'percentage' as const, discountValue: 20, maxUses: null, serviceIds: ['s1'] };
  it('accepts HEALTH20 for 20% from 1 to 31 Jan', () => {
    expect(campaignProblems(ok)).toEqual([]);
  });
  it('lists every problem in words', () => {
    expect(campaignProblems({ ...ok, code: 'x', endDate: '2026-12-01', discountValue: 150, serviceIds: [] })).toEqual([
      'The offer code must be 3 to 30 letters or digits, for example HEALTH20',
      'The end date cannot be before the start date',
      'A percentage discount cannot be more than 100%',
      'Choose at least one service or package',
    ]);
  });
});
