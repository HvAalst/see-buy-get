/**
 * 2026-12-11 — A CLEARING AGENT'S LICENCE, IN ONE SENTENCE (the clearing-agent plan, part 3; D4). What was checked, against which
 * authority's list and when — "by SeeBuyGet staff", never a name. No badge: the sentence is the whole of it. Each app says it in
 * its own catalogue (`<prefix>.checked`, `.eori`, `.notChecked`, `.expired`, `.suspended`); this picks which, and its values.
 * Kept tiny: the front page reads it.
 */
export interface LicenceShown {
  country: string;
  authority: string;
  kind: 'licence' | 'eori';
  number?: string;
  validUntil?: string;
  checkedAt?: string;
  list?: string;
  state: 'checked' | 'not_checked' | 'expired' | 'suspended';
}

export type LicenceWord = 'checked' | 'eori' | 'notChecked' | 'expired' | 'suspended';

/** Which sentence, and what goes in it; dates as the reader writes them (a bare day read at its noon, so no clock moves it). */
export function licenceSaid(l: LicenceShown, date: (iso: string) => string): { word: LicenceWord; params: Record<string, string> } {
  const day = (v: string) => date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T12:00:00Z' : v);
  const params = { authority: l.authority, number: l.number ?? '', until: l.validUntil ? day(l.validUntil) : '', date: l.checkedAt ? day(l.checkedAt) : '' };
  if (l.state === 'checked') return { word: l.kind === 'eori' ? 'eori' : 'checked', params };
  if (l.state === 'expired') return { word: 'expired', params };
  if (l.state === 'suspended') return { word: 'suspended', params };
  return { word: 'notChecked', params };
}
