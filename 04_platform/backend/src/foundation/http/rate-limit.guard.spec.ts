import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { rateKeysOf } from '../auth/auth.guard';
import { PEOPLE_CEILING, RateLimitGuard, type RateLimitSpec } from './rate-limit.guard';

/*
 * 2026-12-08 — EACH OF A HUB'S PEOPLE COUNTED AS THEMSELVES (hub plan part 0). Every one of a hub's people signs in under
 * the hub's account, so a rate limit counted the whole floor as one caller: ten people sorting shared one count. Now a
 * person is counted as themselves, and the account as a whole has a ceiling over all its people.
 */
describe('who a rate limit counts', () => {
  const spec: RateLimitSpec = { limit: 3, windowSec: 60 };
  const guard = new RateLimitGuard({ getAllAndOverride: () => spec } as unknown as Reflector);
  const call = (auth: { did?: string; personDid?: string }) => {
    const keys = rateKeysOf(auth);
    const req = { sbgRateKey: keys.key, sbgRateCeilingKey: keys.ceiling, ip: '10.0.0.1', route: { path: '/v1/sbg/mdps/:id/sort' } };
    const context = { getHandler: () => undefined, getClass: () => undefined, switchToHttp: () => ({ getRequest: () => req }) };
    return () => guard.canActivate(context as never);
  };

  it('names a person of an account as themselves, with the account as the ceiling; the account’s own sign-in as the account', () => {
    expect(rateKeysOf({ did: 'did:hub:1', personDid: 'did:person:a' })).toEqual({ key: 'did:did:hub:1:person:did:person:a', ceiling: 'did:did:hub:1:all' });
    expect(rateKeysOf({ did: 'did:hub:1' })).toEqual({ key: 'did:did:hub:1' });
    expect(rateKeysOf({ did: 'did:hub:1', personDid: 'did:hub:1' })).toEqual({ key: 'did:did:hub:1' });
    expect(rateKeysOf({})).toEqual({});
  });

  it('lets two people of one hub each make their own limit', () => {
    const a = call({ did: 'did:hub:two', personDid: 'did:person:a' });
    const b = call({ did: 'did:hub:two', personDid: 'did:person:b' });
    for (let i = 0; i < spec.limit; i += 1) {
      expect(a()).toBe(true);
      expect(b()).toBe(true);
    }
    expect(a).toThrow();
    expect(b).toThrow();
  });

  it('holds all of an account’s people together under its ceiling', () => {
    let refusedAt = -1;
    for (let n = 0; n < PEOPLE_CEILING + 2 && refusedAt < 0; n += 1) {
      const person = call({ did: 'did:hub:many', personDid: `did:person:${n}` });
      for (let i = 0; i < spec.limit; i += 1) {
        try {
          person();
        } catch {
          refusedAt = n * spec.limit + i;
          break;
        }
      }
    }
    expect(refusedAt).toBe(spec.limit * PEOPLE_CEILING);
  });

  it('does not spend a person’s own count on a call the ceiling refused', () => {
    const fresh = new RateLimitGuard({ getAllAndOverride: () => spec } as unknown as Reflector);
    const at = (personDid: string) => {
      const keys = rateKeysOf({ did: 'did:hub:full', personDid });
      const req = { sbgRateKey: keys.key, sbgRateCeilingKey: keys.ceiling, route: { path: '/x' } };
      return () => fresh.canActivate({ getHandler: () => undefined, getClass: () => undefined, switchToHttp: () => ({ getRequest: () => req }) } as never);
    };
    for (let n = 0; n < PEOPLE_CEILING; n += 1) for (let i = 0; i < spec.limit; i += 1) at(`did:person:${n}`)();
    const late = at('did:person:late');
    expect(late).toThrow();
    const hits = (fresh as unknown as { hits: Map<string, number[]> }).hits;
    expect(hits.get('did:did:hub:full:person:did:person:late:/x') ?? []).toHaveLength(0);
  });
});
