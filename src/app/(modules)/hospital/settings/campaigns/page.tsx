'use client';

// Item 096: Promo Campaigns. The Hospital Admin creates offer codes for chosen
// services or packages (from the Service Master), limits them to dates and a
// number of uses, and sees how often each was used. The billing counter applies
// the code on the bill.

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, BarChart3, Download, Loader2, Pencil, Plus, Power, PowerOff, Search, TicketPercent } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/utils';
import { downloadCsv } from '@/lib/csv';
import { campaignProblems, niceDate, offerLabel, rupees } from '@/lib/campaigns';
import { usePermissions } from '@/hooks/use-permissions';
import { useAllServiceTariffs } from '@/hooks/use-service-tariffs';
import {
  useCampaignReport,
  useCampaigns,
  useSaveCampaign,
  useSetCampaignActive,
  type Campaign,
  type CampaignInput,
  type CampaignState,
} from '@/hooks/use-campaigns';

const ADMIN_ROLES = ['admin', 'super_admin', 'hospital_manager'];

const STATE: Record<CampaignState, { label: string; className: string }> = {
  running: { label: 'Running', className: 'bg-emerald-100 text-emerald-800' },
  scheduled: { label: 'Starts later', className: 'bg-sky-100 text-sky-800' },
  ended: { label: 'Ended', className: 'bg-slate-200 text-slate-700' },
  used_up: { label: 'All uses taken', className: 'bg-amber-100 text-amber-800' },
  switched_off: { label: 'Switched off', className: 'bg-rose-100 text-rose-800' },
};

