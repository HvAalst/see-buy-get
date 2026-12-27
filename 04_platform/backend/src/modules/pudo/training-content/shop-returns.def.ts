import type { TrainingModule } from '../training.types';
import { am as shopReturnsAm } from './shop-returns.am';
import { bg as shopReturnsBg } from './shop-returns.bg';
import { fr as shopReturnsFr } from './shop-returns.fr';
import { ar as shopReturnsAr } from './shop-returns.ar';
import { en as shopReturnsEn } from './shop-returns.en';
import { nl as shopReturnsNl } from './shop-returns.nl';
import { sw as shopReturnsSw } from './shop-returns.sw';

/**
 * 2026-12-14 — THE SHOP APP, MODULE 2: A PARCEL NOBODY COLLECTS, AND A PARCEL GOING BACK. Shaped as `hub.floor` in
 * apps.defs.ts: pages, scenes and a test, with no practice round. In five languages. Its id is never renamed: people's
 * records are kept under it.
 */
export const SHOP_RETURNS: TrainingModule = {
  def: {
    id: 'shop.returns',
    audience: 'shop',
    // 2 (2026-12-14): the shop told on its bell, silence ending on the staff list, the free answer paying the shop,
    // "I never ordered this" told to staff.
    // 3 (2026-12-15): what a shop does with a box staff closed, as its country's rule says (E8): asked again, since what
    // the shop does with the box changed.
    // 4 (2026-12-16): a box for the hub is scanned out to the driver taking a bag there, on “Hand to the bus”; the
    // notice opens where the shop does it. Not asked again: what the shop does is unchanged, only where it is done.
    // 5 (2026-12-27): extra days and a way back paid by phone or QR code too, where the screen asks how it is paid.
    version: 5,
    asksAgainFrom: 3,
    minutes: 8,
    pages: [
      { id: 'free', icon: 'clock', help: 'hand-out-a-parcel', picture: 'returns.waiting' },
      { id: 'late', icon: 'wallet', help: 'hand-out-a-parcel', picture: 'returns.extraDays' },
      { id: 'word', icon: 'send', help: 'message-shop' },
      { id: 'answers', icon: 'person' },
      { id: 'giveup', icon: 'block' },
      { id: 'closed', icon: 'power', help: 'close-the-shop-for-now' },
      { id: 'wayback', icon: 'repeat', help: 'hand-out-a-parcel', picture: 'returns.wayBack' },
      { id: 'refused', icon: 'truck', help: 'freight-from-the-counter', picture: 'returns.refused' },
    ],
    scenes: [
      { id: 'late', options: ['waive', 'cash', 'gone'], best: 'cash', help: 'hand-out-a-parcel' },
      { id: 'throw', options: ['keep', 'sell', 'open'], best: 'keep', help: 'shop-shelves' },
      { id: 'proxy', options: ['refuse', 'phone', 'code'], best: 'code', help: 'hand-out-a-parcel' },
      { id: 'wayback', options: ['cash', 'free', 'later'], best: 'cash', help: 'hand-out-a-parcel' },
      { id: 'refused', options: ['nothing', 'giveup', 'ask'], best: 'ask', help: 'freight-from-the-counter' },
      { id: 'closed', options: ['away', 'close', 'move'], best: 'close', help: 'close-the-shop-for-now' },
    ],
    pool: [
      { id: 'free', options: ['three', 'seven', 'one'], right: 'three' },
      { id: 'remind', options: ['app', 'text', 'shop'], right: 'app' },
      { id: 'still', options: ['hand', 'refuse', 'staff'], right: 'hand' },
      { id: 'extra', options: ['before', 'after', 'never'], right: 'before' },
      { id: 'keeps', options: ['shop', 'float', 'sender'], right: 'shop' },
      { id: 'cap', options: ['cap', 'nolimit', 'value'], right: 'cap' },
      { id: 'giveup', options: ['receiver', 'store', 'shop'], right: 'receiver' },
      { id: 'queue', options: ['staff', 'bin', 'sender'], right: 'staff' },
      { id: 'notmine', options: ['stays', 'throw', 'give'], right: 'stays' },
      // 2026-12-14 — silence has an end: 14 days past the free time, the staff list.
      { id: 'silence', options: ['shop', 'staff', 'wait'], right: 'staff' },
      { id: 'closed', options: ['stop', 'run', 'end'], right: 'stop' },
      { id: 'proxycode', options: ['col', 'id', 'nothing'], right: 'col' },
      { id: 'wayback', options: ['cash', 'free', 'float'], right: 'cash' },
      { id: 'refused', options: ['back', 'kept', 'free'], right: 'back' },
      { id: 'whopays', options: ['sender', 'receiver', 'driver'], right: 'sender' },
    ],
    draw: 8,
    passPercent: 80,
    langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
  },
  words: { en: shopReturnsEn, nl: shopReturnsNl, sw: shopReturnsSw, am: shopReturnsAm, bg: shopReturnsBg, fr: shopReturnsFr, ar: shopReturnsAr },
};
