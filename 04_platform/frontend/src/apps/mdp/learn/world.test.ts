import { describe, expect, it } from 'vitest';
import { t } from '../../../shared/i18n';
import type { PracticeAnswer, PracticeCall } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import '../english';
import { PRACTICE_HUB, PRACTICE_HUB_ID } from './boot';
import { feesSteps, floorSteps } from './coach';
import { ARRIVAL, BAG_IN, BAG_IN_MISREAD, BAG_IN_SEAL, BADGE, BAG_OUT, PARCEL_SORT, PARCEL_WEIGH, hubFees, hubWorld } from './world';

/*
 * 2026-12-15 — THE EXAMPLE HUB OF THE HUB APP'S PRACTICE ROUNDS: what it answers the real app, in the shapes the server's own
 * answers have. (./practice-runs.test.ts runs the app itself against it.)
 */

const call = (method: string, path: string, body?: unknown, query = ''): PracticeCall => ({ method, path, query: new URLSearchParams(query), body });
const HUB = `/v1/sbg/mdps/${PRACTICE_HUB_ID}`;
const data = <T>(a: PracticeAnswer | null | undefined): T => (a as { data: T }).data;
const drop = (seal: string, asClosed = true) => call('POST', `${HUB}/drop-bag`, { code: BAG_IN, receipt: { sealNumber: seal, photoRef: 'practice-photo', asClosed } });

describe('the example hub', () => {
  it('is an approved hub in the country and money of whoever practises, Kenya’s where the address says neither, signed in as its owner', () => {
    const world = hubWorld(new URLSearchParams('country=ET&currency=ETB'));
    const [hub] = data<Array<Record<string, unknown>>>(world(call('GET', '/v1/sbg/mdps')));
    expect(hub).toMatchObject({ mdpId: PRACTICE_HUB_ID, did: PRACTICE_HUB, country: 'ET', currency: 'ETB', vetting: { state: 'approved' }, name: t('mdp.practice.world.hub') });
    const plain = data<Array<Record<string, unknown>>>(hubWorld(new URLSearchParams(''))(call('GET', '/v1/sbg/mdps')))[0];
    expect(plain).toMatchObject({ country: 'KE', currency: 'KES', pricePerParcel: hubFees('KES').sort });
    // Nothing comes down the live view in a round: refused as the app takes a refusal, and never asked again.
    expect(world(call('GET', '/v1/sbg/live'))?.refuse?.status).toBe(403);
    // An unknown read is answered with nothing; an unknown act is the round's to refuse (shared/learn/practice-boot.ts).
    expect(world(call('GET', `${HUB}/bays`))).toBeNull();
    expect(world(call('POST', `${HUB}/name`, { name: 'x' }))).toBeNull();
  });

  it('refuses a misread seal as the server does, counting toward three, and never holds the example bag', () => {
    const world = hubWorld(new URLSearchParams('country=KE&currency=KES'));
    expect(data(world(call('GET', `/v1/sbg/totes/${BAG_IN}`)))).toEqual({ closedWith: 'seal' });
    for (const wrong of [1, 2, 3, 4]) {
      expect(world(drop(BAG_IN_MISREAD))?.refuse).toMatchObject({ status: 409, code: 'SEAL_MISMATCH', detail: t('mdp.practice.world.sealWrong'), params: { wrong, holdsAt: 3 } });
    }
    // Not as it was closed: reported first, as on a real floor.
    expect(world(drop(BAG_IN_SEAL, false))?.refuse).toMatchObject({ status: 409, code: 'TAMPER_REPORT_FIRST' });
    const taken = world(drop(BAG_IN_SEAL));
    expect(taken?.status).toBe(201);
    expect(data(taken)).toMatchObject({ emptied: [PARCEL_SORT, PARCEL_WEIGH] });
    // Once only.
    expect(world(drop(BAG_IN_SEAL))?.refuse).toMatchObject({ status: 409, code: 'INVALID_STATE', detail: t('mdp.practice.world.dropped') });
    expect(data<{ queue: string[] }>(world(call('GET', `${HUB}/floor`))).queue).toEqual([PARCEL_SORT, PARCEL_WEIGH]);
  });

  it('loads the bag out only on the example badge, and shows a picture that says it is an example', () => {
    const world = hubWorld(new URLSearchParams(''));
    expect(world(call('POST', `/v1/sbg/totes/${BAG_OUT}/load`, { driverBadgeId: 'DRV-OTHER-123456' }))?.refuse).toMatchObject({ status: 404, detail: t('mdp.practice.world.badgeUnknown') });
    const read = data<{ name: string; photo: string }>(world(call('POST', '/v1/sbg/fleet/badges/read', { driverBadgeId: BADGE })));
    expect(read.name).toBe(t('mdp.practice.world.driver'));
    const svg = decodeURIComponent(read.photo.replace(/^data:image\/svg\+xml[^,]*,/, ''));
    expect(svg).toContain(t('mdp.practice.world.photo'));
    expect(svg).not.toMatch(/<script|href=|on[a-z]+=|<image|<foreignObject/i);
    expect(world(call('POST', `/v1/sbg/totes/${BAG_OUT}/load`, { driverBadgeId: BADGE }))?.status).toBe(201);
    expect(world(call('POST', `/v1/sbg/totes/${BAG_OUT}/load`, { driverBadgeId: BADGE }))?.refuse?.status).toBe(404);
  });

  it('takes a fee up to the ceiling at once and lets one above it wait, the fee as it was standing', () => {
    for (const currency of ['KES', 'ETB', 'EUR', 'XYZ']) {
      const fees = hubFees(currency);
      expect(fees.lower).toBeLessThanOrEqual(fees.ceiling);
      expect(fees.above).toBeGreaterThan(fees.ceiling);
      const world = hubWorld(new URLSearchParams(`currency=${currency}`));
      expect(data(world(call('PATCH', `${HUB}/pricing`, { price: fees.lower })))).toMatchObject({ pricePerParcel: fees.lower });
      const waits = data<Record<string, unknown>>(world(call('PATCH', `${HUB}/pricing`, { price: fees.above })));
      expect(waits).toMatchObject({ pricePerParcel: fees.lower, feeAsked: { pricePerParcel: fees.above } });
      expect(world(call('PATCH', `${HUB}/pricing`, { price: 'lots' }))?.refuse?.status).toBe(400);
    }
  });

  it('says what was earned in weeks that start on a Sunday, and takes in what came at the door, no more than was booked', () => {
    const world = hubWorld(new URLSearchParams('country=KE&currency=KES'));
    const earned = data<{ weeks: Array<{ week: string; from: string; to: string; total: number }> }>(world(call('GET', `${HUB}/earnings`)));
    expect(earned.weeks.map((w) => w.week)).toEqual(['this', 'last']);
    for (const w of earned.weeks) {
      expect(new Date(`${w.from}T12:00:00Z`).getUTCDay()).toBe(0);
      expect(new Date(`${w.to}T12:00:00Z`).getUTCDay()).toBe(6);
      expect(w.total).toBeGreaterThan(0);
    }
    const lines = data<{ items: unknown[]; total: number }>(world(call('GET', `${HUB}/earnings/lines`, undefined, 'week=this&kind=sort')));
    expect(lines.items.length).toBeGreaterThan(0);
    expect(world(call('POST', `${HUB}/arrivals/${ARRIVAL}/receive`, { units: 5 }))?.refuse?.status).toBe(409);
    expect(data(world(call('POST', `${HUB}/arrivals/${ARRIVAL}/receive`, { units: 4 })))).toMatchObject({ arrivalId: ARRIVAL, state: 'receiving', received: { units: 4 } });
  });
});

