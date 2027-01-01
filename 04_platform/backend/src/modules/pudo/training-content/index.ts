import type { TrainingModule } from '../training.types';
import { APP_MODULES } from './apps.defs';
import { am as shopTakeInAm } from './shop-take-in.am';
import { bg as shopTakeInBg } from './shop-take-in.bg';
import { fr as shopTakeInFr } from './shop-take-in.fr';
import { ar as shopTakeInAr } from './shop-take-in.ar';
import { en as shopTakeInEn } from './shop-take-in.en';
import { nl as shopTakeInNl } from './shop-take-in.nl';
import { sw as shopTakeInSw } from './shop-take-in.sw';
import { en as staffCountryEn } from './staff-country.en';
import { en as staffEveryoneEn } from './staff-everyone.en';
import { STAFF_ROLE_MODULES } from './staff-roles.defs';

/**
 * 2026-12-14 — THE MODULES THERE ARE (training.types.ts says what a module is). One entry each: what it asks, of whom, and
 * its words in every language it is written in. A module's id is never renamed: people's records are kept under it.
 *
 * - `version` goes up when what is taught changes; the new version waits until an administrator has read and released it.
 * - `asksAgainFrom` goes up with it only when a pass of the older version should no longer count.
 * - The pool is larger than the draw, so two tests are not the same test.
 */
