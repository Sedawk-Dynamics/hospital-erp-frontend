import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CopyPreview } from '@/hooks/use-hospitals';

// Gap #002, Group Settings → Copy masters: the owner picks two of their
// hospitals and what to copy, sees every add and overwrite, then copies.

const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/copy-masters' }));
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return { default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => createElement('a', { href, ...props }, children) };
});

const hospitals = vi.fn();
const previewAsync = vi.fn();
const runAsync = vi.fn();
const enter = vi.fn();
vi.mock('@/hooks/use-hospitals', () => ({
  useMyHospitals: () => hospitals(),
  usePreviewCopyMasters: () => ({ mutateAsync: previewAsync, isPending: false }),
  useRunCopyMasters: () => ({ mutateAsync: runAsync, isPending: false }),
}));
vi.mock('@/hooks/use-enter-hospital', () => ({ useEnterHospital: () => ({ enter, enteringId: null }) }));

import CopyMastersPage from './page';
import { useAuthStore } from '@/stores/auth-store';

const AKSHIT = { id: 't-a', name: 'Akshit Hospital', hospitalCode: 'CEQJN9', isActive: true };
const KUNAL = { id: 't-k', name: 'Kunal Hospital', hospitalCode: 'QS3Z9E', isActive: true };
const SHUT = { id: 't-s', name: 'Old Hospital', hospitalCode: 'OLD001', isActive: false };

const PREVIEW: CopyPreview = {
  source: { id: 't-a', name: 'Akshit Hospital', hospitalCode: 'CEQJN9' },
  target: { id: 't-k', name: 'Kunal Hospital', hospitalCode: 'QS3Z9E' },
  masters: ['services', 'tariffs'],
  fingerprint: 'f'.repeat(64),
  totals: { add: 1, overwrite: 1, same: 2, skip: 1 },
  sections: [
    {
      master: 'services',
      counts: { add: 1, overwrite: 0, same: 1, skip: 1 },
      items: [
        { type: 'service', action: 'add', name: 'Thyroid Panel', detail: 'Lab · ₹1,200.00 · GST 0%' },
        { type: 'service', action: 'skip', name: 'Lipid Profile', note: 'Switched off in this hospital, so it is left as it is.' },
      ],
    },
    {
      master: 'tariffs',
      counts: { add: 0, overwrite: 1, same: 1, skip: 0 },
      items: [
        {
          type: 'tariff', action: 'overwrite', name: 'MRI Brain (RAD-7)', detail: 'Radiology',
          changes: [{ field: 'basePrice', label: 'Price', from: 6000, to: 6500 }, { field: 'sacCode', label: 'SAC', from: null, to: '999316' }],
          note: 'Its GST approval is withdrawn; approve it again after the copy.',
        },
      ],
    },
  ],
};

function setup(role = 'admin', list: unknown[] = [AKSHIT, KUNAL, SHUT]) {
  hospitals.mockReturnValue({ data: list, isLoading: false, isError: false, refetch: vi.fn() });
  useAuthStore.setState({ user: { id: 'u1', firstName: 'Akshit', lastName: 'Mehta', email: 'a@x.in', role: { slug: role, name: role } } } as never);
  render(<CopyMastersPage />);
  return userEvent.setup();
}

