import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SelfRegistrationForm, missingAnswers, type PublicFormConfig } from './self-registration-form';
import type { FieldSettings } from '@/hooks/use-self-registration';

// Item 025: the QR self-registration form — spec tests 5 and 6.

const FIELDS: FieldSettings = {
  dateOfBirth: 'optional',
  email: 'hidden',
  address: 'hidden',
  bloodGroup: 'hidden',
  idProof: 'optional',
  abhaNumber: 'hidden',
  consent: 'required',
  insurance: 'hidden',
};
const config = (fields: Partial<FieldSettings> = {}): PublicFormConfig => ({
  hospitalName: 'Akshit Hospital',
  fields: { ...FIELDS, ...fields },
  consentText: 'I agree to be registered.',
});

const json = (status: number, body: unknown) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

async function fillBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('First name'), 'Anil');
  await user.type(screen.getByLabelText('Last name'), 'Kumar');
  await user.selectOptions(screen.getByLabelText('Gender'), 'male');
  await user.type(screen.getByLabelText('Mobile number'), '9999012152');
  await user.click(screen.getByLabelText('I give my consent'));
}

describe('SelfRegistrationForm', () => {
  it('ID proof made required: the patient cannot go on without it, and no code is sent (test 6)', async () => {
    const user = userEvent.setup();
    render(<SelfRegistrationForm config={config({ idProof: 'required' })} slug="akshit" />);
    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: /send code/i }));
    expect(await screen.findByText('Choose your ID proof and enter its number')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a wrong code shows the error and no UHID (test 5)', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockReturnValueOnce(json(200, { data: { channel: 'fixed', sentTo: '+91******2152', expiresInSeconds: 300 } }))
      .mockReturnValueOnce(json(400, { message: 'The code is wrong. 4 attempts left.', code: 'OTP_INVALID' }));
    render(<SelfRegistrationForm config={config()} slug="akshit" />);
    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: /send code/i }));
    await user.type(await screen.findByLabelText('Verification code'), '000000');
    await user.click(screen.getByRole('button', { name: /confirm and register/i }));
    expect(await screen.findByText('The code is wrong. 4 attempts left.')).toBeTruthy();
    expect(screen.queryByTestId('self-reg-uhid')).toBeNull();
  });

  it('the right code shows the UHID and an app download, with no booking (test 5)', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockReturnValueOnce(json(200, { data: { channel: 'fixed', sentTo: '+91******2152', expiresInSeconds: 300 } }))
      .mockReturnValueOnce(json(201, { data: { mrn: 'MRN-20261226-0001', name: 'Anil Kumar', hospitalName: 'Akshit Hospital' } }));
    render(<SelfRegistrationForm config={config()} slug="akshit" />);
    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: /send code/i }));
    await user.type(await screen.findByLabelText('Verification code'), '123123');
    await user.click(screen.getByRole('button', { name: /confirm and register/i }));

    expect((await screen.findByTestId('self-reg-uhid')).textContent).toBe('MRN-20261226-0001');
    expect(screen.getByText(/download the patient app/i)).toBeTruthy();
    expect(screen.queryByText(/book/i)).toBeNull();

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toMatch(/\/self-registration\/public\/akshit\/register$/);
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toMatchObject({ phone: '9999012152', otp: '123123', firstName: 'Anil', consent: true });
    // Hidden fields are not sent at all.
    expect(body).not.toHaveProperty('email');
  });

  it('a field error from the server goes back to the details step', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockReturnValueOnce(json(200, { data: { channel: 'fixed', sentTo: '', expiresInSeconds: 300 } }))
      .mockReturnValueOnce(json(400, { message: 'Some details are missing or wrong', code: 'VALIDATION_ERROR', details: { fields: { dateOfBirth: 'Date of birth cannot be in the future' } } }));
    render(<SelfRegistrationForm config={config()} slug="akshit" />);
    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: /send code/i }));
    await user.type(await screen.findByLabelText('Verification code'), '123123');
    await user.click(screen.getByRole('button', { name: /confirm and register/i }));
    await waitFor(() => expect(screen.getByText('Date of birth cannot be in the future')).toBeTruthy());
    expect(screen.getByLabelText('First name')).toBeTruthy();
  });

  it('the preview never sends anything', async () => {
    const user = userEvent.setup();
    render(<SelfRegistrationForm config={config()} mode="preview" />);
    expect((screen.getByRole('button', { name: /send code/i }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText('First name'), 'Anil');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Email')).toBeNull();
  });

  it('missingAnswers follows each setting', () => {
    const blank = {
      firstName: 'A', lastName: 'B', gender: 'male', phone: '9999012152', dateOfBirth: '', email: '', address: '', city: '',
      state: '', zipCode: '', bloodGroup: '', idProofType: '', idProofNumber: '', abhaNumber: '', consent: false,
      insuranceCompany: '', insurancePolicyNumber: '',
    };
    expect(Object.keys(missingAnswers({ ...FIELDS, email: 'required', consent: 'optional' }, blank))).toEqual(['email']);
  });
});
