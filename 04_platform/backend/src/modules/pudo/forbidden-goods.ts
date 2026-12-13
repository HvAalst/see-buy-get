import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-13 — GOODS WE NEVER CARRY (the counter reviewed by common practice, round C; the UPU Convention's prohibitions, art. 19,
 * as the baseline every post keeps): weapons and explosives, things that burn or explode, poisons and corrosives, drugs, live
 * animals, money and precious stones, fake brand goods and anything the country it goes to forbids. Not in any parcel, to any
 * place. The list is shown in the apps (shared/ui/ForbiddenGoods.tsx); a country's own additions are its own (legal.html).
 *
 * The sender's word that nothing in it is on the list is asked where a parcel is made by a person: booked in the Send app (the
 * sender ticks it) and taken in as a walk-up at a counter (the counter asks the sender and ticks it). A store's orders are under
 * its terms and its dangerous-goods papers, and are not asked here. A person in an app is refused from the day the rule ships
 * (api-rules.ts): they read the refusal and answer it.
 */
export function requireNothingForbidden(word: unknown): void {
  if (word !== true) throw refused('FIELD_REQUIRED', said('refuse.parcel.nothingForbiddenNeeded'), { field: 'nothingForbidden' });
}
