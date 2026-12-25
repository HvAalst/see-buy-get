import type { TrainingModule } from '../training.types';
import { am } from './business-borders.am';
import { bg } from './business-borders.bg';
import { fr } from './business-borders.fr';
import { ar } from './business-borders.ar';
import { en } from './business-borders.en';
import { nl } from './business-borders.nl';
import { sw } from './business-borders.sw';

/**
 * 2026-12-25 — THE BUSINESS APP, MODULE: GOODS ACROSS A BORDER (the owner: "We need training for business like how it is
 * integrated in hubs"). For a business that imports, exports, arranges it for clients (an expeditor) or clears goods for
 * others (a clearing agent): who does what at a border, an import and an export record, appointing a clearing agent (its
 * authorisation and its licence), the clearing desk, a customs hold and a release (and a parcel from abroad), quotations
 * and fee lines, and goods inside the European Union with the codes of Romania and Bulgaria. Its id is never renamed:
 * records are kept under it.
 */
export const BUSINESS_BORDERS: TrainingModule = {
  def: {
    id: 'business.borders',
    audience: 'business',
    // 2: imports and exports on one page, recorded with its plus (2026-12-25).
    version: 2,
    asksAgainFrom: 1,
    minutes: 8,
    pages: [
      { id: 'roles', icon: 'badge', help: 'business-clearing-authorisation' },
      { id: 'import', icon: 'box', help: 'import-by-sea-or-road' },
      { id: 'export', icon: 'paper', help: 'business-exports', picture: 'business.exportPapers' },
      { id: 'agent', icon: 'person', help: 'business-clearing-licence', picture: 'business.authorise' },
      { id: 'desk', icon: 'grid', help: 'business-clearing-desk', picture: 'business.desk' },
      { id: 'holds', icon: 'clock', help: 'parcel-from-abroad' },
      { id: 'quotes', icon: 'wallet', help: 'quotations' },
      { id: 'eu', icon: 'route', help: 'eu-goods-tick' },
    ],
    scenes: [
      { id: 'sentback', options: ['wait', 'forwarder', 'again'], best: 'again', help: 'business-exports' },
      { id: 'hold', options: ['blame', 'differ', 'staff'], best: 'differ', help: 'import-by-sea-or-road' },
      { id: 'sign', options: ['owner', 'again', 'borrow'], best: 'owner', help: 'business-clearing-authorisation' },
      { id: 'licence', options: ['wait', 'renew', 'stop'], best: 'renew', help: 'business-clearing-licence' },
      { id: 'parcel', options: ['release', 'dispose', 'leave'], best: 'leave', help: 'customs-clearing' },
      { id: 'word', options: ['staff', 'word', 'driver'], best: 'word', help: 'fiscal-codes-ro-bg' },
    ],
    pool: [
      { id: 'decides', options: ['customs', 'agent', 'app'], right: 'customs' },
      { id: 'fee', options: ['holds', 'pays', 'between'], right: 'between' },
      { id: 'written', options: ['licence', 'written', 'message'], right: 'written' },
      { id: 'codes', options: ['buyer', 'app', 'driver'], right: 'buyer' },
      { id: 'signs', options: ['anyone', 'owner', 'finance'], right: 'owner' },
      { id: 'check', options: ['typed', 'one', 'two'], right: 'two' },
      { id: 'lapse', options: ['carry', 'stop', 'move'], right: 'carry' },
      { id: 'desk', options: ['bottom', 'top', 'done'], right: 'top' },
      { id: 'hold', options: ['staff', 'agree', 'differ'], right: 'differ' },
      { id: 'air', options: ['not', 'yes', 'after'], right: 'not' },
      { id: 'rail', options: ['agent', 'importer', 'driver'], right: 'importer' },
      { id: 'stale', options: ['same', 'gone', 'out'], right: 'out' },
      { id: 'tick', options: ['tick', 'invoice', 'nothing'], right: 'tick' },
      { id: 'agree', options: ['paid', 'agreed', 'held'], right: 'agreed' },
    ],
    draw: 8,
    passPercent: 80,
    langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
  },
  words: { en, nl, sw, am, bg, fr, ar },
};
