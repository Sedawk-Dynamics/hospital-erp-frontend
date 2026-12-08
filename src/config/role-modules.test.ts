import { describe, it, expect } from 'vitest';
import { canOpenModule, getModulesForRole, getAutoRouteForRole, getRolePortalLabel } from './role-modules';

// Gap 178/179: Front Desk could open the Counsellor portal by URL.
describe('canOpenModule', () => {
  it('lets only Counsellor and hospital admins into the Counsellor portal', () => {
    expect(canOpenModule('front_desk', 'counsellor')).toBe(false);
    expect(canOpenModule('Front Desk', 'counsellor')).toBe(false);
    expect(canOpenModule('pharmacist', 'counsellor')).toBe(false);
    expect(canOpenModule(undefined, 'counsellor')).toBe(false);
    expect(canOpenModule('counsellor', 'counsellor')).toBe(true);
    expect(canOpenModule('admin', 'counsellor')).toBe(true);
    expect(canOpenModule('super_admin', 'counsellor')).toBe(true);
  });

  it('leaves portals without an allowlist open as before', () => {
    expect(canOpenModule('front_desk', 'hospital')).toBe(true);
    expect(canOpenModule('doctor', 'hospital')).toBe(true);
  });

  it('does not offer the Counsellor portal to an unmapped role', () => {
    expect(getModulesForRole('some_custom_role')).not.toContain('counsellor');
    expect(getModulesForRole('admin')).toContain('counsellor');
    expect(getModulesForRole('counsellor')).toEqual(['counsellor']);
  });
});

// Gap #002: the Hospital Manager runs one hospital with the admin's screens.
describe('the Hospital Manager', () => {
  it('gets the same modules and portals as the hospital admin', () => {
    expect(getModulesForRole('hospital_manager')).toEqual(getModulesForRole('admin'));
    expect(canOpenModule('hospital_manager', 'counsellor')).toBe(true);
    expect(getAutoRouteForRole('hospital_manager')).toBe(getAutoRouteForRole('admin'));
  });

  it('is labelled as the Hospital Manager, not the admin', () => {
    expect(getRolePortalLabel('hospital_manager')).toBe('Hospital Manager Portal');
  });
});
