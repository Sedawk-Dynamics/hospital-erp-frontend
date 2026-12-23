import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  cases: [] as unknown[], data: undefined as unknown, error: undefined as unknown, draft: vi.fn(), submit: vi.fn(),
}));
vi.mock('@/hooks/use-ot-anaesthesia', () => ({
  useAnaesthesiaCases: () => ({ data: mocks.cases, isLoading: false, isError: false }),
  useAnaesthesiaReport: () => ({ data: mocks.data, isError: !!mocks.error, error: mocks.error }),
  useAnaesthesiaCheck: () => ({ data: mocks.data, isError: !!mocks.error, error: mocks.error }),
  useSaveAnaesthesiaDraft: () => ({ mutate: mocks.draft, isPending: false }),
  useSubmitAnaesthesiaCheck: () => ({ mutate: mocks.submit, isPending: false }),
}));
// The shared test setup drops the anchor; these tests check where it goes.
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

import { AnaesthesiaCaseList } from './anaesthesia-case-list';
import { AnaesthesiaCheckScreen, AnaesthesiaReportScreen } from './anaesthesia-check-screen';
import { AnaesthesiaStatus } from './anaesthesia-status';
import { notificationLink } from '@/hooks/use-notifications';

const CASE = {
  id: 'ot-1', status: 'scheduled', urgency: 'elective', procedureName: 'Appendectomy', surgeryType: null, preOpDiagnosis: null,
  notes: null, preferredDate: null, scheduledDate: '2026-12-20', scheduledStartTime: '10:00', scheduledEndTime: null, room: 'OT-1',
  surgeonName: 'Dr. Asha Rao', formType: 'full', canCheck: true, consent: null,
  patient: { id: 'p', mrn: 'M-1', firstName: 'Sample', lastName: 'Patient', dateOfBirth: null, gender: null, bloodGroup: null },
};
const row = (over: object) => ({ ...CASE, check: null, hasDraft: false, ...over });
const FORM = {
  version: 1,
  fields: [
    { id: 'a', key: 'allergies', type: 'text', label: 'Allergies', required: true },
    { id: 'p', key: 'pulse', type: 'number_unit', unit: '/min', label: 'Pulse', required: true },
  ],
};
const CHECK = {
  id: 'chk-1', procedureName: 'Appendectomy', formType: 'full', formSnapshot: FORM, data: { allergies: 'Penicillin', pulse: 88 },
  decision: 'not_fit', remarks: 'Chest infection', submittedAt: '2026-12-15T10:00:00Z', checkedBy: { id: 'u', firstName: 'Ravi', lastName: 'K' },
};
const DATA = {
  request: CASE, form: FORM, draft: null as unknown, prefill: { allergies: 'Penicillin' }, checks: [] as unknown[],
  record: { vital: null, allergies: [{ allergen: 'Penicillin', severity: null, reaction: null }], labs: [], pendingLabs: [{ name: 'CBC', sampleTaken: false }] },
};
const open = (data: object = DATA) => {
  mocks.data = data;
  return render(<AnaesthesiaCheckScreen otRequestId="ot-1" />);
};
const pulse = () => screen.getByRole('spinbutton');
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.error = undefined;
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

