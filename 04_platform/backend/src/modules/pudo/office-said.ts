import type { MailOffice } from '../../foundation/mail/mail.staff';

/**
 * 2026-12-09 — THE OFFICE OF A COUNTRY IN ONE LINE, for a bell notice that says "SeeBuyGet staff" in place of a staff member's name
 * (w2-fleet 2 and 3, as S6's mails): the sister company's name, then how it said it is reached — its telephone, its email and its
 * website, as its own card gives them (contact-card.service.ts officeOf). Nothing invented: what the card does not give is left out.
 */
export function officeSaid(office: MailOffice): string {
  const ways = [office.phone, office.email, office.website].filter((w): w is string => Boolean(w));
  return ways.length ? `${office.company} (${ways.join(', ')})` : office.company;
}
