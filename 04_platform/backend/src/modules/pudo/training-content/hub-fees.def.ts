import type { TrainingModule } from '../training.types';
import { am } from './hub-fees.am';
import { bg } from './hub-fees.bg';
import { fr } from './hub-fees.fr';
import { ar } from './hub-fees.ar';
import { en } from './hub-fees.en';
import { nl } from './hub-fees.nl';
import { sw } from './hub-fees.sw';

/**
 * 2026-12-14 — THE HUB APP, MODULE 2: THE HUB'S FEES (the owner, 2026-10-26: "Its own fee"). What a hub charges, what it is
 * paid and when, and how its owner sets the fees: the sort fee and the fee for a bag passed on (MdpService.setPrice, the
 * country's ceiling, staff approval above it), the receiving fee per unit for stores' parcels in bulk (HubArrivalService), and
 * what a parcel already sold keeps. Shaped as `hub.floor` in apps.defs.ts; its id is never renamed: records are kept under it.
 */
export const HUB_FEES: TrainingModule = {
  def: {
    id: 'hub.fees',
    audience: 'hub',
    // 2026-12-15 — version 2: the pay card is "What you earned and were paid", with what is still owed and the last payment.
    // 2026-12-15 — version 3: a practice round on the Hub app's own screens (apps/mdp/learn).
    version: 3,
    asksAgainFrom: 1,
    minutes: 8,
    practice: { app: 'mdp', lesson: 'fees' },
    pages: [
      { id: 'own', icon: 'wallet', help: 'hub-sort-fee', picture: 'hub.fee' },
      { id: 'paid', icon: 'parcel', help: 'hub-sort-fee' },
      { id: 'near', icon: 'search', help: 'zones-you-serve' },
      { id: 'change', icon: 'edit', help: 'hub-sort-fee', picture: 'hub.feeSheet' },
      { id: 'ceiling', icon: 'lock', help: 'hub-sort-fee', picture: 'hub.feeWaits' },
      { id: 'sold', icon: 'clock', help: 'hub-sort-fee' },
      { id: 'receiving', icon: 'box', help: 'hub-bulk', picture: 'hub.receiving' },
      { id: 'earned', icon: 'check', help: 'what-the-partner-owes-you' },
    ],
    scenes: [
      { id: 'lower', options: ['wait', 'now', 'ask'], best: 'now', help: 'hub-sort-fee' },
      { id: 'ceiling', options: ['sort', 'stop', 'again'], best: 'sort', help: 'hub-sort-fee' },
      { id: 'clerk', options: ['staff', 'promise', 'owner'], best: 'owner', help: 'hub-sort-fee' },
      { id: 'near', options: ['zones', 'fee', 'wait'], best: 'fee', help: 'zones-you-serve' },
      { id: 'bulk', options: ['new', 'short', 'count'], best: 'count', help: 'hub-bulk' },
      { id: 'passon', options: ['pass', 'open', 'hold'], best: 'pass', help: 'hub-sort-fee' },
    ],
    pool: [
      { id: 'who', options: ['owner', 'staff', 'people'], right: 'owner' },
      { id: 'start', options: ['list', 'nothing', 'median'], right: 'list' },
      { id: 'ontop', options: ['all', 'less', 'half'], right: 'all' },
      { id: 'sold', options: ['old', 'new', 'both'], right: 'old' },
      { id: 'ceiling', options: ['was', 'asked', 'none'], right: 'was' },
      { id: 'refused', options: ['card', 'email', 'never'], right: 'card' },
      { id: 'near', options: ['hubs', 'shops', 'paid'], right: 'hubs' },
      { id: 'cheaper', options: ['yours', 'nearest', 'shop'], right: 'yours' },
      { id: 'passon', options: ['passed', 'opened', 'loaded'], right: 'passed' },
      { id: 'counter', options: ['own', 'same', 'list'], right: 'own' },
      { id: 'bulkfee', options: ['free', 'list', 'refused'], right: 'free' },
      { id: 'booked', options: ['booked', 'new', 'choose'], right: 'booked' },
      { id: 'fewer', options: ['six', 'eight', 'none'], right: 'six' },
      { id: 'when', options: ['sorted', 'collected', 'month'], right: 'sorted' },
    ],
    draw: 8,
    passPercent: 80,
    langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
  },
  words: { en, nl, sw, am, bg, fr, ar },
};
