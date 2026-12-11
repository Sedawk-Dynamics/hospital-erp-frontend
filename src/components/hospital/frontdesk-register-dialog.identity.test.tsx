import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Item 025: ID proof, ABHA, consent and insurance at registration, and the
// next steps offered once the patient is on file.

vi.mock('@/hooks/use-hospital', () => ({
  usePatientSearch: () => ({ data: [], isLoading: false }),
  useDoctorsList: () => ({ data: [], isLoading: false }),
  useAvailableSlots: () => ({ data: [], isLoading: false }),
}));

const apiPost = vi.fn();
const apiGet = vi.fn();
vi.mock('@/lib/api', () => ({
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    error: (...a: unknown[]) => toastError(...a),
    success: (...a: unknown[]) => toastSuccess(...a),
  },
}));

import { FrontDeskRegisterDialog } from './frontdesk-register-dialog';

function renderDialog(props: { onOpenChange?: (open: boolean) => void; offerBookingAfterRegister?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FrontDeskRegisterDialog open onOpenChange={props.onOpenChange ?? vi.fn()} initialMode="new"
        offerBookingAfterRegister={props.offerBookingAfterRegister} />
    </QueryClientProvider>,
  );
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/first name/i), 'Asha');
  await user.type(screen.getByLabelText(/last name/i), 'Menon');
  await user.type(screen.getByLabelText(/phone/i), '9876543210');
}

const consentBox = () => screen.getByRole('checkbox', { name: /^consent/i });
const submit = () => screen.getByRole('button', { name: /register patient/i });

describe('FrontDeskRegisterDialog — identity, consent and next steps', () => {
  beforeEach(() => {
    apiPost.mockReset();
    apiGet.mockReset();
    toastError.mockReset();
    toastSuccess.mockReset();
    apiGet.mockResolvedValue({ data: [] });
  });

  it('will not register without the patient’s consent', async () => {
    const user = userEvent.setup({ delay: null });
    renderDialog();
    await fillRequired(user);

    await user.click(submit());

    expect(await screen.findByText(/has to agree before they are registered/i)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('needs a guardian’s name when a guardian consents', async () => {
    const user = userEvent.setup({ delay: null });
    renderDialog();
    await fillRequired(user);
    await user.click(consentBox());
    await user.click(screen.getByRole('radio', { name: /a guardian/i }));

    await user.click(submit());

    expect(await screen.findByText(/enter the guardian's name/i)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('groups the ABHA number as it is typed and sends it with the consent', async () => {
    const user = userEvent.setup({ delay: null });
    apiPost.mockResolvedValue({ data: { id: 'p1', mrn: 'MRN-1', firstName: 'Asha', lastName: 'Menon' } });
    renderDialog();
    await fillRequired(user);
    await user.type(screen.getByLabelText(/abha number/i), '12345678901234');
    expect(screen.getByLabelText(/abha number/i)).toHaveValue('12-3456-7890-1234');
    await user.click(consentBox());

    await user.click(submit());

    await waitFor(() => expect(apiPost).toHaveBeenCalled());
    expect(apiPost.mock.calls[0]![1]).toMatchObject({
      abhaNumber: '12-3456-7890-1234',
      consent: { givenBy: 'patient' },
    });
    expect(apiPost.mock.calls[0]![1]).not.toHaveProperty('insurance');
  });

  it('refuses an ABHA number that is too short, before sending anything', async () => {
    const user = userEvent.setup({ delay: null });
    renderDialog();
    await fillRequired(user);
    await user.type(screen.getByLabelText(/abha number/i), '1234');
    await user.click(consentBox());

    await user.click(submit());

    expect(await screen.findByText(/ABHA number must be 14 digits/i)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('asks for the policy details once the patient is marked as insured', async () => {
    const user = userEvent.setup({ delay: null });
    apiGet.mockImplementation(async (url: string) =>
      url === '/insurance/insurers' ? { data: [{ id: 'ins-1', name: 'Star Health' }], meta: {} } : { data: [] },
    );
    renderDialog();
    await fillRequired(user);
    await user.click(consentBox());
    await user.click(screen.getByRole('checkbox', { name: /has health insurance/i }));
    await screen.findByLabelText(/policy number/i);

    await user.click(submit());

    expect(await screen.findByText(/choose the insurance company/i)).toBeInTheDocument();
    expect(screen.getByText(/enter the policy number/i)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('puts an API refusal next to the field it is about', async () => {
    const user = userEvent.setup({ delay: null });
    apiPost.mockRejectedValue({
      response: {
        data: {
          code: 'ABHA_IN_USE',
          message: 'This ABHA number is already linked to a different patient on TRMS.',
          details: { field: 'abhaNumber' },
        },
      },
    });
    renderDialog();
    await fillRequired(user);
    await user.type(screen.getByLabelText(/abha number/i), '12345678901234');
    await user.click(consentBox());

    await user.click(submit());

    expect(await screen.findByText(/already linked to a different patient/i)).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/highlighted fields/));
  });

  // Two people cannot share an ABHA number, so the desk is not offered a way
  // to file a second record under it.
  it('offers no "register anyway" when the ABHA number matched', async () => {
    const user = userEvent.setup({ delay: null });
    apiPost.mockRejectedValue({
      response: {
        data: {
          code: 'DUPLICATE_PATIENT',
          message: 'ABHA number is already on a record here',
          details: {
            matchedOn: 'abha',
            canRegisterAnyway: false,
            patient: { id: 'p-old', mrn: 'MRN-OLD', firstName: 'Asha', lastName: 'Menon', dateOfBirth: null, gender: 'female', phone: null },
          },
        },
      },
    });
    renderDialog();
    await fillRequired(user);
    await user.click(consentBox());

    await user.click(submit());

    expect(await screen.findByText(/did you mean this patient\?/i)).toBeInTheDocument();
    expect(screen.getByText(/ABHA number is already on this patient’s file/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /register anyway/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /use this patient/i })).toBeInTheDocument();
  });

  it('offers to book the doctor right after registering, instead of closing', async () => {
    const user = userEvent.setup({ delay: null });
    apiPost.mockResolvedValue({
      data: { id: 'p1', mrn: 'MRN-20261209-0001', firstName: 'Asha', lastName: 'Menon', phone: '9876543210' },
    });
    renderDialog();
    await fillRequired(user);
    await user.click(consentBox());

    await user.click(submit());

    expect(await screen.findByText(/asha menon is registered/i)).toBeInTheDocument();
    expect(screen.getByText(/MRN-20261209-0001/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /book a doctor/i }));

    // The booking step: doctor, time, then token and fee on the payment step.
    expect(await screen.findByText(/select doctor/i)).toBeInTheDocument();
  });

  // The in-patient list admits the patient next, not an OP booking.
  it('just closes after registering where booking is not the next step', async () => {
    const user = userEvent.setup({ delay: null });
    const onOpenChange = vi.fn();
    apiPost.mockResolvedValue({ data: { id: 'p1', mrn: 'MRN-1', firstName: 'Asha', lastName: 'Menon' } });
    renderDialog({ onOpenChange, offerBookingAfterRegister: false });
    await fillRequired(user);
    await user.click(consentBox());

    await user.click(submit());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(screen.queryByRole('button', { name: /book a doctor/i })).not.toBeInTheDocument();
  });
});
