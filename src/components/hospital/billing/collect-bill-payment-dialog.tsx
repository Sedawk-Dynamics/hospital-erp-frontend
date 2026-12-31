'use client';

// ───────────────────────────────────────────────────────────────────────
// Collect Bill Payment Dialog
//
// Front-desk / cashier-style payment acceptance for any pending bill — not
// tied to an appointment confirmation step. Mirrors the UX of
// CollectFrontdeskPaymentDialog (same payment-method grid, amount summary,
// notes), with two differences: (1) it accepts a Bill payload, not an
// Appointment, so it works on the Hospital Billing > Pending List tab and
// other bill-centric surfaces; (2) the amount is editable so partial
// payments can be recorded against the same bill.
//
// Item 086: one payment can be split across modes — "Add payment mode" adds a
// line (say ₹2,000 cash, then ₹3,000 UPI). The lines are saved together as one
// payment with one receipt; each line is still its own payment row, so Day End,
// Cash Counter and the Collection report split the money by method. Whatever
// the lines leave unpaid stays on the bill as patient due.
// ───────────────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Loader2,
  Wallet,
  CreditCard,
  Landmark,
  Smartphone,
  ScrollText,
  Coins,
  Plus,
  X,
} from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import {
  useRecordPayment,
  useCreateSplitPayment,
  useAdvanceBalance,
  useAdjustAdvance,
  type FrontdeskPaymentMethod,
} from '@/hooks/use-hospital';
import { getApiErrorMessage } from '@/lib/utils';

const PAYMENT_METHODS: {
  value: FrontdeskPaymentMethod;
  label: string;
  icon: typeof Wallet;
}[] = [
  { value: 'cash', label: 'Cash', icon: Wallet },
  { value: 'upi', label: 'UPI', icon: Smartphone },
  { value: 'credit_card', label: 'Credit Card', icon: CreditCard },
  { value: 'debit_card', label: 'Debit Card', icon: CreditCard },
  { value: 'net_banking', label: 'Net Banking', icon: Landmark },
  { value: 'cheque', label: 'Cheque', icon: ScrollText },
  { value: 'other', label: 'Other', icon: Coins },
];

const METHOD_LABEL = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.value, m.label])) as Record<
  FrontdeskPaymentMethod,
  string
>;

export interface CollectBillPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bill: {
    id: string;
    billNumber: string;
    balanceDue: number;
    patientName?: string;
    /**
     * Enables settling from money the patient has already deposited. Without
     * it the advance is invisible here and the desk has to take the payment
     * twice over — once into the advance, once again at the counter.
     */
    patientId?: string;
  } | null;
  /** Called after the payment has been recorded successfully. */
  onCollected?: () => void;
}

const REFERENCE_REQUIRED: FrontdeskPaymentMethod[] = [
  'credit_card',
  'debit_card',
  'upi',
  'net_banking',
  'cheque',
];

interface PaymentLine {
  key: number;
  method: FrontdeskPaymentMethod;
  /** Kept as typed so an emptied box stays empty rather than snapping to 0. */
  amount: string;
  reference: string;
}

/** Money in paise, so ₹0.10 + ₹0.20 is exactly ₹0.30. */
const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (s: string) => {
  const v = Number(s);
  return Number.isFinite(v) ? v : 0;
};
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function referencePlaceholder(method: FrontdeskPaymentMethod) {
  if (method === 'cheque') return 'Cheque number';
  if (method === 'upi') return 'UPI transaction ID';
  return 'Transaction reference';
}

