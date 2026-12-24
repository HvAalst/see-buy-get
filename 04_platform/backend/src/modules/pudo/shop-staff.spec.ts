import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import { BagClosureController } from './bag-closure.controller';
import { HubArrivalController } from './hub-arrival.controller';
import { BusinessDoorController } from './business-door.controller';
import { HubContactController } from './hub-contact.controller';
import { SbgController } from './pudo.controller';
import { CounterLogInterceptor } from './shop-staff.controller';
import { ClosedBoxController } from './closed-box.controller';
import { COUNTER_ACTS } from './shop-staff.service';
import { NOTICE_LANGS, said, sayIn } from './notice-words/say';
import { TamperController } from './tamper.controller';
import { isShopStaff, STAFF_KEY_PREFIX } from './shop-staff.types';

/**
 * THE COUNTER LOG reads acts by the name of the route handler that does them. A handler renamed would stop being logged
 * without a word — so every name it keeps must be one a watched controller has: the shop's and the hub's own, a bag closed,
 * a parcel or a bag reported tampered. And each of those controllers must be watched.
 */
describe('the counter’s own record of who did what', () => {
  it('names only handlers the watched controllers have, and watches each of them', () => {
    const watched = [SbgController, BagClosureController, TamperController, HubArrivalController, BusinessDoorController, ClosedBoxController, HubContactController];
    const has = (name: string) => watched.some((c) => typeof (c.prototype as unknown as Record<string, unknown>)[name] === 'function');
    expect(Object.keys(COUNTER_ACTS).filter((name) => !has(name))).toEqual([]);
    for (const c of watched) expect(Reflect.getMetadata(INTERCEPTORS_METADATA, c)).toContain(CounterLogInterceptor);
  });

  it('2026-12-16 — says every act in each language of the apps, never the English in another', () => {
    const keys = new Set(Object.values(COUNTER_ACTS).flatMap((w) => (typeof w === 'function' ? [w({ open: true }), w({ open: false })] : [w])));
    expect(keys.size).toBeGreaterThan(25);
    for (const key of keys) {
      const english = sayIn('en', said(key));
      expect([key, english]).toEqual([key, expect.stringMatching(/\w/)]);
      for (const lang of NOTICE_LANGS.filter((l) => l !== 'en')) expect([key, lang, sayIn(lang, said(key)) === english]).toEqual([key, lang, false]);
    }
  });

  it('tells a member of staff from the shop’s own sign-in by the key their session is revoked by', () => {
    expect(isShopStaff({ role: 'agent', did: 'did:shop', revocationKey: `${STAFF_KEY_PREFIX}ssm_1` } as never)).toBe(true);
    expect(isShopStaff({ role: 'agent', did: 'did:shop' } as never)).toBe(false);
    expect(isShopStaff({ role: 'agent', did: 'did:shop', revocationKey: 'did:person' } as never)).toBe(false);
    expect(isShopStaff({ role: 'operator', revocationKey: `${STAFF_KEY_PREFIX}ssm_1` } as never)).toBe(false);
    // A hub's people are told apart the same way: the hub's own sign-in has no such key.
    expect(isShopStaff({ role: 'mdp', did: 'did:hub', revocationKey: `${STAFF_KEY_PREFIX}ssm_2` } as never)).toBe(true);
    expect(isShopStaff({ role: 'mdp', did: 'did:hub' } as never)).toBe(false);
  });
});
