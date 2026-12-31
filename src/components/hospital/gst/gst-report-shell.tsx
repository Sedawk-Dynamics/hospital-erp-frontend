'use client';

import * as XLSX from 'xlsx';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Download, FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api';
import { formatDate } from '@/lib/date-utils';

// ============================================================
// The pieces every GST report shares.
//
// The report chapter of the spec asks for the same five things on all of them —
// a period, an export, drill-through, a provenance footer, and a loud marker
// when figures do not tie. They live here so a report cannot be built without
// them, rather than being remembered separately twenty-one times.
//
// Money is formatted, never recomputed. Every figure on these screens was
// assembled on the server; a browser that re-adds a column is a second opinion,
// and a return carrying two opinions is one nobody can file.
// ============================================================

export const money = (n: number | null | undefined) =>
  `₹${Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Bare number for a dense table — the column header already says it is money. */
export const plain = (n: number | null | undefined) =>
  Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const pct = (n: number | null | undefined) => `${Number(n ?? 0).toFixed(2)}%`;

export const titleCase = (s: string | null | undefined) =>
  (s ?? '—').replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * A return period as a person reads it: "112026" → "Nov 2026".
 *
 * The portal's MMYYYY code belongs inside the files uploaded to it, not on a
 * screen (gap item 310). One formatter, used by B-5, C-6 and A-13 alike.
 */
export function formatReturnPeriod(code: string | null | undefined): string {
  if (!code) return '—';
  const m = /^(\d{2})(\d{4})$/.exec(code.trim());
  if (!m) return code;
  const month = MONTHS[Number(m[1]) - 1];
  return month ? `${month} ${m[2]}` : code;
}

/**
 * The report title the PDF carries — set by the GST reports page for the
 * report on screen, so an export does not have to be told it every time.
 */
let currentReportTitle: string | null = null;
export function setPdfReportContext(title: string | null) {
  currentReportTitle = title;
}

/** One labelled figure in an export's summary block (gap 278). */
export interface SummaryLine {
  label: string;
  value: string | number;
}

export interface Column<T> {
  key: string;
  label: string;
  align?: 'right' | 'center';
  /** The cell as rendered. */
  cell: (row: T) => ReactNode;
  /** The cell as exported — falls back to the rendered value when a string. */
  csv?: (row: T) => string | number;
}

/**
 * A dense table with a sticky header.
 *
 * Wide reports scroll INSIDE the table rather than pushing the page sideways —
 * the sales register is twenty columns and a horizontally-scrolling page makes
 * the period controls unreachable.
 */
export function ReportTable<T>({
  columns,
  rows,
  empty = 'Nothing in this period.',
  footer,
  onRowClick,
  rowTitle,
}: {
  columns: Column<T>[];
  rows: T[];
  empty?: string;
  footer?: ReactNode;
  /**
   * Drill-through — section 11.6: "from any total down to the individual bill
   * lines behind it". A summary figure an accountant cannot open is a figure
   * they have to reproduce by hand before they will sign it.
   */
  onRowClick?: (row: T) => void;
  rowTitle?: (row: T) => string;
}) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full min-w-max text-sm">
        <thead className="sticky top-0 bg-muted/60">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={`whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground ${
                  c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'
                }`}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              className={`border-t hover:bg-muted/30 ${onRowClick ? 'cursor-pointer' : ''}`}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              title={rowTitle ? rowTitle(row) : undefined}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`whitespace-nowrap px-3 py-1.5 ${
                    c.align === 'right' ? 'text-right tabular-nums' : c.align === 'center' ? 'text-center' : ''
                  }`}
                >
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer ? <tfoot className="border-t-2 bg-muted/40 font-semibold">{footer}</tfoot> : null}
      </table>
    </div>
  );
}

/** The headline figures above a report, so the answer is readable at a glance. */
export interface Stat {
  label: string;
  value: string;
  tone?: 'good' | 'warn' | 'bad';
  hint?: string;
  /**
   * Drill-through from a headline total (gap 282): a figure in the header an
   * accountant cannot open is one they re-add by hand before signing it.
   */
  onClick?: () => void;
  /** The figure whose lines are open below. */
  active?: boolean;
}

export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((s) => {
        const body = (
          <>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s.label}</p>
            <p
              className={`mt-1 text-lg font-semibold tabular-nums ${
                s.tone === 'bad' ? 'text-red-600' : s.tone === 'warn' ? 'text-amber-600' : s.tone === 'good' ? 'text-emerald-600' : ''
              }`}
            >
              {s.value}
            </p>
            {s.hint ? <p className="mt-0.5 text-xs text-muted-foreground">{s.hint}</p> : null}
          </>
        );
        return s.onClick ? (
          <button
            key={s.label}
            type="button"
            onClick={s.onClick}
            title="Open the lines behind this figure"
            aria-pressed={s.active ?? false}
            className={`rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 ${
              s.active ? 'border-primary ring-1 ring-primary/40' : ''
            }`}
          >
            {body}
          </button>
        ) : (
          <div key={s.label} className="rounded-lg border bg-card p-3">
            {body}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Whether the figures tie back to the register.
 *
 * Shown loudly and shown even when everything agrees: an accountant needs to
 * see that the check RAN. A reconciliation that only appears when it fails is
 * indistinguishable from one nobody wired up.
 */
export function TieBack({
  agrees, detail, against = 'the sales register',
}: { agrees: boolean; detail: string; against?: string }) {
  return (
    <div
      className={`flex items-start gap-2 rounded-md border p-3 text-sm ${
        agrees ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'
      }`}
    >
      {agrees ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <div>
        <p className="font-medium">
          {agrees ? `Ties back to ${against}` : `Does NOT tie back to ${against}`}
        </p>
        <p className="text-xs">{detail}</p>
      </div>
    </div>
  );
}

/** A note the report itself carries — coverage, a rule, a caveat. */
export function ReportNotes({ notes }: { notes: string[] }) {
  if (!notes?.length) return null;
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
      <ul className="space-y-1 text-xs text-amber-900">
        {notes.map((n, i) => (
          <li key={i} className="flex gap-2">
            <span aria-hidden>•</span>
            <span>{n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading…
    </div>
  );
}

/**
 * Export what is on screen.
 *
 * CSV rather than a server round trip: the figures are already here, and a
 * second request could return a different set if a bill were raised between the
 * two — an export that does not match the screen it came from is worse than no
 * export.
 */
export function exportCsv<T>(
  name: string,
  columns: Column<T>[],
  rows: T[],
  period: { from?: string; to?: string },
  /** A totals row printed last, as the screen's header totals (gap 271). */
  totalRow?: T,
  /** The screen's labelled header figures, printed above the table (gap 278). */
  summary?: SummaryLine[],
) {
  if (totalRow) rows = [...rows, totalRow];
  const cell = (c: Column<T>, r: T) => {
    const v = c.csv ? c.csv(r) : c.cell(r);
    return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  };
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [
    ...(summary?.length ? ['"Summary"', ...summary.map((s) => `${q(s.label)},${q(s.value)}`), ''] : []),
    columns.map((c) => `"${c.label}"`).join(','),
    ...rows.map((r) => columns.map((c) => `"${cell(c, r).replace(/"/g, '""')}"`).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}_${period.from ?? 'all'}_${period.to ?? 'all'}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * The same rows as a real spreadsheet.
 *
 * Section 11.6 asks for "export to Excel and to PDF", and the owner's answer to
 * question 12 repeats it: "build JSON export. And excel as well." CSV opens IN
 * Excel, which is not the same thing — every code with a leading zero becomes a
 * number, an HSN of 04012 arrives as 4012, and a return filed from it is wrong.
 *
 * Written as TEXT for anything that is a code and as a number for anything that
 * is money, so the sheet the accountant opens holds what the screen showed.
 */
