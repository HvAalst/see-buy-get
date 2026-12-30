import type { components } from '../../lib/sbg';
import type { Translate } from '../../shared/i18n';
import { money, releaseStage } from './logic';
import type { ParcelView } from './types';

/**
 * 2026-12-30 — A PARCEL SOLD IN A CHAT, AT THIS COUNTER (backend sale.types.ts). Its buyer looks at the goods, pays the seller straight, and
 * the seller says the money is there; only then does the server let it be handed over. The shop takes no money for the goods, and neither do
 * we. Where the sale stands is the server's word, read again every few seconds: nothing is worked out here but which step that is.
 */
export type SaleAtCounter = components['schemas']['SaleAtCounter'];
export type SaleUnwantedWhy = components['schemas']['CounterUnwantedDto']['why'];

/** The server's own four (SALE_UNWANTED_WHY). */
export const UNWANTED_WHY = [
  { value: 'not_as_shown', labelKey: 'agent.sale.why.notAsShown' },
  { value: 'damaged', labelKey: 'agent.sale.why.damaged' },
  { value: 'wrong_item', labelKey: 'agent.sale.why.wrongItem' },
  { value: 'changed_mind', labelKey: 'agent.sale.why.changedMind' },
] as const satisfies ReadonlyArray<{ value: SaleUnwantedWhy; labelKey: string }>;

/** Read again this often while somebody stands at the counter, and by itself no longer than this after the last news: then it is one tap. */
export const SALE_READ_EVERY_MS = 3_000;
export const SALE_READ_FOR_MS = 15 * 60_000;

/** Sold in a chat, and the seller does not have the money yet: the steps come before the hand-over. */
export const saleOpen = (p: Pick<ParcelView, 'sale'> | null | undefined): boolean => Boolean(p?.sale && !p.sale.paid);

/** The parcel whose sale this screen follows: one that stands here to be collected. */
export const saleFollowed = (p: ParcelView | null | undefined): string | null => (p && saleOpen(p) && releaseStage(p.status) === 'otp' ? p.parcelId : null);

/** Still going on at the counter. Anything else (sent back, over, called off) is read off the parcel itself again. */
const GOING_ON: ReadonlyArray<SaleAtCounter['state']> = ['at_shop', 'said_paid', 'not_seen'];
export const saleGoesOn = (s: Pick<SaleAtCounter, 'state'>): boolean => GOING_ON.includes(s.state);

/** What the counter does now. The digits first, also where the buyer said on their own page that they paid before they came. */
export type SaleStep = 'code' | 'pay' | 'wait' | 'not_seen' | 'unwanted';
export function saleStep(s: Pick<SaleAtCounter, 'state' | 'shown'>): SaleStep {
  if (s.state === 'unwanted') return 'unwanted';
  if (!s.shown) return 'code';
  if (s.state === 'said_paid') return 'wait';
  return s.state === 'not_seen' ? 'not_seen' : 'pay';
}

/** A door that refused because the seller does not have the money yet: the order it names. */
export function saleRefused(error: { params?: Record<string, unknown> } | null | undefined): string | null {
  const id = error?.params?.sale;
  return typeof id === 'string' && id ? id : null;
}

/** The step, read aloud. */
export function saleAloud(s: SaleAtCounter | null | undefined, t: Translate): string {
  if (!s) return t('agent.sale.loading');
  const who = { seller: s.seller, buyer: s.buyer };
  switch (saleStep(s)) {
    case 'code':
      return `${t('agent.sale.aloudCode')} ${t('agent.sale.codeHint')}`;
    case 'wait':
      return `${t('agent.sale.waiting', who)}. ${t('agent.sale.waitingDetail', who)}`;
    case 'not_seen':
      return `${t('agent.sale.notSeen', who)}. ${t('agent.sale.notSeenDetail')}`;
    case 'unwanted':
      return `${t('agent.sale.packAgain')}. ${t('agent.sale.packAgainDetail', who)}`;
    default:
      return `${t(s.lookFirst ? 'agent.sale.look' : 'agent.sale.noLook')}. ${t('agent.sale.pays', who)}: ${money(s.total, s.currency)}. ${t('agent.sale.notYou')}`;
  }
}
