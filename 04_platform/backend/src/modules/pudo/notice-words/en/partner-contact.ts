/**
 * 2026-12-29 — a partner’s contact at SeeBuyGet, and our staff looking along in its app: what is refused, and what is told
 * (../../partner-contact.service.ts, partner-look.service.ts, partner-standing.service.ts; “a week or longer” is its STUCK_DAYS).
 * English; the other languages beside it (../<lang>/partner-contact.ts).
 */
export const EN_PARTNER_CONTACT = {
  'refuse.partnerContact.notHere': 'Choose a member of staff who works in the partner’s country',
  'refuse.partnerContact.tooMany': 'Choose at most {most} others',
  'refuse.partnerContact.anotherApproves': 'You are this partner’s contact: a different member of staff approves it',
  'refuse.partnerLook.ownSignIn': 'Sign in to the console under your own name to open the partner’s app',
  'refuse.partnerLook.notYours': 'Only this partner’s contacts, and staff with the money role in its country, can open its app',
  'refuse.partnerLook.ended': 'This view has ended. Open it again from the console.',
  'refuse.partnerLook.readOnly': 'You are looking along as SeeBuyGet staff: nothing can be changed here',
  'refuse.partnerMember.staffNumber': 'This number belongs to a member of SeeBuyGet staff. Staff open the partner’s app from the console instead.',
  'partner.contact.title': '{name} is your contact at SeeBuyGet',
  'partner.contact.body': '{name} looks after {partner} and helps with your papers, your prices and your payments. Settings shows how to reach our office: ask for them there.',
  'staffNotice.partnerYours.title': 'You are the contact of a partner',
  'staffNotice.partnerYours.body': 'You now look after a partner in {country}. Open it to see where it stands, and to see its app as the partner sees it.',
  'staffNotice.partnerStuck.title': 'A partner is not getting further',
  'staffNotice.partnerStuck.body': 'Nothing has happened for a week or longer at a partner you look after in {country}, and it does not work yet. Open it to see the next step, and call them.',
} as const;
