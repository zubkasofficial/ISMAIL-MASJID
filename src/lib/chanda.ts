// Monthly Chanda flows through the donations ledger with fund "Monthly Chanda";
// these helpers keep Families/Finance consistent when reading those rows.
export const CHANDA_FUND = 'Monthly Chanda';

import type { Donation } from './types';

/** Paid Chanda donations only (each row is that month's payment). */
export function chandaDonations(donations: Donation[]): Donation[] {
  return donations.filter((d) => d.fund === CHANDA_FUND);
}

/** Key for a family-month: `familyId-YYYY-MM`. */
export function chandaKey(familyId: string, year: number, month: number): string {
  return `${familyId}-${year}-${String(month).padStart(2, '0')}`;
}

export interface ChandaEntry {
  key: string;
  familyId: string;
  year: number;
  month: number;
  amount: number;
  paidAt: string;
  donorName: string;
}

/** Latest payment per family-month, derived from donations. */
export function chandaEntries(donations: Donation[]): ChandaEntry[] {
  const map = new Map<string, ChandaEntry>();
  for (const d of chandaDonations(donations)) {
    const dt = new Date(d.donated_at);
    const key = chandaKey(d.family_id ?? '', dt.getFullYear(), dt.getMonth() + 1);
    const existing = map.get(key);
    if (!existing || d.donated_at > existing.paidAt) {
      map.set(key, {
        key,
        familyId: d.family_id ?? '',
        year: dt.getFullYear(),
        month: dt.getMonth() + 1,
        amount: Number(d.amount),
        paidAt: d.donated_at,
        donorName: d.donor_name,
      });
    }
  }
  return [...map.values()];
}

/** Families with no paid Chanda donation for the given month. */
export function pendingFamilies(
  entries: ChandaEntry[],
  familyIds: string[],
  year: number,
  month: number,
): string[] {
  const paid = new Set(entries.filter((e) => e.year === year && e.month === month).map((e) => e.familyId));
  return familyIds.filter((id) => !paid.has(id));
}
