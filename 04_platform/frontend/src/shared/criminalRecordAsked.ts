/**
 * 2026-12-15 — WHOSE CRIMINAL RECORD A COUNTRY'S LAW ASKS (E5), as the server has it from that country's tick list (GET
 * national-rules/asked, public; read by shared/fiscalAsked.ts). Off by default: a country nobody ticked asks nobody, and a
 * shop, a hub or a driver there is never asked a tick its law does not ask. The server holds the same rule through one
 * function (backend country-checklist.ts, criminalRecordAsked), so a sign-up refused for it is refused there too.
 */
export type RecordWho = 'shop' | 'hub' | 'driver';

let asked = new Map<string, RecordWho[]>();
/** 2026-12-18 (L95) — the countries where only SeeBuyGet staff's tick clears a driver: a fleet office's form asks none there. */
let staffTicks = new Set<string>();

/** The server's answer: each country that asks, and of whom. */
export function setCriminalRecordAsked(list: Array<{ country: string; who: string[]; staffTicks?: boolean }>): void {
  const next = new Map<string, RecordWho[]>();
  const staff = new Set<string>();
  for (const row of list) {
    if (!row || typeof row.country !== 'string' || !Array.isArray(row.who)) continue;
    const code = row.country.trim().toUpperCase();
    next.set(code, row.who.filter((w): w is RecordWho => w === 'shop' || w === 'hub' || w === 'driver'));
    if (row.staffTicks === true) staff.add(code);
  }
  asked = next;
  staffTicks = staff;
}

/** 2026-12-18 (L95) — whether only SeeBuyGet staff's tick clears a driver in `country` (its fleet office's does not count). */
export function recordStaffTicks(country: string | null | undefined): boolean {
  return Boolean(country) && staffTicks.has(country!.trim().toUpperCase());
}

/** Whether the law of `country` asks the criminal record of `who`. No country, or one the server named nothing for: not asked. */
export function criminalRecordAsked(country: string | null | undefined, who: RecordWho): boolean {
  if (!country) return false;
  return asked.get(country.trim().toUpperCase())?.includes(who) ?? false;
}