export default function CampaignsPage() {
  const { roleSlug } = usePermissions();
  const isAdmin = ADMIN_ROLES.includes(roleSlug ?? '');
  const { data, isLoading, error } = useCampaigns();
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const [switchingOff, setSwitchingOff] = useState<Campaign | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const setActive = useSetCampaignActive();

  const totals = useMemo(() => {
    const rows = data ?? [];
    return {
      running: rows.filter((c) => c.state === 'running').length,
      uses: rows.reduce((t, c) => t + c.uses, 0),
      revenue: rows.reduce((t, c) => t + c.revenue, 0),
      discount: rows.reduce((t, c) => t + c.discountGiven, 0),
    };
  }, [data]);

  return (
    <div className="max-w-5xl space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Button size="icon" variant="ghost" className="mt-0.5 h-8 w-8" nativeButton={false} render={<Link href="/hospital/settings" aria-label="Back to settings" />}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="flex items-center gap-2 font-headline text-xl font-bold">
              <TicketPercent className="h-5 w-5 text-primary" /> Promo Campaigns
            </h1>
            <p className="text-xs text-muted-foreground">
              Offer codes for chosen services or packages. The billing counter enters the code on a bill before it is paid; it works only between the dates, for those
              services, and until its uses run out.
            </p>
          </div>
        </div>
        {isAdmin && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> New campaign
          </Button>
        )}
      </div>

      {!isAdmin && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Only the Hospital Admin can create or change campaigns.</p>}

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading campaigns…
        </div>
      )}
      {error && <p className="text-sm text-destructive">{getApiErrorMessage(error, 'Could not load campaigns')}</p>}

      {data && data.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Figure label="Running now" value={String(totals.running)} />
          <Figure label="Times used" value={String(totals.uses)} />
          <Figure label="Revenue from those bills" value={rupees(totals.revenue)} />
          <Figure label="Discount given" value={rupees(totals.discount)} />
        </div>
      )}

      {data && data.length === 0 && (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <TicketPercent className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 font-medium">No campaigns yet</p>
          <p className="text-sm text-muted-foreground">
            Create one, for example HEALTH20 for 20% off the health-check package in January. The package must first be a service in the{' '}
            <Link href="/hospital/settings/services" className="text-primary underline">
              Service Master
            </Link>
            .
          </p>
          {isAdmin && (
            <Button className="mt-3" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> New campaign
            </Button>
          )}
        </div>
      )}

      {data && data.length > 0 && (
        <div className="overflow-x-auto rounded-xl bg-surface-container-lowest shadow-sanctuary">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Campaign</th>
                <th className="px-3 py-2">Offer</th>
                <th className="px-3 py-2">Dates</th>
                <th className="px-3 py-2 text-right">Used</th>
                <th className="px-3 py-2 text-right">Revenue</th>
                <th className="px-3 py-2 text-right">Discount given</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id} className="border-b last:border-0 align-top">
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-bold text-primary">{c.code}</span>
                      <Badge className={STATE[c.state].className}>{STATE[c.state].label}</Badge>
                    </div>
                    <div className="mt-1 font-medium">{c.name}</div>
                    <div className="text-xs text-muted-foreground">{c.services.map((s) => s.name).join(', ')}</div>
                    {c.state === 'switched_off' && c.deactivatedReason && <div className="text-xs text-rose-700">Why: {c.deactivatedReason}</div>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{offerLabel(c)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {niceDate(c.startDate)} – {niceDate(c.endDate)}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {c.uses}
                    {c.maxUses != null && <span className="text-muted-foreground"> / {c.maxUses}</span>}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{rupees(c.revenue)}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{rupees(c.discountGiven)}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => setReportFor(c.id)}>
                        <BarChart3 className="h-4 w-4" /> Report
                      </Button>
                      {isAdmin && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setEditing(c)} aria-label={`Edit ${c.code}`}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {c.isActive ? (
                            <Button size="sm" variant="outline" onClick={() => setSwitchingOff(c)} aria-label={`Switch off ${c.code}`}>
                              <PowerOff className="h-4 w-4" />
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`Switch on ${c.code}`}
                              disabled={setActive.isPending}
                              onClick={() =>
                                setActive
                                  .mutateAsync({ id: c.id, active: true })
                                  .then(() => toast.success(`${c.code} switched back on`))
                                  .catch((e) => toast.error(getApiErrorMessage(e, 'Could not switch it on')))
                              }
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && <CampaignDialog campaign={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {switchingOff && <SwitchOffDialog campaign={switchingOff} onClose={() => setSwitchingOff(null)} />}
      {reportFor && <ReportDialog id={reportFor} onClose={() => setReportFor(null)} />}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-container-lowest p-3 shadow-sanctuary">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-headline text-lg font-bold">{value}</div>
    </div>
  );
}

// ── Create / edit ───────────────────────────────────────────────────────────

function CampaignDialog({ campaign, onClose }: { campaign: Campaign | null; onClose: () => void }) {
  const save = useSaveCampaign();
  const { data: services, isLoading: loadingServices } = useAllServiceTariffs({ isActive: true });
  const [form, setForm] = useState<CampaignInput>(() =>
    campaign
      ? {
          name: campaign.name,
          code: campaign.code,
          startDate: campaign.startDate,
          endDate: campaign.endDate,
          discountType: campaign.discountType,
          discountValue: campaign.discountValue,
          maxUses: campaign.maxUses,
          serviceIds: campaign.services.map((s) => s.id),
        }
      : { name: '', code: '', startDate: '', endDate: '', discountType: 'percentage', discountValue: 0, maxUses: null, serviceIds: [] },
  );
  const [search, setSearch] = useState('');
  const [tried, setTried] = useState(false);
  const problems = campaignProblems(form);
  const set = <K extends keyof CampaignInput>(k: K, v: CampaignInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const list = services ?? [];
  // Services already on the campaign stay listed even if switched off since.
  const chosenNames = new Map(campaign?.services.map((s) => [s.id, s.name]) ?? []);
  const shown = list.filter((s) => !search || `${s.serviceName} ${s.serviceCode ?? ''}`.toLowerCase().includes(search.toLowerCase())).slice(0, 200);
  const toggle = (id: string) => set('serviceIds', form.serviceIds.includes(id) ? form.serviceIds.filter((x) => x !== id) : [...form.serviceIds, id]);

  const submit = async () => {
    setTried(true);
    if (problems.length) return;
    try {
      await save.mutateAsync({ id: campaign?.id, data: { ...form, code: form.code.trim().toUpperCase(), name: form.name.trim() } });
      toast.success(campaign ? 'Campaign saved' : `Campaign ${form.code.trim().toUpperCase()} created`);
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save the campaign'));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{campaign ? `Edit ${campaign.code}` : 'New campaign'}</DialogTitle>
          <DialogDescription>The code is accepted only between the dates (both days included), for the services you choose, and until the usage limit is reached.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="c-name">Campaign name</Label>
            <Input id="c-name" value={form.name} maxLength={120} placeholder="New Year health check" onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-code">Offer code</Label>
            <Input id="c-code" value={form.code} maxLength={30} placeholder="HEALTH20" className="font-mono uppercase" onChange={(e) => set('code', e.target.value.toUpperCase())} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-max">Maximum uses</Label>
            <Input
              id="c-max"
              type="number"
              min={1}
              value={form.maxUses ?? ''}
              placeholder="No limit"
              onChange={(e) => set('maxUses', e.target.value === '' ? null : Number(e.target.value))}
            />
            {campaign && campaign.uses > 0 && <p className="text-xs text-muted-foreground">Used {campaign.uses} times so far.</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-start">Start date</Label>
            <Input id="c-start" type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-end">End date</Label>
            <Input id="c-end" type="date" value={form.endDate} min={form.startDate || undefined} onChange={(e) => set('endDate', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-type">Discount</Label>
            <select
              id="c-type"
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={form.discountType}
              onChange={(e) => set('discountType', e.target.value as CampaignInput['discountType'])}
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed amount (₹)</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-value">{form.discountType === 'percentage' ? 'Percent off' : 'Rupees off'}</Label>
            <Input
              id="c-value"
              type="number"
              min={0}
              step="0.01"
              value={form.discountValue || ''}
              onChange={(e) => set('discountValue', e.target.value === '' ? 0 : Number(e.target.value))}
            />
            {form.discountType === 'fixed' && <p className="text-xs text-muted-foreground">Never more than the price of the chosen services on the bill.</p>}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Services or packages it applies to ({form.serviceIds.length} chosen)</Label>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search the Service Master" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {form.serviceIds.some((id) => !list.some((s) => s.id === id)) && (
            <p className="text-xs text-muted-foreground">
              Also chosen: {form.serviceIds.filter((id) => !list.some((s) => s.id === id)).map((id) => chosenNames.get(id) ?? 'a switched-off service').join(', ')}
            </p>
          )}
          <div className="max-h-56 overflow-y-auto rounded-md border">
            {loadingServices && (
              <div className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading services…
              </div>
            )}
            {!loadingServices && shown.length === 0 && <p className="p-3 text-sm text-muted-foreground">No services match.</p>}
            {shown.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-center gap-2 border-b px-3 py-1.5 text-sm last:border-0 hover:bg-muted/50">
                <input type="checkbox" checked={form.serviceIds.includes(s.id)} onChange={() => toggle(s.id)} />
                <span className="flex-1">
                  {s.serviceName}
                  {s.serviceCode && <span className="ml-1 text-xs text-muted-foreground">({s.serviceCode})</span>}
                </span>
                <span className="text-xs text-muted-foreground">{rupees(Number(s.basePrice))}</span>
              </label>
            ))}
          </div>
        </div>

        {tried && problems.length > 0 && (
          <ul className="list-disc rounded-md bg-rose-50 p-3 pl-7 text-sm text-rose-800">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} {campaign ? 'Save' : 'Create campaign'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SwitchOffDialog({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const setActive = useSetCampaignActive();
  const [reason, setReason] = useState('');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Switch off {campaign.code}?</DialogTitle>
          <DialogDescription>The counter will no longer accept this code. Bills that already used it keep their discount, and you can switch it back on later.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <Label htmlFor="off-reason">Why</Label>
          <Textarea id="off-reason" value={reason} maxLength={500} placeholder="For example: offer withdrawn by management" onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!reason.trim() || setActive.isPending}
            onClick={() =>
              setActive
                .mutateAsync({ id: campaign.id, active: false, reason: reason.trim() })
                .then(() => {
                  toast.success(`${campaign.code} switched off`);
                  onClose();
                })
                .catch((e) => toast.error(getApiErrorMessage(e, 'Could not switch it off')))
            }
          >
            Switch off
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Report ──────────────────────────────────────────────────────────────────

function ReportDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, isLoading, error } = useCampaignReport(id);
  const c = data?.campaign;

  const exportCsv = () => {
    if (!data || !c) return;
    downloadCsv(
      `campaign-${c.code}.csv`,
      data.uses.map((u) => ({
        'Used on': new Date(u.usedAt).toLocaleString('en-IN'),
        'Bill number': u.billNumber,
        Patient: u.patientName,
        MRN: u.mrn ?? '',
        'Price of chosen services (₹)': u.eligibleAmount,
        'Discount (₹)': u.discountAmount,
        'Bill total (₹)': u.billTotal,
        'Bill status': u.billStatus,
        Counted: u.counted ? 'Yes' : 'No',
        Note: u.note ?? '',
      })),
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{c ? `${c.code} — ${c.name}` : 'Campaign report'}</DialogTitle>
          {c && (
            <DialogDescription>
              {offerLabel(c)} {c.services.map((s) => s.name).join(', ')} · {niceDate(c.startDate)} to {niceDate(c.endDate)}
              {c.maxUses != null && ` · limit ${c.maxUses} uses`}
            </DialogDescription>
          )}
        </DialogHeader>
        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        )}
        {error && <p className="text-sm text-destructive">{getApiErrorMessage(error, 'Could not load the report')}</p>}
        {c && data && (
          <>
            <div className="grid grid-cols-3 gap-3">
              <Figure label="Times used" value={c.maxUses != null ? `${c.uses} of ${c.maxUses}` : String(c.uses)} />
              <Figure label="Revenue from those bills" value={rupees(c.revenue)} />
              <Figure label="Discount given" value={rupees(c.discountGiven)} />
            </div>
            {data.uses.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                Not used yet. The billing counter applies the code from the bill screen, in the Discount section, before the bill is paid.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-2 py-1.5">Used on</th>
                      <th className="px-2 py-1.5">Bill</th>
                      <th className="px-2 py-1.5">Patient</th>
                      <th className="px-2 py-1.5 text-right">Discount</th>
                      <th className="px-2 py-1.5 text-right">Bill total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.uses.map((u) => (
                      <tr key={u.id} className={`border-b last:border-0 ${u.counted ? '' : 'text-muted-foreground'}`}>
                        <td className="px-2 py-1.5 whitespace-nowrap">{new Date(u.usedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                        <td className="px-2 py-1.5">
                          {u.billNumber}
                          {u.note && <div className="text-xs">{u.note}</div>}
                        </td>
                        <td className="px-2 py-1.5">
                          {u.patientName}
                          {u.mrn && <div className="text-xs text-muted-foreground">{u.mrn}</div>}
                        </td>
                        <td className="px-2 py-1.5 text-right">{rupees(u.discountAmount)}</td>
                        <td className="px-2 py-1.5 text-right">{rupees(u.billTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={exportCsv} disabled={!data || data.uses.length === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
