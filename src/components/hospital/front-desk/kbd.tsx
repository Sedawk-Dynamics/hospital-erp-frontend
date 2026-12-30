import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A keyboard shortcut hint on a button. Hidden on small screens, where there is no keyboard. */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'ml-1 hidden rounded border border-current/25 px-1 py-px font-label text-[10px] font-medium leading-none opacity-70 md:inline-block',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
