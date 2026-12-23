'use client';

// Item 054: outside partner labs. Three tabs:
//   Partners          add / edit / deactivate the labs samples are sent to
//   Agreed prices     what each partner charges the hospital per test
//   Monthly statement tests sent out, owed, paid and margin; record payments
//
// Nothing here is hard-deleted: partners and prices are deactivated, payments
// are voided with a reason. Every change is audit-logged on the server.

import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Building2, Download, Loader2, Pencil, Plus, Power, RefreshCw, Search, Tag, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/date-utils';
import { SupervisorOnlyGuard } from '@/components/laboratory/supervisor-only-guard';
import { useLabTests } from '@/hooks/use-lab';
import {
  PAYMENT_MODES,
  apiErrorMessage,
  downloadServerCsv,
  inr,
  useCreatePartnerLab,
  usePartnerLabs,
  usePartnerRates,
  usePartnerStatement,
  useRecordPartnerPayment,
  useSetPartnerLabActive,
  useSetPartnerRateActive,
  useUpdatePartnerLab,
  useUpsertPartnerRate,
  useVoidPartnerPayment,
  type PartnerLab,
  type PartnerLabInput,
  type PartnerRate,
  type PartnerStatement,
  type PaymentMode,
} from '@/hooks/use-lab-partners';

type TabKey = 'partners' | 'prices' | 'statement';

function istToday() {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}
const thisMonth = () => istToday().slice(0, 7);
function monthLabel(m: string) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

const selectCls = 'h-8 rounded-lg border border-input bg-background px-2 text-sm';
const th = 'px-3 py-2 text-right font-medium';
const thL = 'px-3 py-2 text-left font-medium';
const td = 'px-3 py-2 text-right tabular-nums';
const tdL = 'px-3 py-2';

export function PartnerLabsPage() {
  return (
    <SupervisorOnlyGuard>
      {/* useSearchParams needs a Suspense boundary for the production build. */}
      <Suspense fallback={<Loading what="partner labs" />}>
        <PartnerLabsView />
      </Suspense>
    </SupervisorOnlyGuard>
  );
}

function PartnerLabsView() {
  // Deep links: /laboratory/partners?tab=statement&month=2026-12&partner=<id>
  const params = useSearchParams();
  const linkTab = params.get('tab');
  const linkMonth = params.get('month');
  const linkPartner = params.get('partner') ?? '';
  const [tab, setTab] = useState<TabKey>(
    linkTab === 'prices' || linkTab === 'statement' ? linkTab : 'partners',
  );
  // The partner whose prices are open, and separately the statement's filter,
  // so picking a partner's prices does not quietly filter the statement.
  const [partnerId, setPartnerId] = useState<string>(linkPartner);
  const [statementPartner, setStatementPartner] = useState<string>(linkTab === 'statement' ? linkPartner : '');
  const [month, setMonth] = useState<string>(
    linkMonth && /^\d{4}-\d{2}$/.test(linkMonth) ? linkMonth : thisMonth(),
  );

  const openPrices = (id: string) => {
    setPartnerId(id);
    setTab('prices');
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div>
        <h1 className="font-headline text-xl font-bold">Partner labs</h1>
        <p className="text-xs text-muted-foreground mt-0.5 max-w-2xl">
          Outside labs that run tests this lab sends out. Agree a price per test, send orders from the lab home’s
          Outsourced tab, and settle each partner monthly from the statement.
        </p>
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab((v as TabKey) ?? 'partners')}>
        <TabsList variant="line">
          <TabsTrigger value="partners"><Building2 className="h-4 w-4 mr-1" />Partners</TabsTrigger>
          <TabsTrigger value="prices"><Tag className="h-4 w-4 mr-1" />Agreed prices</TabsTrigger>
          <TabsTrigger value="statement"><Wallet className="h-4 w-4 mr-1" />Monthly statement</TabsTrigger>
        </TabsList>
        <TabsContent value="partners" className="pt-4">
          <PartnersTab onOpenPrices={openPrices} />
        </TabsContent>
        <TabsContent value="prices" className="pt-4">
          <PricesTab partnerId={partnerId} setPartnerId={setPartnerId} goPartners={() => setTab('partners')} />
        </TabsContent>
        <TabsContent value="statement" className="pt-4">
          <StatementTab month={month} setMonth={setMonth} partnerId={statementPartner} setPartnerId={setStatementPartner}
            goPartners={() => setTab('partners')} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ------------------------------------------------------------------
// Shared bits
// ------------------------------------------------------------------

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('bg-surface-container-lowest rounded-xl shadow-sanctuary', className)}>{children}</div>;
}

