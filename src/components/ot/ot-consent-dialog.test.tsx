import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ data: undefined as unknown, save: vi.fn() }));

vi.mock('@/hooks/use-ot-consent', () => ({
  useOtConsent: () => ({ data: mocks.data, isError: false }),
  useRecordOtConsent: () => ({ mutate: mocks.save, isPending: false }),
}));
// jsdom has no canvas: a button stands in for drawing.
vi.mock('@/components/forms/signature-pad', () => ({
  SignaturePad: ({ onChange }: { onChange: (v: string) => void }) => (
    <button type="button" onClick={() => onChange('data:image/png;base64,AAAA')}>
      draw
    </button>
  ),
}));

import { OtConsentBadge, OtConsentDialog } from './ot-consent-dialog';

const SCHEMA = {
  version: 1,
  fields: [
    { id: 's', key: 's', type: 'section', label: 'Risks', helpText: 'Bleeding and infection can happen.' },
    { id: 'n', key: 'name', type: 'text', label: 'Patient name', autofill: 'patient_name' },
    { id: 'u', key: 'understood', type: 'checkbox', label: 'I understand', required: true },
    { id: 'g', key: 'sign', type: 'signature', label: 'Signature', required: true },
  ],
};
const DATA = {
  request: {
    id: 'ot-1', status: 'scheduled', procedureName: 'Appendectomy', surgeonName: 'Dr. Asha Rao',
    patient: { id: 'p-1', mrn: 'M-1', firstName: 'Sample', lastName: 'Patient', phone: null, dateOfBirth: null, gender: null },
  },
  form: { id: 'form-1', name: 'Surgery consent', description: null, version: 2, schema: SCHEMA },
  canRecord: true,
  records: [] as unknown[],
};
const open = () => render(<OtConsentDialog otRequestId="ot-1" onClose={vi.fn()} />);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.data = DATA;
});

describe('OtConsentDialog', () => {
  it('saves an agreement only once ticked and signed', async () => {
    open();
    expect(screen.getByText('Bleeding and infection can happen.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'I agree' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save consent' }));
    expect(await screen.findByText('Tick this to agree')).toBeInTheDocument();
    expect(screen.getByText('Signature is required')).toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'draw' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save consent' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.save.mock.calls[0][0]).toMatchObject({
      formId: 'form-1', formVersion: 2, decision: 'agreed', signedByName: 'Sample Patient', signedByRelation: 'Self',
      data: { name: 'Sample Patient', understood: true, sign: 'data:image/png;base64,AAAA' },
    });
  });

  it('saves a refusal with a reason, without needing the form filled', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'I refuse' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save refusal' }));
    expect(await screen.findByText('Enter the reason for refusing')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Reason for refusing *'), { target: { value: 'Wants a second opinion' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save refusal' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.save.mock.calls[0][0]).toMatchObject({ decision: 'refused', refusalReason: 'Wants a second opinion' });
  });

  it('asks for the name when a relative signs', () => {
    open();
    fireEvent.change(screen.getByLabelText('Who is signing?'), { target: { value: 'Spouse' } });
    expect(screen.getByLabelText('Name of the person signing')).toHaveValue('');
  });

  it('shows the signed record, and lets the patient change their decision', () => {
    mocks.data = {
      ...DATA,
      records: [
        {
          id: 'c-1', decision: 'refused', refusalReason: 'Afraid', signedByName: 'Sample Patient', signedByRelation: 'Self',
          procedureName: 'Appendectomy', formVersion: 2, formSnapshot: SCHEMA, data: { sign: 'data:image/png;base64,AAAA' },
          createdAt: '2026-12-15T06:00:00.000Z',
        },
      ],
    };
    open();
    expect(screen.getByText('Reason: Afraid')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Signature' })).toBeInTheDocument();
    expect(screen.getByText('Bleeding and infection can happen.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Patient changed their decision' }));
    expect(screen.getByRole('button', { name: 'I agree' })).toBeInTheDocument();
  });

  it('says what to do when the admin has not chosen a form', () => {
    mocks.data = { ...DATA, form: null };
    open();
    expect(screen.getByRole('alert')).toHaveTextContent(/No OT consent form is set/);
  });
});

describe('OtConsentBadge', () => {
  it('shows pending only while consent can still be taken', () => {
    const { rerender, container } = render(<OtConsentBadge consent={null} status="scheduled" />);
    expect(screen.getByText('Consent pending')).toBeInTheDocument();
    rerender(<OtConsentBadge consent={null} status="completed" />);
    expect(container).toBeEmptyDOMElement();
  });
});
