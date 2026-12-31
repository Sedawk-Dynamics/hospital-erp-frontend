'use client';

import { ListOrdered } from 'lucide-react';
import { OpdQueuePanel } from '@/components/hospital/opd-queue/opd-queue-panel';

// Item 024: the front desk runs each doctor's OPD token line from here: call
// next, skip, recall and no-show, with the time of every step kept. Tokens
// come from walk-in and check-in as before.
export default function OpdQueuePage() {
  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
          <ListOrdered className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="font-headline text-xl font-bold">OPD Queue</h1>
          <p className="text-sm text-muted-foreground">
            Call patients in token order. A skipped token waits aside; recall it and it is called next.
          </p>
        </div>
      </div>
      <OpdQueuePanel mode="desk" />
    </div>
  );
}
