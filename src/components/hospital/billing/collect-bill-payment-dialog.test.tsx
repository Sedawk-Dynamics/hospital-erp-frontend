import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Item 086: one payment split across cash, UPI and card in the Collect Payment
 * window. The lines are saved together as one payment with one receipt;
 * anything left unpaid stays on the bill as patient due; lines adding up to
 * more than the bill are refused.
 */

const record = vi.fn();
const split = vi.fn();
const adjust = vi.fn();
vi.mock('@/hooks/use-hospital', () => ({
  useRecordPayment: () => ({ mutateAsync: record }),
  useCreateSplitPayment: () => ({ mutateAsync: split }),
  useAdjustAdvance: () => ({ mutateAsync: adjust }),
  useAdvanceBalance: () => ({ data: { balance: 0 } }),
}));
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a) } }));

import { CollectBillPaymentDialog } from './collect-bill-payment-dialog';

const BILL = { id: 'bill-1', billNumber: 'BILL-20261229-0001', balanceDue: 5000, patientName: 'Test Patient' };

function open(onCollected = vi.fn()) {
  render(<CollectBillPaymentDialog open onOpenChange={vi.fn()} bill={BILL} onCollected={onCollected} />);
  return onCollected;
}
const lines = () => screen.getAllByTestId('payment-line');
const setAmount = (line: HTMLElement, v: string) => fireEvent.change(within(line).getByLabelText(/amount/i), { target: { value: v } });

beforeEach(() => {
  record.mockReset();
  split.mockReset();
  adjust.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});

describe('Collect Payment — split across payment modes (item 086)', () => {
  it('has an "Add payment mode" button', () => {
    open();
    expect(screen.getByRole('button', { name: /add payment mode/i })).toBeInTheDocument();
  });

  it('₹5,000 bill: ₹2,000 cash + ₹3,000 UPI is saved as one payment with one receipt', async () => {
    split.mockResolvedValue({ receiptId: 'rcpt-1', newBalance: 0 });
    const onCollected = open();
    fireEvent.change(screen.getByLabelText(/^amount/i), { target: { value: '2000' } });
    await userEvent.click(screen.getByRole('button', { name: /add payment mode/i }));

    const [cash, upi] = lines();
    // The new line takes the unpaid ₹3,000 and a mode not used yet (UPI).
    expect(within(upi).getByLabelText(/amount/i)).toHaveValue(3000);
    expect(within(upi).getByRole('button', { name: 'UPI' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(cash).getByRole('button', { name: 'Cash' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.type(within(upi).getByLabelText(/reference/i), 'UPI123');
    expect(screen.getByTestId('payment-remaining')).toHaveTextContent('₹0');

    await userEvent.click(screen.getByRole('button', { name: /record payment/i }));

    expect(record).not.toHaveBeenCalled();
    expect(split).toHaveBeenCalledWith({
      billId: 'bill-1',
      splits: [
        { amount: 2000, paymentMethod: 'cash', referenceNumber: undefined, notes: undefined },
        { amount: 3000, paymentMethod: 'upi', referenceNumber: 'UPI123', notes: undefined },
      ],
    });
    expect(toastSuccess.mock.calls[0][0]).toMatch(/Cash ₹2,000 \+ UPI ₹3,000.*balance cleared/);
    // The toast offers the one receipt.
    expect(toastSuccess.mock.calls[0][1].action.label).toBe('Print receipt');
    expect(onCollected).toHaveBeenCalled();
  });

  it('₹3,000 cash + ₹1,000 card leaves ₹1,000 as patient due', async () => {
    split.mockResolvedValue({ receiptId: 'rcpt-2', newBalance: 1000 });
    open();
    fireEvent.change(screen.getByLabelText(/^amount/i), { target: { value: '3000' } });
    await userEvent.click(screen.getByRole('button', { name: /add payment mode/i }));
    const card = lines()[1];
    await userEvent.click(within(card).getByRole('button', { name: 'Credit Card' }));
    setAmount(card, '1000');
    await userEvent.type(within(card).getByLabelText(/reference/i), 'CARD-9');

    expect(screen.getByTestId('payment-remaining')).toHaveTextContent(/Stays due on the bill.*₹1,000/);
    await userEvent.click(screen.getByRole('button', { name: /record payment/i }));
    expect(split.mock.calls[0][0].splits.map((s: { paymentMethod: string; amount: number }) => [s.paymentMethod, s.amount])).toEqual([
      ['cash', 3000],
      ['credit_card', 1000],
    ]);
    expect(toastSuccess.mock.calls[0][0]).toMatch(/₹1,000 stays due/);
  });

  it('refuses lines that add up to more than the bill', async () => {
    open();
    fireEvent.change(screen.getByLabelText(/^amount/i), { target: { value: '3000' } });
    await userEvent.click(screen.getByRole('button', { name: /add payment mode/i }));
    setAmount(lines()[1], '2500');

    expect(screen.getByTestId('payment-remaining')).toHaveTextContent(/₹500 more than the balance due/);
    expect(screen.getByRole('button', { name: /record payment/i })).toBeDisabled();
    expect(split).not.toHaveBeenCalled();
  });

  it('asks for the reference of a UPI or card line', async () => {
    open();
    fireEvent.change(screen.getByLabelText(/^amount/i), { target: { value: '2000' } });
    await userEvent.click(screen.getByRole('button', { name: /add payment mode/i }));
    await userEvent.click(screen.getByRole('button', { name: /record payment/i }));
    expect(toastError).toHaveBeenCalledWith('Reference needed for UPI');
    expect(within(lines()[1]).getByText('Reference needed for UPI')).toBeInTheDocument();
    expect(split).not.toHaveBeenCalled();
  });

  it('removing the extra line goes back to an ordinary single payment', async () => {
    record.mockResolvedValue({ receipt: { id: 'rcpt-3' } });
    open();
    await userEvent.click(screen.getByRole('button', { name: /add payment mode/i }));
    await userEvent.click(screen.getByRole('button', { name: /remove line 2/i }));
    expect(screen.queryAllByTestId('payment-line')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: /record payment/i }));
    expect(record).toHaveBeenCalledWith({
      billId: 'bill-1',
      amount: 5000,
      paymentMethod: 'cash',
      referenceNumber: undefined,
      notes: undefined,
    });
    expect(split).not.toHaveBeenCalled();
  });

  it('a single payment still works as before', async () => {
    record.mockResolvedValue({ receipt: { id: 'rcpt-4' } });
    open();
    fireEvent.change(screen.getByLabelText(/^amount/i), { target: { value: '1200' } });
    expect(screen.getByText(/Partial payment — balance remains ₹3,800/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /record payment/i }));
    expect(record.mock.calls[0][0]).toMatchObject({ amount: 1200, paymentMethod: 'cash' });
  });
});
