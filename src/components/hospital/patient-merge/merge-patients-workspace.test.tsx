import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Gap 031: a Hospital Admin merges two records of one patient — picks the one
// to keep and the duplicate, chooses which details win, says why, confirms.

// The shared setup renders links as bare text; these tests follow where they go.
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) =>
      createElement('a', { href, ...props }, children),
  };
});

const apiGet = vi.fn();
const apiPost = vi.fn();
vi.mock('@/lib/api', () => ({
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

let admin = true;
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ runsHospital: () => admin, keepsRecords: () => admin, canAccess: () => false }),
}));

import { MergePatientsWorkspace, effectiveChoices } from './merge-patients-workspace';
import type { MergePreview } from '@/hooks/use-patient-merge';

const KEEP = { id: 'k1', mrn: 'MRN-0002', firstName: 'Priya', lastName: 'Verma', dateOfBirth: '1992-05-01', gender: 'female', phone: '9810028002' };
const DUP = { id: 'd1', mrn: 'MRN-0009', firstName: 'Priya', lastName: 'Varma', dateOfBirth: '1992-05-01', gender: 'female', phone: '9810028002' };
const TEMP = { id: 't1', mrn: 'TEMP-20261209-0001', firstName: 'Priya', lastName: null, dateOfBirth: null, gender: null, phone: null };

const side = (p: typeof KEEP, totalRecords: number) => ({
  id: p.id,
  mrn: p.mrn,
  name: `${p.firstName} ${p.lastName}`,
  photoUrl: null,
  registeredAt: '2026-01-05T00:00:00Z',
  lastVisitAt: totalRecords ? '2026-11-09T00:00:00Z' : null,
  records: totalRecords ? [{ label: 'Visits', count: 2 }, { label: 'Bills', count: 1 }] : [],
  totalRecords,
});

const PREVIEW: MergePreview = {
  keep: side(KEEP, 6),
  merge: side(DUP, 3),
  fields: [
    { key: 'firstName', label: 'First name', keep: 'Priya', merge: 'Priya', same: true, suggested: 'keep' },
    { key: 'lastName', label: 'Last name', keep: 'Verma', merge: 'Varma', same: false, suggested: 'keep' },
    { key: 'email', label: 'Email', keep: null, merge: 'priya@example.com', same: false, suggested: 'merge' },
    { key: 'notes', label: 'Notes', keep: null, merge: null, same: true, suggested: 'keep' },
  ],
  matchReasons: ['Similar name', 'Same date of birth', 'Same phone'],
  warnings: ['MRN-0009 has an open OP visit today.'],
  blockers: [],
};

const RESULT = {
  kept: { id: 'k1', mrn: 'MRN-0002', name: 'Priya Verma' },
  retired: { id: 'd1', mrn: 'MRN-0009', name: 'Priya Varma' },
  moved: [{ label: 'Visits', count: 2 }, { label: 'Bills', count: 1 }],
  movedTotal: 3,
  openVisitsToReview: 0,
};

let preview: MergePreview = PREVIEW;
let searchRows: unknown[] = [];
let duplicates: unknown[] = [];

function routeGet(url: string) {
  if (url === '/patients/k1') return { data: KEEP };
  if (url === '/patients/d1') return { data: DUP };
  if (url === '/patients/search') return { data: searchRows };
  if (url === '/patients/k1/possible-duplicates') return { data: duplicates };
  if (url === '/patients/k1/duplicate-merge/preview') return { data: preview };
  if (url === '/patients/d1/duplicate-merge/preview') return { data: { ...preview, keep: preview.merge, merge: preview.keep } };
  throw new Error(`unexpected GET ${url}`);
}

function renderWorkspace(keep: string | null, merge: string | null) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MergePatientsWorkspace initialKeepId={keep} initialMergeId={merge} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  admin = true;
  preview = PREVIEW;
  searchRows = [];
  duplicates = [];
  apiGet.mockImplementation(async (url: string) => routeGet(url));
  apiPost.mockResolvedValue({ data: RESULT });
  window.history.replaceState(null, '', '/hospital/patients/merge');
});

