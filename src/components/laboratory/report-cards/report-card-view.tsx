'use client';

// Item 054: the three report cards that used to toast "Coming soon". One frame
// (dates, search, export, loading / error / empty states) with a table per
// report. Supervisor-only like the Reports page; the export is checked again on
// the server (lab_reports:export, and the revenue file also lab_orders:approve).

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, RefreshCw, Search, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { SupervisorOnlyGuard } from '@/components/laboratory/supervisor-only-guard';
import {
  downloadServerCsv,
  inr,
  useRevenueReport,
  useTatReport,
  useTestVolumeReport,
  type ReportKind,
  type ReportRange,
} from '@/hooks/use-lab-partners';

const META: Record<ReportKind, { title: string; blurb: string }> = {
  'test-volume': {
    title: 'Test Volume Report',
    blurb: 'Tests ordered in the period, per test: done, still open, run in-house and sent to a partner lab. Cancelled tests are left out.',
  },
  tat: {
    title: 'TAT Report',
    blurb: 'Hours from sample collection (or the order, if no sample was logged) to the published report, per test, against each test’s target.',
  },
  revenue: {
    title: 'Revenue Report',
    blurb: 'Lab charges on issued bills in the period: billed, collected, outstanding, and what outsourced tests cost at the partner lab.',
  },
};

/** IST calendar date, YYYY-MM-DD. */
function istToday(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}
function shiftDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const PRESETS: Array<{ label: string; range: () => ReportRange }> = [
  { label: 'This month', range: () => ({}) },
  { label: 'Last 7 days', range: () => ({ fromDate: shiftDays(istToday(), -6), toDate: istToday() }) },
  { label: 'Last 30 days', range: () => ({ fromDate: shiftDays(istToday(), -29), toDate: istToday() }) },
  {
    label: 'Last month',
    range: () => {
      const firstThis = `${istToday().slice(0, 7)}-01`;
      const lastPrev = shiftDays(firstThis, -1);
      return { fromDate: `${lastPrev.slice(0, 7)}-01`, toDate: lastPrev };
    },
  },
];

export function ReportCardPage({ kind }: { kind: ReportKind }) {
  return (
    <SupervisorOnlyGuard>
      <ReportCardView kind={kind} />
    </SupervisorOnlyGuard>
  );
}