function StateBox({ children }: { children: React.ReactNode }) {
  return <Panel className="p-8 text-center text-sm text-muted-foreground">{children}</Panel>;
}

function Loading({ what }: { what: string }) {
  return (
    <StateBox>
      <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
      Loading {what}…
    </StateBox>
  );
}

function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <StateBox>
      <p className="text-error font-medium">{apiErrorMessage(error, 'This could not be loaded.')}</p>
      <Button size="sm" variant="outline" className="mt-3" onClick={onRetry}>Try again</Button>
    </StateBox>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <Panel className="p-4">
      <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">{label}</p>
      <p className="font-headline text-2xl font-bold mt-1">{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground mt-0.5">{hint}</p>}
    </Panel>
  );
}

function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium',
      active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600')}>
      {active ? 'Active' : 'Deactivated'}
    </span>
  );
}

/** A dialog that needs a written reason, for deactivating a partner and voiding a payment. */
function ReasonDialog(props: {
  open: boolean; title: string; description: string; minLength: number; confirmLabel: string;
  busy: boolean; onClose: () => void; onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const short = reason.trim().length < props.minLength;
  return (
    <Dialog open={props.open} onOpenChange={(o) => { if (!o) { setReason(''); props.onClose(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.description}</DialogDescription>
        </DialogHeader>
        <div>
          <Label>Reason *</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500}
            placeholder={`At least ${props.minLength} characters`} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { setReason(''); props.onClose(); }}>Cancel</Button>
          <Button variant="destructive" disabled={short || props.busy}
            onClick={() => props.onConfirm(reason.trim())}>
            {props.busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {props.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------
// Partners
// ------------------------------------------------------------------

function PartnersTab({ onOpenPrices }: { onOpenPrices: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const q = usePartnerLabs({ includeInactive: showInactive, search: search.trim() || undefined });
  const [editing, setEditing] = useState<PartnerLab | 'new' | null>(null);
  const [deactivating, setDeactivating] = useState<PartnerLab | null>(null);
  const setActive = useSetPartnerLabActive();

  const reactivate = (p: PartnerLab) =>
    setActive.mutate({ id: p.id, isActive: true }, {
      onSuccess: () => toast.success(`${p.name} is active again`),
      onError: (e) => toast.error(apiErrorMessage(e)),
    });

  const partners = q.data ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-8 pl-8" placeholder="Search partner labs…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Show deactivated
        </label>
        <Button size="sm" className="ml-auto" onClick={() => setEditing('new')}>
          <Plus className="mr-1.5 h-4 w-4" /> Add partner lab
        </Button>
      </div>

      {q.isLoading ? <Loading what="partner labs" /> : q.isError ? <LoadError error={q.error} onRetry={() => q.refetch()} /> :
        partners.length === 0 ? (
          <StateBox>
            {search ? (
              <>No partner lab matches “{search}”. <Button size="sm" variant="outline" className="ml-2" onClick={() => setSearch('')}>Clear search</Button></>
            ) : (
              <>
                <p className="font-medium text-on-surface">No partner labs yet.</p>
                <p className="mt-1">Add each outside lab you send samples to, then set the price you agreed with it for each test.</p>
                <Button size="sm" className="mt-3" onClick={() => setEditing('new')}><Plus className="mr-1.5 h-4 w-4" />Add the first partner lab</Button>
              </>
            )}
          </StateBox>
        ) : (
          <Panel className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[10px] uppercase text-muted-foreground border-b">
                <tr><th className={thL}>Partner lab</th><th className={thL}>Contact</th><th className={th}>Agreed prices</th><th className={thL}>Status</th><th className={th}>Actions</th></tr>
              </thead>
              <tbody className="divide-y">
                {partners.map((p) => (
                  <tr key={p.id} className={cn(!p.isActive && 'text-muted-foreground')}>
                    <td className={tdL}>
                      <p className="font-medium">{p.name}</p>
                      {p.address && <p className="text-xs text-muted-foreground truncate max-w-xs">{p.address}</p>}
                    </td>
                    <td className={cn(tdL, 'text-xs')}>
                      {[p.contactPerson, p.phone, p.email].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className={td}>
                      {p.activeRateCount === 0 && p.isActive ? (
                        <button className="text-amber-700 underline text-xs" onClick={() => onOpenPrices(p.id)}>None yet. Add prices</button>
                      ) : `${p.activeRateCount} tests`}
                    </td>
                    <td className={tdL}><ActiveBadge active={p.isActive} /></td>
                    <td className={cn(td, 'whitespace-nowrap')}>
                      <Button size="sm" variant="ghost" onClick={() => onOpenPrices(p.id)}><Tag className="mr-1 h-3.5 w-3.5" />Prices</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(p)}><Pencil className="mr-1 h-3.5 w-3.5" />Edit</Button>
                      {p.isActive ? (
                        <Button size="sm" variant="ghost" className="text-error" onClick={() => setDeactivating(p)}><Power className="mr-1 h-3.5 w-3.5" />Deactivate</Button>
                      ) : (
                        <Button size="sm" variant="ghost" disabled={setActive.isPending} onClick={() => reactivate(p)}><Power className="mr-1 h-3.5 w-3.5" />Reactivate</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}

      <PartnerDialog partner={editing} onClose={() => setEditing(null)} />
      <ReasonDialog
        open={!!deactivating}
        title={`Deactivate ${deactivating?.name ?? ''}?`}
        description="No new orders can be sent to it. Orders already sent, its prices and its payment history stay, and it still shows on statements while anything is owed. You can reactivate it later."
        minLength={3}
        confirmLabel="Deactivate"
        busy={setActive.isPending}
        onClose={() => setDeactivating(null)}
        onConfirm={(reason) => deactivating && setActive.mutate({ id: deactivating.id, isActive: false, reason }, {
          onSuccess: () => { toast.success(`${deactivating.name} deactivated`); setDeactivating(null); },
          onError: (e) => toast.error(apiErrorMessage(e)),
        })}
      />
    </div>
  );
}

const EMPTY_PARTNER: PartnerLabInput = { name: '', contactPerson: '', phone: '', email: '', address: '', notes: '' };

function PartnerDialog({ partner, onClose }: { partner: PartnerLab | 'new' | null; onClose: () => void }) {
  return (
    <Dialog open={!!partner} onOpenChange={(o) => { if (!o) onClose(); }}>
      {partner && (
        <PartnerForm key={partner === 'new' ? 'new' : partner.id} partner={partner} onClose={onClose} />
      )}
    </Dialog>
  );
}

function PartnerForm({ partner, onClose }: { partner: PartnerLab | 'new'; onClose: () => void }) {
  const isNew = partner === 'new';
  const [form, setForm] = useState<PartnerLabInput>(() =>
    partner === 'new'
      ? EMPTY_PARTNER
      : {
          name: partner.name, contactPerson: partner.contactPerson ?? '', phone: partner.phone ?? '',
          email: partner.email ?? '', address: partner.address ?? '', notes: partner.notes ?? '',
        },
  );
  const create = useCreatePartnerLab();
  const update = useUpdatePartnerLab();
  const busy = create.isPending || update.isPending;

  const set = (k: keyof PartnerLabInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = () => {
    if (form.name.trim().length < 2) {
      toast.error('Enter the partner lab’s name.');
      return;
    }
    const opts = {
      onSuccess: () => { toast.success(isNew ? 'Partner lab added. Now add its agreed prices.' : 'Partner lab updated'); onClose(); },
      onError: (e: unknown) => toast.error(apiErrorMessage(e)),
    };
    if (partner === 'new') create.mutate(form, opts);
    else update.mutate({ id: partner.id, data: form }, opts);
  };

  return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? 'Add partner lab' : 'Edit partner lab'}</DialogTitle>
          <DialogDescription>
            {isNew ? 'The outside lab you send samples to.' : 'Renaming also updates the lab name shown on orders already sent to it.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Label>Name *</Label><Input value={form.name} onChange={set('name')} maxLength={255} /></div>
          <div><Label>Contact person</Label><Input value={form.contactPerson ?? ''} onChange={set('contactPerson')} maxLength={255} /></div>
          <div><Label>Phone</Label><Input value={form.phone ?? ''} onChange={set('phone')} maxLength={20} /></div>
          <div className="col-span-2"><Label>Email</Label><Input type="email" value={form.email ?? ''} onChange={set('email')} maxLength={255} /></div>
          <div className="col-span-2"><Label>Address</Label><Input value={form.address ?? ''} onChange={set('address')} maxLength={500} /></div>
          <div className="col-span-2"><Label>Notes</Label><Textarea rows={2} value={form.notes ?? ''} onChange={set('notes')} maxLength={1000} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save</Button>
        </DialogFooter>
      </DialogContent>
  );
}

// ------------------------------------------------------------------
// Agreed prices
// ------------------------------------------------------------------

function PricesTab({ partnerId, setPartnerId, goPartners }: {
  partnerId: string; setPartnerId: (id: string) => void; goPartners: () => void;
}) {
  const partnersQ = usePartnerLabs({ includeInactive: true });
  const partners = useMemo(() => partnersQ.data ?? [], [partnersQ.data]);
  // No partner chosen yet: show the first active one.
  const current =
    partners.find((p) => p.id === partnerId) ?? partners.find((p) => p.isActive) ?? partners[0] ?? null;
  const [showInactive, setShowInactive] = useState(false);
  const ratesQ = usePartnerRates(current?.id ?? null, { includeInactive: showInactive });
  const [editing, setEditing] = useState<PartnerRate | 'new' | null>(null);
  const setRateActive = useSetPartnerRateActive();

  if (partnersQ.isLoading) return <Loading what="partner labs" />;
  if (partnersQ.isError) return <LoadError error={partnersQ.error} onRetry={() => partnersQ.refetch()} />;
  if (partners.length === 0) {
    return (
      <StateBox>
        <p className="font-medium text-on-surface">Add a partner lab first.</p>
        <p className="mt-1">Prices are agreed per partner lab, so there is nothing to price yet.</p>
        <Button size="sm" className="mt-3" onClick={goPartners}>Go to Partners</Button>
      </StateBox>
    );
  }

  const rates = ratesQ.data ?? [];
  const toggle = (r: PartnerRate) =>
    current && setRateActive.mutate({ partnerLabId: current.id, testId: r.testId, isActive: !r.isActive }, {
      onSuccess: () => toast.success(r.isActive ? `${r.testName} price deactivated` : `${r.testName} price is active again`),
      onError: (e) => toast.error(apiErrorMessage(e)),
    });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs text-muted-foreground flex items-center gap-2">
          Partner lab
          <select className={selectCls} value={current?.id ?? ''} onChange={(e) => setPartnerId(e.target.value)}>
            {partners.map((p) => <option key={p.id} value={p.id}>{p.name}{p.isActive ? '' : ' (deactivated)'}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Show deactivated prices
        </label>
        <Button size="sm" className="ml-auto" disabled={!current?.isActive} onClick={() => setEditing('new')}
          title={current?.isActive ? undefined : 'Reactivate this partner to change its prices'}>
          <Plus className="mr-1.5 h-4 w-4" /> Add price
        </Button>
      </div>
      {current && !current.isActive && (
        <p className="text-xs text-amber-700">This partner is deactivated. Its prices are read-only until it is reactivated under Partners.</p>
      )}

      {ratesQ.isLoading ? <Loading what="agreed prices" /> : ratesQ.isError ? <LoadError error={ratesQ.error} onRetry={() => ratesQ.refetch()} /> :
        rates.length === 0 ? (
          <StateBox>
            <p className="font-medium text-on-surface">No agreed prices for {current?.name} yet.</p>
            <p className="mt-1">An order can only be sent to a partner when every test on it has a price here.</p>
            {current?.isActive && <Button size="sm" className="mt-3" onClick={() => setEditing('new')}><Plus className="mr-1.5 h-4 w-4" />Add the first price</Button>}
          </StateBox>
        ) : (
          <Panel className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[10px] uppercase text-muted-foreground border-b">
                <tr><th className={thL}>Test</th><th className={th}>Partner price</th><th className={th}>Patient price</th><th className={th}>Margin per test</th><th className={thL}>Status</th><th className={th}>Actions</th></tr>
              </thead>
              <tbody className="divide-y">
                {rates.map((r) => (
                  <tr key={r.id} className={cn(!r.isActive && 'text-muted-foreground')}>
                    <td className={tdL}>{r.testName}{r.testCode && <span className="ml-1 text-xs text-muted-foreground">{r.testCode}</span>}</td>
                    <td className={td}>{inr(r.price)}</td>
                    <td className={td}>{inr(r.patientPrice)}</td>
                    <td className={cn(td, r.margin != null && r.margin < 0 && 'text-error')}>{inr(r.margin)}</td>
                    <td className={tdL}><ActiveBadge active={r.isActive} /></td>
                    <td className={cn(td, 'whitespace-nowrap')}>
                      {current?.isActive && (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => setEditing(r)}><Pencil className="mr-1 h-3.5 w-3.5" />Edit</Button>
                          <Button size="sm" variant="ghost" className={cn(r.isActive && 'text-error')} disabled={setRateActive.isPending} onClick={() => toggle(r)}>
                            <Power className="mr-1 h-3.5 w-3.5" />{r.isActive ? 'Deactivate' : 'Reactivate'}
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
      <p className="text-[11px] text-muted-foreground">
        A price change applies to orders sent from now on. Orders already sent keep the price they were sent at.
      </p>
      {current && <RateDialog partner={current} rate={editing} existing={rates} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RateDialog({ partner, rate, existing, onClose }: {
  partner: PartnerLab; rate: PartnerRate | 'new' | null; existing: PartnerRate[]; onClose: () => void;
}) {
  return (
    <Dialog open={!!rate} onOpenChange={(o) => { if (!o) onClose(); }}>
      {rate && (
        <RateForm key={rate === 'new' ? 'new' : rate.id} partner={partner} rate={rate} existing={existing} onClose={onClose} />
      )}
    </Dialog>
  );
}

function RateForm({ partner, rate, existing, onClose }: {
  partner: PartnerLab; rate: PartnerRate | 'new'; existing: PartnerRate[]; onClose: () => void;
}) {
  const isNew = rate === 'new';
  const testsQ = useLabTests({ limit: 1000 });
  const [testId, setTestId] = useState(rate === 'new' ? '' : rate.testId);
  const [price, setPrice] = useState(rate === 'new' ? '' : String(rate.price));
  const upsert = useUpsertPartnerRate();

  const priced = useMemo(() => new Set(existing.map((r) => r.testId)), [existing]);
  const activeTests = (testsQ.data?.data ?? []).filter((t) => t.isActive !== false);
  const tests = activeTests.filter((t) => !isNew || !priced.has(t.id));
  // Why the list is empty decides what to tell the user to do next.
  const emptyReason = testsQ.isError
    ? 'Could not load the test list. Close and try again.'
    : activeTests.length === 0
      ? 'No active tests in the lab catalog'
      : 'Every active test already has a price';
  const test = (testsQ.data?.data ?? []).find((t) => t.id === testId);
  const value = Number(price);
  const valid = price !== '' && Number.isFinite(value) && value >= 0 && /^\d+(\.\d{1,2})?$/.test(price);
  const patientPrice = test?.price != null ? Number(test.price) : null;

  const save = () =>
    upsert.mutate({ partnerLabId: partner.id, testId, price: value }, {
      onSuccess: () => { toast.success('Agreed price saved'); onClose(); },
      onError: (e) => toast.error(apiErrorMessage(e)),
    });

  return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? 'Add agreed price' : 'Change agreed price'}</DialogTitle>
          <DialogDescription>What {partner.name} charges the hospital for one test.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Test *</Label>
            {isNew ? (
              <select className={cn(selectCls, 'w-full')} value={testId} onChange={(e) => setTestId(e.target.value)} disabled={testsQ.isLoading}>
                <option value="">{testsQ.isLoading ? 'Loading tests…' : tests.length ? 'Choose a test' : emptyReason}</option>
                {tests.map((t) => <option key={t.id} value={t.id}>{t.testName}{t.testCode ? ` (${t.testCode})` : ''}</option>)}
              </select>
            ) : (
              <p className="text-sm font-medium">{rate.testName}</p>
            )}
            {isNew && !testsQ.isLoading && !testsQ.isError && activeTests.length === 0 && (
              <p className="text-xs text-amber-700 mt-1">
                This hospital’s lab catalog has no active tests, so there is nothing to price. Add the tests you
                send out in{' '}
                <Link href="/laboratory/settings" className="underline font-medium">Lab settings → Test catalog</Link>
                , then come back here.
              </p>
            )}
          </div>
          <div>
            <Label>Partner price (₹) *</Label>
            <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.trim())} placeholder="e.g. 450" />
            {price !== '' && !valid && <p className="text-xs text-error mt-1">Enter an amount in rupees with at most 2 decimals.</p>}
          </div>
          {patientPrice != null && valid && (
            <p className={cn('text-xs', patientPrice - value < 0 ? 'text-error' : 'text-muted-foreground')}>
              Patient pays {inr(patientPrice)}, so the margin per test is {inr(Math.round((patientPrice - value) * 100) / 100)}.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!testId || !valid || upsert.isPending}>
            {upsert.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save
          </Button>
        </DialogFooter>
      </DialogContent>
  );
}

// ------------------------------------------------------------------
// Monthly statement
// ------------------------------------------------------------------

function StatementTab({ month, setMonth, partnerId, setPartnerId, goPartners }: {
  month: string; setMonth: (m: string) => void; partnerId: string; setPartnerId: (id: string) => void; goPartners: () => void;
}) {
  const filterPartner = partnerId;
  const partnersQ = usePartnerLabs({ includeInactive: true });
  const q = usePartnerStatement({ month, partnerLabId: filterPartner || undefined });
  const [paying, setPaying] = useState<PartnerStatement['partners'][number] | null>(null);
  const [voiding, setVoiding] = useState<PartnerStatement['payments'][number] | null>(null);
  const [exporting, setExporting] = useState(false);
  const voidPayment = useVoidPartnerPayment();
  const nameOf = (id: string) => partnersQ.data?.find((p) => p.id === id)?.name ?? '—';

  const onExport = async () => {
    setExporting(true);
    try {
      await downloadServerCsv('/lab/partner-labs/statement/export', { month, partnerLabId: filterPartner || undefined },
        `partner-lab-statement-${month}.csv`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const data = q.data;
  const isFuture = month > thisMonth();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs">
          <span className="block text-muted-foreground mb-1">Month</span>
          <Input type="month" className="h-8 w-44" value={month} max={thisMonth()}
            onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
        <label className="text-xs">
          <span className="block text-muted-foreground mb-1">Partner lab</span>
          <select className={selectCls} value={filterPartner}
            onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">All partner labs</option>
            {(partnersQ.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}{p.isActive ? '' : ' (deactivated)'}</option>)}
          </select>
        </label>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" onClick={() => q.refetch()} disabled={q.isFetching}>
            <RefreshCw className={cn('mr-1.5 h-4 w-4', q.isFetching && 'animate-spin')} />Refresh
          </Button>
          <Button size="sm" onClick={onExport} disabled={exporting || !data}>
            {exporting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}Export CSV
          </Button>
        </div>
      </div>

      {isFuture ? (
        <StateBox>
          {monthLabel(month)} has not started.
          <Button size="sm" variant="outline" className="ml-2" onClick={() => setMonth(thisMonth())}>Show this month</Button>
        </StateBox>
      ) : q.isLoading ? <Loading what={`the ${monthLabel(month)} statement`} /> : q.isError ? <LoadError error={q.error} onRetry={() => q.refetch()} /> : data && (
        <>
          {data.unlinkedOrders > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {data.unlinkedOrders} outsourced order{data.unlinkedOrders === 1 ? '' : 's'} from {monthLabel(month)} name a lab by
              hand but are not linked to a partner, so they are not on this statement.{' '}
              <Link href="/laboratory?tab=outsource" className="underline font-medium">Link them in the Outsourced tab</Link>.
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Stat label="Tests sent out" value={data.totals.testsSent} />
            <Stat label="Owed to partners" value={inr(data.totals.owed)} />
            <Stat label="Paid" value={inr(data.totals.paid)} />
            <Stat label="Balance due" value={inr(data.totals.balance)} />
            <Stat label="Margin" value={inr(data.totals.margin)} hint={`Charged to patients ${inr(data.totals.charged)}`} />
          </div>

          {data.partners.length === 0 ? (
            <StateBox>
              <p className="font-medium text-on-surface">No active partner labs.</p>
              <p className="mt-1">Add the outside labs you send samples to, then their statements appear here each month.</p>
              <Button size="sm" className="mt-3" onClick={goPartners}>Go to Partners</Button>
            </StateBox>
          ) : (
            <Panel className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[10px] uppercase text-muted-foreground border-b">
                  <tr><th className={thL}>Partner lab</th><th className={th}>Orders</th><th className={th}>Tests</th><th className={th}>Owed</th><th className={th}>Paid</th><th className={th}>Balance</th><th className={th}>Margin</th><th className={th} /></tr>
                </thead>
                <tbody className="divide-y">
                  {data.partners.map((p) => (
                    <tr key={p.partnerLabId}>
                      <td className={tdL}>{p.name}{!p.isActive && <span className="ml-1 text-xs text-muted-foreground">(deactivated)</span>}</td>
                      <td className={td}>{p.ordersSent}</td>
                      <td className={td}>{p.testsSent}</td>
                      <td className={td}>{inr(p.owed)}</td>
                      <td className={td}>{inr(p.paid)}</td>
                      <td className={cn(td, p.balance > 0 && 'font-semibold text-amber-700')}>{inr(p.balance)}</td>
                      <td className={cn(td, p.margin < 0 && 'text-error')}>{inr(p.margin)}</td>
                      <td className={td}>
                        <Button size="sm" variant="outline" disabled={p.balance <= 0} onClick={() => setPaying(p)}
                          title={p.balance <= 0 ? 'Nothing is owed for this month' : undefined}>
                          Record payment
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}

          <h3 className="font-label text-xs text-on-surface-variant uppercase tracking-widest pt-2">Tests sent out in {monthLabel(month)}</h3>
          {data.lines.length === 0 ? (
            <StateBox>
              <p className="font-medium text-on-surface">Nothing was sent to a partner lab in {monthLabel(month)}.</p>
              <p className="mt-1">Send an order out from the lab home’s Outsourced tab. It is costed at the partner’s agreed price on the day it is sent.</p>
              <Button size="sm" className="mt-3" nativeButton={false} render={<Link href="/laboratory?tab=outsource" />}>Open the Outsourced tab</Button>
            </StateBox>
          ) : (
            <Panel className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[10px] uppercase text-muted-foreground border-b">
                  <tr><th className={thL}>Sent</th><th className={thL}>Partner</th><th className={thL}>Patient</th><th className={thL}>Test</th><th className={th}>Patient charge</th><th className={th}>Partner cost</th><th className={th}>Margin</th></tr>
                </thead>
                <tbody className="divide-y">
                  {data.lines.map((l, i) => (
                    <tr key={`${l.orderId}-${i}`}>
                      <td className={tdL}>{formatDate(l.sentOn)}</td>
                      <td className={tdL}>{nameOf(l.partnerLabId)}</td>
                      <td className={tdL}>{l.patientName}{l.mrn && <span className="ml-1 text-xs text-muted-foreground">{l.mrn}</span>}</td>
                      <td className={tdL}>{l.testName}</td>
                      <td className={td}>
                        {inr(l.charge)}
                        {l.chargeSource === 'list' && <span className="block text-[10px] text-muted-foreground">list price, not billed yet</span>}
                      </td>
                      <td className={td}>{inr(l.partnerCost)}</td>
                      <td className={cn(td, l.margin != null && l.margin < 0 && 'text-error')}>{inr(l.margin)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}

          <h3 className="font-label text-xs text-on-surface-variant uppercase tracking-widest pt-2">Payments for {monthLabel(month)}</h3>
          {data.payments.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No payments recorded for this month. Use <span className="font-medium">Record payment</span> on a partner with a balance.
            </p>
          ) : (
            <Panel className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[10px] uppercase text-muted-foreground border-b">
                  <tr><th className={thL}>Paid on</th><th className={thL}>Partner</th><th className={thL}>Mode</th><th className={thL}>Reference</th><th className={th}>Amount</th><th className={th} /></tr>
                </thead>
                <tbody className="divide-y">
                  {data.payments.map((p) => (
                    <tr key={p.id} className={cn(p.isVoided && 'text-muted-foreground line-through')}>
                      <td className={tdL}>{formatDate(p.paidOn)}</td>
                      <td className={tdL}>{nameOf(p.partnerLabId)}</td>
                      <td className={tdL}>{PAYMENT_MODES.find((m) => m.value === p.mode)?.label ?? p.mode}</td>
                      <td className={tdL}>{p.reference ?? '—'}</td>
                      <td className={td}>{inr(p.amount)}</td>
                      <td className={cn(td, 'no-underline')}>
                        {p.isVoided ? (
                          <span className="text-[11px] no-underline" title={p.voidReason ?? undefined}>Voided</span>
                        ) : (
                          <Button size="sm" variant="ghost" className="text-error" onClick={() => setVoiding(p)}>Void</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
        </>
      )}

      <PaymentDialog month={month} partner={paying} onClose={() => setPaying(null)} />
      <ReasonDialog
        open={!!voiding}
        title="Void this payment?"
        description={voiding ? `${inr(voiding.amount)} to ${nameOf(voiding.partnerLabId)}. The payment stays on record, marked voided, and the balance goes back up.` : ''}
        minLength={5}
        confirmLabel="Void payment"
        busy={voidPayment.isPending}
        onClose={() => setVoiding(null)}
        onConfirm={(reason) => voiding && voidPayment.mutate({ paymentId: voiding.id, reason }, {
          onSuccess: () => { toast.success('Payment voided'); setVoiding(null); },
          onError: (e) => toast.error(apiErrorMessage(e)),
        })}
      />
    </div>
  );
}

type StatementPartnerRow = PartnerStatement['partners'][number];

function PaymentDialog({ month, partner, onClose }: {
  month: string; partner: StatementPartnerRow | null; onClose: () => void;
}) {
  return (
    <Dialog open={!!partner} onOpenChange={(o) => { if (!o) onClose(); }}>
      {partner && <PaymentForm key={partner.partnerLabId} month={month} partner={partner} onClose={onClose} />}
    </Dialog>
  );
}

function PaymentForm({ month, partner, onClose }: { month: string; partner: StatementPartnerRow; onClose: () => void }) {
  const [amount, setAmount] = useState(String(partner.balance));
  const [paidOn, setPaidOn] = useState(istToday());
  const [mode, setMode] = useState<PaymentMode>('bank_transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const record = useRecordPartnerPayment();

  const value = Number(amount);
  const valid = /^\d+(\.\d{1,2})?$/.test(amount) && value > 0;
  const over = value > partner.balance + 0.001;

  const save = () =>
    record.mutate({
      partnerLabId: partner.partnerLabId, month, amount: value, paidOn, mode,
      reference: reference.trim() || undefined, notes: notes.trim() || undefined,
    }, {
      onSuccess: () => { toast.success(`Payment to ${partner.name} recorded`); onClose(); },
      onError: (e) => toast.error(apiErrorMessage(e)),
    });

  return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payment to {partner.name}</DialogTitle>
          <DialogDescription>
            For {monthLabel(month)}. Balance due {inr(partner?.balance)}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Amount (₹) *</Label>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.trim())} />
            {amount !== '' && !valid && <p className="text-xs text-error mt-1">Enter an amount above zero, at most 2 decimals.</p>}
            {valid && over && <p className="text-xs text-error mt-1">More than the {inr(partner?.balance)} owed.</p>}
          </div>
          <div>
            <Label>Paid on *</Label>
            <Input type="date" value={paidOn} max={istToday()} onChange={(e) => setPaidOn(e.target.value)} />
          </div>
          <div>
            <Label>Mode *</Label>
            <select className={cn(selectCls, 'w-full h-9')} value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}>
              {PAYMENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div>
            <Label>Reference</Label>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} placeholder="UTR / cheque no." />
          </div>
          <div className="col-span-2">
            <Label>Notes</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!valid || over || !paidOn || record.isPending}>
            {record.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
  );
}