describe('MergePatientsWorkspace', () => {
  it('is for Hospital Admins and MRD only (item 025)', () => {
    admin = false;
    renderWorkspace('k1', 'd1');
    expect(screen.getByText(/Only a Hospital Admin or Medical Records \(MRD\) can merge patient records/)).toBeInTheDocument();
    expect(apiGet).not.toHaveBeenCalled();
  });

  it('shows both records side by side, with why they look like one person', async () => {
    renderWorkspace('k1', 'd1');
    expect(await screen.findByText('Why these look like one person:')).toBeInTheDocument();
    expect(screen.getByText('Same phone')).toBeInTheDocument();
    expect(screen.getByTestId('merge-warnings')).toHaveTextContent('open OP visit today');
    // Details that are the same are shown once; blank-on-both rows are skipped.
    expect(screen.getByText('Same on both')).toBeInTheDocument();
    expect(screen.queryByText('Notes')).not.toBeInTheDocument();
    // What moves.
    expect(screen.getByText(/All 3 records on MRN-0009 move to MRN-0002/)).toBeInTheDocument();
    expect(window.location.search).toBe('?keep=k1&merge=d1');
  });

  it('pre-selects the suggested value for each differing detail', async () => {
    renderWorkspace('k1', 'd1');
    expect(await screen.findByLabelText('Last name: use MRN-0002')).toBeChecked();
    expect(screen.getByLabelText('Email: use MRN-0009')).toBeChecked();
  });

  it('needs a reason and a tick before merging, then sends the chosen details', async () => {
    const user = userEvent.setup();
    renderWorkspace('k1', 'd1');
    const mergeButton = await screen.findByRole('button', { name: /Merge MRN-0009 into MRN-0002/ });
    expect(mergeButton).toBeDisabled();

    await user.click(screen.getByLabelText('Last name: use MRN-0009'));
    await user.type(screen.getByLabelText('Why are these the same patient?'), 'Too short');
    await user.click(screen.getByRole('checkbox'));
    expect(mergeButton).toBeDisabled();

    await user.type(screen.getByLabelText('Why are these the same patient?'), ' — same phone and DOB');
    expect(mergeButton).toBeEnabled();
    await user.click(mergeButton);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Priya Varma (MRN-0009) will be merged into Priya Verma (MRN-0002)');
    expect(apiPost).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: /Merge records/ }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith('/patients/k1/duplicate-merge', {
        mergeId: 'd1',
        reason: 'Too short — same phone and DOB',
        choices: { firstName: 'keep', lastName: 'merge', email: 'merge', notes: 'keep' },
      }),
    );
    expect(await screen.findByText(/Merged\. MRN-0009 now opens MRN-0002\./)).toBeInTheDocument();
    expect(screen.getByText(/3 records moved to Priya Verma: Visits 2, Bills 1\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Priya Verma’s file/ })).toHaveAttribute('href', '/hospital/patients/k1');
    expect(toast.success).toHaveBeenCalledWith('Merged MRN-0009 into MRN-0002.');
  });

  it('will not merge when the server says it cannot', async () => {
    const user = userEvent.setup();
    preview = { ...PREVIEW, blockers: ['Both records have a patient admitted right now. Discharge one first.'] };
    renderWorkspace('k1', 'd1');
    expect(await screen.findByRole('alert')).toHaveTextContent('Discharge one first');
    await user.type(screen.getByLabelText('Why are these the same patient?'), 'Same person, registered twice');
    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: /Merge MRN-0009 into MRN-0002/ })).toBeDisabled();
  });

  it('shows why a comparison failed', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url.endsWith('/duplicate-merge/preview')) {
        throw { response: { data: { message: 'Temporary records are joined with Connect, not merged.' } } };
      }
      return routeGet(url);
    });
    renderWorkspace('k1', 'd1');
    expect(await screen.findByText('Temporary records are joined with Connect, not merged.')).toBeInTheDocument();
  });

  it('swaps which record is kept', async () => {
    const user = userEvent.setup();
    renderWorkspace('k1', 'd1');
    await screen.findByText('Why these look like one person:');
    await user.click(screen.getByRole('button', { name: 'Swap which record is kept' }));
    await waitFor(() => expect(window.location.search).toBe('?keep=d1&merge=k1'));
    expect(await screen.findByRole('button', { name: /Merge MRN-0002 into MRN-0009/ })).toBeInTheDocument();
  });

  it('offers likely duplicates once the record to keep is chosen', async () => {
    const user = userEvent.setup();
    duplicates = [{ ...DUP, photoUrl: null, registeredAt: '2026-03-01', lastVisitAt: null, reasons: ['Similar name', 'Same phone'] }];
    renderWorkspace('k1', null);
    expect(await screen.findByText('Likely duplicates of this record')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Compare' }));
    expect(await screen.findByText('Why these look like one person:')).toBeInTheDocument();
    expect(window.location.search).toBe('?keep=k1&merge=d1');
  });

  it('searches for the duplicate, leaving out the kept record and temporary records', async () => {
    const user = userEvent.setup();
    searchRows = [KEEP, { ...DUP, matchedBy: 'similar_name' }, TEMP];
    renderWorkspace('k1', null);
    const slot = screen.getByRole('region', { name: 'Duplicate to merge in' });
    await user.type(within(slot).getByLabelText('Search for a patient record'), 'priya varma');
    const list = await within(slot).findByRole('list', { name: 'Matching patients' });
    const rows = within(list).getAllByRole('button');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Priya Varma');
    expect(rows[0]).toHaveTextContent('Similar name');
    await user.click(rows[0]);
    expect(await screen.findByText('Why these look like one person:')).toBeInTheDocument();
  });
});

describe('effectiveChoices', () => {
  it('uses the suggestion unless the admin picked otherwise', () => {
    expect(effectiveChoices(PREVIEW, { email: 'keep' })).toEqual({
      firstName: 'keep',
      lastName: 'keep',
      email: 'keep',
      notes: 'keep',
    });
  });
});
