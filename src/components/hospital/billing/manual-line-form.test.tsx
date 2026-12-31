import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * #096 follow-up: a line picked from the Service Master is saved linked to it,
 * so its GST, its category and offer codes for that service recognise it. A
 * typed line still has no link.
 */

vi.mock('@/hooks/use-service-tariffs', () => ({
  useAllServiceTariffs: () => ({
    data: [
      { id: 'svc-hc', serviceName: 'Full Body Health Check', serviceCode: 'HC1', basePrice: '2000.00', category: 'other', isActive: true },
      { id: 'svc-xr', serviceName: 'X-Ray Chest', serviceCode: 'XR1', basePrice: '500.00', category: 'radiology', isActive: true },
    ],
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ManualLineForm, ipChargeCategory } from './bill-generator-dialog';

const onAdd = vi.fn();
// jsdom has no scrollIntoView; the searchable list (cmdk) calls it.
Element.prototype.scrollIntoView = vi.fn();
beforeEach(() => {
  onAdd.mockReset();
  onAdd.mockResolvedValue(true);
});

describe('Add Charge: pick from the Service Master', () => {
  it('fills the name and price from the service and sends its link', async () => {
    render(<ManualLineForm onAdd={onAdd} loading={false} />);
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(await screen.findByText('Full Body Health Check'));

    expect(screen.getByLabelText('Charge description')).toHaveValue('Full Body Health Check');
    expect(screen.getByText(/Linked to the Service Master/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /add/i }));
    expect(onAdd).toHaveBeenCalledWith({
      description: 'Full Body Health Check',
      quantity: 1,
      unitPrice: 2000,
      discount: 0,
      serviceTariffId: 'svc-hc',
      serviceCategory: 'other',
    });
  });

  it('a typed one-off line has no link', async () => {
    render(<ManualLineForm onAdd={onAdd} loading={false} />);
    await userEvent.type(screen.getByLabelText('Charge description'), 'Dressing fee');
    await userEvent.type(screen.getByPlaceholderText('Unit ₹'), '150');
    await userEvent.click(screen.getByRole('button', { name: /add/i }));
    expect(onAdd).toHaveBeenCalledWith({ description: 'Dressing fee', quantity: 1, unitPrice: 150, discount: 0 });
  });
});

describe('ipChargeCategory', () => {
  it('maps Service Master categories onto the ones an IP charge takes', () => {
    expect(ipChargeCategory('procedure')).toBe('procedure');
    expect(ipChargeCategory('surgery')).toBe('procedure');
    expect(ipChargeCategory('room')).toBe('room');
    expect(ipChargeCategory('lab')).toBe('other');
    expect(ipChargeCategory(undefined)).toBe('other');
  });
});
