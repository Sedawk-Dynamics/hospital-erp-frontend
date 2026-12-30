import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Gap #002: an owner adds a hospital on their own; no approval step.

const mutateAsync = vi.fn();
vi.mock('@/hooks/use-hospitals', () => ({ useCreateHospital: () => ({ mutateAsync, isPending: false }) }));

import { AddHospitalDialog } from './add-hospital-dialog';

const onCreated = vi.fn();
const onOpenChange = vi.fn();
const open = (props: Partial<Parameters<typeof AddHospitalDialog>[0]> = {}) =>
  render(<AddHospitalDialog open onOpenChange={onOpenChange} onCreated={onCreated} current={1} max={3} {...props} />);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('add hospital dialog', () => {
  it('says it is live at once and which hospital of the plan it will be', () => {
    open();
    expect(screen.getByText(/no approval is needed\. This will be hospital 2 of the 3 your plan allows\./)).toBeInTheDocument();
  });

  it('sends only what was filled in, trimmed, and hands back the new hospital', async () => {
    const created = { id: 't-new', name: 'Kunal Hospital', hospitalCode: 'QS3Z9E' };
    mutateAsync.mockResolvedValue(created);
    const user = userEvent.setup();
    open();

    await user.type(screen.getByLabelText('Hospital name *'), '  Kunal Hospital ');
    await user.type(screen.getByLabelText('City'), 'Dehradun');
    await user.type(screen.getByLabelText('HFR ID'), 'IN0510000123');
    await user.click(screen.getByRole('button', { name: 'Add hospital' }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ name: 'Kunal Hospital', city: 'Dehradun', country: 'India', hfrId: 'IN0510000123' }),
    );
    expect(onCreated).toHaveBeenCalledWith(created);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('asks for a name before sending', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: 'Add hospital' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the hospital name');
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('refuses a malformed email, which the server would reject', async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByLabelText('Hospital name *'), 'Kunal Hospital');
    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Add hospital' }));
    expect(screen.getByRole('alert')).toHaveTextContent('valid email address');
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('shows the server\'s reason, with the way to upgrade when the plan is full', async () => {
    mutateAsync.mockRejectedValue({
      response: { data: { code: 'HOSPITAL_LIMIT_REACHED', message: 'Hospital limit reached. Your plan allows up to 3 hospitals. Upgrade your plan to add more.' } },
    });
    const user = userEvent.setup();
    open();
    await user.type(screen.getByLabelText('Hospital name *'), 'Fourth Hospital');
    await user.click(screen.getByRole('button', { name: 'Add hospital' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Hospital limit reached');
    expect(alert).toHaveTextContent('Upgrade your plan');
    expect(onCreated).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
