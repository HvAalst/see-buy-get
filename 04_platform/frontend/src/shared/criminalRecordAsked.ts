/**
 * 2026-12-15 — WHOSE CRIMINAL RECORD A COUNTRY'S LAW ASKS (E5), as the server has it from that country's tick list (GET
 * national-rules/asked, public; read by shared/fiscalAsked.ts). Off by default: a country nobody ticked asks nobody, and a
 * shop, a hub or a driver there is never asked a tick its law does not ask. The server holds the same rule through one
 * function (backend country-checklist.ts, criminalRecordAsked), so a sign-up refused for it is refused there too.
 */
export type RecordWho = 'shop' | 'hub' | 'driver';

let asked = new Map<string, RecordWho[]>();

/** The server's answer: each country that asks, and of whom. */
export function setCriminalRecordAsked(list: Array<{ country: string; who: string[] }>): void {
  const next = new Map<string, RecordWho[]>();
  for (const row of list) {
    if (!row || typeof row.country !== 'string' || !Array.isArray(row.who)) continue;
    next.set(row.country.trim().toUpperCase(), row.who.filter((w): w is RecordWho => w === 'shop' || w === 'hub' || w === 'driver'));
  }
  asked = next;
}

/** Whether the law of `country` asks the criminal record of `who`. No country, or one the server named nothing for: not asked. */
export function criminalRecordAsked(country: string | null | undefined, who: RecordWho): boolean {
  if (!country) return false;
  return asked.get(country.trim().toUpperCase())?.includes(who) ?? false;
}
