import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { initialsOf, matchLabel, patientFacts, REGISTER_NEW_PATIENT_HREF } from './patient-match';

// Gap 031: how a search result says why it matched, and the facts that tell
// two people of one name apart.

describe('matchLabel', () => {
  it('flags a spelling match so the desk checks before choosing', () => {
    expect(matchLabel('similar_name')).toMatchObject({ text: 'Similar name', tone: 'amber' });
  });

  it('names the old MRN a merged record was found by', () => {
    expect(matchLabel('old_mrn', 'MRN-20261209-0009')).toMatchObject({ text: 'Old MRN MRN-20261209-0009', tone: 'blue' });
    expect(matchLabel('old_mrn', null)?.text).toBe('Old MRN');
  });

  it('marks an ABHA match', () => {
    expect(matchLabel('abha')).toMatchObject({ text: 'ABHA match', tone: 'green' });
  });

  it('says nothing when the row already shows why it matched', () => {
    for (const by of ['mrn', 'phone', 'name', 'other', undefined, null] as const) {
      expect(matchLabel(by)).toBeNull();
    }
  });
});

describe('patientFacts', () => {
  beforeAll(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00'));
  });
  afterAll(() => vi.useRealTimers());

  const p = { dateOfBirth: '1992-05-01', gender: 'female', phone: '9810028002', lastVisitAt: '2026-11-09T10:00:00Z' };

  it('gives age, gender, phone and last visit', () => {
    const facts = patientFacts(p);
    expect(facts).toMatch(/^34 \D+ · Female · 9810028002 · Last visit /);
    expect(facts).toContain('09');
  });

  it('leaves out the phone and last visit when asked', () => {
    expect(patientFacts(p, { phone: false, lastVisit: false })).toMatch(/^34 \D+ · Female$/);
  });

  it('says when a patient has never visited', () => {
    expect(patientFacts({ gender: 'male' })).toBe('Male · No visits yet');
  });

  it('reads underscores as spaces', () => {
    expect(patientFacts({ gender: 'prefer_not_to_say' }, { lastVisit: false })).toBe('Prefer not to say');
  });
});

describe('initialsOf', () => {
  it('uses the first letters of the names', () => {
    expect(initialsOf({ firstName: 'priya', lastName: 'verma' })).toBe('PV');
    expect(initialsOf({ firstName: 'Mohan' })).toBe('M');
    expect(initialsOf({})).toBe('?');
  });
});

it('opens the desk with the registration form', () => {
  expect(REGISTER_NEW_PATIENT_HREF).toBe('/hospital/front-desk?register=1');
});
