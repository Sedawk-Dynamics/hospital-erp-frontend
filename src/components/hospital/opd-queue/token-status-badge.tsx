import { cn } from '@/lib/utils';
import type { QueueTokenStatus } from '@/hooks/use-opd-queue';

// Item 024: the token's own status, shown next to the appointment status on
// OP Home and the front desk, and on the queue itself.

export const TOKEN_STATUS_LABEL: Record<QueueTokenStatus, string> = {
  waiting: 'Waiting',
  checked_in: 'Waiting',
  called: 'Called',
  in_consultation: 'With doctor',
  skipped: 'Skipped',
  completed: 'Done',
  no_show: 'No-show',
  cancelled: 'Cancelled',
};

export function tokenStatusClass(status: QueueTokenStatus): string {
  switch (status) {
    case 'called':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200';
    case 'in_consultation':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200';
    case 'skipped':
      return 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200';
    case 'completed':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200';
    case 'no_show':
    case 'cancelled':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200';
    default:
      return 'bg-muted text-muted-foreground';
  }
}

export function TokenStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  if (!status || !(status in TOKEN_STATUS_LABEL)) return null;
  const s = status as QueueTokenStatus;
  return (
    <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium', tokenStatusClass(s), className)}>
      {TOKEN_STATUS_LABEL[s]}
    </span>
  );
}
