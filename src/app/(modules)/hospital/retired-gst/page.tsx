'use client';

import { ShieldAlert } from 'lucide-react';
import { RetiredGstPanel } from '@/components/pharmacy/retired-gst-panel';
import { usePermissions } from '@/hooks/use-permissions';

// #262: the same screen as Inventory → Retired GST rates. Item 224: in the
// hospital portal it is for the Hospital Admin and Hospital Manager only.
export default function HospitalRetiredGstPage() {
  const { runsHospital } = usePermissions();
  if (!runsHospital()) {
    return (
      <div className="mx-auto max-w-lg space-y-3 py-16 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-on-surface-variant/50" />
        <p className="text-sm text-on-surface-variant">Only the Hospital Admin or Hospital Manager can open retired GST rates.</p>
      </div>
    );
  }
  return <RetiredGstPanel />;
}
