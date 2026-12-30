import type { TrainingModule } from '../training.types';
import { BUSINESS_BORDERS } from './business-borders.def';
import { BUSINESS_RECEIVING } from './business-receiving.def';
import { BUSINESS_LOADS } from './business-loads.def';
import { HUB_FEES } from './hub-fees.def';
import { SHOP_FLOAT } from './shop-float.def';
import { SHOP_RETURNS } from './shop-returns.def';
import { STORE_SELLING } from './store-selling.def';
import { am as driverHandoverAm } from './driver-handover.am';
import { bg as driverHandoverBg } from './driver-handover.bg';
import { fr as driverHandoverFr } from './driver-handover.fr';
import { ar as driverHandoverAr } from './driver-handover.ar';
import { en as driverHandoverEn } from './driver-handover.en';
import { nl as driverHandoverNl } from './driver-handover.nl';
import { pl as driverHandoverPl } from './driver-handover.pl';
import { ru as driverHandoverRu } from './driver-handover.ru';
import { sw as driverHandoverSw } from './driver-handover.sw';
import { am as fleetManagerAm } from './fleet-manager.am';
import { bg as fleetManagerBg } from './fleet-manager.bg';
import { fr as fleetManagerFr } from './fleet-manager.fr';
import { ar as fleetManagerAr } from './fleet-manager.ar';
import { en as fleetManagerEn } from './fleet-manager.en';
import { nl as fleetManagerNl } from './fleet-manager.nl';
import { sw as fleetManagerSw } from './fleet-manager.sw';
import { am as hubFloorAm } from './hub-receive.am';
import { bg as hubFloorBg } from './hub-receive.bg';
import { fr as hubFloorFr } from './hub-receive.fr';
import { ar as hubFloorAr } from './hub-receive.ar';
import { en as hubFloorEn } from './hub-receive.en';
import { nl as hubFloorNl } from './hub-receive.nl';
import { sw as hubFloorSw } from './hub-receive.sw';

/**
 * 2026-12-14 — THE PARTNER APPS' FIRST MODULES: the Hub app (a hub's people on the floor), the Driver app and the Fleet app
 * (the fleet office). Shaped as `shop.take-in` in index.ts; in five languages; their practice rounds on the real screens
 * follow. A module's id is never renamed: people's records are kept under it.
 */