/** Open the receipt PDF in a new tab (the endpoint needs the auth header). */
async function openReceipt(receiptId: string) {
  try {
    const { apiClient } = await import('@/lib/api');
    const response = await apiClient.get(`/billing/receipts/${receiptId}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error: unknown) {
    toast.error(getApiErrorMessage(error, 'Could not open the receipt'));
  }
}

export function CollectBillPaymentDialog({
  open,
  onOpenChange,
  bill,
  onCollected,
}: CollectBillPaymentDialogProps) {
  const recordPayment = useRecordPayment();
  const createSplit = useCreateSplitPayment();
  const adjustAdvance = useAdjustAdvance();
  const [submitting, setSubmitting] = useState(false);
  // Settle from the advance instead of taking money at the counter.
  const [payFromAdvance, setPayFromAdvance] = useState(false);
  const [lines, setLines] = useState<PaymentLine[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [notes, setNotes] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const balanceDue = bill?.balanceDue ?? 0;
  const billNumber = bill?.billNumber ?? '-';
  const patientName = bill?.patientName ?? 'Unknown patient';

  const { data: advance } = useAdvanceBalance(bill?.patientId);
  const advanceBalance = advance?.balance ?? 0;
  const canUseAdvance = !!bill?.patientId && advanceBalance > 0;
  // Neither side can be exceeded: not the deposit, not what the bill owes.
  const maxFromAdvance = Math.min(advanceBalance, balanceDue);
  const maxAmount = payFromAdvance ? maxFromAdvance : balanceDue;

  const isSplit = !payFromAdvance && lines.length > 1;
  const total = r2(lines.reduce((s, l) => s + num(l.amount), 0));
  const remaining = r2(balanceDue - total);
  const over = total > maxAmount + 0.001;
  const isPartial = total > 0 && remaining > 0.004;

  // Re-seed when the dialog opens for a new bill — the amount defaults to the
  // full balance every time, not carried across bills.
  useEffect(() => {
    if (open && bill) {
      setLines([{ key: 0, method: 'cash', amount: String(bill.balanceDue), reference: '' }]);
      setNextKey(1);
      setNotes('');
      setSubmitting(false);
      setPayFromAdvance(false);
      setShowErrors(false);
    }
  }, [open, bill]);

  const updateLine = (key: number, patch: Partial<PaymentLine>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const removeLine = (key: number) => setLines((ls) => ls.filter((l) => l.key !== key));
  const addLine = () => {
    // The new line takes whatever is still unpaid, and a mode not used yet.
    const used = new Set(lines.map((l) => l.method));
    const method = (['upi', 'cash', 'credit_card', 'debit_card', 'net_banking', 'cheque', 'other'] as const).find(
      (m) => !used.has(m),
    ) ?? 'other';
    setLines((ls) => [...ls, { key: nextKey, method, amount: remaining > 0 ? String(remaining) : '', reference: '' }]);
    setNextKey((k) => k + 1);
  };

  const lineProblem = (l: PaymentLine): string | null => {
    if (!(num(l.amount) > 0)) return 'Enter an amount above ₹0';
    if (!payFromAdvance && REFERENCE_REQUIRED.includes(l.method) && !l.reference.trim()) {
      return `Reference needed for ${METHOD_LABEL[l.method]}`;
    }
    return null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bill || balanceDue <= 0) return;
    setShowErrors(true);
    const working = payFromAdvance ? lines.slice(0, 1) : lines;
    const problem = working.map(lineProblem).find(Boolean);
    if (problem) {
      toast.error(problem);
      return;
    }
    if (over) {
      toast.error(
        payFromAdvance
          ? `Only ${inr(maxFromAdvance)} can be taken from the advance`
          : isSplit
            ? `The payment lines add up to ${inr(total)}, more than the balance due of ${inr(balanceDue)}`
            : `Amount cannot exceed balance due (${inr(balanceDue)})`,
      );
      return;
    }

    setSubmitting(true);
    try {
      let receiptId: string | null = null;
      if (payFromAdvance && bill.patientId) {
        // Moves money already on deposit onto this bill — no cash changes hands.
        await adjustAdvance.mutateAsync({ patientId: bill.patientId, billId: bill.id, amount: total });
      } else if (isSplit) {
        const res = (await createSplit.mutateAsync({
          billId: bill.id,
          splits: lines.map((l) => ({
            amount: r2(num(l.amount)),
            paymentMethod: l.method,
            referenceNumber: l.reference.trim() || undefined,
            notes: notes.trim() || undefined,
          })),
        })) as { receiptId?: string | null } | null;
        receiptId = res?.receiptId ?? null;
      } else {
        const l = lines[0];
        const res = (await recordPayment.mutateAsync({
          billId: bill.id,
          amount: r2(num(l.amount)),
          paymentMethod: l.method,
          referenceNumber: l.reference.trim() || undefined,
          notes: notes.trim() || undefined,
        })) as unknown as { receipt?: { id?: string } } | null;
        receiptId = res?.receipt?.id ?? null;
      }

      const how = payFromAdvance
        ? 'adjusted from advance'
        : isSplit
          ? `collected (${lines.map((l) => `${METHOD_LABEL[l.method]} ${inr(num(l.amount))}`).join(' + ')})`
          : 'collected';
      const message = isPartial
        ? `Payment of ${inr(total)} ${how} — ${inr(remaining)} stays due on the bill`
        : `Payment of ${inr(total)} ${how} — patient balance cleared`;
      toast.success(
        message,
        receiptId
          ? { action: { label: 'Print receipt', onClick: () => void openReceipt(receiptId!) }, duration: 10000 }
          : undefined,
      );
      onOpenChange(false);
      onCollected?.();
    } catch (error: unknown) {
      // axios throws an AxiosError whose `.message` is the generic
      // "Request failed with status code 400" — the server's actual reason
      // (bill already paid, amount over the balance, duplicate receipt number)
      // sits in response.data.message and was being thrown away, so the
      // cashier was told nothing they could act on.
      toast.error(getApiErrorMessage(error, 'Failed to collect payment'));
    } finally {
      setSubmitting(false);
    }
  };

  const first = lines[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Collect Payment</DialogTitle>
          <DialogDescription>
            Record a front-desk payment against{' '}
            <span className="font-label text-on-surface-variant">{patientName}</span>&rsquo;s bill.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          {/* Amount summary */}
          <div className="rounded-xl bg-primary/5 border border-primary/20 px-4 py-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                  Balance Due
                </p>
                <p className="font-display text-2xl font-bold text-primary">{inr(balanceDue)}</p>
              </div>
              <div className="text-right">
                <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                  Bill #
                </p>
                <p className="font-label text-sm font-bold">{billNumber}</p>
              </div>
            </div>
          </div>

          {/* Money the patient has already deposited. Shown above the payment
              methods because if there is an advance sitting there, using it is
              almost always the right answer — otherwise the desk collects the
              same money twice and has to refund the deposit later. */}
          {canUseAdvance && (
            <div className="space-y-2">
              <Label>Settle using</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPayFromAdvance(false)}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-all',
                    !payFromAdvance
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-surface-container bg-surface-container-low hover:border-primary/40',
                  )}
                >
                  <Coins className="h-4 w-4 shrink-0" />
                  <span className="font-label text-xs font-bold">Collect now</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPayFromAdvance(true);
                    // One amount only, defaulting to what the advance can cover.
                    setLines((ls) => [{ ...(ls[0] ?? { key: 0, method: 'cash', reference: '' }), amount: String(maxFromAdvance) }]);
                  }}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all',
                    payFromAdvance
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-surface-container bg-surface-container-low hover:border-primary/40',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 shrink-0" />
                    <span className="font-label text-xs font-bold">From advance</span>
                  </span>
                  <span className="font-label text-[11px] font-bold">{inr(advanceBalance)}</span>
                </button>
              </div>
              {payFromAdvance && advanceBalance < balanceDue && (
                <p className="text-[11px] text-muted-foreground">
                  The advance covers {inr(maxFromAdvance)} of {inr(balanceDue)}. Collect the rest separately once
                  this is applied.
                </p>
              )}
            </div>
          )}

          {first && !isSplit && (
            <>
              {/* Payment method grid — irrelevant when the money is already on
                  deposit, so it is hidden rather than left there to be filled in. */}
              <div className={cn('space-y-1.5', payFromAdvance && 'hidden')}>
                <Label>Payment Method *</Label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {PAYMENT_METHODS.map((m) => {
                    const Icon = m.icon;
                    const active = first.method === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateLine(first.key, { method: m.value })}
                        className={cn(
                          'flex flex-col items-center gap-1 rounded-xl border px-2 py-3 transition-all',
                          active
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-surface-container bg-surface-container-low text-on-surface hover:border-primary/40',
                        )}
                      >
                        <Icon className="h-5 w-5" />
                        <span className="font-label text-[11px] font-bold">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Amount + Reference row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="payment-amount">Amount *</Label>
                  <Input
                    id="payment-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    max={maxAmount}
                    value={first.amount}
                    onChange={(e) => updateLine(first.key, { amount: e.target.value })}
                  />
                  {showErrors && !(num(first.amount) > 0) && (
                    <p className="text-xs text-destructive">Amount must be greater than zero</p>
                  )}
                  {isPartial && !over && (
                    <p className="text-[11px] text-secondary">
                      Partial payment — balance remains {inr(remaining)}
                    </p>
                  )}
                </div>
                {/* No card, cheque or UPI id exists for money already on deposit. */}
                <div className={cn('space-y-1.5', payFromAdvance && 'hidden')}>
                  <Label htmlFor="payment-reference">
                    Reference{REFERENCE_REQUIRED.includes(first.method) ? ' *' : ' (optional)'}
                  </Label>
                  <Input
                    id="payment-reference"
                    placeholder={referencePlaceholder(first.method)}
                    value={first.reference}
                    onChange={(e) => updateLine(first.key, { reference: e.target.value })}
                  />
                </div>
              </div>
            </>
          )}

          {/* Item 086: several modes in one payment. */}
          {isSplit && (
            <div className="space-y-2">
              <Label>Payment lines *</Label>
              {lines.map((l, idx) => {
                const problem = showErrors ? lineProblem(l) : null;
                return (
                  <div
                    key={l.key}
                    data-testid="payment-line"
                    className="rounded-xl border border-surface-container bg-surface-container-lowest p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                        Line {idx + 1}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeLine(l.key)}
                        className="text-on-surface-variant hover:text-destructive"
                        aria-label={`Remove line ${idx + 1}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {PAYMENT_METHODS.map((m) => {
                        const active = l.method === m.value;
                        return (
                          <button
                            key={m.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateLine(l.key, { method: m.value })}
                            className={cn(
                              'rounded-lg border px-2 py-1 font-label text-[11px] font-bold transition-colors',
                              active
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-surface-container bg-surface-container-low text-on-surface hover:border-primary/40',
                            )}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor={`line-amount-${l.key}`} className="text-[11px]">
                          Amount *
                        </Label>
                        <Input
                          id={`line-amount-${l.key}`}
                          type="number"
                          step="0.01"
                          min="0"
                          value={l.amount}
                          onChange={(e) => updateLine(l.key, { amount: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`line-reference-${l.key}`} className="text-[11px]">
                          Reference{REFERENCE_REQUIRED.includes(l.method) ? ' *' : ' (optional)'}
                        </Label>
                        <Input
                          id={`line-reference-${l.key}`}
                          placeholder={referencePlaceholder(l.method)}
                          value={l.reference}
                          onChange={(e) => updateLine(l.key, { reference: e.target.value })}
                        />
                      </div>
                    </div>
                    {problem && <p className="text-xs text-destructive">{problem}</p>}
                  </div>
                );
              })}
            </div>
          )}

          {!payFromAdvance && (
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={addLine}>
              <Plus className="h-3.5 w-3.5" />
              Add payment mode
            </Button>
          )}

          {/* Running total once the payment is split, or whenever it is off. */}
          {(isSplit || over) && (
            <div
              data-testid="payment-remaining"
              className={cn(
                'rounded-xl border px-3 py-2 text-xs',
                over
                  ? 'border-destructive/40 bg-destructive/5 text-destructive'
                  : 'border-surface-container bg-surface-container-low',
              )}
            >
              <div className="flex justify-between">
                <span>Paying now</span>
                <span className="font-bold tabular-nums">{inr(total)}</span>
              </div>
              {over ? (
                <p className="mt-1 font-bold">
                  {inr(r2(total - maxAmount))} more than the {payFromAdvance ? 'advance can cover' : 'balance due'} —
                  reduce a line. A payment cannot be more than the bill.
                </p>
              ) : (
                <div className="flex justify-between">
                  <span>{remaining > 0.004 ? 'Stays due on the bill (patient due)' : 'Balance after this payment'}</span>
                  <span className="font-bold tabular-nums">{inr(Math.max(0, remaining))}</span>
                </div>
              )}
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <Label htmlFor="payment-notes">Notes (optional)</Label>
            <Textarea
              id="payment-notes"
              placeholder="Any remarks for this payment..."
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !bill || balanceDue <= 0 || over}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>Record Payment</>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