export function exportXlsx<T>(
  name: string,
  columns: Column<T>[],
  rows: T[],
  period: { from?: string; to?: string },
  totalRow?: T,
  /** Labelled header figures above the table (gap 278). */
  summary?: SummaryLine[],
) {
  if (totalRow) rows = [...rows, totalRow];
  const value = (c: Column<T>, r: T) => {
    const v = c.csv ? c.csv(r) : c.cell(r);
    if (typeof v === 'number') return v;
    if (typeof v === 'string') return v;
    return '';
  };
  const data = rows.map((r) => {
    const out: Record<string, string | number> = {};
    for (const c of columns) out[c.label] = value(c, r);
    return out;
  });
  // Gap 278: the screen's header figures head the sheet, labelled, with the
  // table starting two rows below them.
  const top = summary?.length ? summary.length + 2 : 0;
  const sheet = top
    ? XLSX.utils.aoa_to_sheet([['Summary'], ...summary!.map((s) => [s.label, s.value])])
    : XLSX.utils.json_to_sheet([]);
  XLSX.utils.sheet_add_json(sheet, data, {
    header: columns.map((c) => c.label),
    origin: top ? { r: top, c: 0 } : 'A1',
  });
  // A code is text. Excel turns "04012" into 4012 and "00" into 0 otherwise,
  // and an HSN or a state code that has lost its leading zero is a return the
  // portal rejects.
  const codeCols = new Set(
    columns
      .map((c, i) => ({ i, label: c.label.toLowerCase() }))
      .filter((c) => /hsn|sac|code|gstin|invoice|number|series|state/.test(c.label))
      .map((c) => c.i),
  );
  for (let r = 0; r < data.length; r += 1) {
    for (const ci of codeCols) {
      const ref = XLSX.utils.encode_cell({ r: r + 1 + top, c: ci });
      const cell = sheet[ref];
      if (cell && cell.v !== '' && cell.v != null) {
        cell.t = 's';
        cell.v = String(cell.v);
      }
    }
  }
  const book = XLSX.utils.book_new();
  // Sheet names are capped at 31 characters and cannot hold : \ / ? * [ ].
  XLSX.utils.book_append_sheet(book, sheet, name.replace(/[:\\/?*[\]]/g, '-').slice(0, 31));
  XLSX.writeFile(book, `${name}_${period.from ?? 'all'}_${period.to ?? 'all'}.xlsx`);
}

