import { describe, it, expect } from 'vitest';
import { matchDeskShortcut } from './use-desk-shortcuts';

const key = (over: Partial<Parameters<typeof matchDeskShortcut>[0]> = {}) => ({
  key: '',
  code: '',
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  target: document.body,
  ...over,
});

describe('matchDeskShortcut', () => {
  it.each([
    ['KeyN', 'newPatient'],
    ['KeyB', 'book'],
    ['KeyW', 'walkIn'],
    ['KeyT', 'token'],
    ['KeyC', 'bill'],
    ['KeyP', 'print'],
    ['KeyX', 'clear'],
    ['KeyS', 'search'],
  ])('Alt+%s → %s', (code, action) => {
    expect(matchDeskShortcut(key({ code, altKey: true }))).toBe(action);
  });

  // On a Mac, Option+B types "∫"; the physical key is what counts.
  it('matches on the physical key, not the character typed', () => {
    expect(matchDeskShortcut(key({ code: 'KeyB', key: '∫', altKey: true }))).toBe('book');
  });

  it('ignores the letter without Alt, and Alt with Ctrl, Meta or Shift', () => {
    expect(matchDeskShortcut(key({ code: 'KeyB', key: 'b' }))).toBe(null);
    expect(matchDeskShortcut(key({ code: 'KeyB', altKey: true, ctrlKey: true }))).toBe(null);
    expect(matchDeskShortcut(key({ code: 'KeyB', altKey: true, metaKey: true }))).toBe(null);
    expect(matchDeskShortcut(key({ code: 'KeyB', altKey: true, shiftKey: true }))).toBe(null);
  });

  it('leaves the keys browsers keep for themselves alone', () => {
    for (const code of ['KeyD', 'KeyE', 'KeyF']) {
      expect(matchDeskShortcut(key({ code, altKey: true }))).toBe(null);
    }
  });

  it('jumps to the search on "/" — but not while typing in a field', () => {
    expect(matchDeskShortcut(key({ key: '/' }))).toBe('search');
    const input = document.createElement('input');
    expect(matchDeskShortcut(key({ key: '/', target: input }))).toBe(null);
    const area = document.createElement('textarea');
    expect(matchDeskShortcut(key({ key: '/', target: area }))).toBe(null);
  });
});
