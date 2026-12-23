import Link from 'next/link';
import { FileText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { DECISIONS } from '@/components/ot/anaesthesia-case-list';
import type { AnaesthesiaSummary } from '@/hooks/use-ot-anaesthesia';

/**
 * Where the anaesthetist's check stands, on an OT row. The surgeon and the
 * anaesthetist also get the decision and a link to the report; the server sends
 * everyone else only cleared or not cleared.
 */
export function AnaesthesiaStatus({
  otRequestId,
  anaesthesia: a,
  status,
  hasAnaesthetist,
}: {
  otRequestId: string;
  anaesthesia?: AnaesthesiaSummary | null;
  status: string;
  hasAnaesthetist: boolean;
}) {
  if (!a) {
    if (status !== 'requested' && status !== 'scheduled') return null;
    // Nobody can do the check until someone is named, which happens on booking.
    if (!hasAnaesthetist && status === 'requested') return null;
    return (
      <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] text-amber-800">
        {hasAnaesthetist ? 'Anaesthesia check pending' : 'No anaesthetist'}
      </Badge>
    );
  }
  const decision = a.decision ?? (a.status === 'cleared' ? 'fit' : 'not_fit');
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge variant="outline" className={`text-[10px] ${DECISIONS[decision].badge}`}>
        Anaesthesia: {a.decision ? DECISIONS[a.decision].label : a.status === 'cleared' ? 'Cleared' : 'Not cleared'}
      </Badge>
      {a.canRead && (
        <Link
          href={`/doctor/anaesthesia-report/${otRequestId}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <FileText className="h-3.5 w-3.5" />
          Read report
        </Link>
      )}
    </span>
  );
}
