'use client';

// Item 096: the billing counter enters an offer code on a bill before it is
// paid. The server checks the dates, the services on the bill and the usage
// limit, and explains any refusal; the discount then shows in the bill totals.

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, TicketPercent, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/utils';
import { rupees } from '@/lib/campaigns';
import { useApplyPromoCode, useBillPromo, useRemovePromoCode } from '@/hooks/use-campaigns';

const OPEN = ['draft', 'pending'];

export function PromoCodePanel({ bill }: { bill: { id: string; status?: string } | null }) {
  const billId = bill?.id ?? null;
  const { data: promo, isLoading } = useBillPromo(billId);
  const apply = useApplyPromoCode();
  const remove = useRemovePromoCode();
  const [code, setCode] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const open = !!bill?.status && OPEN.includes(bill.status);

  if (!billId) return null;
  if (!promo && !open) return null;

  const submit = async () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setRefusal(null);
    try {
      const r = await apply.mutateAsync({ billId, code: c });
      toast.success(`Offer code ${r.code} applied: ${rupees(r.discountAmount)} off`);
      setCode('');
    } catch (e) {
      setRefusal(getApiErrorMessage(e, 'The offer code could not be applied'));
    }
  };

  return (
    <div className="rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
      <h4 className="mb-2 flex items-center gap-2 font-headline text-sm font-bold">
        <TicketPercent className="h-4 w-4 text-primary" /> Offer code
      </h4>
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : promo ? (
        <div className="flex items-start justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <div>
            <span className="font-mono font-bold">{promo.code}</span> · {promo.campaignName}
            <div className="text-xs">
              {promo.discountType === 'percentage' ? `${promo.discountValue}%` : rupees(promo.discountValue)} off {rupees(promo.eligibleAmount)} ={' '}
              <strong>{rupees(promo.discountAmount)} off</strong>
            </div>
          </div>
          {open && (
            <Button
              size="sm"
              variant="ghost"
              aria-label="Remove offer code"
              disabled={remove.isPending}
              onClick={() =>
                remove
                  .mutateAsync(billId)
                  .then(() => toast.success(`Offer code ${promo.code} removed`))
                  .catch((e) => toast.error(getApiErrorMessage(e, 'Could not remove the offer code')))
              }
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            <Input
              aria-label="Offer code"
              placeholder="e.g. HEALTH20"
              className="font-mono uppercase"
              maxLength={30}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setRefusal(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
            <Button variant="outline" onClick={submit} disabled={!code.trim() || apply.isPending}>
              {apply.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Apply
            </Button>
          </div>
          {refusal && (
            <p role="alert" className="mt-2 rounded-md bg-rose-50 px-2 py-1.5 text-xs text-rose-800">
              {refusal}
            </p>
          )}
        </>
      )}
    </div>
  );
}
