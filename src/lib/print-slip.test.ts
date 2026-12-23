import { describe, it, expect } from 'vitest';
import { buildTokenSlipHtml } from './print-slip';

describe('buildTokenSlipHtml', () => {
  const slip = {
    hospitalName: 'City Care Hospital',
    tokenNumber: '007',
    patientName: 'Asha Menon',
    mrn: 'MRN-0001',
    doctorName: 'Dr. Anil Rao',
    date: '09/12/2026',
    time: '10:30',
  };

  it('puts the token, patient, doctor and time on the slip', () => {
    const html = buildTokenSlipHtml(slip);
    expect(html).toContain('<div class="token">007</div>');
    expect(html).toContain('City Care Hospital');
    expect(html).toContain('Asha Menon');
    expect(html).toContain('MRN-0001');
    expect(html).toContain('Dr. Anil Rao');
    expect(html).toContain('10:30');
  });

  it('leaves out rows it has nothing for', () => {
    const html = buildTokenSlipHtml({ ...slip, mrn: null, doctorName: null, time: null });
    expect(html).not.toContain('<th>MRN</th>');
    expect(html).not.toContain('<th>Doctor</th>');
    expect(html).not.toContain('<th>Time</th>');
  });

  // Names come from what was typed at registration.
  it('escapes what it prints, so a name cannot inject markup', () => {
    const html = buildTokenSlipHtml({ ...slip, patientName: '<img src=x onerror=alert(1)>' });
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});
