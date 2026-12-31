import type { Campaign, CampaignInput } from '@/hooks/use-campaigns';

// Item 096: small helpers for the Promo Campaigns screens.

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-01-31" → "31 Jan 2027". */
export function niceDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function offerLabel(c: Pick<Campaign, 'discountType' | 'discountValue'>) {
  return c.discountType === 'percentage' ? `${c.discountValue}% off` : `${rupees(c.discountValue)} off`;
}

/** What is wrong with the form, in the order the admin reads it; empty when it can be saved. */
export function campaignProblems(f: CampaignInput): string[] {
  const out: string[] = [];
  if (!f.name.trim()) out.push('Give the campaign a name');
  if (!/^[A-Z0-9][A-Z0-9_-]{2,29}$/.test(f.code.trim().toUpperCase())) out.push('The offer code must be 3 to 30 letters or digits, for example HEALTH20');
  if (!f.startDate || !f.endDate) out.push('Choose the start and end dates');
  else if (f.endDate < f.startDate) out.push('The end date cannot be before the start date');
  if (!(f.discountValue > 0)) out.push('The discount must be more than zero');
  else if (f.discountType === 'percentage' && f.discountValue > 100) out.push('A percentage discount cannot be more than 100%');
  if (f.maxUses != null && (!Number.isInteger(f.maxUses) || f.maxUses < 1)) out.push('The usage limit must be a whole number of at least 1, or empty for no limit');
  if (f.serviceIds.length === 0) out.push('Choose at least one service or package');
  return out;
}
