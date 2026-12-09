import type { MessageKey } from '../../shared/i18n';

/*
 * A HUB'S PEOPLE, IN A HUB'S WORDS (the ISO 28000 check: "a hub's own people by name"). The hub app reuses the shop's
 * sign-in for its people and the shop owner's people sheet; these are the lines that say "counter" or "shop" there.
 */

export const HUB_STAFF_WORDS: Partial<Record<MessageKey, MessageKey>> = {
  'agent.staff.loginLede': 'mdp.staff.loginLede',
  'agent.staff.pinLede': 'mdp.staff.pinLede',
  'agent.staff.placesTitle': 'mdp.staff.placesTitle',
  'agent.staff.placesLede': 'mdp.staff.placesLede',
  'agent.staff.noPlaces': 'mdp.staff.noPlaces',
  'agent.staff.noPlacesDetail': 'mdp.staff.noPlacesDetail',
  'agent.staff.ownerInstead': 'mdp.staff.ownerInstead',
};

export const HUB_PEOPLE_WORDS: Partial<Record<MessageKey, MessageKey>> = {
  'agent.people.title': 'mdp.people.title',
  'agent.people.lede': 'mdp.people.lede',
  'agent.people.none': 'mdp.people.none',
  'agent.people.logLede': 'mdp.people.logLede',
  'agent.people.logEmpty': 'mdp.people.logEmpty',
};

/** 2026-12-08 — the same sheet for one of the hub's supervisors (hub plan part 7): they add and take out clerks. */
export const HUB_PEOPLE_WORDS_SUPERVISOR: Partial<Record<MessageKey, MessageKey>> = {
  ...HUB_PEOPLE_WORDS,
  'agent.people.lede': 'mdp.people.ledeSupervisor',
  'agent.people.none': 'mdp.people.noneSupervisor',
  // 2026-12-09 — the clerks' lines of "Who did what", said so (the owner's answer H4)
  'agent.people.logLede': 'mdp.people.logLedeSupervisor',
};

/**
 * 2026-12-08 — SWITCHING PERSON on the hub's phone (hub plan part 7): the next person's number and PIN, onto this hub's floor, the
 * hub left open. The person sign-in's own screens, in these words.
 */
export const HUB_SWITCH_WORDS: Partial<Record<MessageKey, MessageKey>> = {
  ...HUB_STAFF_WORDS,
  'agent.staff.loginTitle': 'mdp.switch.title',
  'agent.staff.loginLede': 'mdp.switch.lede',
  'agent.staff.noPlaces': 'mdp.switch.notHere',
  'agent.staff.ownerInstead': 'mdp.switch.back',
};

/**
 * 2026-12-09 — "WHO IS WORKING?" on a shared phone left alone for 30 minutes (the owner's answer H7): the same sign-in, said as why
 * the person before was signed out, and the hub's own sign-in as the way instead — nobody is on the floor to go back to.
 */
export const HUB_IDLE_WORDS: Partial<Record<MessageKey, MessageKey>> = {
  ...HUB_SWITCH_WORDS,
  'agent.staff.loginTitle': 'mdp.idle.title',
  'agent.staff.loginLede': 'mdp.idle.lede',
  'agent.staff.ownerInstead': 'mdp.staff.ownerInstead',
};
