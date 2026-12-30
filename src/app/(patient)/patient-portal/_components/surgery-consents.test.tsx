import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ items: [] as unknown[] }));
vi.mock('@/hooks/use-ot-consent', () => ({
  usePortalConsents: () => ({ data: mocks.items, isError: false }),
  useOtConsent: () => ({ data: undefined, isError: false }),
  useRecordOtConsent: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { SurgeryConsents } from './surgery-consents';

const ITEM = {
  id: 'ot-1', admissionId: 'adm-1', procedureName: 'Appendectomy', patientName: 'Sample Patient', surgeonName: 'Dr. Asha Rao',
  hospital: 'City Hospital', status: 'scheduled', scheduledDate: '2026-12-20T00:00:00.000Z', scheduledStartTime: '10:00',
  formReady: true, consent: null,
};

beforeEach(() => {
  mocks.items = [ITEM];
});

describe('SurgeryConsents', () => {
  it('asks the patient to read and sign, and opens the form', () => {
    render(<SurgeryConsents />);
    expect(screen.getByText('Consent pending')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Read and sign' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows only the surgeries of the stay being viewed', () => {
    const { container } = render(<SurgeryConsents admissionId="adm-2" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('says so when the hospital has no consent form yet', () => {
    mocks.items = [{ ...ITEM, formReady: false }];
    render(<SurgeryConsents />);
    expect(screen.getByText(/not added its consent form/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
