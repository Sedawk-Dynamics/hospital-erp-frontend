import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Gap 036 — the submissions inbox: every filled-in patient form in one list,
// with filters, a per-form count, and the filled form on View.

vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) =>
      createElement('a', { href, ...props }, children),
  };
});

// Debounce off: the filter tests check the request, not the timing.
vi.mock('@/hooks/use-debounce', () => ({ useDebounce: <T,>(v: T) => v }));

const apiGet = vi.fn();
vi.mock('@/lib/api', () => ({
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}));

import { SubmissionsInbox } from './submissions-inbox';
import type { HospitalForm } from '@/hooks/use-forms';

const SCHEMA = {
  version: 1,
  fields: [{ id: 'pulse', key: 'pulse', label: 'Pulse', type: 'number', required: false, width: 'full' }],
};

const SUB = {
  id: 's1',
  formId: 'f1',
  formVersion: 2,
  formSnapshot: SCHEMA,
  data: { pulse: 82 },
  patientId: 'p1',
  createdAt: '2026-12-10T05:30:00Z',
  submittedBy: { id: 'n1', firstName: 'Nurse', lastName: 'Test' },
  form: { id: 'f1', name: 'Fall risk', category: 'assessment', archivedAt: null },
  patient: { id: 'p1', firstName: 'Anjali', lastName: 'Kapoor', mrn: 'MRN-20261210-0002' },
};

const FORMS = [
  { id: 'f1', name: 'Fall risk', isPublished: true, archivedAt: null },
  { id: 'f2', name: 'Old intake', isPublished: true, archivedAt: '2026-12-01T00:00:00Z' },
] as unknown as HospitalForm[];

let rows: unknown[] = [SUB];
let summary = { total: 3, forms: [{ formId: 'f1', name: 'Fall risk', category: 'assessment', archived: false, count: 3, lastSubmittedAt: SUB.createdAt }] };

function renderInbox(forms = FORMS, onShowForms = vi.fn()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <SubmissionsInbox forms={forms} onShowForms={onShowForms} />
    </QueryClientProvider>,
  );
  return onShowForms;
}

const lastListParams = () =>
  [...apiGet.mock.calls].reverse().find(([url]) => url === '/forms/submissions')?.[1]?.params;

beforeEach(() => {
  vi.clearAllMocks();
  rows = [SUB];
  summary = { total: 3, forms: [{ formId: 'f1', name: 'Fall risk', category: 'assessment', archived: false, count: 3, lastSubmittedAt: SUB.createdAt }] };
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/forms/submissions') return { data: rows, meta: { page: 1, limit: 25, total: rows.length, totalPages: 1 } };
    if (url === '/forms/submissions/summary') return { data: summary };
    throw new Error(`unexpected GET ${url}`);
  });
});

describe('SubmissionsInbox', () => {
  it('lists each submission with patient, form and version, and who submitted it', async () => {
    renderInbox();
    const row = await screen.findByTestId('submission-row');
    expect(row).toHaveTextContent('Anjali Kapoor');
    expect(row).toHaveTextContent('MRN-20261210-0002');
    expect(row).toHaveTextContent('Fall risk');
    expect(row).toHaveTextContent('v2');
    expect(row).toHaveTextContent('Nurse Test');
    expect(within(row).getByRole('link', { name: 'Anjali Kapoor' })).toHaveAttribute('href', '/hospital/patients/p1');
    expect(lastListParams()).toEqual({ page: 1, limit: 25 });
  });

  it('shows the filled form as it was submitted', async () => {
    const user = userEvent.setup();
    renderInbox();
    await user.click(await screen.findByRole('button', { name: 'View Fall risk for Anjali Kapoor' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Fall risk');
    expect(dialog).toHaveTextContent('submitted by Nurse Test');
    expect(dialog).toHaveTextContent('Pulse');
    expect(dialog).toHaveTextContent('82');
  });

  it('sends the patient search, form and dates to the server', async () => {
    const user = userEvent.setup();
    renderInbox();
    await screen.findByTestId('submission-row');
    await user.type(screen.getByLabelText('Search submissions by patient'), 'anjali');
    await user.selectOptions(screen.getByLabelText('Filter by form'), 'f2');
    await user.type(screen.getByLabelText('Submitted from'), '2026-12-01');
    await waitFor(() =>
      expect(lastListParams()).toEqual({ page: 1, limit: 25, search: 'anjali', formId: 'f2', from: '2026-12-01' }),
    );
    expect(screen.getByRole('option', { name: 'Old intake (deleted)' })).toBeInTheDocument();
  });

  it('counts submissions per form, and a count filters the list', async () => {
    const user = userEvent.setup();
    renderInbox();
    const strip = await screen.findByTestId('submissions-summary');
    expect(strip).toHaveTextContent('3 submissions in total');
    await user.click(within(strip).getByRole('button', { name: /Fall risk/ }));
    await waitFor(() => expect(lastListParams()).toEqual({ page: 1, limit: 25, formId: 'f1' }));
  });

  it('explains an empty inbox and where forms are filled in', async () => {
    rows = [];
    summary = { total: 0, forms: [] };
    renderInbox();
    expect(await screen.findByTestId('inbox-empty')).toHaveTextContent('No forms have been filled in yet. Nurses fill in published forms');
    expect(screen.queryByTestId('submissions-summary')).not.toBeInTheDocument();
  });

  it('sends the admin to publish a form when none is published', async () => {
    const user = userEvent.setup();
    rows = [];
    summary = { total: 0, forms: [] };
    const onShowForms = renderInbox([{ id: 'f3', name: 'Draft', isPublished: false, archivedAt: null }] as unknown as HospitalForm[]);
    expect(await screen.findByTestId('inbox-empty')).toHaveTextContent('none are published');
    await user.click(screen.getByRole('button', { name: 'Publish a form' }));
    expect(onShowForms).toHaveBeenCalled();
  });

  it('offers to clear filters when they hide everything', async () => {
    const user = userEvent.setup();
    renderInbox();
    await screen.findByTestId('submission-row');
    rows = [];
    await user.type(screen.getByLabelText('Search submissions by patient'), 'zzz');
    expect(await screen.findByText('No submitted forms match these filters.')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Clear filters/ })[0]);
    await waitFor(() => expect(lastListParams()).toEqual({ page: 1, limit: 25 }));
  });

  it('says when the list failed to load, with Try again', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url === '/forms/submissions') throw { response: { data: { message: 'Server is busy' } } };
      return { data: { total: 0, forms: [] } };
    });
    renderInbox();
    expect(await screen.findByRole('alert')).toHaveTextContent('Server is busy');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
