import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Item 025: Settings → Mobile App → Registration Form.

const saveMock = vi.fn();
let allowed = true;

vi.mock('@/hooks/use-permissions', () => ({ usePermissions: () => ({ keepsRecords: () => allowed }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('html-to-image', () => ({ toPng: vi.fn() }));
vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));

const FORM = {
  enabled: false,
  fields: {
    dateOfBirth: 'required', email: 'optional', address: 'optional', bloodGroup: 'hidden',
    idProof: 'optional', abhaNumber: 'optional', consent: 'required', insurance: 'hidden',
  },
  consentText: 'I agree to be registered.',
  updatedAt: null,
  updatedByName: null,
  hospitalName: 'Akshit Hospital',
  slug: 'akshit',
  fieldList: [
    { key: 'dateOfBirth', label: 'Date of birth', group: 'Demographics', default: 'required' },
    { key: 'idProof', label: 'ID proof (type and number)', group: 'Identity', default: 'optional' },
    { key: 'consent', label: 'Consent tick box', group: 'Consent', default: 'required' },
  ],
};

vi.mock('@/hooks/use-self-registration', async (orig) => ({
  ...(await orig<typeof import('@/hooks/use-self-registration')>()),
  useSelfRegistrationForm: () => ({ data: FORM, isLoading: false, error: null }),
  useSaveSelfRegistrationForm: () => ({ mutateAsync: saveMock, isPending: false }),
}));

import SelfRegistrationSettingsPage from './page';

beforeEach(() => {
  saveMock.mockReset().mockResolvedValue(FORM);
  allowed = true;
});

describe('Registration Form settings', () => {
  it('makes ID proof required, switches the form on and saves (spec test 6)', async () => {
    const user = userEvent.setup();
    render(<SelfRegistrationSettingsPage />);
    const idProof = screen.getByRole('radiogroup', { name: 'ID proof (type and number)' });
    await user.click(within(idProof).getByRole('radio', { name: 'Required' }));
    await user.click(screen.getByRole('switch', { name: /take registrations/i }));
    await user.click(screen.getByRole('button', { name: /save/i }));
    expect(saveMock).toHaveBeenCalledWith({
      enabled: true,
      fields: expect.objectContaining({ idProof: 'required' }),
      consentText: 'I agree to be registered.',
    });
  });

  it('the phone preview follows the settings as they change', async () => {
    const user = userEvent.setup();
    render(<SelfRegistrationSettingsPage />);
    const preview = screen.getByTestId('phone-preview');
    expect(within(preview).getByLabelText('Date of birth')).toBeTruthy();
    await user.click(within(screen.getByRole('radiogroup', { name: 'Date of birth' })).getByRole('radio', { name: 'Hidden' }));
    expect(within(preview).queryByLabelText('Date of birth')).toBeNull();
  });

  it('shows the QR link to the public form', () => {
    render(<SelfRegistrationSettingsPage />);
    expect(screen.getByText(/\/r\/register\/akshit$/)).toBeTruthy();
  });

  it('is closed to other staff', () => {
    allowed = false;
    render(<SelfRegistrationSettingsPage />);
    expect(screen.getByText(/only a hospital admin or medical records/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /save/i })).toBeNull();
  });
});