export const TRAINING_MODULES: readonly TrainingModule[] = [
  {
    def: {
      id: 'shop.take-in',
      audience: 'shop',
      // 2026-12-24 — version 3: a television that shows the place on the shelf; nobody who passed is asked again.
      // 2026-12-27 — version 4: a counter where phone or QR code comes first and cash second; nobody who passed is asked again.
      version: 4,
      asksAgainFrom: 1,
      minutes: 8,
      practice: { app: 'agent', lesson: 'take-in' },
      pages: [
        { id: 'scan', icon: 'scan', help: 'take-in-a-parcel', picture: 'shop.scanFirst' },
        { id: 'signal', icon: 'offline', help: 'no-signal', picture: 'shop.setAside' },
        { id: 'pay', icon: 'wallet', help: 'take-in-a-booked-parcel', picture: 'shop.price' },
        { id: 'weigh', icon: 'scale', help: 'site-tools' },
        { id: 'look', icon: 'search', help: 'take-in-a-booked-parcel' },
        { id: 'papers', icon: 'globe', help: 'take-in-a-booked-parcel', picture: 'shop.papers' },
        { id: 'refuse', icon: 'block', help: 'take-in-a-booked-parcel', picture: 'shop.refuse' },
        { id: 'takein', icon: 'camera', help: 'take-in-a-booked-parcel' },
        { id: 'television', icon: 'tv', help: 'shop-screens' },
      ],
      scenes: [
        { id: 'price', options: ['screen', 'offer', 'weight'], best: 'screen', help: 'take-in-a-booked-parcel' },
        { id: 'signal', options: ['walkup', 'aside', 'away'], best: 'aside', help: 'no-signal' },
        { id: 'forbidden', options: ['trust', 'remove', 'refuse'], best: 'refuse', help: 'take-in-a-booked-parcel' },
        { id: 'papers', options: ['tick', 'store', 'other'], best: 'store', help: 'take-in-a-booked-parcel' },
        { id: 'two', options: ['tape', 'refuse', 'each'], best: 'each', help: 'take-in-a-booked-parcel' },
      ],
      pool: [
        { id: 'first', options: ['scan', 'ask', 'weigh'], right: 'scan' },
        { id: 'locked', options: ['screen', 'today', 'agree'], right: 'screen' },
        { id: 'online', options: ['nothing', 'cash', 'fee'], right: 'nothing' },
        { id: 'photo', options: ['proof', 'face', 'label'], right: 'proof' },
        { id: 'signal', options: ['aside', 'walkup', 'driver'], right: 'aside' },
        { id: 'leaking', options: ['refuse', 'bag', 'low'], right: 'refuse' },
        { id: 'open', options: ['stays', 'ends', 'moves'], right: 'stays' },
        { id: 'papers', options: ['store', 'tick', 'leave'], right: 'store' },
        { id: 'sticker', options: ['fresh', 'again', 'same'], right: 'fresh' },
        { id: 'unpaid', options: ['wait', 'cash', 'later'], right: 'wait' },
        { id: 'heavier', options: ['scale', 'booked', 'round'], right: 'scale' },
        { id: 'place', options: ['said', 'any', 'back'], right: 'said' },
        { id: 'seen', options: ['refuse', 'trust', 'take'], right: 'refuse' },
        { id: 'cash', options: ['after', 'before', 'either'], right: 'after' },
      ],
      draw: 8,
      passPercent: 80,
      langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],
    },
    words: { en: shopTakeInEn, nl: shopTakeInNl, sw: shopTakeInSw, am: shopTakeInAm, bg: shopTakeInBg, fr: shopTakeInFr, ar: shopTakeInAr },
  },
  {
    def: {
      id: 'staff.everyone',
      audience: 'staff',
      staffRole: 'everyone',
      // 2027-01-01 — version 3: stopping a fleet goes in six steps, and is looked at again on a day; nobody who passed is asked again.
      version: 3,
      asksAgainFrom: 1,
      // Data protection is passed again every year.
      validDays: 365,
      minutes: 10,
      pages: [
        { id: 'record', icon: 'edit' },
        { id: 'two', icon: 'key' },
        { id: 'reads', icon: 'search' },
        { id: 'papers', icon: 'lock' },
        { id: 'files', icon: 'send', picture: 'staff.fileOutside' },
        { id: 'damage', icon: 'warning' },
        { id: 'promises', icon: 'info' },
        { id: 'decide', icon: 'check', picture: 'staff.fleetStop' },
      ],
      scenes: [
        { id: 'payout', options: ['change', 'theirs', 'email'], best: 'theirs' },
        { id: 'second', options: ['approve', 'lend', 'read'], best: 'read' },
        { id: 'damage', options: ['judge', 'both', 'close'], best: 'both' },
        { id: 'lookup', options: ['look', 'ask', 'refuse'], best: 'refuse' },
        { id: 'bsn', options: ['never', 'note', 'files'], best: 'never' },
      ],
      pool: [
        { id: 'approve', options: ['other', 'later', 'lend'], right: 'other' },
        { id: 'hours', options: ['theirs', 'change', 'note'], right: 'theirs' },
        { id: 'copy', options: ['upload', 'files', 'chat'], right: 'upload' },
        { id: 'bsn', options: ['never', 'vetting', 'asked'], right: 'never' },
        { id: 'outside', options: ['link', 'attach', 'photo'], right: 'link' },
        { id: 'text', options: ['never', 'once', 'number'], right: 'never' },
        { id: 'country', options: ['apart', 'gone', 'fault'], right: 'apart' },
        { id: 'cover', options: ['stated', 'always', 'photo'], right: 'stated' },
        { id: 'price', options: ['stands', 'refund', 'credit'], right: 'stands' },
        { id: 'heard', options: ['other', 'photos', 'none'], right: 'other' },
        { id: 'stop', options: ['why', 'all', 'quiet'], right: 'why' },
        { id: 'signin', options: ['no', 'yes', 'watch'], right: 'no' },
        { id: 'reads', options: ['read', 'nothing', 'driver'], right: 'read' },
        { id: 'pay', options: ['quote', 'pay', 'hold'], right: 'quote' },
        { id: 'choice', options: ['now', 'pending', 'quiet'], right: 'now' },
      ],
      draw: 10,
      passPercent: 80,
      secondsEach: 60,
      langs: ['en'],
    },
    words: { en: staffEveryoneEn },
  },
  {
    def: {
      id: 'staff.country',
      audience: 'staff',
      staffRole: 'admin',
      version: 2,
      asksAgainFrom: 1,
      minutes: 12,
      pages: [
        { id: 'ladder', icon: 'route' },
        { id: 'rate', icon: 'wallet' },
        { id: 'company', icon: 'badge' },
        { id: 'papers', icon: 'check', picture: 'staff.paperVerify' },
        { id: 'two', icon: 'key', picture: 'staff.proposal' },
        { id: 'after', icon: 'settings' },
        { id: 'lapse', icon: 'clock' },
        { id: 'lower', icon: 'warning' },
      ],
      scenes: [
        { id: 'rate', options: ['key', 'book', 'wait'], best: 'book' },
        { id: 'self', options: ['own', 'other', 'leave'], best: 'leave' },
        { id: 'papers', options: ['mine', 'verify', 'partner'], best: 'verify' },
        { id: 'lapse', options: ['raise', 'renew', 'hide'], best: 'renew' },
        { id: 'lower', options: ['wait', 'read', 'blind'], best: 'read' },
      ],
      pool: [
        { id: 'ladder', options: ['right', 'wrong1', 'wrong2'], right: 'right' },
        { id: 'coming', options: ['signups', 'parcels', 'all'], right: 'signups' },
        { id: 'rate', options: ['rate', 'prices', 'tax'], right: 'rate' },
        { id: 'two', options: ['other', 'me', 'key'], right: 'other' },
        { id: 'until', options: ['nothing', 'signups', 'half'], right: 'nothing' },
        { id: 'established', options: ['derived', 'typed', 'time'], right: 'derived' },
        { id: 'verify', options: ['other', 'me', 'nobody'], right: 'other' },
        { id: 'record', options: ['full', 'name', 'logo'], right: 'full' },
        { id: 'lapse', options: ['zero', 'nothing', 'closed'], right: 'zero' },
        { id: 'lowering', options: ['one', 'two', 'three'], right: 'one' },
        { id: 'behind', options: ['cost', 'log', 'map'], right: 'cost' },
        { id: 'texts', options: ['twilio', 'phone', 'rate'], right: 'twilio' },
        { id: 'own', options: ['own', 'copy', 'group'], right: 'own' },
        { id: 'rules', options: ['held', 'code', 'all'], right: 'held' },
      ],
      draw: 10,
      passPercent: 80,
      secondsEach: 75,
      langs: ['en'],
    },
    words: { en: staffCountryEn },
  },
  // The working roles' own lessons (vetting, money, support): staff-roles.defs.ts.
  ...STAFF_ROLE_MODULES,
  ...APP_MODULES,
];
