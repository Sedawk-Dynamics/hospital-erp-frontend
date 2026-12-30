'use client';

// Gap 369: price review list, duplicate groups, and retiring a duplicate.
// ADMIN-369: every flag can be answered here: placeholder text cleared, a price
// or range kept with a reason, a duplicate retired or marked as different.

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  apiErrorCode,
  useAcknowledgePrice,
  useAcknowledgeRange,
  useClearPlaceholders,
  useDuplicatePairs,
  useMarkDistinct,
  usePlaceholderReview,
  usePriceReview,
  useRangeReview,
  useProposeRange,
  useRetirePreview,
  useRetireTest,
  useRevokeReviewAnswer,
  type CatalogueTestBrief,
  type DuplicatePair,
  type PriceReviewRow,
  type RangeReviewRow,
} from '@/hooks/use-lab-catalog';
import { useLabTests, useUpdateLabTestPrice, type PriceConfirmation } from '@/hooks/use-lab';
import { useLabRole } from '@/hooks/use-lab-role';
import { formatINR } from '@/lib/money';
import { formatDateTime } from '@/lib/date-utils';
import { getApiErrorMessage } from '@/lib/utils';

/** Asks for the reason the server requires before it saves the price. */
export function PriceReasonDialog({
  message,
  onCancel,
  onConfirm,
}: {
  message: string | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={!!message} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Check this price</DialogTitle>
          <DialogDescription>{message}</DialogDescription>
        </DialogHeader>
        <div>
          <Label htmlFor="price-reason" className="text-xs">Reason for keeping this price (recorded)</Label>
          <Textarea id="price-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>Go back</Button>
          <Button disabled={reason.trim().length < 5} onClick={() => onConfirm(reason.trim())}>Save this price</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ADMIN-369: a reason the server records with a review answer.
export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  pending,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  pending?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div>
          <Label htmlFor="review-reason" className="text-xs">Reason (recorded in the audit log)</Label>
          <Textarea id="review-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button disabled={reason.trim().length < 5 || pending} onClick={() => onConfirm(reason.trim())}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Change a flagged price from the review list; the usual price checks apply. */
function EditPriceDialog({ testId, testName, price, onClose }: { testId: string; testName: string; price: number; onClose: () => void }) {
  const [value, setValue] = useState(String(price));
  const [question, setQuestion] = useState<string | null>(null);
  const update = useUpdateLabTestPrice();
  const amount = Number(value);
  const save = async (priceConfirmation?: PriceConfirmation) => {
    setQuestion(null);
    try {
      await update.mutateAsync({ id: testId, price: amount, priceConfirmation });
      toast.success(`Price of ${testName} updated`);
      onClose();
    } catch (e) {
      if (apiErrorCode(e) === 'PRICE_ABOVE_PANEL' && !priceConfirmation) {
        setQuestion(getApiErrorMessage(e));
        return;
      }
      toast.error(getApiErrorMessage(e, 'Could not update the price'));
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Edit price: {testName}</DialogTitle>
          <DialogDescription>Currently {formatINR(price)}.</DialogDescription>
        </DialogHeader>
        <div>
          <Label htmlFor="review-price" className="text-xs">New price (₹)</Label>
          <Input id="review-price" type="number" min={0} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!(amount > 0) || update.isPending} onClick={() => void save()}>Save price</Button>
        </DialogFooter>
        <PriceReasonDialog
          key={question ?? 'closed'}
          message={question}
          onCancel={() => setQuestion(null)}
          onConfirm={(reason) => void save({ confirmed: true, reason })}
        />
      </DialogContent>
    </Dialog>
  );
}

function SectionState({ q, empty, error }: { q: { isLoading: boolean; isError: boolean; error: unknown; data?: unknown[] }; empty: string; error: string }) {
  if (q.isLoading) return <Loader2 className="h-4 w-4 animate-spin" />;
  if (q.isError) return <p className="text-sm text-destructive">{getApiErrorMessage(q.error, error)}</p>;
  if ((q.data ?? []).length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return null;
}

type Pending =
  | { kind: 'price'; row: PriceReviewRow }
  | { kind: 'distinct'; pair: DuplicatePair }
  | { kind: 'range'; row: RangeReviewRow };

export function CatalogReviewSection() {
  const { canEditCatalog, isSupervisor } = useLabRole();
  const placeholders = usePlaceholderReview();
  const price = usePriceReview();
  const pairs = useDuplicatePairs();
  const ranges = useRangeReview();
  // ADMIN-369: send "0–X" cut-offs to the pathologist as "≤ X" in one click.
  const propose = useProposeRange();
  const upperOnly = async (r: RangeReviewRow) => {
    if (!r.suggestUpperOnly) return;
    try {
      await propose.mutateAsync({
        testId: r.testId,
        parameterKey: r.parameterKey,
        refLow: null,
        refHigh: r.suggestUpperOnly.refHigh,
        unit: r.suggestUpperOnly.unit,
        rationale: `${r.parameterName} is a cut-off: keep only the upper limit (≤ ${r.suggestUpperOnly.refHigh}) instead of ${r.rangeText}.`,
      });
      toast.success(`${r.parameterName}: "≤ ${r.suggestUpperOnly.refHigh}" sent to the pathologist for approval`);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not send the range for approval'));
    }
  };
  const clear = useClearPlaceholders();
  const ackPrice = useAcknowledgePrice();
  const ackRange = useAcknowledgeRange();
  const distinct = useMarkDistinct();
  const revoke = useRevokeReviewAnswer();
  const [pair, setPair] = useState<{ retire: CatalogueTestBrief; keepId: string } | null>(null);
  const [editing, setEditing] = useState<{ testId: string; testName: string; price: number } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  const clearable = [...new Set((placeholders.data ?? []).filter((p) => p.clearable).map((p) => p.testId))];
  const clearText = async (testIds: string[]) => {
    try {
      const out = await clear.mutateAsync(testIds);
      toast.success(`Placeholder text cleared on ${out.cleared.length} test(s)`);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not clear the placeholder text'));
    }
  };
  const answer = async (reason: string) => {
    if (!pending) return;
    try {
      if (pending.kind === 'price') {
        await ackPrice.mutateAsync({ testId: pending.row.testId, panelId: pending.row.panelId, reason });
      } else if (pending.kind === 'distinct') {
        await distinct.mutateAsync({ testIds: pending.pair.testIds, reason });
      } else {
        await ackRange.mutateAsync({ testId: pending.row.testId, parameterKey: pending.row.parameterKey, reason });
      }
      toast.success('Recorded');
      setPending(null);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not record this'));
    }
  };
  const undo = async (id: string) => {
    try {
      await revoke.mutateAsync(id);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not undo this'));
    }
  };

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Placeholder text</h2>
          {canEditCatalog && clearable.length > 1 && (
            <Button size="sm" variant="outline" className="ml-auto h-7 text-xs" disabled={clear.isPending} onClick={() => void clearText(clearable)}>
              Clear all placeholder text
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Text that only repeats a field&apos;s label. Clearing leaves the field blank; write real text on the Test Catalog tab if the test needs it.
        </p>
        <SectionState q={placeholders} empty="No placeholder text in the catalogue." error="Could not load placeholder text" />
        {(placeholders.data ?? []).length > 0 && (
          <ul className="divide-y rounded-xl border bg-surface-container-lowest text-sm">
            {(placeholders.data ?? []).map((r) => (
              <li key={`${r.testId}-${r.field}`} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <span>
                  <strong>{r.testName}</strong>{!r.isActive && ' (inactive)'}: {r.label} reads &quot;{r.value}&quot;
                </span>
                {!r.clearable ? (
                  <span className="ml-auto text-xs text-muted-foreground">Change it through Reference Ranges (pathologist approval)</span>
                ) : canEditCatalog ? (
                  <Button size="sm" variant="outline" className="ml-auto h-7 text-xs" disabled={clear.isPending} onClick={() => void clearText([r.testId])}>
                    Clear placeholder text
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Needs price review</h2>
        <p className="text-xs text-muted-foreground">
          A single test priced above a panel that includes it. Keep the price with a reason, or change it. A kept price is flagged again if it changes.
        </p>
        <SectionState q={price} empty="No prices need review." error="Could not load the price review" />
        {(price.data ?? []).length > 0 && (
          <ul className="divide-y rounded-xl border bg-surface-container-lowest text-sm">
            {(price.data ?? []).map((r) => (
              <li key={`${r.testId}-${r.panelId}`} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <span>
                  <strong>{r.testName}</strong> {formatINR(r.price)} costs more than <strong>{r.panelName}</strong>{' '}
                  {formatINR(r.panelPrice)}, which includes it
                </span>
                <span className="ml-auto flex flex-wrap items-center gap-1">
                  {r.confirmed ? (
                    <Badge className="bg-gray-100 text-gray-800 text-[10px]">
                      Kept, {formatDateTime(r.confirmedAt)}: {r.confirmedReason}
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-100 text-amber-900 text-[10px]">Needs review</Badge>
                  )}
                  {isSupervisor && (
                    <>
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setEditing({ testId: r.testId, testName: r.testName, price: r.price })}>
                        Edit price
                      </Button>
                      {!r.confirmed && (
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPending({ kind: 'price', row: r })}>
                          Keep price
                        </Button>
                      )}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Possible duplicates</h2>
        <p className="text-xs text-muted-foreground">
          Compared by what the tests measure (parameters, sample, LOINC code) and by name, ignoring case, punctuation and
          abbreviations such as TFT or Hb. Retire one, or mark the pair as different tests.
        </p>
        <SectionState q={pairs} empty="No likely duplicates found. You can also retire any test from the Test Catalog tab." error="Could not load duplicates" />
        {(pairs.data ?? []).map((g) => (
          <div key={g.key} className={`rounded-xl border bg-surface-container-lowest text-sm ${g.distinct ? 'opacity-70' : ''}`}>
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-xs">
              <span>{g.reasons.join('; ')}</span>
              {g.notes.length > 0 && <span className="text-amber-800">Check: {g.notes.join('; ')}</span>}
              <span className="ml-auto flex items-center gap-1">
                {g.distinct ? (
                  <>
                    <Badge className="bg-gray-100 text-gray-800 text-[10px]">Different tests: {g.distinct.reason}</Badge>
                    {isSupervisor && (
                      <Button size="sm" variant="ghost" className="h-6 text-xs" disabled={revoke.isPending} onClick={() => void undo(g.distinct!.id)}>
                        Undo
                      </Button>
                    )}
                  </>
                ) : (
                  isSupervisor && (
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPending({ kind: 'distinct', pair: g })}>
                      Different tests
                    </Button>
                  )
                )}
              </span>
            </div>
            <div className="divide-y">
              {g.tests.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                  <span className="font-medium">{t.testName}</span>
                  <span className="text-xs text-muted-foreground">
                    {[t.testCode, t.sampleType, `${t.ranges.length} parameter(s)`, t.price != null ? formatINR(t.price) : 'no price'].filter(Boolean).join(' · ')}
                  </span>
                  {!g.distinct && isSupervisor && (
                    <span className="ml-auto flex gap-1">
                      {g.tests.filter((o) => o.id !== t.id).map((o) => (
                        <Button key={o.id} size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPair({ retire: t, keepId: o.id })}>
                          Retire this, keep {o.testName}
                        </Button>
                      ))}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Reference ranges to review</h2>
        <p className="text-xs text-muted-foreground">
          A lower limit of 0 on something every healthy person has (often a cut-off such as &quot;below 100&quot; typed as a range),
          or a range with no unit. Correct the range through Reference Ranges (pathologist approval), or keep it with a reason.
        </p>
        <SectionState q={ranges} empty="No ranges flagged." error="Could not load the range review" />
        {(ranges.data ?? []).length > 0 && (
          <ul className="divide-y rounded-xl border bg-surface-container-lowest text-sm">
            {(ranges.data ?? []).map((r) => (
              <li key={r.key} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <span>
                  <strong>{r.testName}</strong>, {r.parameterName}: {r.rangeText}{r.unit ? ` ${r.unit}` : ''}
                  <span className="block text-xs text-muted-foreground">{r.problems.join(' ')}</span>
                </span>
                <span className="ml-auto flex items-center gap-1">
                  {r.acknowledged ? (
                    <>
                      <Badge className="bg-gray-100 text-gray-800 text-[10px]">
                        Kept, {formatDateTime(r.acknowledged.at)}: {r.acknowledged.reason}
                      </Badge>
                      {isSupervisor && (
                        <Button size="sm" variant="ghost" className="h-6 text-xs" disabled={revoke.isPending} onClick={() => void undo(r.acknowledged!.id)}>
                          Undo
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      {r.awaitingApproval ? (
                        <Badge className="bg-amber-100 text-amber-900 text-[10px]">Change waiting for pathologist approval</Badge>
                      ) : (
                        r.suggestUpperOnly && (isSupervisor || canEditCatalog) && (
                          <Button size="sm" className="h-7 text-xs" disabled={propose.isPending} onClick={() => void upperOnly(r)}>
                            Use upper limit only (≤ {r.suggestUpperOnly.refHigh})
                          </Button>
                        )
                      )}
                      {isSupervisor && (
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPending({ kind: 'range', row: r })}>
                          Keep range
                        </Button>
                      )}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {pair && (
        <RetireDialog retireId={pair.retire.id} retireName={pair.retire.testName} initialKeepId={pair.keepId} onClose={() => setPair(null)} />
      )}
      {editing && <EditPriceDialog {...editing} onClose={() => setEditing(null)} />}
      <ReasonDialog
        key={pending ? JSON.stringify([pending.kind, 'row' in pending ? pending.row.testId : pending.pair.key]) : 'closed'}
        open={!!pending}
        pending={ackPrice.isPending || ackRange.isPending || distinct.isPending}
        title={pending?.kind === 'price' ? 'Keep this price' : pending?.kind === 'distinct' ? 'These are different tests' : 'Keep this range'}
        description={
          pending?.kind === 'price'
            ? pending.row.message
            : pending?.kind === 'distinct'
              ? `${pending.pair.testNames.join(' and ')} will no longer be listed as possible duplicates.`
              : pending?.kind === 'range'
                ? `${pending.row.testName}, ${pending.row.parameterName}: ${pending.row.rangeText}${pending.row.unit ? ` ${pending.row.unit}` : ''}. The range is not changed.`
                : ''
        }
        confirmLabel={pending?.kind === 'distinct' ? 'Mark as different' : 'Keep it'}
        onCancel={() => setPending(null)}
        onConfirm={(reason) => void answer(reason)}
      />
    </div>
  );
}

export function RetireDialog({
  retireId,
  retireName,
  initialKeepId,
  onClose,
}: {
  retireId: string;
  retireName: string;
  initialKeepId?: string;
  onClose: () => void;
}) {
  const [keepId, setKeepId] = useState<string | null>(initialKeepId ?? null);
  const [search, setSearch] = useState('');
  const [reason, setReason] = useState('');
  const [agree, setAgree] = useState(false);
  const { data: found } = useLabTests({ search: search || undefined, limit: 10 });
  const preview = useRetirePreview(retireId, keepId);
  const retire = useRetireTest();
  const p = preview.data;
  const differs = (p?.differences.length ?? 0) > 0;
  const ready = !!p && p.keep.isActive && (!differs || (agree && reason.trim().length >= 5));

  const submit = async () => {
    if (!keepId) return;
    try {
      await retire.mutateAsync({ retireId, keepTestId: keepId, reason: reason.trim(), confirmDifferences: differs ? agree : undefined });
      toast.success(`${retireName} retired. Past orders and reports are unchanged.`);
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not retire this test'));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Retire {retireName}</DialogTitle>
          <DialogDescription>
            It is switched off for new orders, never deleted. Searching its name will find the test you keep.
          </DialogDescription>
        </DialogHeader>

        {!initialKeepId && (
          <div className="space-y-1">
            <Label className="text-xs">Keep this test instead</Label>
            <Input placeholder="Search tests" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="max-h-36 overflow-y-auto rounded-lg border">
              {(found?.data ?? []).filter((t) => t.id !== retireId && t.isActive).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`block w-full px-3 py-1.5 text-left text-sm hover:bg-surface-container-low ${keepId === t.id ? 'bg-primary/10 font-medium' : ''}`}
                  onClick={() => setKeepId(t.id)}
                >
                  {t.testName} {t.testCode && <span className="font-mono text-[10px] text-muted-foreground">{t.testCode}</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {preview.isFetching && <Loader2 className="h-4 w-4 animate-spin" />}
        {preview.isError && <p className="text-sm text-destructive">{getApiErrorMessage(preview.error, 'Could not check this test')}</p>}
        {p && (
          <div className="space-y-3 text-sm">
            <p>
              Keeping <strong>{p.keep.testName}</strong> {p.keep.price != null && `(${formatINR(p.keep.price)})`}
              {p.retire.price != null && `, retiring at ${formatINR(p.retire.price)}`}.
            </p>
            <ul className="list-disc pl-5 text-xs">
              <li>{p.references.orderItems} past or current order line(s) stay on the retired test</li>
              {p.references.openOrderItems > 0 && <li>{p.references.openOrderItems} of them are still open and will be completed as ordered</li>}
              {p.references.pendingRanges > 0 && <li>{p.references.pendingRanges} range proposal(s) on it are still pending</li>}
            </ul>
            {p.references.needsAttention.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">Change these by hand. They refer to the retired test by name or code:</p>
                <ul className="list-disc pl-5">
                  {p.references.needsAttention.map((n) => <li key={`${n.kind}-${n.label}`}>{n.kind}: {n.label}</li>)}
                </ul>
              </div>
            )}
            {differs && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                <p className="font-semibold">These are not identical tests:</p>
                <ul className="list-disc pl-5">{p.differences.map((d) => <li key={d}>{d}</li>)}</ul>
                <label className="mt-2 flex items-center gap-2">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                  The differences are acceptable and the kept test replaces it
                </label>
              </div>
            )}
            <div>
              <Label className="text-xs">Reason{differs ? ' (required)' : ''}</Label>
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" disabled={!ready || retire.isPending} onClick={submit}>Retire {retireName}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
