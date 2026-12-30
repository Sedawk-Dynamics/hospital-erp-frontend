import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { toast } from 'sonner';

const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

import { useEnterHospital } from './use-enter-hospital';
import { useAuthStore } from '@/stores/auth-store';
import { useClinicStore } from '@/stores/clinic-store';

const TENANT = { id: 't-b', name: 'Kunal Hospital', slug: 'kunal-hospital', hospitalCode: 'EPWX8L', isActive: true };

function setup() {
  const client = new QueryClient();
  client.setQueryData(['hospital', 'dashboard-stats'], { from: 'the last hospital' });
  client.setQueryData(['my-hospitals', 'list'], [TENANT]);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(() => useEnterHospital(), { wrapper }) };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useEnterHospital', () => {
  it('switches in, remembers the hospital, forgets the last one\'s screens, and opens the page', async () => {
    const switchHospital = vi.fn().mockResolvedValue({ tenant: TENANT });
    useAuthStore.setState({ switchHospital } as never);
    const { client, result } = setup();

    await act(() => result.current.enter('t-b', '/hospital/dashboard'));

    expect(switchHospital).toHaveBeenCalledWith('t-b');
    expect(useClinicStore.getState().selectedClinic?.id).toBe('t-b');
    expect(client.getQueryData(['hospital', 'dashboard-stats'])).toBeUndefined();
    expect(client.getQueryData(['my-hospitals', 'list'])).toEqual([TENANT]);
    expect(router.push).toHaveBeenCalledWith('/hospital/dashboard');
  });

  it('sends a lapsed plan to the renewal page', async () => {
    useAuthStore.setState({
      switchHospital: vi.fn().mockRejectedValue({ response: { data: { message: 'SUBSCRIPTION_EXPIRED' } } }),
    } as never);
    const { result } = setup();
    await act(() => result.current.enter('t-b', '/hospital/dashboard'));
    expect(router.replace).toHaveBeenCalledWith('/subscription-expired');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('shows the server\'s reason and lets the owner try again', async () => {
    const switchHospital = vi.fn().mockRejectedValue({ response: { data: { message: 'Hospital is not active' } } });
    useAuthStore.setState({ switchHospital } as never);
    const { result } = setup();
    await act(() => result.current.enter('t-b', '/hospital/dashboard'));
    expect(toast.error).toHaveBeenCalledWith('Hospital is not active');
    expect(result.current.enteringId).toBeNull();
    await act(() => result.current.enter('t-b', '/hospital/dashboard'));
    expect(switchHospital).toHaveBeenCalledTimes(2);
  });
});