/** A cell as the PDF prints it — money with two decimals, counts as they are. */
function pdfCell<T>(c: Column<T>, r: T): string | number | null {
  const v = c.csv ? c.csv(r) : c.cell(r);
  if (typeof v === 'number') {
    const isCount = /qty|lines|count|payments|days|bills|invoices|batches|notes|%/i.test(c.label);
    if (c.align === 'right' && !(Number.isInteger(v) && isCount)) {
      return v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return v;
  }
  return typeof v === 'string' ? v : null;
}

/**
 * The rows on screen as a real PDF report (gap items 282 / 372).
 *
 * "PDF" used to call window.print(), which printed the whole web page. The
 * server now renders the report itself — title, period, figures, table and
 * notes — from exactly these rows, so the PDF matches the screen.
 */
export async function exportPdf<T>(
  name: string,
  columns: Column<T>[],
  rows: T[],
  period: { from?: string; to?: string },
  extras: {
    title?: string;
    stats?: Array<{ label: string; value: string }>;
    notes?: string[];
    totalRow?: T;
  } = {},
) {
  if (extras.totalRow) rows = [...rows, extras.totalRow];
  try {
    const res = await apiClient.post(
      '/gst/reports/pdf',
      {
        title: extras.title ?? currentReportTitle ?? titleCase(name.replace(/-/g, ' ')),
        subtitle: currentReportTitle && !extras.title ? titleCase(name.replace(/-/g, ' ')) : null,
        period: { from: period.from ?? null, to: period.to ?? null },
        stats: extras.stats,
        columns: columns.map((c) => ({ label: c.label, align: c.align === 'center' ? 'center' : c.align ?? 'left' })),
        rows: rows.map((r) => columns.map((c) => pdfCell(c, r))),
        notes: extras.notes,
      },
      { responseType: 'blob' },
    );
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}_${period.from ?? 'all'}_${period.to ?? 'all'}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    toast.error('Could not produce the PDF');
  }
}

/**
 * CSV, Excel and PDF handlers for one flat table, so every register gets all three.
 *
 * `totalRow` is appended to all three files and `stats` heads the PDF, so a
 * figure in the screen's header is in the export too (gap 271).
 */
export function exportAll<T>(
  name: string,
  columns: Column<T>[],
  rows: T[],
  period: { from?: string; to?: string },
  opts: {
    totalRow?: T;
    stats?: Array<{ label: string; value: string }>;
    notes?: string[];
    /**
     * The labelled header block for CSV and Excel (gap 278). Raw numbers here
     * keep the spreadsheet summable; when omitted the `stats` strings are used,
     * so every export carries the figures its screen's header shows.
     */
    summary?: SummaryLine[];
  } = {},
) {
  const summary = opts.summary ?? opts.stats?.map((s) => ({ label: s.label, value: s.value }));
  return {
    onClick: () => exportCsv(name, columns, rows, period, opts.totalRow, summary),
    onExcel: () => exportXlsx(name, columns, rows, period, opts.totalRow, summary),
    onPdf: () => exportPdf(name, columns, rows, period, opts),
  };
}

/**
 * Export the rows on screen, as a spreadsheet, as CSV, or as a PDF report.
 *
 * Spreadsheet and CSV are built here from what is on screen; the PDF is
 * rendered by the server from the same rows. There is no print-the-page
 * fallback any more: a view without a PDF of its own shows no PDF button
 * rather than printing the whole screen.
 */
