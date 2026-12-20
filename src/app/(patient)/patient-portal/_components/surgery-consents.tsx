'use client';

import { useState } from 'react';
import { FileSignature } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OtConsentBadge, OtConsentDialog } from '@/components/ot/ot-consent-dialog';
import { usePortalConsents } from '@/hooks/use-ot-consent';
import { formatDate, formatTime } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import { usePatientProfileStore } from '@/stores/patient-profile-store';

/**
 * Surgeries waiting for the patient's consent, and the ones already signed.
 * Shows nothing when there is no surgery. With `admissionId`, only that stay's.
 */
export function SurgeryConsents({ admissionId }: { admissionId?: string }) {
  const { selectedProfileId } = usePatientProfileStore();
  // One stay is shown whichever family profile is selected, like the page itself.
  const { data, isError, refetch } = usePortalConsents(admissionId ? null : selectedProfileId);
  const [openId, setOpenId] = useState<string | null>(null);

  if (isError) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        Could not load your surgery consent forms.{' '}
        <button type="button" className="font-medium underline" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  }
  const items = (data ?? []).filter((s) => !admissionId || s.admissionId === admissionId);
  if (items.length === 0) return null;

  return (
    <section aria-label="Surgery consent" className="space-y-3">
      <h2 className="flex items-center gap-2 font-headline text-sm font-bold text-on-surface">
        <FileSignature className="h-4 w-4 text-primary" /> Surgery consent
      </h2>
      {items.map((s) => {
        const toSign = !s.consent;
        return (
          <div
            key={s.id}
            className={cn(
              'flex flex-wrap items-center gap-3 rounded-xl p-4 shadow-sanctuary',
              toSign ? 'border border-amber-300 bg-amber-50' : 'bg-surface-container-lowest',
            )}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-label text-sm font-bold text-on-surface">{s.procedureName}</p>
                <OtConsentBadge consent={s.consent} status={s.status} />
              </div>
              <p className="mt-1 text-xs text-on-surface-variant">
                {[
                  s.patientName,
                  s.surgeonName,
                  s.scheduledDate
                    ? `${formatDate(s.scheduledDate)}${s.scheduledStartTime ? ` at ${formatTime(s.scheduledStartTime)}` : ''}`
                    : 'Date not fixed yet',
                  s.hospital,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {toSign && !s.formReady && (
                <p className="mt-1 text-xs text-amber-800">The hospital has not added its consent form yet.</p>
              )}
            </div>
            {(s.consent || s.formReady) && (
              <Button variant={toSign ? 'default' : 'outline'} onClick={() => setOpenId(s.id)}>
                {toSign ? 'Read and sign' : 'View'}
              </Button>
            )}
          </div>
        );
      })}
      {openId && <OtConsentDialog portal otRequestId={openId} onClose={() => setOpenId(null)} />}
    </section>
  );
}
