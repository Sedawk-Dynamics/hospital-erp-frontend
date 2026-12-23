'use client';

import { use } from 'react';
import { AnaesthesiaCheckScreen } from '@/components/ot/anaesthesia-check-screen';

export default function AnaesthesiaCheckPage({ params }: { params: Promise<{ otRequestId: string }> }) {
  const { otRequestId } = use(params);
  return <AnaesthesiaCheckScreen otRequestId={otRequestId} />;
}
