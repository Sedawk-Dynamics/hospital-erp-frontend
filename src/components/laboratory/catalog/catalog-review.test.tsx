// ADMIN-369: answering catalogue review flags from the review tab.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const clear = vi.fn();
const ackPrice = vi.fn();
const ackRange = vi.fn();
const distinct = vi.fn();
const revoke = vi.fn();
const propose = vi.fn();
const m = (fn: unknown) => ({ mutateAsync: fn, isPending: false });
const q = (data: unknown[]) => ({ data, isLoading: false, isError: false, error: null });

const brief = (id: string, testName: string) => ({
  id, testName, testCode: null, sampleType: 'Serum', specimen: null, unit: null, price: 500, isActive: true, ranges: [],
});

vi.mock('@/hooks/use-lab-catalog', () => ({
  apiErrorCode: () => undefined,
  usePlaceholderReview: () =>
    q([{ testId: 'hb', testName: 'Haemoglobin', isActive: true, field: 'specimen', label: 'Specimen / collection notes', value: 'specimen collections notes', clearable: true }]),
  usePriceReview: () =>
    q([{ testId: 'hb', testName: 'Haemoglobin', price: 700, panelId: 'cbc', panelName: 'CBC', panelPrice: 350, message: 'Haemoglobin costs more than CBC', confirmed: false, confirmedReason: null, confirmedAt: null }]),
  useDuplicatePairs: () =>
    q([{ key: 'tft|tp', testIds: ['tft', 'tp'], testNames: ['Thyroid Function Test', 'Thyroid Profile'], reasons: ['Both measure T3, T4, TSH'], notes: [], tests: [brief('tft', 'Thyroid Function Test'), brief('tp', 'Thyroid Profile')], distinct: null }]),
  useRangeReview: () =>
    q([{ key: 'lp|ldl', testId: 'lp', testName: 'Lipid Profile', parameterKey: 'ldl', parameterName: 'LDL', rangeText: '0–100', unit: 'mg/dL', problems: ['Lower limit is 0'], suggestUpperOnly: { refHigh: 100, unit: 'mg/dL' }, awaitingApproval: false, acknowledged: null }]),
  useClearPlaceholders: () => m(clear),
  useAcknowledgePrice: () => m(ackPrice),
  useAcknowledgeRange: () => m(ackRange),
  useMarkDistinct: () => m(distinct),
  useRevokeReviewAnswer: () => m(revoke),
  useProposeRange: () => m(propose),
  useRetirePreview: () => ({}),
  useRetireTest: () => m(vi.fn()),
}));
vi.mock('@/hooks/use-lab', () => ({
  useLabTests: () => ({ data: { data: [] } }),
  useUpdateLabTestPrice: () => m(vi.fn()),
}));
vi.mock('@/hooks/use-lab-role', () => ({ useLabRole: () => ({ canEditCatalog: true, isSupervisor: true }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { CatalogReviewSection } from './catalog-review';

beforeEach(() => {
  vi.clearAllMocks();
  clear.mockResolvedValue({ cleared: [{ testId: 'hb' }], changedMeanwhile: 0 });
});

const reasonThen = async (button: string, reason: string, confirm: RegExp) => {
  fireEvent.click(screen.getByRole('button', { name: button }));
  const confirmButton = await screen.findByRole('button', { name: confirm });
  expect((confirmButton as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: reason } });
  fireEvent.click(confirmButton);
};

describe('catalogue review tab', () => {
  it('clears placeholder text on the flagged test', async () => {
    render(<CatalogReviewSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear placeholder text' }));
    await waitFor(() => expect(clear).toHaveBeenCalledWith(['hb']));
  });

  it('keeps a flagged price only with a reason, and never sends a price', async () => {
    render(<CatalogReviewSection />);
    await reasonThen('Keep price', 'Outsourced assay', /Keep it/);
    await waitFor(() => expect(ackPrice).toHaveBeenCalledWith({ testId: 'hb', panelId: 'cbc', reason: 'Outsourced assay' }));
  });

  it('marks a duplicate pair as different tests', async () => {
    render(<CatalogReviewSection />);
    expect(screen.getByText(/Both measure T3, T4, TSH/)).toBeTruthy();
    await reasonThen('Different tests', 'Different analyser', /Mark as different/);
    await waitFor(() => expect(distinct).toHaveBeenCalledWith({ testIds: ['tft', 'tp'], reason: 'Different analyser' }));
  });

  it('keeps a flagged range with a reason', async () => {
    render(<CatalogReviewSection />);
    await reasonThen('Keep range', 'Lab prints a cut-off', /Keep it/);
    await waitFor(() => expect(ackRange).toHaveBeenCalledWith({ testId: 'lp', parameterKey: 'ldl', reason: 'Lab prints a cut-off' }));
  });

  it('sends a 0–100 cut-off to the pathologist as "≤ 100", keeping the lab\'s own limit', async () => {
    render(<CatalogReviewSection />);
    fireEvent.click(screen.getByRole('button', { name: /Use upper limit only \(≤ 100\)/ }));
    await waitFor(() =>
      expect(propose).toHaveBeenCalledWith(expect.objectContaining({ testId: 'lp', parameterKey: 'ldl', refLow: null, refHigh: 100, unit: 'mg/dL' })),
    );
  });
});