function ReportCardView({ kind }: { kind: ReportKind }) {
  const [range, setRange] = useState<ReportRange>({});
  const [draft, setDraft] = useState<ReportRange>({});
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);

  const volume = useTestVolumeReport(range, kind === 'test-volume');
  const tat = useTatReport(range, kind === 'tat');
  const revenue = useRevenueReport(range, kind === 'revenue');
  const q = kind === 'test-volume' ? volume : kind === 'tat' ? tat : revenue;
  const shown = q.data ? { fromDate: q.data.fromDate, toDate: q.data.toDate } : null;

  const apply = (next: ReportRange) => {
    if (next.fromDate && next.toDate && next.fromDate > next.toDate) {
      toast.error('The "from" date is after the "to" date.');
      return;
    }
    setRange(next);
    setDraft(next);
  };

  const onExport = async () => {
    setExporting(true);
    try {
      await downloadServerCsv(
        kind === 'revenue' ? '/lab/reports/revenue/export' : `/lab/reports/${kind}/export`,
        { fromDate: range.fromDate, toDate: range.toDate },
        `lab-${kind}.csv`,
      );
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const meta = META[kind];
  const errMsg = (q.error as { response?: { data?: { message?: string } } } | null)?.response?.data?.message;

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <Link href="/laboratory/reports" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
            <ArrowLeft className="h-3.5 w-3.5" /> Lab Reports
          </Link>
          <h1 className="font-headline text-xl font-bold mt-1">{meta.title}</h1>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-2xl">{meta.blurb}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => q.refetch()} disabled={q.isFetching}>
            <RefreshCw className={cn('mr-1.5 h-4 w-4', q.isFetching && 'animate-spin')} />
            Refresh
          </Button>
          <Button size="sm" onClick={onExport} disabled={exporting || !q.data}>
            {exporting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-3 flex flex-wrap items-end gap-3">
        <label className="text-xs">
          <span className="block text-muted-foreground mb-1">From</span>
          <Input type="date" className="h-8 w-40" value={draft.fromDate ?? ''} max={istToday()}
            onChange={(e) => setDraft((d) => ({ ...d, fromDate: e.target.value || undefined }))} />
        </label>
        <label className="text-xs">
          <span className="block text-muted-foreground mb-1">To</span>
          <Input type="date" className="h-8 w-40" value={draft.toDate ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, toDate: e.target.value || undefined }))} />
        </label>
        <Button size="sm" variant="secondary" onClick={() => apply(draft)}>Apply</Button>
        <div className="flex flex-wrap gap-1">
          {PRESETS.map((p) => (
            <Button key={p.label} size="sm" variant="ghost" className="h-8 text-xs" onClick={() => apply(p.range())}>
              {p.label}
            </Button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-56">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Filter by test…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-8 pl-8" />
        </div>
      </div>
      {shown && (
        <p className="text-[11px] text-muted-foreground">
          Showing {shown.fromDate} to {shown.toDate} (IST). Dates left blank mean this month so far.
        </p>
      )}

      {q.isLoading ? (
        <StateBox>
          <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
          Working out the {meta.title.toLowerCase()} for the chosen dates…
        </StateBox>
      ) : q.isError ? (
        <StateBox tone="error">
          <p className="font-medium">{errMsg ?? 'The report could not be loaded.'}</p>
          <p className="mt-1">Check the dates and try again.</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => q.refetch()}>Try again</Button>
        </StateBox>
      ) : kind === 'test-volume' && volume.data ? (
        <VolumeTable data={volume.data} search={search} onClearSearch={() => setSearch('')} onWiden={() => apply(PRESETS[2].range())} />
      ) : kind === 'tat' && tat.data ? (
        <TatTable data={tat.data} search={search} onClearSearch={() => setSearch('')} onWiden={() => apply(PRESETS[2].range())} />
      ) : kind === 'revenue' && revenue.data ? (
        <RevenueTable data={revenue.data} search={search} onClearSearch={() => setSearch('')} onWiden={() => apply(PRESETS[2].range())} />
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------

function StateBox({ children, tone }: { children: React.ReactNode; tone?: 'error' }) {
  return (
    <div className={cn(
      'bg-surface-container-lowest rounded-xl shadow-sanctuary p-8 text-center text-sm text-muted-foreground',
      tone === 'error' && 'text-error',
    )}>
      {children}
    </div>
  );
}

function EmptyState(props: {
  title: string; body: string; href: string; cta: string; onWiden: () => void;
}) {
  return (
    <StateBox>
      <p className="font-medium text-on-surface">{props.title}</p>
      <p className="mt-1 max-w-lg mx-auto">{props.body}</p>
      <div className="mt-3 flex justify-center gap-2">
        <Button size="sm" variant="outline" onClick={props.onWiden}>Try the last 30 days</Button>
        <Button size="sm" nativeButton={false} render={<Link href={props.href} />}>{props.cta}</Button>
      </div>
    </StateBox>
  );
}

function NoMatch({ search, onClear }: { search: string; onClear: () => void }) {
  return (
    <StateBox>
      No test matches “{search}”.
      <Button size="sm" variant="outline" className="ml-2" onClick={onClear}>Clear filter</Button>
    </StateBox>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-4">
      <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">{label}</p>
      <p className="font-headline text-2xl font-bold mt-1">{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground mt-0.5">{hint}</p>}
    </div>
  );
}

const match = (name: string, search: string) => !search || name.toLowerCase().includes(search.trim().toLowerCase());

function Table({ head, children, foot }: { head: React.ReactNode; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-[10px] uppercase text-muted-foreground border-b">{head}</thead>
        <tbody className="divide-y">{children}</tbody>
        {foot && <tfoot className="border-t font-semibold">{foot}</tfoot>}
      </table>
    </div>
  );
}
const th = 'px-3 py-2 text-right font-medium';
const thL = 'px-3 py-2 text-left font-medium';
const td = 'px-3 py-2 text-right tabular-nums';
const tdL = 'px-3 py-2';

function VolumeTable({ data, search, onClearSearch, onWiden }: {
  data: NonNullable<ReturnType<typeof useTestVolumeReport>['data']>; search: string; onClearSearch: () => void; onWiden: () => void;
}) {
  const rows = useMemo(() => data.rows.filter((r) => match(r.testName, search)), [data.rows, search]);
  if (data.rows.length === 0) {
    return (
      <EmptyState
        title="No lab tests were ordered in these dates."
        body="Tests appear here once a doctor or the front desk raises a lab order. Pick wider dates, or open the lab home to see what is waiting for intake."
        href="/laboratory?tab=intake" cta="Open lab intake" onWiden={onWiden}
      />
    );
  }
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Tests ordered" value={data.totals.total} hint={`${data.distinctTests} different tests`} />
        <Stat label="Done" value={data.totals.completed} />
        <Stat label="Still open" value={data.totals.pending} />
        <Stat label="In-house" value={data.totals.inHouse} />
        <Stat label="Sent to partners" value={data.totals.outsourced} />
      </div>
      {rows.length === 0 ? <NoMatch search={search} onClear={onClearSearch} /> : (
        <Table
          head={<tr><th className={thL}>Test</th><th className={thL}>Sample</th><th className={th}>Ordered</th><th className={th}>Done</th><th className={th}>Open</th><th className={th}>In-house</th><th className={th}>Outsourced</th></tr>}
          foot={!search ? <tr><td className={tdL} colSpan={2}>Total</td><td className={td}>{data.totals.total}</td><td className={td}>{data.totals.completed}</td><td className={td}>{data.totals.pending}</td><td className={td}>{data.totals.inHouse}</td><td className={td}>{data.totals.outsourced}</td></tr> : undefined}
        >
          {rows.map((r) => (
            <tr key={r.testId}>
              <td className={tdL}>{r.testName}{r.testCode && <span className="ml-1 text-xs text-muted-foreground">{r.testCode}</span>}</td>
              <td className={cn(tdL, 'text-muted-foreground')}>{r.sampleType ?? '—'}</td>
              <td className={td}>{r.total}</td>
              <td className={td}>{r.completed}</td>
              <td className={td}>{r.pending}</td>
              <td className={td}>{r.inHouse}</td>
              <td className={td}>{r.outsourced}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

function TatTable({ data, search, onClearSearch, onWiden }: {
  data: NonNullable<ReturnType<typeof useTatReport>['data']>; search: string; onClearSearch: () => void; onWiden: () => void;
}) {
  const rows = useMemo(() => data.rows.filter((r) => match(r.testName, search)), [data.rows, search]);
  if (data.rows.length === 0) {
    return (
      <EmptyState
        title="No report was published in these dates, so there is nothing to time."
        body="Turnaround is measured when a report is published. Reports publish from the Work Queue once every test on an order is uploaded and marked done."
        href="/laboratory?tab=worklist" cta="Open the work queue" onWiden={onWiden}
      />
    );
  }
  const s = data.summary;
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Orders timed" value={s.ordersMeasured} />
        <Stat label="Average" value={`${s.avgHours}h`} />
        <Stat label="Median" value={`${s.medianHours}h`} />
        <Stat label="95th percentile" value={`${s.p95Hours}h`} />
        <Stat label="Over target" value={s.breaches} hint={`${s.breachRate}% of tests timed`} />
      </div>
      {rows.length === 0 ? <NoMatch search={search} onClear={onClearSearch} /> : (
        <Table head={<tr><th className={thL}>Test</th><th className={th}>Tests</th><th className={th}>Avg</th><th className={th}>Median</th><th className={th}>P95</th><th className={th}>Target</th><th className={th}>Over target</th></tr>}>
          {rows.map((r) => (
            <tr key={r.testId} className={cn(r.breachRate >= 25 && 'text-error')}>
              <td className={tdL}>{r.testName}</td>
              <td className={td}>{r.count}</td>
              <td className={td}>{r.avgHours}h</td>
              <td className={td}>{r.medianHours}h</td>
              <td className={td}>{r.p95Hours}h</td>
              <td className={cn(td, 'text-muted-foreground')}>{r.targetHours ? `${r.targetHours}h` : 'not set'}</td>
              <td className={td}>{r.breaches} <span className="text-muted-foreground">({r.breachRate}%)</span></td>
            </tr>
          ))}
        </Table>
      )}
      {data.rows.some((r) => !r.targetHours) && (
        <p className="text-[11px] text-muted-foreground">
          Tests with no target are never counted as late. Set a turnaround target in{' '}
          <Link href="/laboratory/settings" className="underline">Lab settings → test catalog</Link>.
        </p>
      )}
    </>
  );
}

function RevenueTable({ data, search, onClearSearch, onWiden }: {
  data: NonNullable<ReturnType<typeof useRevenueReport>['data']>; search: string; onClearSearch: () => void; onWiden: () => void;
}) {
  const rows = useMemo(() => data.rows.filter((r) => match(r.testName, search)), [data.rows, search]);
  if (data.rows.length === 0) {
    return (
      <EmptyState
        title="No lab charges were billed in these dates."
        body="A lab test is charged when its order is accepted at intake. Draft, cancelled and refunded bills are not counted. Pick wider dates, or open Lab Billing to see each order’s bill."
        href="/laboratory/billing" cta="Open Lab Billing" onWiden={onWiden}
      />
    );
  }
  const t = data.totals;
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Billed" value={inr(t.billed)} hint={`${t.tests} tests`} />
        <Stat label="Collected" value={inr(t.collected)} />
        <Stat label="Outstanding" value={inr(t.outstanding)} />
        <Stat label="Partner lab cost" value={inr(t.partnerCost)} />
        <Stat label="Net to the lab" value={inr(t.net)} hint="Billed minus partner cost" />
      </div>
      {rows.length === 0 ? <NoMatch search={search} onClear={onClearSearch} /> : (
        <Table
          head={<tr><th className={thL}>Test</th><th className={th}>Tests</th><th className={th}>Billed</th><th className={th}>Collected</th><th className={th}>Outstanding</th><th className={th}>Outsourced</th><th className={th}>Partner cost</th><th className={th}>Net</th></tr>}
          foot={!search ? <tr><td className={tdL}>Total</td><td className={td}>{t.tests}</td><td className={td}>{inr(t.billed)}</td><td className={td}>{inr(t.collected)}</td><td className={td}>{inr(t.outstanding)}</td><td className={td} /><td className={td}>{inr(t.partnerCost)}</td><td className={td}>{inr(t.net)}</td></tr> : undefined}
        >
          {rows.map((r) => (
            <tr key={r.testId}>
              <td className={tdL}>{r.testName}</td>
              <td className={td}>{r.tests}</td>
              <td className={td}>{inr(r.billed)}</td>
              <td className={td}>{inr(r.collected)}</td>
              <td className={cn(td, r.outstanding > 0 && 'text-amber-700')}>{inr(r.outstanding)}</td>
              <td className={td}>{r.outsourced}</td>
              <td className={td}>{inr(r.partnerCost)}</td>
              <td className={cn(td, r.net < 0 && 'text-error')}>{inr(r.net)}</td>
            </tr>
          ))}
        </Table>
      )}
      <p className="text-[11px] text-muted-foreground">
        Collected is each bill’s payments shared across its lines. Partner cost is the agreed price snapshotted when the
        order was sent out; see the <Link href="/laboratory/partners?tab=statement" className="underline">partner statement</Link>.
      </p>
    </>
  );
}
