'use client';

import { useState } from 'react';
import { Siren } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { useUpdateOTRequest } from '@/hooks/use-ot';
import { cn, getApiErrorMessage } from '@/lib/utils';

const CHOICES = [
  { value: 'routine', label: 'Planned', hint: 'Patient signs consent first', on: 'border-primary bg-primary/10 text-primary' },
  { value: 'urgent', label: 'Urgent', hint: 'Soon, consent still needed', on: 'border-orange-500 bg-orange-50 text-orange-800' },
  { value: 'emergency', label: 'Emergency', hint: 'No family consent needed', on: 'border-red-600 bg-red-50 text-red-800' },
];

/**
 * Nothing is chosen at first: this decides whether the patient is asked for
 * consent, so a default would be saved without anyone noticing it.
 */
export function OtPriorityChoice({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Is this an emergency? *</legend>
      <div className="grid grid-cols-3 gap-2">
        {CHOICES.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={value === c.value}
            onClick={() => onChange(c.value)}
            className={cn(
              'rounded-lg border-2 px-3 py-2 text-left',
              value === c.value ? c.on : 'border-border bg-background hover:border-primary/40',
            )}
          >
            <span className="block text-sm font-semibold">{c.label}</span>
            <span className="block text-xs opacity-80">{c.hint}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** For a surgery booked as planned by mistake, or that has become an emergency. */
export function ChangeToEmergencyButton({
  request,
  className,
}: {
  request: { id: string; status: string; priority?: string };
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  const update = useUpdateOTRequest();
  if (request.priority === 'emergency' || !['requested', 'scheduled'].includes(request.status)) return null;

  const change = () =>
    update.mutate(
      { id: request.id, urgency: 'emergency' },
      {
        onSuccess: () => {
          toast.success('Changed to emergency. Consent is not needed.');
          setAsking(false);
        },
        onError: (e: unknown) => toast.error(getApiErrorMessage(e, 'Could not change this surgery')),
      },
    );

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className={cn('text-red-700 hover:bg-red-50 hover:text-red-800', className)}
        onClick={() => setAsking(true)}
      >
        <Siren className="mr-1 h-3.5 w-3.5" />
        Change to emergency
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Change to emergency?"
        description="The patient and family will not be asked for consent. At Start you write the reason and choose two doctors who agree. This cannot be changed back."
        confirmLabel="Yes, it is an emergency"
        isLoading={update.isPending}
        onConfirm={change}
      />
    </>
  );
}
