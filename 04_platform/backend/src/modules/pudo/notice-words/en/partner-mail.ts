/**
 * 2026-12-29 — a country’s own mail addresses: the foot of an email that leaves from one, the emails its desk writes, what is refused, and
 * what is told (../../country-mail.service.ts, support.service.ts, partner-mail.service.ts). English; the other languages beside it
 * (../<lang>/partner-mail.ts).
 */
export const EN_PARTNER_MAIL = {
  'mail.footer.write': 'Please do not reply to this email: nobody reads this address. Write to {address} instead.',
  'mail.footer.reply': 'You can reply to this email: SeeBuyGet in {country} answers you.',
  'mail.footer.replyTo': 'You can reply to this email: {company} answers you for SeeBuyGet in {country}, and SeeBuyGet reads along.',
  'mail.footer.company': 'SeeBuyGet in {country}: {company}.',
  'mail.footer.companyNumber': 'SeeBuyGet in {country}: {company}, registration number {number}.',
  'mail.support-received.byMail.preheader': 'We answer you by email, within one working day.',
  'mail.support-received.byMail.lede': 'We read it and answer you at this address, within one working day. Is there something to add? Reply to this email, and it joins your message.',
  'mail.support-first.heading': 'A message from SeeBuyGet',
  'mail.support-first.reason': 'You are getting this email because you work with SeeBuyGet.',
  'mail.country-mail-test.subject': 'Test of {address} ({code})',
  'mail.country-mail-test.preheader': 'Reply to this email to finish the test.',
  'mail.country-mail-test.heading': 'Reply to this email',
  'mail.country-mail-test.lede': 'It was sent from {address}, for {country}. That it reached you shows that sending works.',
  'mail.country-mail-test.next': 'Now press reply, leave the subject as it is and write any word. When your reply arrives, Connections in the console says so.',
  'mail.country-mail-test.reason': 'You are getting this email because you asked for this test in the console.',
  'refuse.countryMail.ownSignIn': 'Sign in with your own staff account: the test goes to your own email address',
  'refuse.countryMail.notListening': 'This server does not take in email yet: its key for incoming email is not set',
  'refuse.countryMail.notSigned': 'This email was not handed in by our own program',
  'refuse.countryMail.answerBothFirst': 'First send the test and reply to both emails: an address is switched on once your replies have arrived',
  'refuse.countryMail.noSuchCountry': 'SeeBuyGet does not work in that country yet',
  'refuse.support.answerOrPassOn': 'Nobody answered this message yet: answer it, or pass it on to SeeBuyGet',
  'refuse.support.sayWhyPassedOn': 'Say in a few words why this is for SeeBuyGet',
  'refuse.support.addressNotOn': 'The email addresses of your country are not switched on yet',
  'refuse.support.weAnswerThisOne': 'SeeBuyGet answers this message. You can read what is written.',
  'refuse.partnerMail.notReached': 'You can write to a shop, a hub, a driver or a fleet that you pay and that gave an email address',
  'partner.mail.title': 'New email: {subject}',
  'partner.mail.body': '{name} wrote to {address}. Answer within one working day: SeeBuyGet reads along, and answers after that.',
  'staffNotice.partnerMail.title': 'An email is not answered',
  'staffNotice.partnerMail.body': 'Somebody wrote to our address in {country} more than one working day ago, and the partner you look after has not answered. Open it under Messages and answer it, or ask the partner.',
};
