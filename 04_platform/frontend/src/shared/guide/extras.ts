import type { MessageKey } from '../i18n';
import type { IconName } from '../ui/Icon';

/*
 * 2026-12-10 — WHAT THE FRONT PAGE CARRIED, AS THE HELP CARRIES IT (rounds 16 and 17): the consignment note's example on
 * the electronic note's article, how it works for everyone who helps it grow on signing up's. Their shape, once: the
 * public site's help page draws it in its own face (apps/home/screens/HelpExtra.tsx), every app's help sheet in the
 * apps' (GuideExtra.tsx). The words are the article's own (ARTICLE_EXTRAS, articles.ts). No stylesheet here, so the
 * front door's help page fetches none of the apps' looks with it.
 */

/** A consignment note nobody retypes: three of its boxes, by the number printed on the paper. */
export const FREIGHT_BOXES: ReadonlyArray<readonly [string, MessageKey, MessageKey]> = [
  ['13', 'help.electronic-note.box13', 'help.electronic-note.box13Body'],
  ['S', 'help.electronic-note.seals', 'help.electronic-note.sealsBody'],
  ['24', 'help.electronic-note.box24', 'help.electronic-note.box24Body'],
];

/** Part of a consignment note, filled in: two parties in one country, the sender's instructions, a seal, the receipt. */
export const NOTE_BOXES: ReadonlyArray<{ n: string; label: MessageKey; value: MessageKey; wide?: true; hand?: true; photo?: true }> = [
  { n: '1', label: 'help.electronic-note.cmrSender', value: 'help.electronic-note.cmrSenderValue' },
  { n: '2', label: 'help.electronic-note.cmrConsignee', value: 'help.electronic-note.cmrConsigneeValue' },
  { n: '13', label: 'help.electronic-note.cmrInstructions', value: 'help.electronic-note.cmrInstructionsValue', wide: true, hand: true },
  { n: 'S', label: 'help.electronic-note.cmrSeals', value: 'help.electronic-note.cmrSealsValue' },
  { n: '24', label: 'help.electronic-note.cmrReceived', value: 'help.electronic-note.cmrReceivedValue', photo: true },
];

/** Its three ways, each a real address: the Business app, checking a note, finding a clearing agent. The first leads. */
export const FREIGHT_WAYS: ReadonlyArray<readonly [string, MessageKey, IconName]> = [
  ['/business/', 'help.electronic-note.freightOpen', 'box'],
  ['/?go=verify', 'help.electronic-note.freightCheck', 'scan'],
  ['/?go=agents', 'help.electronic-note.freightAgents', 'person'],
];

/** Where a SeeBuyGet company runs, and where SeeBuyGet only matches (the second is told apart by its edge). */
export const GROW_WAYS: ReadonlyArray<{ title: MessageKey; body: MessageKey; match?: true }> = [
  { title: 'help.sign-up.settles', body: 'help.sign-up.settlesBody' },
  { title: 'help.sign-up.matches', body: 'help.sign-up.matchesBody', match: true },
];

/** Each block's place on its article's page and its heading (the page's "On this page" names it). */
export const EXTRA_ANCHOR: Readonly<Record<string, { anchor: string; title: 'help.electronic-note.freightTitle' | 'help.sign-up.growTitle' }>> = {
  'electronic-note': { anchor: 'freight', title: 'help.electronic-note.freightTitle' },
  'sign-up': { anchor: 'grow', title: 'help.sign-up.growTitle' },
};
