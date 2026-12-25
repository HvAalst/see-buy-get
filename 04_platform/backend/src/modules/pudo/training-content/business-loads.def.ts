import type { TrainingModule } from '../training.types';
import { am } from './business-loads.am';
import { bg } from './business-loads.bg';
import { fr } from './business-loads.fr';
import { ar } from './business-loads.ar';
import { en } from './business-loads.en';
import { nl } from './business-loads.nl';
import { sw } from './business-loads.sw';

/**
 * 2026-12-25 — THE BUSINESS APP, MODULE 1: SENDING A LOAD IN THE COUNTRY (the owner: "We need training for business like how
 * it is integrated in hubs"). For a business that sends goods (a shipper) or arranges sending for its clients (an expeditor):
 * posting a load on the open board or ordering it under a contract, the consignment note, several packages, what is done
 * before pickup (labels, seals, instructions, the driver's reservations), the road, the delivery code, refused goods,
 * claims, withdrawing and rating, and who of the business may do what. Shaped on the app's "Domestic" section (Loads, and
 * space on a carrier's run); its source is apps/business/screens/PostLoad.tsx, LoadsScreen.tsx and the Load*.tsx beside it.
 * Its id is never renamed: records are kept under it.
 */
export const BUSINESS_LOADS: TrainingModule = {
  def: {
    id: 'business.loads',
    audience: 'business',
    version: 1,
    asksAgainFrom: 1,
    minutes: 8,
    // A practice round on the Business app's own screens, on an example business (frontend apps/business/learn).
    practice: { app: 'business', lesson: 'loads' },
    pages: [
      { id: 'post', icon: 'send', help: 'business-loads', picture: 'business.postSteps' },
      { id: 'note', icon: 'paper', help: 'business-note', picture: 'business.noteLinks' },
      { id: 'packages', icon: 'box', help: 'load-labels' },
      { id: 'pickup', icon: 'lock', help: 'load-seals', picture: 'business.seals' },
      { id: 'road', icon: 'truck', help: 'load-on-the-road' },
      { id: 'door', icon: 'check', help: 'load-delivery-code', picture: 'business.refusal' },
      { id: 'wrong', icon: 'warning', help: 'withdraw-or-rate-a-load' },
      { id: 'after', icon: 'person', help: 'business-people' },
    ],
    scenes: [
      { id: 'refused', options: ['wait', 'decide', 'receiver'], best: 'decide', help: 'business-loads' },
      { id: 'seal', options: ['write', 'phone', 'skip'], best: 'write', help: 'load-seals' },
      { id: 'nocode', options: ['driver', 'post', 'arrived'], best: 'arrived', help: 'load-delivery-code' },
      { id: 'reserve', options: ['dispute', 'agree', 'ignore'], best: 'dispute', help: 'business-loads' },
      { id: 'viewer', options: ['try', 'owner', 'again'], best: 'owner', help: 'business-people' },
      { id: 'paid', options: ['pay', 'wait', 'reference'], best: 'reference', help: 'business-loads' },
    ],
    pool: [
      { id: 'board', options: ['all', 'contract', 'accept'], right: 'all' },
      { id: 'money', options: ['seebuyget', 'receiver', 'you'], right: 'you' },
      { id: 'collectday', options: ['now', 'waits', 'refused'], right: 'waits' },
      { id: 'contractprice', options: ['contract', 'board', 'step'], right: 'contract' },
      { id: 'noteprice', options: ['always', 'never', 'unless'], right: 'unless' },
      { id: 'link', options: ['login', 'once', 'mail'], right: 'once' },
      { id: 'packages', options: ['one', 'many', 'single'], right: 'one' },
      { id: 'labelsuntil', options: ['delivered', 'taken', 'price'], right: 'taken' },
      { id: 'sealnum', options: ['shown', 'staff', 'read'], right: 'read' },
      { id: 'reserve', options: ['written', 'hours', 'agree'], right: 'agree' },
      { id: 'code', options: ['arrived', 'driver', 'staff'], right: 'arrived' },
      { id: 'refuse48', options: ['kept', 'back', 'receiver'], right: 'back' },
      { id: 'claim7', options: ['day', 'month', 'seven'], right: 'seven' },
      { id: 'viewer', options: ['see', 'post', 'rate'], right: 'see' },
    ],
    draw: 8,
    passPercent: 80,
    langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
  },
  words: { en, nl, sw, am, bg, fr, ar },
};