export const APP_MODULES: readonly TrainingModule[] = [
  {
    def: {
      id: 'hub.floor',
      audience: 'hub',
      // 2026-12-15 — version 3: a practice round on the Hub app's own screens (apps/mdp/learn). 2026-12-24 — version 4: the screen
      // on the wall, connected from the phone; nobody who passed is asked again.
      version: 4,
      asksAgainFrom: 1,
      minutes: 8,
      practice: { app: 'mdp', lesson: 'floor' },
      pages: [
        { id: 'seal', icon: 'lock', help: 'bag-seals', picture: 'hub.seal' },
        { id: 'held', icon: 'warning', help: 'tampering', picture: 'hub.held' },
        { id: 'through', icon: 'globe', help: 'bag-from-another-country' },
        { id: 'sort', icon: 'grid', help: 'weigh-a-parcel' },
        { id: 'customs', icon: 'plane', help: 'parcels-abroad-at-the-hub', picture: 'hub.customs' },
        { id: 'door', icon: 'home', help: 'set-aside-at-the-sort', picture: 'hub.door' },
        { id: 'load', icon: 'badge', help: 'hub-floor-round', picture: 'hub.load' },
        { id: 'signal', icon: 'offline', help: 'hub-no-signal' },
        { id: 'wall', icon: 'tv', help: 'hub-wall-screen' },
      ],
      scenes: [
        { id: 'seal', options: ['guess', 'again', 'open'], best: 'again', help: 'bag-seals' },
        { id: 'cut', options: ['report', 'open', 'sort'], best: 'report', help: 'tampering' },
        { id: 'badge', options: ['plate', 'lend', 'photo'], best: 'photo', help: 'hub-floor-round' },
        { id: 'abroad', options: ['release', 'hold', 'sort'], best: 'hold', help: 'parcels-abroad-at-the-hub' },
        { id: 'door', options: ['hand', 'bag', 'wait'], best: 'wait', help: 'set-aside-at-the-sort' },
        { id: 'signal', options: ['wait', 'kept', 'paper'], best: 'wait', help: 'hub-no-signal' },
      ],
      pool: [
        { id: 'seal', options: ['seal', 'screen', 'tag'], right: 'seal' },
        { id: 'third', options: ['held', 'opened', 'driver'], right: 'held' },
        { id: 'held', options: ['ops', 'owner', 'you'], right: 'ops' },
        { id: 'cutparcel', options: ['tape', 'report', 'open'], right: 'report' },
        { id: 'badge', options: ['plate', 'trust', 'compare'], right: 'compare' },
        { id: 'nophoto', options: ['load', 'id', 'call'], right: 'id' },
        { id: 'weigh', options: ['price', 'told', 'stop'], right: 'told' },
        { id: 'whole', options: ['empty', 'hold', 'pass'], right: 'pass' },
        { id: 'foreign', options: ['person', 'hub', 'driver'], right: 'person' },
        { id: 'customs', options: ['bag', 'shelf', 'carrier'], right: 'shelf' },
        { id: 'nosignal', options: ['sort', 'load', 'nothing'], right: 'sort' },
        { id: 'notplanned', options: ['back', 'report', 'sort'], right: 'sort' },
        { id: 'empties', options: ['keep', 'back', 'driver'], right: 'back' },
        { id: 'waits', options: ['load', 'empty', 'keep'], right: 'keep' },
        { id: 'screen', options: ['connect', 'refuse', 'later'], right: 'refuse' },
      ],
      draw: 8,
      passPercent: 80,
      langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
    },
    words: { en: hubFloorEn, nl: hubFloorNl, sw: hubFloorSw, am: hubFloorAm, bg: hubFloorBg, fr: hubFloorFr, ar: hubFloorAr },
  },
  {
    def: {
      id: 'driver.handover',
      audience: 'driver',
      // 2026-12-27 — version 3: a bag is opened from the list first (My loads is a list, a load opens on its own sheet).
      version: 3,
      asksAgainFrom: 1,
      minutes: 8,
      pages: [
        { id: 'badge', icon: 'badge', help: 'badge-photo', picture: 'driver.badge' },
        { id: 'count', icon: 'check', help: 'driver-load-out', picture: 'driver.count' },
        { id: 'bags', icon: 'bag', help: 'bag-seals', picture: 'driver.bags' },
        { id: 'pickup', icon: 'truck', help: 'held-on-the-road' },
        { id: 'door', icon: 'key', help: 'paid-at-the-door', picture: 'driver.door' },
        { id: 'damage', icon: 'camera', help: 'freight-delivery', picture: 'driver.damage' },
        { id: 'paid', icon: 'wallet', help: 'paid-at-the-door' },
        { id: 'signal', icon: 'offline', help: 'no-signal' },
      ],
      scenes: [
        { id: 'badge', options: ['photo', 'no', 'code'], best: 'no', help: 'road-route-and-badge' },
        { id: 'loose', options: ['all', 'ignore', 'some'], best: 'some', help: 'driver-load-out' },
        { id: 'cut', options: ['report', 'tape', 'check'], best: 'report', help: 'bag-seals' },
        { id: 'door', options: ['hand', 'nocode', 'later'], best: 'nocode', help: 'paid-at-the-door' },
        { id: 'damage', options: ['pay', 'judge', 'note'], best: 'note', help: 'freight-delivery' },
        { id: 'signal', options: ['scan', 'badge', 'typed'], best: 'scan', help: 'no-signal' },
      ],
      pool: [
        { id: 'badgecode', options: ['number', 'badge', 'plate'], right: 'badge' },
        { id: 'photo', options: ['wait', 'id', 'notme'], right: 'notme' },
        { id: 'loadout', options: ['say', 'confirm', 'drive'], right: 'say' },
        { id: 'carried', options: ['records', 'pay', 'received'], right: 'received' },
        { id: 'closed', options: ['leave', 'find', 'home'], right: 'find' },
        { id: 'text', options: ['sms', 'leave', 'app'], right: 'app' },
        { id: 'refused', options: ['keep', 'leave', 'hub'], right: 'keep' },
        { id: 'reservation', options: ['later', 'note', 'fix'], right: 'note' },
        { id: 'held', options: ['office', 'drive', 'say'], right: 'say' },
        { id: 'nosignal', options: ['end', 'start', 'seal'], right: 'start' },
        { id: 'shipper', options: ['sbg', 'receiver', 'shipper'], right: 'shipper' },
        { id: 'payphone', options: ['theirs', 'own', 'photo'], right: 'own' },
        { id: 'handback', options: ['handback', 'silent', 'friend'], right: 'handback' },
        { id: 'answer', options: ['call', 'once', 'nothing'], right: 'once' },
      ],
      draw: 8,
      passPercent: 80,
      langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar', 'pl', 'ru'],
    },
    words: { en: driverHandoverEn, nl: driverHandoverNl, sw: driverHandoverSw, am: driverHandoverAm, bg: driverHandoverBg, fr: driverHandoverFr, ar: driverHandoverAr, pl: driverHandoverPl, ru: driverHandoverRu },
  },
  {
    def: {
      id: 'fleet.manager',
      audience: 'fleet',
      // 2026-12-15 — version 3: a practice round on the Fleet app's own screens (apps/fleet/learn).
      version: 3,
      asksAgainFrom: 1,
      minutes: 8,
      practice: { app: 'fleet', lesson: 'manager' },
      pages: [
        { id: 'papers', icon: 'clock', help: 'papers-that-expire', picture: 'fleet.papers' },
        { id: 'drivers', icon: 'person', help: 'fleet-roster' },
        { id: 'codes', icon: 'scan', help: 'fleet-vehicles', picture: 'fleet.codes' },
        { id: 'shifts', icon: 'power', help: 'hours-of-service' },
        { id: 'dispatch', icon: 'route', help: 'fleet-partners' },
        { id: 'money', icon: 'wallet', help: 'fleet-earnings', picture: 'fleet.money' },
        { id: 'still', icon: 'phone', help: 'standing-still', picture: 'fleet.still' },
        { id: 'stopped', icon: 'block', help: 'fleet-stopped' },
      ],
      scenes: [
        { id: 'licence', options: ['type', 'read', 'vehicle'], best: 'read', help: 'papers-that-expire' },
        { id: 'stopped', options: ['return', 'hide', 'deliver'], best: 'deliver', help: 'fleet-stopped' },
        { id: 'leave', options: ['replace', 'hold', 'wait'], best: 'replace', help: 'fleet-roster' },
        { id: 'dispatch', options: ['put', 'start', 'rest'], best: 'rest', help: 'hours-of-service' },
        { id: 'sticker', options: ['nothing', 'renew', 'scrap'], best: 'renew', help: 'fleet-vehicles' },
        { id: 'still', options: ['call', 'assume', 'ignore'], best: 'call', help: 'standing-still' },
      ],
      pool: [
        { id: 'nodate', options: ['off', 'staff', 'nothing'], right: 'nothing' },
        { id: 'lapse', options: ['goes', 'ended', 'warn'], right: 'ended' },
        { id: 'card', options: ['yours', 'theirs', 'silent'], right: 'yours' },
        { id: 'stopnew', options: ['all', 'new', 'nothing'], right: 'new' },
        { id: 'who', options: ['bell', 'yes', 'no'], right: 'no' },
        { id: 'orders', options: ['gone', 'back', 'kept'], right: 'gone' },
        { id: 'shift', options: ['office', 'driver', 'either'], right: 'driver' },
        { id: 'takeoff', options: ['now', 'after', 'office'], right: 'after' },
        { id: 'badgephoto', options: ['sent', 'driver', 'checked'], right: 'checked' },
        { id: 'wrongcodes', options: ['call', 'new', 'stop'], right: 'call' },
        { id: 'partner', options: ['cheapest', 'first', 'you'], right: 'first' },
        { id: 'price', options: ['sbg', 'shipper', 'you'], right: 'you' },
        { id: 'assign', options: ['yes', 'no', 'office'], right: 'no' },
        { id: 'booked', options: ['same', 'bank', 'differ'], right: 'differ' },
      ],
      draw: 8,
      passPercent: 80,
      langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
    },
    words: { en: fleetManagerEn, nl: fleetManagerNl, sw: fleetManagerSw, am: fleetManagerAm, bg: fleetManagerBg, fr: fleetManagerFr, ar: fleetManagerAr },
  },
  // 2026-12-14 — the lessons not yet written after slice 2: the hub's fees, a parcel nobody collects or going back, the shop's money.
  HUB_FEES,
  SHOP_RETURNS,
  SHOP_FLOAT,
  // 2026-12-25 — the Business app's first two: sending a load in the country, and goods across a border.
  BUSINESS_LOADS,
  BUSINESS_BORDERS,
  // …and a short third, for a business that only receives: the two above are written for a sender.
  BUSINESS_RECEIVING,
  // 2026-12-30 — the Store app, for somebody who sells in a chat: from the order link to the money.
  STORE_SELLING,
];
