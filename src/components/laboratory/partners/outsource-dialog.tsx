'use client';

// Item 054: send an open order to a partner lab, move it to another partner, or
// link an older hand-typed outsourced order to a partner so it can be settled.
// The server costs every test at the partner's agreed price and refuses when a
// test has none, naming the tests, so the dialog points at the price list.

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useDebounce } from '@/hooks/use-debounce';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';
import { LAB_OPEN_STATUSES, type LabOrder } from '@/hooks/use-lab';
import { apiErrorMessage, inr, useOutsourceLabOrder, usePartnerLabs } from '@/hooks/use-lab-partners';

const selectCls = 'h-9 w-full rounded-lg border border-input bg-background px-2 text-sm';

export function OutsourceDialog({ open, order, onClose }: {
  open: boolean;
  /** Set to move or link this order; null to pick an in-house order first. */
  order: LabOrder | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      {open && <OutsourceForm key={order?.id ?? 'pick'} order={order} onClose={onClose} />}
    </Dialog>
  );
}

function OutsourceForm({ order, onClose }: { order: LabOrder | null; onClose: () => void }) {
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [picked, setPicked] = useState<LabOrder | null>(order);
  const [partnerLabId, setPartnerLabId] = useState(order?.partnerLabId ?? '');
  const [missing, setMissing] = useState<string | null>(null);
  const partnersQ = usePartnerLabs({});
  // Open in-house orders to pick from; only fetched while choosing one.
  const ordersQ = useQuery({
    queryKey: ['lab', 'orders', 'outsource-picker', debounced],
    queryFn: async () =>
      (await apiGet<LabOrder[]>('/lab/orders', {
        params: { outsourced: 'false', statuses: LAB_OPEN_STATUSES, search: debounced || undefined, limit: 8 },
      })).data,
    enabled: !order,
  });
  const send = useOutsourceLabOrder();

  const target = order ?? picked;
  const partners = partnersQ.data ?? [];
  const candidates = !order ? ordersQ.data ?? [] : [];

  const submit = () => {
    if (!target || !partnerLabId) return;
    setMissing(null);
    send.mutate({ orderId: target.id, partnerLabId }, {
      onSuccess: (r) => {
        const name = partners.find((p) => p.id === partnerLabId)?.name ?? 'the partner lab';
        toast.success(`Sent to ${name}${r.partnerCost != null ? `. Partner cost ${inr(r.partnerCost)}` : ''}`);
        onClose();
      },
      onError: (e) => {
        const code = (e as { response?: { data?: { code?: string } } })?.response?.data?.code;
        if (code === 'PARTNER_RATE_MISSING') setMissing(apiErrorMessage(e));
        else toast.error(apiErrorMessage(e));
      },
    });
  };

  const title = !order ? 'Send an order to a partner lab' : order.partnerLabId ? 'Change partner lab' : 'Link to a partner lab';

  return (
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Each test is costed at the partner’s agreed price today. That cost goes on the partner’s monthly statement.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {!order && (
            <div>
              <Label>Order *</Label>
              {picked ? (
                <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                  <span>
                    {picked.orderNumber ?? picked.id.slice(0, 8)} · {picked.patient.firstName} {picked.patient.lastName}
                    <span className="ml-1 text-xs text-muted-foreground">{picked.labOrderItems?.length ?? 0} tests</span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>Change</Button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input className="pl-8" placeholder="Search order #, patient or MRN…" value={search} onChange={(e) => setSearch(e.target.value)} />
                  </div>
                  <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border divide-y">
                    {ordersQ.isLoading ? (
                      <p className="p-3 text-xs text-muted-foreground"><Loader2 className="inline h-3.5 w-3.5 animate-spin mr-1" />Loading open orders…</p>
                    ) : candidates.length === 0 ? (
                      <p className="p-3 text-xs text-muted-foreground">
                        {debounced ? `No open in-house order matches “${debounced}”.` : 'No open in-house orders. Orders appear here once accepted at intake and until their report is done.'}
                      </p>
                    ) : candidates.map((o) => (
                      <button key={o.id} type="button" onClick={() => setPicked(o)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-surface-container-low">
                        {o.orderNumber ?? o.id.slice(0, 8)} · {o.patient.firstName} {o.patient.lastName}
                        <span className="ml-1 text-xs text-muted-foreground">
                          {o.patient.mrn} · {(o.labOrderItems ?? []).map((i) => i.test.testName).filter(Boolean).join(', ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {order && (
            <p className="text-sm">
              {order.orderNumber ?? order.id.slice(0, 8)} · {order.patient.firstName} {order.patient.lastName}
              {order.thirdPartyLabName && <span className="ml-1 text-xs text-muted-foreground">now: {order.thirdPartyLabName}</span>}
            </p>
          )}

          <div>
            <Label>Partner lab *</Label>
            {partnersQ.isLoading ? (
              <p className="text-xs text-muted-foreground">Loading partner labs…</p>
            ) : partners.length === 0 ? (
              <p className="text-xs text-amber-700">
                No active partner labs. <Link href="/laboratory/partners" className="underline">Add one under Partner labs</Link> first.
              </p>
            ) : (
              <select className={selectCls} value={partnerLabId} onChange={(e) => { setPartnerLabId(e.target.value); setMissing(null); }}>
                <option value="">Choose a partner lab</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}{p.activeRateCount === 0 ? ' (no prices yet)' : ''}</option>
                ))}
              </select>
            )}
          </div>

          {missing && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {missing}{' '}
              <Link href={`/laboratory/partners?tab=prices&partner=${partnerLabId}`} className="underline font-medium">Open its prices</Link>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!target || !partnerLabId || send.isPending}
            className={cn(send.isPending && 'cursor-wait')}>
            {send.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {order?.partnerLabId ? 'Move order' : 'Send to partner'}
          </Button>
        </DialogFooter>
      </DialogContent>
  );
}