async function choose(user: ReturnType<typeof userEvent.setup>, masters = ['Services', 'Tariffs']) {
  await user.selectOptions(screen.getByLabelText('Copy from'), 't-a');
  await user.selectOptions(screen.getByLabelText('Copy into'), 't-k');
  for (const m of masters) await user.click(screen.getByRole('checkbox', { name: new RegExp(`^${m}`) }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('copy masters page', () => {
  it('explains the next step before anything is chosen', () => {
    setup();
    expect(screen.getByText(/Choose the hospitals and what to copy, then preview the changes/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copy to/ })).not.toBeInTheDocument();
  });

  it('will not copy into the source itself or an inactive hospital', async () => {
    const user = setup();
    await user.selectOptions(screen.getByLabelText('Copy from'), 't-a');
    const into = screen.getByLabelText('Copy into');
    expect(within(into).getByRole('option', { name: /Akshit Hospital/ })).toBeDisabled();
    expect(within(into).getByRole('option', { name: 'Old Hospital (OLD001) (inactive)' })).toBeDisabled();
    expect(within(into).getByRole('option', { name: /Kunal Hospital/ })).toBeEnabled();
  });

  it('says what is missing instead of previewing', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose the hospital to copy from.');

    await choose(user, []);
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one master to copy.');
    expect(previewAsync).not.toHaveBeenCalled();
  });

  it('shows every add and overwrite, from and to, before copying', async () => {
    previewAsync.mockResolvedValue(PREVIEW);
    const user = setup();
    await choose(user);
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));

    expect(previewAsync).toHaveBeenCalledWith({ sourceTenantId: 't-a', targetTenantId: 't-k', masters: ['services', 'tariffs'] });
    expect(await screen.findByText('3. Preview: Akshit Hospital → Kunal Hospital')).toBeInTheDocument();
    expect(screen.getByText('1 to add and 1 to overwrite in Kunal Hospital. Nothing is deleted.')).toBeInTheDocument();

    const services = screen.getByRole('region', { name: 'Services' });
    expect(within(services).getByText('1 to add · 1 already the same · 1 skipped')).toBeInTheDocument();
    expect(within(services).getByText('Thyroid Panel')).toBeInTheDocument();
    expect(within(services).getByText(/Switched off in this hospital/)).toBeInTheDocument();
    expect(within(services).getByText(/GST not yet approved in Kunal Hospital/)).toBeInTheDocument();

    const tariffs = screen.getByRole('region', { name: 'Tariffs (price and GST)' });
    const mri = within(tariffs).getByText('MRI Brain (RAD-7)').closest('li')!;
    expect(mri).toHaveTextContent('Price: ₹6,000.00 → ₹6,500.00');
    expect(mri).toHaveTextContent('SAC: blank → 999316');
    expect(mri).toHaveTextContent('GST approval is withdrawn');

    // Nothing is copied until asked.
    expect(runAsync).not.toHaveBeenCalled();
  });

  it('copies exactly the preview, then says it is recorded in both hospitals', async () => {
    previewAsync.mockResolvedValue(PREVIEW);
    const { fingerprint: _f, ...rest } = PREVIEW;
    runAsync.mockResolvedValue({ ...rest, copyId: 'c-1' });
    const user = setup();
    await choose(user);
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));
    await user.click(await screen.findByRole('button', { name: 'Copy to Kunal Hospital' }));

    expect(runAsync).toHaveBeenCalledWith({
      sourceTenantId: 't-a', targetTenantId: 't-k', masters: ['services', 'tariffs'], fingerprint: PREVIEW.fingerprint,
    });
    const done = await screen.findByRole('status');
    expect(done).toHaveTextContent('Masters copied to Kunal Hospital');
    expect(done).toHaveTextContent('Services: 1 added');
    expect(done).toHaveTextContent('Tariffs (price and GST): 1 overwritten');
    expect(done).toHaveTextContent('Recorded in the audit log of both hospitals');

    await user.click(screen.getByRole('button', { name: /Open Kunal Hospital/ }));
    expect(enter).toHaveBeenCalledWith('t-k', '/hospital/dashboard');
  });

  it('says when there is nothing to copy, and offers no copy button', async () => {
    previewAsync.mockResolvedValue({
      ...PREVIEW,
      totals: { add: 0, overwrite: 0, same: 3, skip: 0 },
      sections: [{ master: 'services', counts: { add: 0, overwrite: 0, same: 3, skip: 0 }, items: [] }],
    });
    const user = setup();
    await choose(user, ['Services']);
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));
    expect(await screen.findByText(/Nothing to copy: Kunal Hospital already has everything you chose/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copy to/ })).not.toBeInTheDocument();
  });

  it('shows the server\'s reason, and a stale preview must be previewed again', async () => {
    previewAsync.mockResolvedValue(PREVIEW);
    runAsync.mockRejectedValue({
      response: { data: { code: 'PREVIEW_OUT_OF_DATE', message: 'Something in these hospitals changed after the preview. Check the new preview, then copy again.' } },
    });
    const user = setup();
    await choose(user);
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));
    await user.click(await screen.findByRole('button', { name: 'Copy to Kunal Hospital' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('changed after the preview');
    await waitFor(() => expect(screen.queryByRole('button', { name: /Copy to/ })).not.toBeInTheDocument());
  });

  it('turns away a refused owner check with its message', async () => {
    previewAsync.mockRejectedValue({
      response: { data: { code: 'NOT_GROUP_OWNER', message: 'Only the owner of both hospitals can copy masters between them.' } },
    });
    const user = setup();
    await choose(user, ['Roles']);
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the owner of both hospitals');
  });

  it('needs two hospitals, and says how to get there', () => {
    setup('admin', [AKSHIT]);
    expect(screen.getByText(/Copying needs two hospitals/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to My Hospitals/ })).toHaveAttribute('href', '/select-hospital');
  });

  it('sends staff to their hospital list', () => {
    setup('receptionist');
    expect(router.replace).toHaveBeenCalledWith('/select-hospital');
  });
});
