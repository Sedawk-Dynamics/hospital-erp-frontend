import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Item 028: one desk — find the patient, see their dues and last visit, then
// book, give a token, bill and print without leaving the screen.

// ── API ────────────────────────────────────────────────────
const apiGet = vi.fn();
const apiPost = vi.fn();
const apiPatch = vi.fn();
vi.mock('@/lib/api', () => ({
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: (...a: unknown[]) => apiPatch(...a),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

// ── Who is at the desk ─────────────────────────────────────
const FRONT_DESK = [
  'patients:read', 'patients:create', 'appointments:read', 'appointments:create', 'appointments:update',
  'billing:read', 'billing:create', 'payments:create',
];
const CASHIER = ['patients:read', 'billing:read', 'billing:create', 'payments:create'];
let granted = new Set(FRONT_DESK);
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    runsHospital: () => false,
    canAccess: (m: string, a: string) => granted.has(`${m}:${a}`),
  }),
}));

// ── Hospital hooks the workspace reads directly ────────────
const searchResults = vi.fn(() => [] as unknown[]);
vi.mock('@/hooks/use-hospital', () => ({
  usePatient: () => ({ data: null }),
  useGlobalPatientSearch: (q: string) => ({ data: q.length >= 2 ? searchResults() : [], isFetching: false }),
  useProvisionLocalPatient: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReceipts: () => ({ data: { data: [] }, isLoading: false, isError: false }),
  useAdvanceBalance: () => ({ data: null }),
  openBillDocumentPdf: vi.fn(),
}));

// ── The screens each action reuses, stubbed to what they were given ──
vi.mock('@/components/hospital/frontdesk-register-dialog', () => ({
  FrontDeskRegisterDialog: (p: { open: boolean; initialMode?: string; initialPatient?: { id: string } | null }) =>
    p.open ? (
      <div data-testid={`register-${p.initialMode}`} data-patient={p.initialPatient?.id ?? ''} />
    ) : null,
}));
vi.mock('@/components/hospital/create-appointment-dialog', () => ({
  CreateAppointmentDialog: (p: { open: boolean; initialPatient?: { id: string } | null }) =>
    p.open ? <div data-testid="book" data-patient={p.initialPatient?.id ?? ''} /> : null,
}));
vi.mock('@/components/hospital/billing/bill-generator-dialog', () => ({ BillGeneratorDialog: () => null }));
vi.mock('@/components/hospital/patient-detail-dialog', () => ({ PatientDetailDialog: () => null }));
vi.mock('@/components/hospital/billing/collect-bill-payment-dialog', () => ({ CollectBillPaymentDialog: () => null }));
vi.mock('@/components/hospital/billing/bill-print-dialog', () => ({ BillPrintDialog: () => null }));
vi.mock('@/components/hospital/billing/week12-dialogs', () => ({ ReceiptDownloadButton: () => null }));
vi.mock('@/components/hospital/appointment-row-actions', () => ({ AppointmentRowActions: () => null }));

import { FrontDeskWorkspace } from './front-desk-workspace';

const PATIENT = { id: 'p1', firstName: 'Asha', lastName: 'Menon', mrn: 'MRN-0001', phone: '9876543210' };

const BILLS = [
  { id: 'b1', billNumber: 'OP-101', status: 'pending', totalAmount: '700', amountPaid: '0', balanceDue: '700', billDate: '2026-12-01' },
  { id: 'b2', billNumber: 'OP-102', status: 'partially_paid', totalAmount: '1000', amountPaid: '500', balanceDue: '500', billDate: '2026-12-02' },
  { id: 'b3', billNumber: 'OP-103', status: 'paid', totalAmount: '300', amountPaid: '300', balanceDue: '0', billDate: '2026-11-20' },
  { id: 'b4', billNumber: 'OP-104', status: 'draft', totalAmount: '900', amountPaid: '0', balanceDue: '900', billDate: null },
];

const VISIT_STATUS = {
  patientId: 'p1',
  isFirstVisit: false,
  // Today's booking — what the old field says…
  lastVisitAt: new Date().toISOString(),
  lastVisitKind: 'appointment',
  priorEncounters: 4,
  registrationFeeCharged: true,
  registrationFeeChargedAt: null,
  settings: { enabled: false, amount: 0, gstRatePercent: 0, label: 'Registration', oncePerPatient: true },
  suggestCharge: false,
  // …and the visit before it, which is what the desk wants.
  previousVisitAt: '2026-11-20T05:00:00.000Z',
  previousVisitKind: 'visit',
  previousVisitDoctor: 'Dr. Meera Iyer',
};

let today: unknown[] = [];

function routeGets() {
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/billing/patient/p1') return { data: BILLS };
    if (url.startsWith('/hospital-settings/patient-visit-status/')) return { data: VISIT_STATUS };
    if (url === '/appointments') return { data: today };
    return { data: [] };
  });
}

function renderDesk(patient: typeof PATIENT | null = PATIENT, onPatientChange = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FrontDeskWorkspace patient={patient} onPatientChange={onPatientChange} />
    </QueryClientProvider>,
  );
  return { onPatientChange };
}

const press = (code: string) => act(() => {
  fireEvent.keyDown(window, { code, key: code.replace('Key', '').toLowerCase(), altKey: true });
});

