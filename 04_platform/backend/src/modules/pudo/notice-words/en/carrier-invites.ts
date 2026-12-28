/**
 * 2026-12-28 — a business that asks its own carrier for a contract with a link (../../carrier-invite.service.ts): what each of them is told,
 * and what is refused at its doors. English; the other languages beside it (../<lang>/carrier-invites.ts).
 */
export const EN_CARRIER_INVITES = {
  'carrierInvite.signedUp.title': '{name} signed up with your invitation',
  'carrierInvite.signedUp.body': 'The carrier you invited signed up as {name}. SeeBuyGet staff check its papers first. You are told when it may work, and then it can offer you its contract. You have nothing to do.',
  'carrierInvite.ready.title': '{name} may work now',
  'carrierInvite.ready.body': 'SeeBuyGet staff checked {name}, the carrier you invited. It is asked to record its contract with you. You read it under Carriers, and an owner of your business accepts it there.',
  'carrierInvite.ask.title': '{name} is waiting for your contract',
  'carrierInvite.ask.body': 'You signed up with the invitation of {name}, and your fleet may work now. Record your contract with {name} from this notice, or under Orders › Contracts. It is offered to {name} in its app, and an owner there accepts it. Nothing is agreed until then.',
  'refuse.carrierInvite.notCheckedYet': 'You can invite a carrier once our staff have checked your business, so the carrier can trust the name on the invitation',
  'refuse.carrierInvite.nameTheCarrier': 'Type the name of your carrier',
  'refuse.carrierInvite.tooManyOpen': 'You have {most} invitations open: take back the ones you do not need first',
  'refuse.carrierInvite.tooManyToday': 'You made {most} invitations today: make more tomorrow',
  'refuse.carrierInvite.noSuchInvitation': 'That invitation is no longer there',
  'refuse.carrierInvite.usedAlready': '{name} used this invitation already: when it offers you a contract, you can decline it',
  'refuse.carrierInvite.codeUnknown': 'This code is not known. It may have a letter wrong, have been used already, or be over: ask whoever sent it for a new one',
  'refuse.carrierInvite.tooManyCodes': 'Too many codes that did not match: wait an hour, or ask the business for a new link',
  'refuse.carrierInvite.businessOnly': 'A business invites its carrier: sign in to your business',
  'refuse.carrierInvite.viewer': 'A viewer reads this; one of the company’s people who may act does it',
} as const;
