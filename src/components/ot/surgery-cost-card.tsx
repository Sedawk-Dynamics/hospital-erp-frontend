'use client';

import { useState } from 'react';
import { Loader2, Scissors } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { SurgeryToBill } from '@/hooks/use-ip-ledger';
import { useBillOtRequest } from '@/hooks/use-ot';
import { useServiceTariffs, type ServiceTariff } from '@/hooks/use-service-tariffs';
import { formatDateTimeAmPm } from '@/lib/date-utils';
import { formatINR } from '@/lib/money';
import { getApiErrorMessage } from '@/lib/utils';

/** Stands for the amount already typed on the surgery, which is not in the price list. */
const TYPED_AMOUNT = 'typed';

/** What the bill will show for a price: its parts if it has any, else one amount. */
function priceParts(t: ServiceTariff): Array<[string, number]> {
  const parts = (
    [
      ['Theatre', t.otTheatreCharge],
      ['Surgeon', t.otSurgeonCharge],
      ['Anaesthesia', t.otAnaesthesiaCharge],
      ['Assistant', t.otAssistantCharge],
    ] as const
  ).filter(([, v]) => v !== null && v !== undefined && v !== '');
  return parts.length ? parts.map(([label, v]) => [label, Number(v)]) : [['Surgery', Number(t.basePrice)]];
}
const priceTotal = (t: ServiceTariff) => priceParts(t).reduce((sum, [, v]) => sum + v, 0);

/**
 * Completed surgeries whose cost is not on the bill yet. The front desk or the
 * hospital admin adds each one from the hospital's price list; everyone else
 * only sees that it is waiting. The server applies the same rule.
 */
export function SurgeryCostCard({ surgeries, canAdd }: { surgeries: SurgeryToBill[]; canAdd: boolean }) {
  if (!surgeries.length) return null;
  return (
    <section aria-label="Surgery cost" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <Scissors className="h-4 w-4" /> Surgery cost not added yet
      </h3>
      {canAdd ? (
        <AddCosts surgeries={surgeries} />
      ) : (
        <p className="text-sm text-amber-900">
          {surgeries.map((s) => s.procedureName).join(', ')}: the front desk or hospital admin adds the cost.
        </p>
      )}
    </section>
  );
}

function AddCosts({ surgeries }: { surgeries: SurgeryToBill[] }) {
  const surgery = useServiceTariffs({ category: 'surgery', isActive: true, limit: 200 });
  const procedure = useServiceTariffs({ category: 'procedure', isActive: true, limit: 200 });
  if (surgery.isLoading || procedure.isLoading) return <Loader2 className="h-4 w-4 animate-spin" />;
  if (surgery.isError || procedure.isError) {
    return (
      <p role="alert" className="text-sm text-red-700">
        Could not load the price list. Refresh the page to try again.
      </p>
    );
  }
  const lists = [
    { label: 'Surgery prices', prices: surgery.data?.data ?? [] },
    { label: 'Other procedure prices', prices: procedure.data?.data ?? [] },
  ];
  return surgeries.map((s) => <AddCost key={s.id} surgery={s} lists={lists} />);
}

function AddCost({
  surgery,
  lists,
}: {
  surgery: SurgeryToBill;
  lists: Array<{ label: string; prices: ServiceTariff[] }>;
}) {
  const { price } = surgery;
  const typed = price?.source === 'manual';
  const [choice, setChoice] = useState(typed ? TYPED_AMOUNT : (price?.serviceTariffId ?? ''));
  const bill = useBillOtRequest();
  const all = lists.flatMap((l) => l.prices);
  const picked = all.find((t) => t.id === choice);
  const total = choice === TYPED_AMOUNT ? price?.amount : picked && priceTotal(picked);
  const selectId = `surgery-price-${surgery.id}`;

  const add = () =>
    bill.mutate(
      { id: surgery.id, serviceTariffId: picked?.id },
      {
        onSuccess: () => toast.success(`Surgery cost added to the bill: ${surgery.procedureName}`),
        onError: (e: unknown) => toast.error(getApiErrorMessage(e, 'Could not add the surgery cost')),
      },
    );

  return (
    <div className="space-y-2 rounded-md border bg-background p-3 text-sm">
      <p>
        <b>{surgery.procedureName}</b>
        {surgery.completedAt && (
          <span className="text-muted-foreground"> · completed {formatDateTimeAmPm(surgery.completedAt)}</span>
        )}
      </p>
      {!all.length && !typed ? (
        <p className="text-amber-800">
          The price list is empty. The hospital admin adds surgery prices in OT, Settings, Surgery Tariffs.
        </p>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1 space-y-1">
            <label htmlFor={selectId} className="text-xs font-medium">
              Price from the hospital price list
            </label>
            <select
              id={selectId}
              value={choice}
              onChange={(e) => setChoice(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value="">Choose a price</option>
              {typed && <option value={TYPED_AMOUNT}>Amount set on this surgery: {formatINR(price.amount)}</option>}
              {lists.map(
                (l) =>
                  l.prices.length > 0 && (
                    <optgroup key={l.label} label={l.label}>
                      {l.prices.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.serviceName}: {formatINR(priceTotal(t))}
                        </option>
                      ))}
                    </optgroup>
                  ),
              )}
            </select>
          </div>
          <Button size="sm" onClick={add} disabled={total === undefined || bill.isPending}>
            {bill.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {total === undefined ? 'Add to bill' : `Add ${formatINR(total)} to bill`}
          </Button>
        </div>
      )}
      {picked && priceParts(picked).length > 1 && (
        <p className="text-xs text-muted-foreground">
          {priceParts(picked)
            .map(([label, v]) => `${label} ${formatINR(v)}`)
            .join(' + ')}
        </p>
      )}
      {!price && all.length > 0 && !picked && (
        <p className="text-xs text-amber-800">No price has this surgery&apos;s name. Choose the right one.</p>
      )}
    </div>
  );
}