describe('FrontDeskWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    granted = new Set(FRONT_DESK);
    today = [];
    searchResults.mockReturnValue([]);
    routeGets();
    apiPatch.mockResolvedValue({ data: {} });
  });

  it('shows the patient with their dues and the visit before today', async () => {
    renderDesk();

    expect(screen.getByTestId('desk-patient-name')).toHaveTextContent('Asha Menon');
    // 700 + 500 on issued bills. The paid bill and the draft are not owed.
    await waitFor(() => expect(screen.getByTestId('desk-dues')).toHaveTextContent('₹1,200'));
    expect(screen.getByText(/on 2 unpaid bills/)).toBeInTheDocument();

    await waitFor(() => expect(screen.getByTestId('desk-last-visit')).toHaveTextContent('20/11/2026'));
    expect(screen.getByText(/Dr\. Meera Iyer · 4 visits here/)).toBeInTheDocument();
    expect(screen.getByTestId('desk-today')).toHaveTextContent('Nothing booked');
  });

  it('shows today’s token once there is one', async () => {
    today = [{
      id: 'a1', appointmentDate: '2026-12-09', startTime: '10:30', status: 'checked_in',
      queueTokens: [{ tokenNumber: '007' }], doctor: { user: { firstName: 'Anil', lastName: 'Rao' } },
    }];
    renderDesk();
    await waitFor(() => expect(screen.getByTestId('desk-today')).toHaveTextContent('Token #007'));
    expect(screen.getByText(/Dr\. Anil Rao · 10:30/)).toBeInTheDocument();
  });

  it('issues the token and checks the patient in with Alt+T', async () => {
    today = [{
      id: 'a1', appointmentDate: '2026-12-09', startTime: '10:30', status: 'booked', queueTokens: [],
      doctor: { user: { firstName: 'Anil', lastName: 'Rao' } },
    }];
    apiPost.mockResolvedValue({ data: { tokenNumber: '007' } });
    renderDesk();

    press('KeyT');

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/appointments/a1/queue'));
    await waitFor(() =>
      expect(apiPatch).toHaveBeenCalledWith('/appointments/a1/status', { status: 'checked_in' }),
    );
    expect(apiPatch).toHaveBeenCalledWith('/appointments/a1/status', { status: 'confirmed' });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Token #007 — Dr. Anil Rao · checked in',
        expect.objectContaining({ action: expect.objectContaining({ label: 'Print slip' }) }),
      ),
    );
  });

  it('offers a walk-in when nothing is booked today, since a token comes with a booking', async () => {
    renderDesk();
    press('KeyT');
    await waitFor(() => expect(screen.getByTestId('register-existing')).toHaveAttribute('data-patient', 'p1'));
    expect(apiPost).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('Nothing booked today — book a walk-in to give a token');
  });

  it('opens booking for the selected patient — no second search', async () => {
    renderDesk();
    press('KeyB');
    expect(await screen.findByTestId('book')).toHaveAttribute('data-patient', 'p1');
  });

  it('opens the bill panel with what is owed', async () => {
    renderDesk();
    await userEvent.setup().click(screen.getByRole('button', { name: /bill & collect/i }));

    const panel = await screen.findByRole('dialog');
    await waitFor(() => expect(within(panel).getByTestId('desk-bill-outstanding')).toHaveTextContent('₹1,200'));
    const rows = within(panel).getAllByTestId('desk-bill-row');
    // Two owed, then the draft under its own heading.
    expect(rows.map((r) => r.textContent?.match(/OP-\d+/)?.[0])).toEqual(['OP-101', 'OP-102', 'OP-104']);
    expect(within(rows[0]).getByRole('button', { name: /collect ₹700/i })).toBeInTheDocument();
    expect(within(rows[1]).getByRole('button', { name: /collect ₹500/i })).toBeInTheDocument();
    expect(within(panel).getByText(/draft bills — not issued yet/i)).toBeInTheDocument();
  });

  it('asks for the patient first when nobody is selected', async () => {
    renderDesk(null);
    press('KeyC');
    expect(toast.info).toHaveBeenCalledWith('Find the patient first');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('combobox', { name: /search patient/i })).toHaveFocus();
  });

  it('picks the highlighted match with Enter', async () => {
    searchResults.mockReturnValue([
      {
        sourcePatientId: 'p9', localPatientId: 'p9', isLocal: true, firstName: 'Ravi', lastName: 'Kumar',
        dateOfBirth: null, gender: 'male', phone: '9000000000', mrn: 'MRN-0009', hospital: 'City Care',
      },
    ]);
    const { onPatientChange } = renderDesk(null);
    const user = userEvent.setup();

    await user.type(screen.getByRole('combobox', { name: /search patient/i }), 'ravi');
    await screen.findByRole('option', { name: /ravi kumar/i }, { timeout: 2000 });
    await user.keyboard('{Enter}');

    expect(onPatientChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'p9', mrn: 'MRN-0009' }));
  });

  it('clears the patient with Alt+X', () => {
    const { onPatientChange } = renderDesk();
    press('KeyX');
    expect(onPatientChange).toHaveBeenCalledWith(null);
  });

  // A cashier takes money and prints; booking and tokens are not theirs.
  it('shows a cashier only what they can do', async () => {
    granted = new Set(CASHIER);
    renderDesk();

    expect(screen.getByRole('button', { name: /bill & collect/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^print/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /book appointment/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /walk-in/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /issue token/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /new patient/i })).toBeNull();
    // No appointment reads for a role that may not make them.
    await waitFor(() => expect(screen.getByTestId('desk-dues')).toBeInTheDocument());
    expect(apiGet.mock.calls.some(([url]) => url === '/appointments')).toBe(false);

    press('KeyB');
    expect(screen.queryByTestId('book')).toBeNull();
  });
});
