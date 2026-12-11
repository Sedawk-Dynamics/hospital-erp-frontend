import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PatientFile } from '@/hooks/use-patient-file';

// Gap 031: a merged-away record points to the one that now holds its history;
// the kept record lists the MRNs merged into it.

// The shared setup renders links as bare text; these tests follow where they go.
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) =>
      createElement('a', { href, ...props }, children),
  };
});

const apiGet = vi.fn();
vi.mock('@/lib/api', () => ({
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

import { PatientFileView } from './patient-file-view';

function fileOf(overrides: Partial<PatientFile> & { isActive?: boolean }): PatientFile {
  const { isActive = true, ...rest } = overrides;
  return {
    access: { scope: 'hospital', hospital: { id: 't1', name: 'Akshit Hospital' } },
    patient: {
      id: 'p1', mrn: 'MRN-0009', isTemporary: false, firstName: 'Priya', lastName: 'Varma',
      dateOfBirth: '1992-05-01', gender: 'female', bloodGroup: null, maritalStatus: null, phone: '9810028002',
      email: null, addressLine1: null, addressLine2: null, city: null, state: null, postalCode: null, country: null,
      occupation: null, nationality: null, religion: null, abhaNumber: null, idProofType: null, idProofNumber: null,
      referredBy: null, notes: null, isActive, registeredOn: '2026-03-01T00:00:00Z', updatedAt: '2026-12-09T00:00:00Z',
    },
    portalAccount: null,
    emergencyContacts: [],
    safety: { allergies: [], familyHistory: [], personalHistory: null },
    status: { currentlyAdmitted: false, currentAdmission: null },
    counts: { visits: 0, admissions: 0, appointments: 0, prescriptions: 0, labOrders: 0, imaging: 0, documents: 0, dischargeSummaries: 0 },
    visits: [], admissions: [], appointments: [], diagnoses: [], prescriptions: [], labOrders: [], imaging: [],
    billing: { totals: { billed: 0, paid: 0, outstanding: 0, billCount: 0 }, bills: [], payments: [] },
    documents: [], dischargeSummaries: [], otherHospitals: [],
    ...rest,
  };
}

function renderFile(file: PatientFile, backHref = '/hospital/patients') {
  apiGet.mockResolvedValue({ data: file });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PatientFileView patientId="p1" backHref={backHref} />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe('PatientFileView — merged records', () => {
  it('sends a merged-away record to the one that holds its history', async () => {
    renderFile(
      fileOf({
        isActive: false,
        merge: { mergedInto: { id: 'k1', mrn: 'MRN-0002', mergedAt: '2026-12-10T05:00:00Z' }, previousRecords: [] },
      }),
    );
    expect(await screen.findByText(/This record was merged into MRN-0002 on/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open MRN-0002' })).toHaveAttribute('href', '/hospital/patients/k1');
    expect(screen.getByText('Merged')).toBeInTheDocument();
    expect(screen.queryByText('Inactive')).not.toBeInTheDocument();
  });

  it('links within the platform view when opened by a super admin', async () => {
    renderFile(
      fileOf({ isActive: false, merge: { mergedInto: { id: 'k1', mrn: 'MRN-0002', mergedAt: null }, previousRecords: [] } }),
      '/super-admin/patients',
    );
    expect(await screen.findByRole('button', { name: 'Open MRN-0002' })).toHaveAttribute('href', '/super-admin/patients/k1');
  });

  it('lists the MRNs merged into a kept record', async () => {
    renderFile(
      fileOf({
        merge: {
          mergedInto: null,
          previousRecords: [
            { id: 'd1', mrn: 'MRN-0009', mergedAt: '2026-12-10T05:00:00Z' },
            { id: 'd2', mrn: 'TEMP-20261201-0001', mergedAt: '2026-12-01T05:00:00Z' },
          ],
        },
      }),
    );
    expect(await screen.findByTestId('previous-mrns')).toHaveTextContent('Previous MRNs: MRN-0009, TEMP-20261201-0001');
    expect(screen.queryByText(/This record was merged into/)).not.toBeInTheDocument();
  });

  it('shows nothing extra for an ordinary record, or from an older server', async () => {
    renderFile(fileOf({}));
    expect(await screen.findByText('Priya Varma')).toBeInTheDocument();
    expect(screen.queryByTestId('previous-mrns')).not.toBeInTheDocument();
    expect(screen.queryByText(/merged into/)).not.toBeInTheDocument();
  });
});
