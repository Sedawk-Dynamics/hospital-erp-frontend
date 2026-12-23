'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { toInputDateStr } from '@/lib/date-utils';

/**
 * ADMIN-342: admission / discharge date with its time of day (India time).
 * Only the date used to be asked for, so a stay entered for an earlier day
 * was stored at midnight and printed as 05:30 AM. Today may leave the time
 * empty (the server uses the current time); an earlier day needs it.
 */
export function EventDateTimeFields({
  label,
  date,
  time,
  onDateChange,
  onTimeChange,
  labelClassName,
  className,
}: {
  label: string;
  date: string;
  time: string;
  onDateChange: (v: string) => void;
  onTimeChange: (v: string) => void;
  labelClassName?: string;
  className?: string;
}) {
  const today = toInputDateStr();
  const earlier = !!date && date < today;
  return (
    <div className={cn('grid gap-1.5', className)}>
      <Label className={labelClassName}>{label}</Label>
      <div className="flex gap-2">
        <Input type="date" max={today} value={date} onChange={(e) => onDateChange(e.target.value)} aria-label={`${label} date`} />
        <Input
          type="time"
          value={time}
          onChange={(e) => onTimeChange(e.target.value)}
          aria-label={`${label} time`}
          aria-required={earlier || undefined}
          className="w-32 shrink-0"
        />
      </div>
      <p className={cn('text-[11px]', earlier && !time ? 'text-destructive' : 'text-muted-foreground')}>
        {earlier ? 'Enter the time it happened (India time).' : 'Leave the time empty to use the current time.'}
      </p>
    </div>
  );
}
