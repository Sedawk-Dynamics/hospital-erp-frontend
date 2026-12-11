'use client';

import type { CSSProperties, ReactNode } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

// Lets one form open either as a centred popup or as a side panel.
//
// The front desk workspace (item 028) opens its actions from the right, so the
// patient header stays in view on the left. Elsewhere the same forms keep
// their popup. Both are the same Base UI dialog underneath, so the titles and
// descriptions inside work unchanged in either.

export type PanelPresentation = 'dialog' | 'sheet';

export function PanelShell({
  presentation = 'dialog',
  open,
  onOpenChange,
  children,
}: {
  presentation?: PanelPresentation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const Root = presentation === 'sheet' ? Sheet : Dialog;
  return (
    <Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      {children}
    </Root>
  );
}

/** Side-panel widths. The base sheet is narrow (sm:max-w-sm); forms need more. */
export const PANEL_WIDTH = {
  md: 'data-[side=right]:w-full data-[side=right]:sm:max-w-xl',
  lg: 'data-[side=right]:w-full data-[side=right]:sm:max-w-2xl',
  xl: 'data-[side=right]:w-full data-[side=right]:sm:max-w-[min(96vw,80rem)]',
} as const;

export function PanelShellContent({
  presentation = 'dialog',
  className,
  sheetClassName,
  style,
  children,
}: {
  presentation?: PanelPresentation;
  /** Classes for the popup. */
  className?: string;
  /** Classes for the side panel. */
  sheetClassName?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  if (presentation === 'sheet') {
    return (
      <SheetContent side="right" className={cn(PANEL_WIDTH.lg, 'overflow-y-auto p-6', sheetClassName)} style={style}>
        {children}
      </SheetContent>
    );
  }
  return (
    <DialogContent className={className} style={style}>
      {children}
    </DialogContent>
  );
}