export function ExportButton({
  onClick,
  onExcel,
  onPdf,
  disabled,
  disabledReason = 'Nothing to export for this period',
}: {
  onClick: () => void;
  /** Omit on a view whose shape is not one flat table. */
  onExcel?: () => void;
  onPdf?: () => void | Promise<void>;
  disabled?: boolean;
  /**
   * Shown beside greyed-out buttons (gap 282). A disabled button with no
   * reason reads as a broken one; the only reason here is that there is
   * nothing to export.
   */
  disabledReason?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-1.5" title={disabled ? disabledReason : undefined}>
      {disabled ? <span className="text-xs text-muted-foreground">{disabledReason}</span> : null}
      {onExcel ? (
        <Button variant="outline" size="sm" onClick={onExcel} disabled={disabled}>
          <Download className="mr-1.5 h-4 w-4" /> Excel
        </Button>
      ) : null}
      <Button variant="outline" size="sm" onClick={onClick} disabled={disabled}>
        <Download className="mr-1.5 h-4 w-4" /> CSV
      </Button>
      {onPdf ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            setBusy(true);
            try {
              await onPdf();
            } finally {
              setBusy(false);
            }
          }}
          disabled={disabled || busy}
          title="Download this report as a PDF"
        >
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileText className="mr-1.5 h-4 w-4" />} PDF
        </Button>
      ) : null}
    </div>
  );
}

/**
 * A sub-table with its own Excel / CSV / PDF export (gap 282).
 *
 * QA found sub-tables on several reports with no export at all. Every table a
 * report shows is built through this, so a table cannot be added without its
 * export.
 */
export function ExportableTable<T>({
  title,
  name,
  columns,
  rows,
  period,
  empty,
  footer,
  onRowClick,
  rowTitle,
  totalRow,
}: {
  title: ReactNode;
  /** File name stem for the export. */
  name: string;
  columns: Column<T>[];
  rows: T[];
  period: { from?: string; to?: string };
  empty?: string;
  footer?: ReactNode;
  onRowClick?: (row: T) => void;
  rowTitle?: (row: T) => string;
  totalRow?: T;
}) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <ExportButton {...exportAll(name, columns, rows, period, { totalRow })} disabled={!rows.length} />
      </div>
      <ReportTable columns={columns} rows={rows} empty={empty} footer={footer} onRowClick={onRowClick} rowTitle={rowTitle} />
    </section>
  );
}

/**
 * The lines behind a total.
 *
 * Section 11.6 asks for drill-through "from any total down to the individual
 * bill lines behind it". The lines are already on the client — every Group A
 * report folds the same register — so this filters what is in hand rather than
 * asking the server again: a second request could return a different set if a
 * bill were raised between the two, and a drill-down that does not add up to
 * the total it came from is worse than none.
 */
/** Window event the GST Reports page listens for to switch to another report. */
export const OPEN_GST_REPORT_EVENT = 'gst-reports:open';

/**
 * Open another GST report on the same page, e.g. from a figure to the screen
 * where its problem is fixed. The page owns which report is showing.
 */
export function openGstReport(ref: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<string>(OPEN_GST_REPORT_EVENT, { detail: ref }));
}

export function DrillThrough<T>({
  title,
  subtitle,
  columns,
  rows,
  open,
  onClose,
  actions,
}: {
  title: string;
  subtitle?: string;
  columns: Column<T>[];
  rows: T[];
  open: boolean;
  onClose: () => void;
  /** Extra buttons beside Export, e.g. a jump to the report that fixes these rows. */
  actions?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {subtitle ? <p className="text-xs text-on-surface-variant">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-1.5">
          {actions}
          <ExportButton
            {...exportAll('drill-through', columns, rows, {})}
            disabled={!rows.length}
          />
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
      <ReportTable columns={columns} rows={rows} empty="No lines behind this figure." />
    </div>
  );
}

/**
 * Who ran this, when, and for what period.
 *
 * A printed report with no provenance is useless in an audit — it could have
 * been run on any day, over any range, by anyone.
 */
export function Provenance({
  runBy,
  from,
  to,
}: {
  runBy: string | null;
  from?: string;
  to?: string;
}) {
  return (
    <p className="pt-2 text-xs text-muted-foreground">
      Run by {runBy ?? 'unknown user'} on {formatDate(new Date())}
      {from || to ? ` · period ${from ?? '—'} to ${to ?? '—'}` : ' · all periods'}
    </p>
  );
}
