import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const totals = { taxableValue: 100, cgstAmount: 0, sgstAmount: 0, igstAmount: 0, cessAmount: 0, taxAmount: 18, totalAmount: 118 };
const invoice = (over: Record<string, unknown>) => ({
  ...totals, billId: 'b', billNumber: 'B', invoiceNumber: 'INV', documentType: 'tax_invoice', billDate: '2026-12-16',
  recipientGstin: '27AAPFU0939F1ZV', recipientLegalName: 'Acme Pvt Ltd', placeOfSupplyStateCode: '33', isInterState: false, patientName: 'A B', ...over,
});

vi.mock('@/hooks/use-gst-reports', async (orig) => ({
  ...(await orig<typeof import('@/hooks/use-gst-reports')>()),
  useB2bRegister: () => ({
    isLoading: false,
    data: {
      totals,
      invoices: [
        invoice({ billId: '1' }),
        invoice({ billId: '2', placeOfSupplyStateCode: '27', isInterState: true }),
        invoice({ billId: '3', taxAmount: 0, recipientLegalName: null }),
      ],
    },
  }),
  useSalesRegister: () => ({ isLoading: false, data: undefined }),
}));

import { B2bRegisterView } from './gst-report-views';

// Gap 265: an out-of-state GSTIN beside a bare "33" was reported as a bug. The
// place of supply is right; the row has to say what it is.
describe('A-4 B2B register', () => {
  it('names the buyer, the state and the tax, and says why the state is the hospital’s', () => {
    render(<B2bRegisterView q={{}} />);
    const rows = screen.getAllByRole('row').slice(1).map((r) => r.textContent);
    expect(rows[0]).toContain('Acme Pvt Ltd');
    expect(rows[0]).toContain('33 – Tamil Nadu');
    expect(rows[0]).toContain('CGST + SGST');
    expect(rows[1]).toContain('27 – Maharashtra');
    expect(rows[1]).toContain('IGST');
    expect(rows[2]).toContain('No tax');
    expect(screen.getByText(/not the buyer's state/)).toBeTruthy();
  });
});
