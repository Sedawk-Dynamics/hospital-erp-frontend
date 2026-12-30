import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ rooms: undefined as unknown, book: vi.fn(), refetch: vi.fn(), params: vi.fn() }));
vi.mock('@/hooks/use-ot', () => ({
  useEmergencyRooms: (p: unknown) => {
    mocks.params(p);
    return { data: mocks.rooms, isError: false, refetch: mocks.refetch };
  },
  useBookEmergencyOt: () => ({ mutate: mocks.book, isPending: false }),
}));
vi.mock('@/hooks/use-hospital', () => ({
  useDoctorsList: () => ({
    data: [
      { id: 'd-me', userId: 'me', user: { id: 'me', firstName: 'Asha', lastName: 'Rao' } },
      { id: 'd-an', userId: 'u2', user: { id: 'u2', firstName: 'Ravi', lastName: 'K' } },
    ],
  }),
}));
const admission = (id: string, firstName: string, admissionType: string) => ({
  id, patientId: `p-${id}`, admissionType, patient: { id: `p-${id}`, firstName, lastName: 'X' },
});
vi.mock('@/hooks/use-clinical', () => ({
  useAdmissions: () => ({ data: { data: [admission('1', 'Ward', 'ip'), admission('2', 'Urgent', 'emergency')] }, isLoading: false }),
}));
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { id: 'me' } }),
}));

import { EmergencyOtButton } from './emergency-ot-dialog';

const room = (id: string, state: string, problems: string[] = []) => ({ id, name: `Room ${id}`, location: null, state, problems });
const open = (rooms: object[], people: object[] = []) => {
  mocks.rooms = { durationMinutes: 60, rooms, people };
  render(<EmergencyOtButton />);
  fireEvent.click(screen.getByRole('button', { name: 'Emergency OT' }));
};
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fill = () => {
  fireEvent.click(screen.getByRole('button', { name: /Urgent X/ }));
  type(/Surgery \*/, 'Appendectomy');
  type(/Anaesthetist/, 'd-an');
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Book now' }));

beforeEach(() => vi.clearAllMocks());

describe('EmergencyOtDialog', () => {
  it('books the first free room and says what happens next', () => {
    open([room('b', 'free'), room('a', 'reason', ['busy'])]);
    // Emergency admissions come first, and the surgeon cannot give anaesthesia.
    expect(screen.getAllByRole('button', { name: / X/ })[0]).toHaveTextContent('Urgent X');
    expect(screen.queryByRole('option', { name: /Asha/ })).not.toBeInTheDocument();
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose the patient');
    fill();
    mocks.book.mockImplementation((_v, o) =>
      o.onSuccess({ procedureName: 'Appendectomy', ot: { name: 'Room b' }, scheduledStartTime: '14:05', patient: { firstName: 'Urgent', lastName: 'X' } }),
    );
    submit();
    expect(mocks.book.mock.calls[0][0]).toEqual({
      patientId: 'p-2', surgeryName: 'Appendectomy', anaesthetistId: 'd-an', otId: 'b', durationMinutes: undefined, reason: undefined,
    });
    expect(screen.getByText('What happens next')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Book now' })).not.toBeInTheDocument();
  });

  it('takes a busy room only with a reason, and never a running one', () => {
    open([room('a', 'reason', ['Hernia repair 10:00']), room('c', 'unavailable', ['running now'])]);
    fill();
    expect(screen.getByText(/No room is free now/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Room c/ })).toBeDisabled();
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose an OT room');
    fireEvent.click(screen.getByRole('radio', { name: /Room a/ }));
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Write why');
    type(/Why can this not wait/, 'Internal bleeding');
    submit();
    expect(mocks.book.mock.calls[0][0]).toMatchObject({ otId: 'a', reason: 'Internal bleeding' });
  });

  it('asks for a reason when a doctor is busy', () => {
    open([room('b', 'free')], [{ message: 'Dr. Ravi is already in surgery', blocked: false }]);
    expect(screen.getByLabelText(/Why can this not wait/)).toBeInTheDocument();
  });

  it('cannot book when this patient already has an emergency surgery', () => {
    open([room('b', 'free')], [{ message: 'This patient already has Appendectomy', blocked: true }]);
    expect(screen.getByRole('button', { name: 'Book now' })).toBeDisabled();
  });

  it('checks the rooms again when the booking is refused', () => {
    open([room('b', 'free')]);
    fill();
    mocks.book.mockImplementation((_v, o) => o.onError({ response: { data: { message: 'Room b is already booked' } } }));
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Room b is already booked');
    expect(mocks.refetch).toHaveBeenCalled();
  });
});
