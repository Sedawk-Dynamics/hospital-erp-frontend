import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * ADMIN-349: Stock Out (history).
 *
 * The list came back empty for some filters with nothing to say why, and a
 * pharmacy sale named no bill. An empty result now says "No outflow in this
 * period" — only once the list has loaded and truly has nothing — and each
 * row names its document.
 */

const state: { rows: any[]; isLoading: boolean; isError: boolean; calls: any[] } = {
  rows: [], isLoading: false, isError: false, calls: [],
};

vi.mock('@/hooks/use-inventory', () => ({
  useStockTransactions: (params: any) => {
    state.calls.push(params);
    const rows = params.transactionType === 'stock_out' ? state.rows : [];
    return {
      data: state.isLoading || state.isError ? undefined : { data: rows, meta: { total: rows.length } },
      isLoading: state.isLoading,
      isError: state.isError,
    };
  },
}));

import StockOutPage from './page';

const sale = {
  id: 'm1', source: 'pharmacy', transactionType: 'stock_out', quantity: 1, quantityText: '1 tablet',
  batchNumber: 'R2-B1', referenceType: 'pharmacy_sale', referenceId: 'bill-1', documentNumber: 'PH-20261113-0001',
  department: { id: null, name: 'Pharmacy' }, performer: null, createdAt: '2026-11-13T05:00:00.000Z',
  inventoryItem: { id: 'd1', itemName: 'R2 Tablet', itemCode: null, unitOfMeasurement: 'tablet' },
};

beforeEach(() => {
  state.rows = []; state.isLoading = false; state.isError = false; state.calls = [];
});

describe('Stock Out (history)', () => {
  it('names the bill behind a pharmacy sale', () => {
    state.rows = [sale];
    render(<StockOutPage />);
    expect(screen.getByRole('columnheader', { name: 'Document' })).toBeInTheDocument();
    expect(screen.getByText('PH-20261113-0001')).toBeInTheDocument();
    expect(screen.getByText('Pharmacy sale')).toBeInTheDocument();
    expect(screen.getByText('R2-B1')).toBeInTheDocument();
  });

  it('says "No outflow in this period" when a filtered period has none', () => {
    render(<StockOutPage />);
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-14' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-20' } });
    expect(screen.getByText('No outflow in this period')).toBeInTheDocument();
    // The filter reaches the query, as India-time days.
    expect(state.calls.at(-1)).toMatchObject({ fromDate: '2026-11-14', toDate: '2026-11-20' });
  });

  it('does not claim an empty period while loading or when the list failed', () => {
    state.isLoading = true;
    const { unmount } = render(<StockOutPage />);
    expect(screen.queryByText(/No outflow/)).not.toBeInTheDocument();
    unmount();
    state.isLoading = false;
    state.isError = true;
    render(<StockOutPage />);
    expect(screen.queryByText(/No outflow/)).not.toBeInTheDocument();
    expect(screen.getByText('Could not load the outflow')).toBeInTheDocument();
  });
});
