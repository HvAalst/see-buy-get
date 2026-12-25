import type { TrainingModule } from '../training.types';
import { am } from './business-receiving.am';
import { bg } from './business-receiving.bg';
import { fr } from './business-receiving.fr';
import { ar } from './business-receiving.ar';
import { en } from './business-receiving.en';
import { nl } from './business-receiving.nl';
import { sw } from './business-receiving.sw';

/**
 * 2026-12-25 — THE BUSINESS APP, MODULE: RECEIVING GOODS (the owner, on the weakness that a business that only receives
 * was offered two lessons written for a sender: "You can fix the weaknesses as recommended"). A short one, for a business
 * whose suppliers send to its own places: the code of a place, reading “Coming in”, what the driver records at the door
 * and a refusal, “Still expected”, and the receiver’s copy of the consignment note with who claims for a problem. It has
 * no practice round: a receiver taps little, and what matters happens at the door. Its id is never renamed: records are
 * kept under it.
 */
export const BUSINESS_RECEIVING: TrainingModule = {
  def: {
    id: 'business.receiving',
    audience: 'business',
    version: 1,
    asksAgainFrom: 1,
    minutes: 5,
    pages: [
      { id: 'places', icon: 'pin', help: 'business-coming-in' },
      { id: 'coming', icon: 'truck', help: 'business-coming-in' },
      { id: 'door', icon: 'box', help: 'electronic-note' },
      { id: 'still', icon: 'clock', help: 'business-coming-in' },
      { id: 'note', icon: 'paper', help: 'business-coming-in', picture: 'business.noteLinks' },
    ],
    scenes: [
      { id: 'code', options: ['address', 'send', 'signin'], best: 'send', help: 'business-coming-in' },
      { id: 'short', options: ['sign', 'refuse', 'tell'], best: 'tell', help: 'electronic-note' },
      { id: 'damaged', options: ['supplier', 'staff', 'wait'], best: 'supplier', help: 'business-coming-in' },
      { id: 'wrong', options: ['keep', 'refuse', 'pay'], best: 'refuse', help: 'business-coming-in' },
    ],
    pool: [
      { id: 'code', options: ['place', 'all', 'price'], right: 'place' },
      { id: 'price', options: ['between', 'owners', 'later'], right: 'between' },
      { id: 'door', options: ['driver', 'you', 'supplier'], right: 'driver' },
      { id: 'refused', options: ['you', 'sender', 'staff'], right: 'sender' },
      { id: 'still', options: ['claim', 'gone', 'still'], right: 'still' },
      { id: 'closed', options: ['both', 'nobody', 'supplier'], right: 'nobody' },
      { id: 'claim', options: ['always', 'term', 'never'], right: 'term' },
      { id: 'judge', options: ['pays', 'report', 'charged'], right: 'report' },
      { id: 'viewer', options: ['booker', 'finance', 'viewer'], right: 'viewer' },
    ],
    draw: 6,
    passPercent: 80,
    langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
  },
  words: { en, nl, sw, am, bg, fr, ar },
};