describe('My Anaesthesia Cases', () => {
  it('puts emergencies first and sorts cases into tabs', () => {
    mocks.cases = [
      row({ id: '1', procedureName: 'Hernia', scheduledDate: null }),
      row({ id: '2', procedureName: 'Knee' }),
      row({ id: '3', procedureName: 'Bowel', urgency: 'emergency', scheduledDate: null, hasDraft: true }),
      row({ id: '4', procedureName: 'Cataract', check: { decision: 'fit', submittedAt: '2026-12-15T10:00:00Z' } }),
      row({ id: '5', procedureName: 'Old case', status: 'completed', canCheck: false }),
    ];
    render(<AnaesthesiaCaseList />);
    const cards = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(cards.map((t) => ['Bowel', 'Knee', 'Hernia'].find((n) => t!.includes(n)))).toEqual(['Bowel', 'Knee', 'Hernia']);
    expect(screen.getByRole('link', { name: 'Continue check' })).toHaveAttribute('href', '/doctor/anaesthesia/3');
    fireEvent.click(screen.getByRole('tab', { name: 'Checked (1)' }));
    expect(screen.getByRole('link', { name: 'View check' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Past (1)' }));
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('opens the case from the alert', () => {
    const n = { referenceType: 'ot_anaesthesia_assigned', referenceId: 'ot-1' } as never;
    expect(notificationLink(n, ['doctor'])).toBe('/doctor/anaesthesia/ot-1');
  });
});

describe('Anaesthesia check', () => {
  it('shows the record, then submits only when complete', async () => {
    open();
    expect(screen.getByText(/CBC \(sample not taken\)/)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Penicillin')).toBeInTheDocument();
    click('Sign & authorize');
    expect(await screen.findByText('Please correct: Pulse')).toBeInTheDocument();
    fireEvent.change(pulse(), { target: { value: '72' } });
    click('Sign & authorize');
    expect(await screen.findByText(/Choose the clearance/)).toBeInTheDocument();
    click('Fitness deferred Not fit');
    click('Sign & authorize');
    expect(await screen.findByText('Write why the patient is not fit')).toBeInTheDocument();
    expect(mocks.submit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Why is the patient not fit/), { target: { value: 'Chest infection' } });
    click('Sign & authorize');
    await waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    expect(mocks.submit.mock.calls[0][0]).toEqual({
      data: { allergies: 'Penicillin', pulse: 72 }, decision: 'not_fit', remarks: 'Chest infection', previousCheckId: null,
    });
  });

  it('saves an unfinished draft and opens it again', () => {
    const { unmount } = open();
    click('Save draft');
    expect(mocks.draft.mock.calls[0][0]).toMatchObject({ data: { allergies: 'Penicillin', pulse: null }, decision: null });
    unmount();
    open({ ...DATA, draft: { data: { allergies: 'Latex', pulse: 90 }, decision: 'fit', remarks: null, updatedAt: '2026-12-15T10:00:00Z' } });
    expect(pulse()).toHaveValue(90);
    expect(screen.getByRole('button', { name: /Fully cleared/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('locks a submitted check, and checks again with fresh vitals', async () => {
    open({ ...DATA, checks: [CHECK] });
    expect(screen.getByText(/cannot be changed/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign & authorize' })).not.toBeInTheDocument();
    click('Check the patient again');
    expect(screen.getByDisplayValue('Penicillin')).toBeInTheDocument();
    expect(pulse()).toHaveValue(null);
    fireEvent.change(pulse(), { target: { value: '80' } });
    click('Fully cleared for surgery Fit');
    click('Sign & authorize');
    await waitFor(() => expect(mocks.submit.mock.calls[0][0]).toMatchObject({ previousCheckId: 'chk-1', decision: 'fit' }));
  });

  it('has no form once the surgery started, or for anyone else', () => {
    const { unmount } = open({ ...DATA, request: { ...CASE, canCheck: false }, checks: [CHECK] });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    unmount();
    mocks.error = { response: { data: { message: 'Only the anaesthetist on this surgery can open this check' } } };
    open(undefined as never);
    expect(screen.getByRole('alert')).toHaveTextContent(/Only the anaesthetist/);
  });
});

describe('PAC layout', () => {
  it('draws section boxes, the booked case and who signs', () => {
    const fields = [
      { id: 's', key: 's_status', type: 'section', label: 'Section 1: Status' },
      { id: 'c', key: 'fasting_clear', type: 'number_unit', unit: 'hours', label: 'Clear liquids', width: 'quarter' },
    ];
    open({
      ...DATA, form: { version: 2, fields }, prefill: {},
      request: { ...CASE, anaesthetist: { name: 'Dr. Ravi K', registrationNumber: null } },
    });
    const box = screen.getByRole('region', { name: 'Section 1: Status' });
    expect(box).toHaveTextContent('Appendectomy');
    expect(box).toHaveTextContent('Planned');
    expect(screen.getByText('Dr. Ravi K')).toBeInTheDocument();
    expect(screen.getByText('Not in your doctor profile')).toBeInTheDocument();
    fireEvent.change(pulse(), { target: { value: '3' } });
    expect(screen.getByText('3h fluid / – solid')).toBeInTheDocument();
    click('Cleared with high-risk consent Fit with high risk');
    expect(box).toHaveTextContent('Cleared with high-risk consent (not signed)');
  });
});

describe('Report for the surgeon', () => {
  const summary = { submittedAt: '2026-12-15T10:00:00Z' };
  const show = (anaesthesia: object | null, status = 'scheduled', hasAnaesthetist = true) =>
    render(
      <AnaesthesiaStatus otRequestId="ot-1" anaesthesia={anaesthesia as never} status={status} hasAnaesthetist={hasAnaesthetist} />,
    );

  it('gives the link only to those who may read it', () => {
    const { unmount } = show({ ...summary, status: 'cleared', canRead: true, decision: 'fit_high_risk' });
    expect(screen.getByText(/Fit with high risk/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read report' })).toHaveAttribute('href', '/doctor/anaesthesia-report/ot-1');
    unmount();
    show({ ...summary, status: 'not_cleared', canRead: false });
    expect(screen.getByText('Anaesthesia: Not cleared')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says what is still missing', () => {
    const { rerender } = show(null);
    expect(screen.getByText('Anaesthesia check pending')).toBeInTheDocument();
    rerender(<AnaesthesiaStatus otRequestId="ot-1" status="scheduled" hasAnaesthetist={false} />);
    expect(screen.getByText('No anaesthetist')).toBeInTheDocument();
    rerender(<AnaesthesiaStatus otRequestId="ot-1" status="completed" hasAnaesthetist />);
    expect(screen.queryByText(/naesth/)).not.toBeInTheDocument();
  });

  it('shows the latest report read only, and opens from the alert', () => {
    mocks.data = { request: CASE, checks: [{ ...CHECK, id: 'new', decision: 'fit', remarks: null }, CHECK] };
    render(<AnaesthesiaReportScreen otRequestId="ot-1" />);
    expect(screen.getAllByText(/Submitted by Dr. Ravi K/)).toHaveLength(2);
    expect(screen.getByText(/Earlier check/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    const n = { referenceType: 'ot_anaesthesia_report', referenceId: 'ot-1' } as never;
    expect(notificationLink(n, ['doctor'])).toBe('/doctor/anaesthesia-report/ot-1');
  });
});
