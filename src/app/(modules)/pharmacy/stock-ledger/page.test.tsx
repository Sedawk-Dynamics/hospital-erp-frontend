import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * ADMIN-349: the Pharmacy Stock Ledger.
 *
 * A pharmacy sale on the ledger had no PH document number, and the tiles
 * (received / sold / returned) did not add up to the closing figure. Every row
 * now names its document, the tiles are opening + in − out = closing, and the
 * ledger can be narrowed to one item so its closing is that item's live stock.
 */

vi.mock('@/components/pharmacy/pharmacy-admin-guard', () => ({
  PharmacyAdminGuard: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const ledgerCalls: any[] = [];
vi.mock('@/hooks/use-pharmacy', () => ({
  useFormulary: () => ({ data: { data: [{ id: 'd1', drugName: 'R2 Tablet' }] } }),
  useStockLedger: (params: any) => {
    ledgerCalls.push(params);
    return {
      isLoading: false,
      refetch: vi.fn(),
      data: {
        fromDate: '2026-10-31T18:30:00.000Z', toDate: '2026-11-30T18:29:59.999Z', page: 1, limit: 50, total: 2,
        entries: [
          {
            id: 'transfer-tr-1', date: '2026-11-13T06:00:00.000Z', movementType: 'transfer_out', drugId: 'd1', drugName: 'R2 Tablet',
            batchNumber: 'R2-B1', quantityIn: 0, quantityOut: 4, quantityText: '4 tablets', party: 'General Ward', by: null,
            referenceId: 'tr-1', documentNumber: 'ST-20261113-0001', balance: null, reconstructed: true,
          },
          {
            id: 'dispense-disp-1', date: '2026-11-13T05:00:00.000Z', movementType: 'sale', drugId: 'd1', drugName: 'R2 Tablet',
            batchNumber: 'R2-B1', quantityIn: 0, quantityOut: 1, quantityText: '1 tablet', party: 'Asha K (MRN-1)', by: 'Pharma Cist',
            referenceId: 'disp-1', documentNumber: 'PH-20261113-0001', balance: null, reconstructed: true,
          },
        ],
        summary: {
          openingStock: 28, totalReceived: 0, totalDispensed: 1, totalReturned: 0, totalIn: 0, totalOut: 5, netChange: -5,
          closingStock: 23, liveStock: 23, expiredOnHand: 0, saleableStock: 23,
          trackedSince: '2026-12-01T04:00:00.000Z', reconstructedBefore: '2026-12-01T04:00:00.000Z',
        },
      },
    };
  },
}));

import StockLedgerPage from './page';

describe('Pharmacy Stock Ledger', () => {
  it('names the PH bill of a sale and the ST number of a transfer', () => {
    render(<StockLedgerPage />);
    expect(screen.getByRole('columnheader', { name: 'Document' })).toBeInTheDocument();
    expect(screen.getByText('PH-20261113-0001')).toBeInTheDocument();
    expect(screen.getByText('ST-20261113-0001')).toBeInTheDocument();
  });

  it('shows tiles that add up: opening + in − out = closing, matching live stock', () => {
    render(<StockLedgerPage />);
    expect(screen.getByText('In (period)')).toBeInTheDocument();
    expect(screen.getByText('Out (period)')).toBeInTheDocument();
    expect(screen.getByText('28')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('23')).toBeInTheDocument();
    expect(screen.getByText('Matches live stock')).toBeInTheDocument();
  });

  it('narrows the ledger to one item', () => {
    render(<StockLedgerPage />);
    fireEvent.change(screen.getByLabelText('Item'), { target: { value: 'd1' } });
    expect(ledgerCalls.at(-1)).toMatchObject({ drugId: 'd1' });
  });
});
