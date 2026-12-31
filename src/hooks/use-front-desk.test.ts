import { describe, it, expect, vi, beforeEach } from 'vitest';

const apiPost = vi.fn();
const apiPatch = vi.fn();
const apiGet = vi.fn();
vi.mock('@/lib/api', () => ({
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: (...a: unknown[]) => apiPatch(...a),
}));

import { checkInAppointment, issueToken, needsToken, summariseDues, type DeskAppointment, type DeskBill } from './use-front-desk';

const bill = (over: Partial<DeskBill>): DeskBill => ({
  id: 'b',
  billNumber: 'B-1',
  billDate: '2026-12-01',
  createdAt: '2026-12-01',
  status: 'pending',
  totalAmount: 0,
  amountPaid: 0,
  balanceDue: 0,
  admissionId: null,
  ...over,
});

const apt = (over: Partial<DeskAppointment> = {}): DeskAppointment => ({
  id: 'a1',
  appointmentDate: '2026-12-09',
  startTime: '10:30',
  status: 'booked',
  queueTokens: [],
  ...over,
});

describe('summariseDues', () => {
  it('adds up what is owed on issued bills, as the cash counter does', () => {
    const d = summariseDues([
      bill({ id: '1', status: 'pending', balanceDue: 700 }),
      bill({ id: '2', status: 'partially_paid', balanceDue: 500.5 }),
      bill({ id: '3', status: 'paid', balanceDue: 0 }),
      bill({ id: '4', status: 'draft', balanceDue: 900 }),
      bill({ id: '5', status: 'cancelled', balanceDue: 300 }),
    ]);
    expect(d.outstanding).toBe(1200.5);
    expect(d.unpaid.map((b) => b.id)).toEqual(['1', '2']);
  });

  // A draft has not been handed to anyone yet, so it is not owed.
  it('keeps drafts apart and out of the total', () => {
    const d = summariseDues([bill({ id: 'd', status: 'draft', balanceDue: 900 })]);
    expect(d.outstanding).toBe(0);
    expect(d.drafts).toHaveLength(1);
    expect(d.issued).toHaveLength(0);
  });

  it('lists every bill that can be printed', () => {
    const d = summariseDues([
      bill({ id: '1', status: 'paid' }),
      bill({ id: '2', status: 'pending', balanceDue: 1 }),
      bill({ id: '3', status: 'draft' }),
      bill({ id: '4', status: 'cancelled' }),
    ]);
    expect(d.issued.map((b) => b.id)).toEqual(['1', '2']);
  });
});

describe('needsToken', () => {
  it('is true for a booking with no token, or one not yet checked in', () => {
    expect(needsToken(apt())).toBe(true);
    expect(needsToken(apt({ status: 'confirmed', queueTokens: [{ tokenNumber: '004' }] }))).toBe(true);
  });

  it('is false once they have a token and are checked in, or the visit is over', () => {
    expect(needsToken(apt({ status: 'checked_in', queueTokens: [{ tokenNumber: '004' }] }))).toBe(false);
    expect(needsToken(apt({ status: 'completed' }))).toBe(false);
    expect(needsToken(apt({ status: 'cancelled' }))).toBe(false);
  });
});

describe('issueToken', () => {
  beforeEach(() => {
    apiPost.mockReset();
    apiPatch.mockReset();
    apiPatch.mockResolvedValue({ data: {} });
  });

  // The server allows one step at a time: booked → confirmed → checked_in.
  it('issues the token, then confirms and checks the patient in', async () => {
    apiPost.mockResolvedValue({ data: { tokenNumber: '007' } });

    const r = await issueToken(apt({ status: 'booked' }));

    expect(apiPost).toHaveBeenCalledWith('/appointments/a1/queue');
    expect(apiPatch.mock.calls).toEqual([
      ['/appointments/a1/status', { status: 'confirmed' }],
      ['/appointments/a1/status', { status: 'checked_in' }],
    ]);
    expect(r).toMatchObject({ tokenNumber: '007', alreadyHadToken: false, checkedIn: true });
  });

  it('does not ask for a second token, and only checks in', async () => {
    const r = await issueToken(apt({ status: 'confirmed', queueTokens: [{ tokenNumber: '004' }] }));
    expect(apiPost).not.toHaveBeenCalled();
    expect(apiPatch.mock.calls).toEqual([['/appointments/a1/status', { status: 'checked_in' }]]);
    expect(r).toMatchObject({ tokenNumber: '004', alreadyHadToken: true, checkedIn: true });
  });

  it('carries on when another counter issued the token a moment ago', async () => {
    apiPost.mockRejectedValue({ response: { status: 409 } });
    const r = await issueToken(apt({ status: 'confirmed' }));
    expect(apiPatch).toHaveBeenCalledWith('/appointments/a1/status', { status: 'checked_in' });
    expect(r.checkedIn).toBe(true);
  });

  it('stops on any other token error', async () => {
    apiPost.mockRejectedValue({ response: { status: 500 } });
    await expect(issueToken(apt())).rejects.toEqual({ response: { status: 500 } });
    expect(apiPatch).not.toHaveBeenCalled();
  });

  it('reports a failed check-in without losing the token', async () => {
    apiPost.mockResolvedValue({ data: { tokenNumber: '008' } });
    apiPatch.mockRejectedValue(new Error('Cannot transition'));
    const r = await issueToken(apt({ status: 'booked' }));
    expect(r.tokenNumber).toBe('008');
    expect(r.checkedIn).toBe(false);
    expect(r.checkInError).toBeInstanceOf(Error);
  });

  it('checks nobody in twice', async () => {
    apiPost.mockResolvedValue({ data: { tokenNumber: '009' } });
    const r = await issueToken(apt({ status: 'checked_in' }));
    expect(apiPatch).not.toHaveBeenCalled();
    expect(r.checkedIn).toBe(true);
  });
});

describe('checkInAppointment (walk-in, after billing)', () => {
  beforeEach(() => {
    apiGet.mockReset();
    apiPatch.mockReset();
    apiPatch.mockResolvedValue({});
  });

  it('checks in a paid walk-in from confirmed', async () => {
    apiGet.mockResolvedValue({ data: { status: 'confirmed' } });
    await expect(checkInAppointment('a1', 'booked')).resolves.toBe('checked_in');
    expect(apiPatch.mock.calls).toEqual([['/appointments/a1/status', { status: 'checked_in' }]]);
  });

  it('steps an unpaid walk-in through confirmed, never booked → checked in', async () => {
    apiGet.mockResolvedValue({ data: { status: 'booked' } });
    await checkInAppointment('a1');
    expect(apiPatch.mock.calls.map((c) => c[1].status)).toEqual(['confirmed', 'checked_in']);
  });

  it('leaves an appointment that is already checked in alone', async () => {
    apiGet.mockResolvedValue({ data: { status: 'checked_in' } });
    await checkInAppointment('a1');
    expect(apiPatch).not.toHaveBeenCalled();
  });
});
