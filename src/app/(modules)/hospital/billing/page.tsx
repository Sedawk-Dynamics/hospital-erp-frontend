'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Search, Banknote, CreditCard, Smartphone, Building2, Plus, FileText, ListChecks,
  Users, Activity, Clock, Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';
import { formatDate, formatTime24, toInputDateStr } from '@/lib/date-utils';
import type { Bill } from '@/types';
import { cn } from '@/lib/utils';
import { CollectBillPaymentDialog } from '@/components/hospital/billing/collect-bill-payment-dialog';
import { BillGeneratorDialog } from '@/components/hospital/billing/bill-generator-dialog';
import { IpBillingTab } from '@/components/hospital/billing/ip-billing-tab';
import { fullName } from '@/lib/person-name';
import { DocumentBadge } from '@/components/hospital/gst/gst-badges';
import { formatINR } from '@/lib/money';
import { billBalance, balanceTitle, rowKeyOpen } from '@/components/hospital/billing/bill-balance';

type TopAction = 'op-list' | 'draft' | 'order-list' | null;

export default function HospitalBillingPage() {
  // The "patient ready for discharge" notification deep-links here as
  // ?tab=ip&admissionId=… so the counter lands on that stay's bill instead of
  // having to find the row. Read once for the initial tab; the IP tab picks the
  // admission up from the same query string.
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'ip' ? 'ip' : 'billing';
  const focusAdmissionId = searchParams.get('admissionId');

  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [initialPatient, setInitialPatient] = useState<
    { id: string; firstName: string; lastName: string; mrn: string | null } | null
  >(null);
  const [initialBillId, setInitialBillId] = useState<string | null>(null);
  const [topAction, setTopAction] = useState<TopAction>(null);
  // Count badges, so each panel says how much is in it before it is opened
  // (gap item 288). limit: 1 — only the totals are wanted.
  const { data: counts } = useQuery({
    queryKey: ['hospital', 'bills', 'top-action-counts'],
    queryFn: async () => {
      const [drafts, orders] = await Promise.all([
        apiGet<Bill[]>('/billing', { params: { status: 'draft', limit: 1 } }),
        apiGet<{ summary: { count: number } }>('/billing/pending-orders'),
      ]);
      return { drafts: drafts.meta?.total ?? 0, orders: orders.data?.summary?.count ?? 0 };
    },
  });
  const toggleAction = (a: Exclude<TopAction, null>) => setTopAction((cur) => (cur === a ? null : a));

  const openGenerator = (patient?: { id: string; firstName: string; lastName: string; mrn: string | null } | null, billId?: string | null) => {
    setInitialPatient(patient ?? null);
    setInitialBillId(billId ?? null);
    setGeneratorOpen(true);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between">
        <h1 className="font-headline text-xl font-bold">Hospital Billing</h1>
        <div className="flex gap-2">
          <Button
            variant={topAction === 'op-list' ? 'default' : 'outline'}
            className="gap-1.5 text-xs"
            aria-pressed={topAction === 'op-list'}
            onClick={() => toggleAction('op-list')}
          >
            <Users className="h-3.5 w-3.5" /> OP List
          </Button>
          <Button
            variant={topAction === 'draft' ? 'default' : 'outline'}
            className="gap-1.5 text-xs"
            aria-pressed={topAction === 'draft'}
            onClick={() => toggleAction('draft')}
          >
            <FileText className="h-3.5 w-3.5" /> Drafts
            <CountBadge n={counts?.drafts} />
          </Button>
          <Button
            variant={topAction === 'order-list' ? 'default' : 'outline'}
            className="gap-1.5 text-xs"
            aria-pressed={topAction === 'order-list'}
            onClick={() => toggleAction('order-list')}
          >
            <ListChecks className="h-3.5 w-3.5" /> Order List
            <CountBadge n={counts?.orders} />
          </Button>
          <Button className="gap-1.5" onClick={() => openGenerator(null, null)}>
            <Plus className="h-4 w-4" /> New Bill
          </Button>
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-6">
        <Tabs defaultValue={initialTab}>
          <TabsList variant="line">
            <TabsTrigger value="billing">Hospital Billing</TabsTrigger>
            <TabsTrigger value="ip">IP Patients</TabsTrigger>
            <TabsTrigger value="cash-counter">Cash Counter</TabsTrigger>
            <TabsTrigger value="pending">Pending List</TabsTrigger>
          </TabsList>

          <TabsContent value="billing" className="pt-4">
            <BillingTab onOpenBill={(id, patient) => openGenerator(patient, id)} />
          </TabsContent>
          <TabsContent value="ip" className="pt-4">
            <IpBillingTab focusAdmissionId={focusAdmissionId} />
          </TabsContent>
          <TabsContent value="cash-counter" className="pt-4">
            <CashCounterTab />
          </TabsContent>
          <TabsContent value="pending" className="pt-4">
            <PendingListTab onOpenBill={(id, patient) => openGenerator(patient, id)} />
          </TabsContent>
        </Tabs>
      </div>

      <BillGeneratorDialog
        open={generatorOpen}
        onOpenChange={(o) => {
          setGeneratorOpen(o);
          if (!o) {
            setInitialBillId(null);
            setInitialPatient(null);
          }
        }}
        initialPatient={initialPatient}
        initialBillId={initialBillId}
      />

      <TopActionPanel
        action={topAction}
        onClose={() => setTopAction(null)}
        onPickPatient={(p) => {
          setTopAction(null);
          openGenerator(p, null);
        }}
        onPickBill={(bill) => {
          setTopAction(null);
          openGenerator(
            bill.patient
              ? {
                  id: bill.patient.id,
                  firstName: bill.patient.firstName,
                  lastName: bill.patient.lastName,
                  mrn: bill.patient.mrn ?? null,
                }
              : null,
            bill.id,
          );
        }}
      />
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Billing tab — list of bills + click row to edit / collect
// ────────────────────────────────────────────────────────────────────────

function BillingTab({
  onOpenBill,
}: {
  onOpenBill: (billId: string, patient: { id: string; firstName: string; lastName: string; mrn: string | null } | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    // Shares the ['hospital','bills'] namespace so every billing mutation
    // (create / finalize / reopen / payment) refreshes this list. It used to
    // sit under ['hospital','billing'], which nothing ever invalidated — that
    // is why a freshly created bill never showed up here.
    queryKey: ['hospital', 'bills', 'list', { search, page }],
    queryFn: async () => {
      // Issued OUTPATIENT bills only (gap item 288). Drafts have their own
      // panel, and an IP stay's bills live on the IP Patients tab — listing
      // them here put IPW-… running drafts among the counter's OP bills.
      const params: Record<string, unknown> = { page, limit: 20, billType: 'op', finalised: 'true' };
      if (search) params.search = search;
      const response = await apiGet<Bill[]>('/billing', { params });
      return { data: response.data, meta: response.meta! };
    },
  });

  const bills = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" />
          <input
            placeholder="Search bill #, patient name, MRN..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="bg-surface-container-low border-none rounded-xl pl-12 pr-6 py-2.5 w-full font-label text-sm focus:ring-2 focus:ring-primary/20 transition-all outline-none placeholder:text-on-surface-variant/60"
          />
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-on-surface-variant font-label text-[10px] uppercase tracking-widest border-b border-surface-container">
                <th className="px-4 pb-4 pt-5 font-semibold">Bill #</th>
                {/* What the bill IS under GST. Staff cannot otherwise tell a
                    Tax Invoice from a Bill of Supply without opening it. */}
                <th className="px-4 pb-4 pt-5 font-semibold">Document</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Patient</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Date</th>
                <th className="px-4 pb-4 pt-5 font-semibold text-right">Total</th>
                <th className="px-4 pb-4 pt-5 font-semibold text-right">Paid</th>
                <th className="px-4 pb-4 pt-5 font-semibold text-right">Balance</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container/50">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center">
                    <div className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center font-label text-on-surface-variant">No bills found.</td>
                </tr>
              ) : (
                bills.map((bill) => {
                  const total = Number((bill as { totalAmount?: number | string }).totalAmount ?? bill.total ?? 0);
                  const paid = Number((bill as { amountPaid?: number | string }).amountPaid ?? bill.paidAmount ?? 0);
                  const balance = billBalance(bill);
                  const open = () => onOpenBill(bill.id, bill.patient ? {
                    id: bill.patient.id,
                    firstName: bill.patient.firstName,
                    lastName: bill.patient.lastName,
                    mrn: bill.patient.mrn ?? null,
                  } : null);
                  return (
                    <tr
                      key={bill.id}
                      tabIndex={0}
                      aria-label={`Open bill ${bill.billNumber}`}
                      onClick={open}
                      onKeyDown={rowKeyOpen(open)}
                      className="group hover:bg-surface-container-low focus-visible:bg-surface-container-low focus-visible:outline-none transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-4 font-label text-sm font-bold">{bill.billNumber}</td>
                      <td className="px-4 py-4">
                        <DocumentBadge
                          documentType={(bill as { gstDocumentType?: string | null }).gstDocumentType}
                          invoiceNumber={(bill as { invoiceNumber?: string | null }).invoiceNumber}
                        />
                      </td>
                      <td className="px-4 py-4 font-label text-sm">
                        {bill.patient ? fullName(bill.patient) : '-'}
                      </td>
                      <td className="px-4 py-4 font-label text-sm text-on-surface-variant">
                        {formatDate(bill.createdAt)}
                      </td>
                      <td className="px-4 py-4 text-right font-label text-sm font-bold">{formatINR(total)}</td>
                      <td className="px-4 py-4 text-right font-label text-sm text-primary font-bold">{formatINR(paid)}</td>
                      <td className="px-4 py-4 text-right font-label text-sm text-error font-bold" title={balanceTitle(bill)}>{formatINR(balance)}</td>
                      <td className="px-4 py-4">
                        <span className={cn(
                          'text-[10px] font-bold px-2 py-0.5 rounded-full',
                          bill.status === 'paid' && 'bg-primary/10 text-primary',
                          bill.status === 'pending' && 'bg-secondary/10 text-secondary',
                          bill.status === 'partially_paid' && 'bg-primary-container/10 text-primary-container',
                          bill.status === 'cancelled' && 'bg-error-container text-on-error-container',
                          bill.status === 'draft' && 'bg-surface-container-high text-on-surface-variant',
                        )}>
                          {bill.status?.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {(data?.meta?.totalPages ?? 1) > 1 && (
          <div className="flex items-center justify-between border-t border-surface-container px-4 py-3">
            <p className="font-label text-xs text-on-surface-variant">Page {page} of {data?.meta?.totalPages}</p>
            <div className="flex gap-1">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= (data?.meta?.totalPages ?? 1)} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Cash Counter tab — today's collections by method + table
// ────────────────────────────────────────────────────────────────────────

function CashCounterTab() {
  const [search, setSearch] = useState('');

  const today = toInputDateStr();

  // Authoritative summary from /collection-summary so totals reconcile across
  // pagination (the payments list view is intentionally capped at 100 today).
  const { data: summary } = useQuery({
    queryKey: ['hospital', 'collection-summary', today],
    queryFn: async () => {
      const response = await apiGet<{
        totalCollection: number; cash: number; card: number; upi: number;
        bankTransfer: number; cheque: number; refunds?: number; netCollection?: number;
      }>('/billing/collection-summary', { params: { startDate: today, endDate: today } });
      return response.data;
    },
  });

  const { data: payments, isLoading } = useQuery({
    queryKey: ['hospital', 'cash-counter', search],
    queryFn: async () => {
      const params: Record<string, unknown> = { limit: 100, fromDate: today };
      if (search) params.search = search;
      const response = await apiGet<Array<{
        id: string; amount: number; paymentMethod: string; status: string;
        paymentType?: string; paymentDate: string; transactionId?: string;
        bill?: { billNumber: string; patient?: { firstName: string; lastName: string } };
        processor?: { id: string; firstName: string; lastName: string };
      }>>('/billing/payments', { params });
      return response.data;
    },
  });

  const fmt = (n: number) => formatINR(n);

  const refunds = summary?.refunds ?? 0;
  const summaryCards = [
    { label: 'Collected', value: fmt(summary?.totalCollection ?? 0), icon: Building2, border: 'border-primary', iconStyle: 'bg-primary/10 text-primary' },
    // Money handed back today. Shown next to the takings so the counter counts
    // against what it is actually holding, not against gross collection.
    { label: 'Refunded', value: fmt(refunds), icon: Undo2, border: 'border-error', iconStyle: 'bg-error-container text-on-error-container' },
    { label: 'Cash', value: fmt(summary?.cash ?? 0), icon: Banknote, border: 'border-primary-container', iconStyle: 'bg-primary-container/10 text-primary-container' },
    { label: 'Card', value: fmt(summary?.card ?? 0), icon: CreditCard, border: 'border-secondary', iconStyle: 'bg-secondary/10 text-secondary' },
    { label: 'UPI', value: fmt(summary?.upi ?? 0), icon: Smartphone, border: 'border-tertiary', iconStyle: 'bg-tertiary/10 text-tertiary' },
    { label: 'Bank/Cheque', value: fmt((summary?.bankTransfer ?? 0) + (summary?.cheque ?? 0)), icon: Building2, border: 'border-outline', iconStyle: 'bg-surface-container-high text-on-surface-variant' },
  ];

  // Hourly distribution chart (today only)
  const hourlyDist = useMemo(() => {
    const buckets = Array.from({ length: 24 }, () => 0);
    for (const p of payments ?? []) {
      if (p.status !== 'completed') continue;
      const d = new Date(p.paymentDate);
      // A refund is cash going out — net it off the hour it happened in rather
      // than charting it as another hour of takings.
      const signed = (Number(p.amount) || 0) * (p.paymentType === 'refund' ? -1 : 1);
      buckets[d.getHours()] += signed;
    }
    const max = Math.max(...buckets.map(Math.abs), 1);
    return { buckets, max };
  }, [payments]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
        {summaryCards.map((s) => (
          <div key={s.label} className={`bg-surface-container-lowest rounded-xl shadow-sanctuary p-4 border-l-4 ${s.border}`}>
            <div className="flex items-center gap-2 mb-2">
              <div className={`p-1.5 rounded-lg ${s.iconStyle}`}>
                <s.icon className="h-3.5 w-3.5" />
              </div>
              <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-widest">{s.label}</span>
            </div>
            <p className="font-headline text-lg font-extrabold">{s.value}</p>
          </div>
        ))}
      </div>

      {refunds > 0 && (
        <div className="rounded-xl border-l-4 border-primary bg-primary/5 px-4 py-3">
          <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            Net in drawer — count against this
          </span>
          <p className="font-headline text-xl font-extrabold">
            {fmt((summary?.netCollection ?? (summary?.totalCollection ?? 0) - refunds))}
          </p>
        </div>
      )}

      {/* Hourly distribution */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-4">
        <div className="flex items-center gap-2 mb-2">
          <Activity className="h-3.5 w-3.5 text-primary" />
          <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-widest">
            Hourly Collection (Today)
          </span>
        </div>
        <div className="flex items-end gap-1 h-20">
          {hourlyDist.buckets.map((amt, h) => (
            <div
              key={h}
              className="flex-1 flex flex-col items-center justify-end gap-1"
              title={`${h.toString().padStart(2, '0')}:00 — ${formatINR(amt)}${amt < 0 ? ' (net refund)' : ''}`}
            >
              <div
                className={cn(
                  'w-full rounded-t transition-all',
                  amt > 0 && 'bg-primary',
                  // An hour that gave back more than it took still needs a bar,
                  // or the refund silently disappears off the chart.
                  amt < 0 && 'bg-error',
                  amt === 0 && 'bg-surface-container',
                )}
                style={{
                  height: `${(Math.abs(amt) / hourlyDist.max) * 100}%`,
                  minHeight: amt !== 0 ? '4px' : '2px',
                }}
              />
              <span className="font-label text-[8px] text-on-surface-variant">{h}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" />
        <input
          placeholder="Search by bill number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-surface-container-low border-none rounded-xl pl-12 pr-6 py-2.5 w-full font-label text-sm focus:ring-2 focus:ring-primary/20 transition-all outline-none placeholder:text-on-surface-variant/60"
        />
      </div>

      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-on-surface-variant font-label text-[10px] uppercase tracking-widest border-b border-surface-container">
                <th className="px-4 pb-4 pt-5 font-semibold">Bill #</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Patient</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Method</th>
                <th className="px-4 pb-4 pt-5 font-semibold text-right">Amount</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Cashier</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Reference</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Time</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container/50">
              {isLoading ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center"><div className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /></td></tr>
              ) : (payments ?? []).length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center font-label text-on-surface-variant">No payments today.</td></tr>
              ) : (
                (payments ?? []).map((p) => (
                  <tr key={p.id} className="group hover:bg-surface-container-low transition-colors">
                    <td className="px-4 py-4 font-label text-sm font-bold">{p.bill?.billNumber ?? '-'}</td>
                    <td className="px-4 py-4 font-label text-sm">{p.bill?.patient ? fullName(p.bill.patient) : '-'}</td>
                    <td className="px-4 py-4">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant capitalize">{p.paymentMethod?.replace('_', ' ')}</span>
                    </td>
                    <td className={cn(
                      'px-4 py-4 text-right font-label text-sm font-bold',
                      p.paymentType === 'refund' && 'text-error',
                    )}>
                      {p.paymentType === 'refund' ? '−' : ''}{fmt(Number(p.amount))}
                    </td>
                    <td className="px-4 py-4 font-label text-sm text-on-surface-variant">
                      {p.processor ? fullName(p.processor) : '—'}
                    </td>
                    <td className="px-4 py-4 font-label text-sm text-on-surface-variant">{p.transactionId || '-'}</td>
                    <td className="px-4 py-4 font-label text-sm text-on-surface-variant">{formatTime24(p.paymentDate)}</td>
                    <td className="px-4 py-4">
                      <span className={cn(
                        'text-[10px] font-bold px-2 py-0.5 rounded-full',
                        p.status === 'completed' && 'bg-primary/10 text-primary',
                        p.status === 'pending' && 'bg-secondary/10 text-secondary',
                        p.status === 'failed' && 'bg-error-container text-on-error-container',
                      )}>{p.status}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Pending tab — unpaid/partial bills with aging + quick collect
// ────────────────────────────────────────────────────────────────────────

function PendingListTab({
  onOpenBill,
}: {
  onOpenBill: (billId: string, patient: { id: string; firstName: string; lastName: string; mrn: string | null } | null) => void;
}) {
  const queryClient = useQueryClient();
  const [collectTarget, setCollectTarget] = useState<Bill | null>(null);
  const [agingFilter, setAgingFilter] = useState<'all' | '0-7' | '8-30' | '31-60' | '60+'>('all');

  const { data: pending } = useQuery({
    queryKey: ['hospital', 'billing-pending', 'pending'],
    queryFn: async () => {
      const response = await apiGet<Bill[]>('/billing', { params: { status: 'pending', limit: 100 } });
      return response.data;
    },
  });
  const { data: partial } = useQuery({
    queryKey: ['hospital', 'billing-pending', 'partial'],
    queryFn: async () => {
      const response = await apiGet<Bill[]>('/billing', { params: { status: 'partially_paid', limit: 100 } });
      return response.data;
    },
  });

  const all = useMemo(() => {
    const merged = [...(pending ?? []), ...(partial ?? [])];
    return merged.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [pending, partial]);

  const withAging = useMemo(() => {
    const now = new Date();
    return all.map((b) => {
      const ageDays = Math.floor((now.getTime() - new Date(b.createdAt).getTime()) / (1000 * 60 * 60 * 24));
      let bucket: '0-7' | '8-30' | '31-60' | '60+';
      if (ageDays <= 7) bucket = '0-7';
      else if (ageDays <= 30) bucket = '8-30';
      else if (ageDays <= 60) bucket = '31-60';
      else bucket = '60+';
      return { ...b, ageDays, bucket };
    });
  }, [all]);

  const filtered = useMemo(
    () => (agingFilter === 'all' ? withAging : withAging.filter((b) => b.bucket === agingFilter)),
    [withAging, agingFilter],
  );

  const bucketTotals = useMemo(() => {
    const t = { '0-7': 0, '8-30': 0, '31-60': 0, '60+': 0 };
    for (const b of withAging) {
      t[b.bucket] += billBalance(b);
    }
    return t;
  }, [withAging]);

  const handleCollected = () => {
    queryClient.invalidateQueries({ queryKey: ['hospital', 'billing-pending'] });
    queryClient.invalidateQueries({ queryKey: ['hospital', 'bills'] });
    queryClient.invalidateQueries({ queryKey: ['hospital', 'cash-counter'] });
    queryClient.invalidateQueries({ queryKey: ['hospital', 'collection-summary'] });
    setCollectTarget(null);
  };

  const fmt = (n: number) => formatINR(n);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {(['0-7', '8-30', '31-60', '60+'] as const).map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setAgingFilter(agingFilter === b ? 'all' : b)}
            className={cn(
              'rounded-xl border-l-4 p-3 text-left transition-all',
              agingFilter === b ? 'bg-primary/10 border-primary' : 'bg-surface-container-lowest border-outline hover:border-primary/40',
            )}
          >
            <div className="flex items-center gap-2 mb-1">
              <Clock className="h-3 w-3 text-on-surface-variant" />
              <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">{b} days</span>
            </div>
            <p className="font-headline text-base font-extrabold">{fmt(bucketTotals[b])}</p>
          </button>
        ))}
      </div>

      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-on-surface-variant font-label text-[10px] uppercase tracking-widest border-b border-surface-container">
                <th className="px-4 pb-4 pt-5 font-semibold">Bill #</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Patient</th>
                <th className="px-4 pb-4 pt-5 font-semibold">Age</th>
                <th className="px-4 pb-4 pt-5 font-semibold text-right">Amount</th>
                <th className="px-4 pb-4 pt-5 font-semibold text-right">Balance</th>
                <th className="px-4 pb-4 pt-5 font-semibold text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container/50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center font-label text-on-surface-variant">
                    No pending bills{agingFilter !== 'all' ? ` in ${agingFilter} day bucket` : ''}.
                  </td>
                </tr>
              ) : (
                filtered.map((bill) => {
                  const total = Number((bill as { totalAmount?: number | string }).totalAmount ?? bill.total ?? 0);
                  const balance = billBalance(bill);
                  const open = () => onOpenBill(bill.id, bill.patient ? {
                    id: bill.patient.id,
                    firstName: bill.patient.firstName,
                    lastName: bill.patient.lastName,
                    mrn: bill.patient.mrn ?? null,
                  } : null);
                  return (
                    <tr
                      key={bill.id}
                      tabIndex={0}
                      aria-label={`Open bill ${bill.billNumber}`}
                      onClick={open}
                      onKeyDown={rowKeyOpen(open)}
                      className="group cursor-pointer hover:bg-surface-container-low focus-visible:bg-surface-container-low focus-visible:outline-none transition-colors"
                    >
                      <td className="px-4 py-4 font-label text-sm font-bold">{bill.billNumber}</td>
                      <td className="px-4 py-4 font-label text-sm">{bill.patient ? fullName(bill.patient) : '-'}</td>
                      <td className="px-4 py-4 font-label text-xs">
                        <span className={cn(
                          'rounded-full px-2 py-0.5',
                          bill.bucket === '0-7' && 'bg-primary/10 text-primary',
                          bill.bucket === '8-30' && 'bg-secondary/10 text-secondary',
                          bill.bucket === '31-60' && 'bg-tertiary/10 text-tertiary',
                          bill.bucket === '60+' && 'bg-error-container text-on-error-container',
                        )}>
                          {bill.ageDays}d
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right font-label text-sm">{fmt(total)}</td>
                      <td className="px-4 py-4 text-right font-label text-sm text-error font-bold" title={balanceTitle(bill)}>{fmt(balance)}</td>
                      <td className="px-4 py-4 text-center">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 text-xs"
                          disabled={balance <= 0}
                          onClick={(e) => { e.stopPropagation(); setCollectTarget(bill); }}
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          Accept Payment
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <CollectBillPaymentDialog
          open={!!collectTarget}
          onOpenChange={(open) => { if (!open) setCollectTarget(null); }}
          bill={
            collectTarget
              ? {
                  id: collectTarget.id,
                  billNumber: collectTarget.billNumber,
                  balanceDue: billBalance(collectTarget),
                  patientName: collectTarget.patient
                    ? fullName(collectTarget.patient)
                    : undefined,
                  // Lets the desk settle an OP bill from a deposit the patient
                  // has already paid, instead of collecting the money twice.
                  patientId: collectTarget.patientId ?? collectTarget.patient?.id,
                }
              : null
          }
          onCollected={handleCollected}
        />
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Top-bar action panel (OP List / Drafts / Order List)
// Slides down under the page header.
// ────────────────────────────────────────────────────────────────────────

function TopActionPanel({
  action,
  onClose,
  onPickPatient,
  onPickBill,
}: {
  action: TopAction;
  onClose: () => void;
  onPickPatient: (p: { id: string; firstName: string; lastName: string; mrn: string | null }) => void;
  onPickBill: (b: Bill) => void;
}) {
  if (!action) return null;
  return (
    <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-label text-sm font-bold capitalize">
          {action === 'op-list' && "Today's OP Appointments"}
          {action === 'draft' && 'Draft Bills'}
          {action === 'order-list' && 'Pending Orders Awaiting Billing'}
        </h2>
        <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
      </div>
      {action === 'op-list' && <OPListPanel onPickPatient={onPickPatient} />}
      {action === 'draft' && <DraftListPanel onPickBill={onPickBill} />}
      {action === 'order-list' && <OrderListPanel onPickPatient={onPickPatient} />}
    </div>
  );
}

function OPListPanel({
  onPickPatient,
}: {
  onPickPatient: (p: { id: string; firstName: string; lastName: string; mrn: string | null }) => void;
}) {
  const today = toInputDateStr();
  const { data, isLoading } = useQuery({
    queryKey: ['hospital', 'billing-op-list', today],
    queryFn: async () => {
      const response = await apiGet<Array<{
        id: string;
        appointmentDate: string; startTime: string; status: string;
        patient?: { id: string; firstName: string; lastName: string; mrn: string };
        doctor?: { user?: { firstName: string; lastName: string }; specialization?: string };
      }>>('/appointments', { params: { date: today, limit: 100 } });
      return response.data;
    },
  });

  if (isLoading) {
    return <p className="py-6 text-center text-sm text-on-surface-variant"><span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" /> Loading...</p>;
  }
  if (!data || data.length === 0) {
    return <p className="py-6 text-center text-sm text-on-surface-variant">No OP appointments today.</p>;
  }
  return (
    <div className="overflow-x-auto max-h-[40vh] overflow-y-auto">
      <table className="w-full text-left">
        <thead className="sticky top-0 bg-surface-container-lowest">
          <tr className="text-on-surface-variant font-label text-[10px] uppercase tracking-widest border-b border-surface-container">
            <th className="px-3 py-2">Time</th>
            <th className="px-3 py-2">Patient</th>
            <th className="px-3 py-2">Doctor</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-container/40">
          {data.map((a) => (
            <tr key={a.id} className="hover:bg-surface-container-low">
              <td className="px-3 py-2 font-label text-sm">{formatTime24(a.startTime)}</td>
              <td className="px-3 py-2 font-label text-sm">
                {a.patient ? fullName(a.patient) : '-'}
                <span className="ml-2 text-[10px] text-on-surface-variant">MRN {a.patient?.mrn ?? '-'}</span>
              </td>
              <td className="px-3 py-2 font-label text-sm">
                {a.doctor?.user ? `Dr. ${fullName(a.doctor.user)}` : '-'}
              </td>
              <td className="px-3 py-2">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant capitalize">
                  {a.status.replace('_', ' ')}
                </span>
              </td>
              <td className="px-3 py-2 text-right">
                <Button
                  size="sm"
                  className="text-xs"
                  disabled={!a.patient}
                  onClick={() => a.patient && onPickPatient({
                    id: a.patient.id,
                    firstName: a.patient.firstName,
                    lastName: a.patient.lastName,
                    mrn: a.patient.mrn,
                  })}
                >
                  Generate Bill
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DraftListPanel({ onPickBill }: { onPickBill: (b: Bill) => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ['hospital', 'billing-drafts'],
    queryFn: async () => {
      const response = await apiGet<Bill[]>('/billing', { params: { status: 'draft', limit: 100 } });
      return response.data;
    },
  });

  if (isLoading) {
    return <p className="py-6 text-center text-sm text-on-surface-variant"><span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" /> Loading...</p>;
  }
  if (!data || data.length === 0) {
    return <p className="py-6 text-center text-sm text-on-surface-variant">No draft bills.</p>;
  }
  return (
    <div className="overflow-x-auto max-h-[40vh] overflow-y-auto">
      <table className="w-full text-left">
        <thead className="sticky top-0 bg-surface-container-lowest">
          <tr className="text-on-surface-variant font-label text-[10px] uppercase tracking-widest border-b border-surface-container">
            <th className="px-3 py-2">Bill #</th>
            <th className="px-3 py-2">Patient</th>
            <th className="px-3 py-2">Created</th>
            <th className="px-3 py-2 text-right">Items</th>
            <th className="px-3 py-2 text-right">Total</th>
            <th className="px-3 py-2 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-container/40">
          {data.map((b) => {
            const total = Number((b as { totalAmount?: number | string }).totalAmount ?? b.total ?? 0);
            const itemCount = (b as { billItems?: unknown[]; items?: unknown[] }).billItems?.length
              ?? (b as { items?: unknown[] }).items?.length
              ?? 0;
            const open = () => onPickBill(b);
            return (
              <tr
                key={b.id}
                tabIndex={0}
                aria-label={`Open draft ${b.billNumber}`}
                onClick={open}
                onKeyDown={rowKeyOpen(open)}
                className="cursor-pointer hover:bg-surface-container-low focus-visible:bg-surface-container-low focus-visible:outline-none"
              >
                <td className="px-3 py-2 font-label text-sm font-bold">{b.billNumber}</td>
                <td className="px-3 py-2 font-label text-sm">
                  {b.patient ? fullName(b.patient) : '-'}
                </td>
                <td className="px-3 py-2 font-label text-xs text-on-surface-variant">{formatDate(b.createdAt)}</td>
                <td className="px-3 py-2 text-right font-label text-sm">{itemCount}</td>
                <td className="px-3 py-2 text-right font-label text-sm font-bold">{formatINR(total)}</td>
                <td className="px-3 py-2 text-right">
                  <Button size="sm" className="text-xs" onClick={(e) => { e.stopPropagation(); open(); }}>
                    Continue
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface PendingOrderRow {
  key: string;
  source: 'lab' | 'imaging' | 'ot';
  description: string;
  amount: number;
  orderedAt: string;
  status: string;
  patient: { id: string; firstName: string; lastName: string | null; mrn: string } | null;
  /** Surgeries only: the stay whose ledger its cost is added on. */
  admissionId?: string | null;
}

const SOURCE_LABEL: Record<string, string> = { lab: 'Lab', imaging: 'Imaging', ot: 'Surgery' };

function OrderListPanel({
  onPickPatient,
}: {
  onPickPatient: (p: { id: string; firstName: string; lastName: string; mrn: string | null }) => void;
}) {
  // One backend feed that actually knows what has been billed. This panel used
  // to merge the last 30 lab orders and the last 30 imaging requests straight
  // from those modules with no billing filter, so work that was already on a
  // bill sat here inviting the desk to bill it again — and the charges feed
  // then correctly refused, which read as a broken button.
  const { data, isLoading } = useQuery({
    queryKey: ['hospital', 'billing-pending-orders'],
    queryFn: async () => {
      const r = await apiGet<{
        orders: PendingOrderRow[];
        summary: { count: number; lab: number; imaging: number; ot: number; totalAmount: number };
      }>('/billing/pending-orders');
      return r.data;
    },
  });

  const orders = data?.orders ?? [];

  if (isLoading) {
    return (
      <p className="py-6 text-center text-sm text-on-surface-variant">
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" /> Loading...
      </p>
    );
  }
  if (orders.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-on-surface-variant">
        Nothing awaiting billing — every lab, imaging and surgery order is already on a bill.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <p className="font-label text-[11px] text-on-surface-variant">
        {data?.summary.count} unbilled · {data?.summary.lab} lab · {data?.summary.imaging} imaging ·{' '}
        {data?.summary.ot} surgery
      </p>
      <div className="overflow-x-auto max-h-[40vh] overflow-y-auto">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-surface-container-lowest">
            <tr className="text-on-surface-variant font-label text-[10px] uppercase tracking-widest border-b border-surface-container">
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Description</th>
              <th className="px-3 py-2">Patient</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2">Ordered</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container/40">
            {orders.map((r) => (
              <tr key={r.key} className="hover:bg-surface-container-low">
                <td className="px-3 py-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    {SOURCE_LABEL[r.source] ?? r.source}
                  </span>
                </td>
                <td className="px-3 py-2 font-label text-sm">{r.description}</td>
                <td className="px-3 py-2 font-label text-sm">
                  {r.patient ? `${r.patient.firstName} ${r.patient.lastName ?? ''}`.trim() : '-'}
                  <span className="ml-2 text-[10px] text-on-surface-variant">MRN {r.patient?.mrn ?? '-'}</span>
                </td>
                <td className="px-3 py-2 text-right font-label text-sm">
                  {/* Imaging is priced from the radiology tariff at the moment
                      it is pulled onto a bill, so there is no figure to show
                      here yet. */}
                  {r.amount > 0 ? formatINR(r.amount) : '—'}
                </td>
                <td className="px-3 py-2 font-label text-xs text-on-surface-variant">{r.orderedAt}</td>
                <td className="px-3 py-2 text-right">
                  {r.source === 'ot' && r.admissionId ? (
                    <Button
                      size="sm"
                      className="text-xs"
                      nativeButton={false}
                      render={<Link href={`/hospital/ip/${r.admissionId}?tab=ledger`} />}
                    >
                      Add surgery cost
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="text-xs"
                      disabled={!r.patient}
                      onClick={() => r.patient && onPickPatient({
                        id: r.patient.id,
                        firstName: r.patient.firstName,
                        lastName: r.patient.lastName ?? '',
                        mrn: r.patient.mrn ?? null,
                      })}
                    >
                      Bill Patient
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CountBadge({ n }: { n: number | undefined }) {
  if (!n) return null;
  return (
    <span className="ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">
      {n}
    </span>
  );
}
