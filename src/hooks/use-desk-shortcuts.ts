'use client';

import { useEffect, useRef } from 'react';

// Keyboard shortcuts for the front desk workspace.
//
// Alt + a letter, matched on the physical key (event.code), so they also work
// on a Mac where Option + a letter types a symbol. Letters browsers keep for
// themselves on Alt (D, E, F) are not used.

export type DeskAction =
  | 'search'
  | 'newPatient'
  | 'book'
  | 'walkIn'
  | 'token'
  | 'bill'
  | 'print'
  | 'clear';

export const DESK_SHORTCUTS: Record<DeskAction, { keys: string; label: string }> = {
  search: { keys: 'Alt+S', label: 'Search patient' },
  newPatient: { keys: 'Alt+N', label: 'New patient' },
  book: { keys: 'Alt+B', label: 'Book appointment' },
  walkIn: { keys: 'Alt+W', label: 'Walk-in' },
  token: { keys: 'Alt+T', label: 'Issue token' },
  bill: { keys: 'Alt+C', label: 'Bill & collect' },
  print: { keys: 'Alt+P', label: 'Print' },
  clear: { keys: 'Alt+X', label: 'Change patient' },
};

const ALT_CODES: Record<string, DeskAction> = {
  KeyS: 'search',
  KeyN: 'newPatient',
  KeyB: 'book',
  KeyW: 'walkIn',
  KeyT: 'token',
  KeyC: 'bill',
  KeyP: 'print',
  KeyX: 'clear',
};

type KeyLike = Pick<KeyboardEvent, 'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'> & {
  target: EventTarget | null;
};

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable === true
  );
}

/** Which workspace action a key press asks for, or null. */
export function matchDeskShortcut(event: KeyLike): DeskAction | null {
  if (event.ctrlKey || event.metaKey) return null;
  if (event.altKey && !event.shiftKey) return ALT_CODES[event.code] ?? null;
  if (event.altKey) return null;
  // "/" jumps to the search, but only when it would not be typed somewhere.
  if (event.key === '/' && !event.shiftKey && !isTyping(event.target)) return 'search';
  return null;
}

/** Something modal is open (a panel or a popup), so the page is not in charge. */
function modalIsOpen(): boolean {
  return !!document.querySelector('[role="dialog"], [role="alertdialog"]');
}

export function useDeskShortcuts(
  handlers: Partial<Record<DeskAction, () => void>>,
  enabled = true,
): void {
  // Read through a ref so a re-render with fresh handlers does not re-bind.
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      const action = matchDeskShortcut(event);
      if (!action) return;
      const handler = handlersRef.current[action];
      if (!handler || modalIsOpen()) return;
      event.preventDefault();
      handler();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