describe('the steps of each round', () => {
  it('pass by themselves only once the app asked what each is about; reading is the reader’s tap', () => {
    const floor = floorSteps();
    expect(floor.map((s) => s.id)).toEqual(['open', 'look', 'misread', 'refused', 'seal', 'sort', 'weigh', 'customs', 'load', 'person']);
    expect(floor.filter((s) => !s.done).map((s) => s.id)).toEqual(['refused', 'person']);
    // A wrong seal passes "misread", not "seal".
    const once = [drop(BAG_IN_MISREAD)];
    expect(stepAfter(floor, 2, once)).toBe(3);
    expect(stepAfter(floor, 4, once)).toBe(4);
    expect(stepAfter(floor, 4, [...once, drop(BAG_IN_SEAL)])).toBe(5);

    const fees = feesSteps(new URLSearchParams('currency=KES'));
    const f = hubFees('KES');
    expect(fees.map((s) => s.id)).toEqual(['open', 'card', 'near', 'lower', 'above', 'waits', 'receive', 'earned']);
    // A fee above the ceiling sent first passes neither "lower" nor stops "above" from being done after.
    const above = call('PATCH', `${HUB}/pricing`, { price: f.above });
    expect(stepAfter(fees, 3, [above])).toBe(3);
    expect(stepAfter(fees, 3, [above, call('PATCH', `${HUB}/pricing`, { price: f.lower })])).toBe(5);
    // Every step says something in the reader's words.
    for (const s of [...floor, ...fees]) expect(s.say(t)).not.toMatch(/^mdp\.practice\./);
  });
});
