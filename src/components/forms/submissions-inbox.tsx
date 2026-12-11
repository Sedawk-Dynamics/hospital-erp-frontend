'use client';

// Gap 036 — the submissions inbox. Every patient form filled in at this
// hospital, newest first: patient, form and version, who submitted it and
// when. Filters by patient, form, date range; a strip above the list counts
// submissions per form over the same range (the forms report). Opening a row
// shows the form exactly as it was filled, from the copy saved with it.

import { useState } from 'react';
import Link from 'next/link';
import { Eye, FileText, Inbox, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormSubmissionView } from '@/components/forms/form-submission-view';
import { useDebounce } from '@/hooks/use-debounce';
import {
  useSubmissionsInbox,
  useSubmissionsSummary,
  type FormSubmission,
  type HospitalForm,
} from '@/hooks/use-forms';
import { formatDateTime } from '@/lib/date-utils';
import { getApiErrorMessage } from '@/lib/utils';

const PAGE_SIZE = 25;

const personName = (p?: { firstName?: string | null; lastName?: string | null } | null) =>
  p ? `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim() || '—' : '—';

export function SubmissionsInbox({
  forms,
  onShowForms,
}: {
  /** Active and deleted forms, for the form filter. */
  forms: HospitalForm[];
  /** Switch to the Active tab — where a form is published. */
  onShowForms: () => void;
}) {
  const [search, setSearch] = useState('');
  const [formId, setFormId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<FormSubmission | null>(null);
  const term = useDebounce(search.trim(), 300);

  const inbox = useSubmissionsInbox({ page, limit: PAGE_SIZE, search: term, formId, from, to });
  const summary = useSubmissionsSummary({ from, to });
  const rows = inbox.data?.data ?? [];
  const total = inbox.data?.meta?.total ?? 0;
  const totalPages = inbox.data?.meta?.totalPages ?? 1;
  const filtered = !!(term || formId || from || to);
  const anyPublished = forms.some((f) => f.isPublished && !f.archivedAt);

  const change = (fn: () => void) => {
    fn();
    setPage(1);
  };
  const clearFilters = () =>
    change(() => {
      setSearch('');
      setFormId('');
      setFrom('');
      setTo('');
    });

  return (
    <div className="space-y-3">
      {/* Filters */}
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-56 flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Patient name, MRN or phone"
            aria-label="Search submissions by patient"
            value={search}
            onChange={(e) => change(() => setSearch(e.target.value))}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <select
          aria-label="Filter by form"
          value={formId}
          onChange={(e) => change(() => setFormId(e.target.value))}
          className="h-8 rounded-md border bg-background px-2 text-xs"
        >
          <option value="">All forms</option>
          {forms.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
              {f.archivedAt ? ' (deleted)' : ''}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          From
          <Input
            type="date"
            aria-label="Submitted from"
            value={from}
            max={to || undefined}
            onChange={(e) => change(() => setFrom(e.target.value))}
            className="h-8 w-36 text-xs"
          />
        </label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          To
          <Input
            type="date"
            aria-label="Submitted to"
            value={to}
            min={from || undefined}
            onChange={(e) => change(() => setTo(e.target.value))}
            className="h-8 w-36 text-xs"
          />
        </label>
        {filtered && (
          <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs" onClick={clearFilters}>
            <X className="h-3.5 w-3.5" /> Clear filters
          </Button>
        )}
      </div>

      {/* Forms report: submissions per form over the chosen dates */}
      {!!summary.data?.total && (
        <div className="rounded-lg border bg-surface-container-low px-3 py-2" data-testid="submissions-summary">
          <p className="text-xs font-semibold text-on-surface">
            {summary.data.total} submission{summary.data.total === 1 ? '' : 's'}{' '}
            <span className="font-normal text-muted-foreground">
              {from || to ? `${from ? `from ${from}` : ''}${from && to ? ' ' : ''}${to ? `to ${to}` : ''}` : 'in total'}
            </span>
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {summary.data.forms.map((f) => (
              <button
                key={f.formId}
                type="button"
                onClick={() => change(() => setFormId(formId === f.formId ? '' : f.formId))}
                className={`rounded-full border px-2 py-0.5 text-[11px] ${
                  formId === f.formId ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-surface-container-high'
                }`}
                title={f.lastSubmittedAt ? `Last filled ${formatDateTime(f.lastSubmittedAt)}` : undefined}
              >
                {f.name}
                {f.archived ? ' (deleted)' : ''} · <span className="font-semibold">{f.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* The list */}
      {inbox.isLoading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading submitted forms…
        </p>
      ) : inbox.isError ? (
        <div className="space-y-2 py-8 text-center text-sm" role="alert">
          <p>{getApiErrorMessage(inbox.error, 'Could not load submitted forms.')}</p>
          <Button size="sm" variant="outline" onClick={() => void inbox.refetch()}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="space-y-2 py-10 text-center text-sm text-muted-foreground" data-testid="inbox-empty">
          <Inbox className="mx-auto h-8 w-8 opacity-40" />
          {filtered ? (
            <>
              <p>No submitted forms match these filters.</p>
              <Button size="sm" variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            </>
          ) : anyPublished ? (
            <p>
              No forms have been filled in yet. Nurses fill in published forms from <b>Nurse → Forms</b>, and the front
              desk from a patient&apos;s details. Each one appears here.
            </p>
          ) : (
            <>
              <p>
                No forms have been filled in yet, and none are published. Staff can only fill in a published form.
              </p>
              <Button size="sm" variant="outline" onClick={onShowForms}>
                Publish a form
              </Button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b">
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-2 py-2">Submitted</th>
                  <th className="px-2 py-2">Patient</th>
                  <th className="px-2 py-2">Form</th>
                  <th className="px-2 py-2">Submitted by</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="border-b last:border-0" data-testid="submission-row">
                    <td className="whitespace-nowrap px-2 py-2 text-xs">{formatDateTime(s.createdAt)}</td>
                    <td className="px-2 py-2">
                      {s.patient ? (
                        <Link href={`/hospital/patients/${s.patient.id}`} className="font-medium hover:text-primary">
                          {personName(s.patient)}
                        </Link>
                      ) : (
                        '—'
                      )}
                      <span className="block text-[11px] text-muted-foreground">{s.patient?.mrn}</span>
                    </td>
                    <td className="px-2 py-2">
                      <span className="font-medium">{s.form?.name ?? 'Form'}</span>{' '}
                      <span className="text-[11px] text-muted-foreground">v{s.formVersion}</span>
                      {s.form?.archivedAt && (
                        <Badge variant="outline" className="ml-1 text-[10px]">
                          Deleted form
                        </Badge>
                      )}
                    </td>
                    <td className="px-2 py-2 text-xs">{personName(s.submittedBy)}</td>
                    <td className="px-2 py-2 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 px-2 text-xs"
                        onClick={() => setOpen(s)}
                        aria-label={`View ${s.form?.name ?? 'form'} for ${personName(s.patient)}`}
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {total} submitted form{total === 1 ? '' : 's'}
              {inbox.isFetching && <Loader2 className="ml-2 inline h-3 w-3 animate-spin" />}
            </span>
            {totalPages > 1 && (
              <span className="flex items-center gap-2">
                <Button size="sm" variant="outline" className="h-7" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                Page {page} of {totalPages}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={page >= totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </span>
            )}
          </div>
        </>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  {open.form?.name ?? 'Form'} <span className="text-sm font-normal text-muted-foreground">v{open.formVersion}</span>
                </DialogTitle>
                <DialogDescription>
                  {personName(open.patient)} ({open.patient?.mrn}) · submitted by {personName(open.submittedBy)} on{' '}
                  {formatDateTime(open.createdAt)}. Shown as it was filled in, even if the form has changed since.
                </DialogDescription>
              </DialogHeader>
              <FormSubmissionView schema={open.formSnapshot} data={open.data} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
