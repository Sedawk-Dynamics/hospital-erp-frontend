'use client';

import { use } from 'react';
import { AnaesthesiaReportScreen } from '@/components/ot/anaesthesia-check-screen';

/** The anaesthetist's report, for the surgeon on the case. */
export default function AnaesthesiaReportPage({ params }: { params: Promise<{ otRequestId: string }> }) {
  const { otRequestId } = use(params);
  return <AnaesthesiaReportScreen otRequestId={otRequestId} />;
}
