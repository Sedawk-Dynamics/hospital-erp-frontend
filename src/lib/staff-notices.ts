import type { NoticeInput } from '@/hooks/use-staff-notices';

// Item 106: helpers for the Staff Notices screens.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-01-07" → "7 Jan 2027". */
export function niceDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "front_desk" → "Front Desk", for role names the hospital has not described. */
export function roleLabel(name: string) {
  return name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** What is wrong with the form, in reading order; empty when it can be posted. */
export function noticeProblems(f: NoticeInput): string[] {
  const out: string[] = [];
  if (!f.title.trim()) out.push('Give the notice a title');
  if (!f.message.trim()) out.push('Write the message');
  if (f.targetRoles.length === 0 && f.targetDepartmentIds.length === 0) out.push('Choose at least one role or department the notice is for');
  if (!f.startDate || !f.endDate) out.push('Choose the start and end dates');
  else if (f.endDate < f.startDate) out.push('The end date cannot be before the start date');
  return out;
}
