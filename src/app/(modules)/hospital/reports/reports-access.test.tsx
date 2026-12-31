import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Item 224: Reports are for the Hospital Admin and Hospital Manager only.

let runs = true;
vi.mock('@/hooks/use-permissions', () => ({ usePermissions: () => ({ runsHospital: () => runs }) }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/api', () => ({ apiGet: vi.fn() }));
vi.mock('@/components/pharmacy/retired-gst-panel', () => ({ RetiredGstPanel: () => <p>retired rates panel</p> }));

import ReportsPage from './page';
import HospitalRetiredGstPage from '../retired-gst/page';
import { MODULE_REGISTRY } from '@/config/modules';

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReportsPage />
    </QueryClientProvider>,
  );

beforeEach(() => {
  runs = true;
});

describe('Reports access (item 224)', () => {
  it('the Hospital Admin or Manager sees the reports', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Reports' })).toBeTruthy();
    expect(screen.queryByText(/only the hospital admin or hospital manager/i)).toBeNull();
  });

  it('a cashier or any other staff member is turned away, even with the address', () => {
    runs = false;
    renderPage();
    expect(screen.getByText('Only the Hospital Admin or Hospital Manager can open reports.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Reports' })).toBeNull();
  });

  it('GST Reports and Retired GST rates are for the Hospital Admin and Manager only too', () => {
    for (const href of ['/hospital/gst-reports', '/hospital/retired-gst']) {
      const item = MODULE_REGISTRY.hospital.sidebarItems.find((i) => i.href === href);
      expect(item?.restrictTo).toEqual(['admin', 'hospital_manager', 'super_admin']);
    }
    // The Inventory module's own copy of Retired GST rates is unchanged.
    const inventory = MODULE_REGISTRY.inventory.sidebarItems.find((i) => i.href === '/inventory/retired-gst');
    expect(inventory?.restrictTo).toContain('pharmacy_admin');
  });

  it('Retired GST rates in the hospital portal turns other staff away', () => {
    runs = false;
    render(<HospitalRetiredGstPage />);
    expect(screen.getByText(/only the hospital admin or hospital manager can open retired gst rates/i)).toBeTruthy();
    expect(screen.queryByText('retired rates panel')).toBeNull();
    runs = true;
  });

  it('the sidebar link is for the Hospital Admin and Manager only', () => {
    const item = MODULE_REGISTRY.hospital.sidebarItems.find(
      (i) => i.href === '/hospital/reports',
    );
    expect(item?.restrictTo).toEqual(['admin', 'hospital_manager', 'super_admin']);
    expect(item?.restrictTo).not.toContain('cashier');
  });
});
