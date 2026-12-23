import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ check: undefined as unknown, update: vi.fn(), refetch: vi.fn() }));
vi.mock('@/hooks/use-ot', () => ({
  useOtStartCheck: () => ({ data: mocks.check, isError: false, refetch: mocks.refetch }),
  useUpdateOTRequest: () => ({ mutate: mocks.update, isPending: false }),
}));
vi.mock('@/hooks/use-hospital', () => ({
  useDoctorsList: () => ({
    data: ['Asha', 'Meera', 'Ravi'].map((firstName, i) => ({ id: `d-${i}`, user: { firstName, lastName: 'X' } })),
  }),
}));

import { StartSurgeryDialog } from './start-surgery-dialog';

const item = (key: string, state = 'ok') => ({ key, state, message: `${key} ${state}` });
const open = (items: object[], early = false) => {
  mocks.check = { emergency: true, early, items };
  render(
    <StartSurgeryDialog
      request={{ id: 'ot-1', surgeryName: 'Appendectomy', scheduledDate: '2026-12-20', patient: { firstName: 'A', lastName: 'B' } } as never}
      onClose={vi.fn()}
    />,
  );
};
const button = () => screen.getByRole('button', { name: 'Start surgery' });
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const sent = () => mocks.update.mock.calls[0][0];

beforeEach(() => vi.clearAllMocks());

describe('StartSurgeryDialog', () => {
  it('starts when everything is ready', () => {
    open([item('consent'), item('anaesthesia'), item('labs')]);
    fireEvent.click(button());
    expect(sent()).toMatchObject({ id: 'ot-1', status: 'in_progress', startOverride: undefined });
  });

  it('cannot start while something is blocked, and asks for no reasons', () => {
    open([item('consent', 'reason'), item('anaesthesia', 'blocked'), item('labs')]);
    expect(button()).toBeDisabled();
    expect(screen.getByText('anaesthesia blocked')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('only warns when the samples of an emergency are not sent', () => {
    open([item('consent', 'reason'), item('anaesthesia'), item('labs', 'warn')]);
    expect(screen.getByText('Emergency approval')).toBeInTheDocument();
    expect(screen.queryByText('Consent')).not.toBeInTheDocument();
    expect(screen.getByText('labs warn')).toBeInTheDocument();
    expect(button()).toBeEnabled();
  });

  it('takes a reason and two different doctors for an emergency without consent', () => {
    open([item('consent', 'reason'), item('anaesthesia'), item('labs')]);
    fireEvent.click(button());
    expect(screen.getByRole('alert')).toHaveTextContent('Write why this is an emergency');
    type(/Why is this an emergency/, 'Unconscious');
    type(/First doctor/, 'd-0');
    fireEvent.click(button());
    expect(screen.getByRole('alert')).toHaveTextContent('Choose two different doctors');
    // The first doctor is not offered again.
    expect((screen.getByLabelText(/Second doctor/) as HTMLSelectElement).options).toHaveLength(3);
    type(/Second doctor/, 'd-1');
    fireEvent.click(button());
    expect(sent().startOverride).toEqual({ consentReason: 'Unconscious', consentDoctorIds: ['d-0', 'd-1'] });
  });

  it('takes the surgeon\'s reason for going ahead although not fit', () => {
    open([item('consent'), item('anaesthesia', 'reason'), item('labs')]);
    type(/going ahead/, 'Internal bleeding');
    fireEvent.click(button());
    expect(sent().startOverride).toEqual({ notFitReason: 'Internal bleeding' });
  });

  it('confirms an early start, and checks again when the server refuses', async () => {
    open([item('consent'), item('anaesthesia'), item('labs')], true);
    fireEvent.click(button());
    expect(mocks.update).not.toHaveBeenCalled();
    mocks.update.mockImplementation((_v, o) => o.onError({ response: { data: { message: 'Consent was refused' } } }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(button());
    expect(sent().confirmEarly).toBe(true);
    expect(await screen.findByRole('alert')).toHaveTextContent('Consent was refused');
    expect(mocks.refetch).toHaveBeenCalled();
  });

  it('lets a surgery booked as planned be changed to an emergency', () => {
    mocks.check = { emergency: false, early: false, items: [item('consent', 'blocked'), item('anaesthesia'), item('labs')] };
    render(
      <StartSurgeryDialog
        request={{ id: 'ot-1', surgeryName: 'Knee', status: 'scheduled', priority: 'routine', patient: { firstName: 'A' } } as never}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Change to emergency' }));
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, it is an emergency' }));
    expect(sent()).toEqual({ id: 'ot-1', urgency: 'emergency' });
  });
});
