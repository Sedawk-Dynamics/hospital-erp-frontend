import { describe, it, expect } from 'vitest';
import { toPatientUpdate } from './patient-detail-dialog';

// What the edit form holds for a patient registered with only the basics.
const basics = {
  firstName: 'Vikram',
  lastName: 'Nair',
  gender: 'male' as const,
  dateOfBirth: '1990-01-01',
  phone: '9810028005',
  email: '',
  bloodGroup: '',
  maritalStatus: '',
  address: '',
  city: '',
  state: '',
  zipCode: '',
  country: '',
  nationality: '',
  occupation: '',
  religion: '',
  abhaNumber: '',
  nationalId: '',
  referredBy: '',
  notes: '',
};

describe('toPatientUpdate', () => {
  it('clears a blank blood group and marital status with null, which the server accepts', () => {
    const payload = toPatientUpdate(basics);
    expect(payload.bloodGroup).toBeNull();
    expect(payload.maritalStatus).toBeNull();
  });

  it('sends a blank text box as null so the field is cleared, not saved as ""', () => {
    const payload = toPatientUpdate({ ...basics, city: '   ' });
    expect(payload.city).toBeNull();
    expect(payload.address).toBeNull();
    expect(payload.nationalId).toBeNull();
  });

  it('keeps a blank email as "", the only empty value the server takes for it', () => {
    expect(toPatientUpdate(basics).email).toBe('');
  });

  it('leaves out a blank date of birth, which the server cannot clear', () => {
    const payload = toPatientUpdate({ ...basics, dateOfBirth: '' });
    expect(payload).not.toHaveProperty('dateOfBirth');
  });

  it('passes filled-in values through unchanged', () => {
    const payload = toPatientUpdate({
      ...basics,
      bloodGroup: 'O+',
      maritalStatus: 'married',
      city: 'Dehradun',
      email: 'vikram@example.com',
    });
    expect(payload).toMatchObject({
      firstName: 'Vikram',
      lastName: 'Nair',
      gender: 'male',
      dateOfBirth: '1990-01-01',
      phone: '9810028005',
      bloodGroup: 'O+',
      maritalStatus: 'married',
      city: 'Dehradun',
      email: 'vikram@example.com',
    });
  });
});
