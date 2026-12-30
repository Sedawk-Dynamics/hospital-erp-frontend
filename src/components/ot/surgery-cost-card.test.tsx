import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ bill: vi.fn(), surgery: [] as unknown[], procedure: [] as unknown[] }));
vi.mock('@/hooks/use-ot', () => ({ useBillOtRequest: () => ({ mutate: mocks.bill, isPending: false }) }));
vi.mock('@/hooks/use-service-tariffs', () => ({
  useServiceTariffs: ({ category }: { category: 'surgery' | 'procedure' }) => ({ data: { data: mocks[category] } }),
}));

import { SurgeryCostCard } from './surgery-cost-card';

const APPENDIX = { id: 't-1', serviceName: 'Appendectomy', basePrice: '45000', otTheatreCharge: '15000', otSurgeonCharge: '30000' };
const DRESSING = { id: 't-2', serviceName: 'Dressing', basePrice: '200' };
const surgery = (price: object | null = null) => ({ id: 'ot-1', procedureName: 'Appendix surgery', completedAt: null, price }) as never;
const select = () => screen.getByLabelText(/price list/);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.surgery = [APPENDIX];
  mocks.procedure = [DRESSING];
});

describe('SurgeryCostCard', () => {
  it('shows nothing when every surgery is billed', () => {
    const { container } = render(<SurgeryCostCard surgeries={[]} canAdd />);
    expect(container).toBeEmptyDOMElement();
  });

  it('tells a doctor who adds the cost, with no way to add it', () => {
    render(<SurgeryCostCard surgeries={[surgery()]} canAdd={false} />);
    expect(screen.getByText(/front desk or hospital admin adds the cost/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('adds the price chosen from the list, showing its parts', () => {
    render(<SurgeryCostCard surgeries={[surgery()]} canAdd />);
    expect(screen.getByRole('button', { name: 'Add to bill' })).toBeDisabled();
    fireEvent.change(select(), { target: { value: 't-1' } });
    expect(screen.getByText(/Theatre .*15,000.* \+ Surgeon .*30,000/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add .*45,000.* to bill/ }));
    expect(mocks.bill.mock.calls[0][0]).toEqual({ id: 'ot-1', serviceTariffId: 't-1' });
  });

  it('starts on the price matched by name', () => {
    render(<SurgeryCostCard surgeries={[surgery({ source: 'tariff_match', amount: 200, label: '', serviceTariffId: 't-2' })]} canAdd />);
    expect(select()).toHaveValue('t-2');
  });

  it('keeps an amount typed on the surgery unless a list price is chosen', () => {
    render(<SurgeryCostCard surgeries={[surgery({ source: 'manual', amount: 9000, label: '' })]} canAdd />);
    fireEvent.click(screen.getByRole('button', { name: /Add .*9,000.* to bill/ }));
    expect(mocks.bill.mock.calls[0][0]).toEqual({ id: 'ot-1', serviceTariffId: undefined });
  });

  it('says where prices are added when the list is empty', () => {
    mocks.surgery = [];
    mocks.procedure = [];
    render(<SurgeryCostCard surgeries={[surgery()]} canAdd />);
    expect(screen.getByText(/price list is empty/)).toBeInTheDocument();
  });
});
