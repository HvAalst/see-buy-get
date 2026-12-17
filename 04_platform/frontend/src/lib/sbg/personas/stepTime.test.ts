import { describe, expect, it, vi } from 'vitest';
import type { SbgClient } from '../client';
import { createAgentApi } from './agent';
import { createDriverApi } from './driver';
import { createMdpApi } from './mdp';

/**
 * A STEP CARRIES THE MOMENT IT WAS DONE (round 23, the user: "Counters' writes keep their time"; round 22 for the
 * driver's pickup and delivery). A custody step queued with no signal waits on the phone and is sent later with the body
 * it was built with — so the body must say when it was done, at the moment the person did it, or the server can only
 * date it when it arrives.
 */
describe('a custody step carries the moment it was done', () => {
  const sent: Array<{ path: string; body: Record<string, unknown> }> = [];
  const post = (path: string, init: { body: Record<string, unknown> }) => {
    sent.push({ path, body: init.body });
    return Promise.resolve({ data: {}, response: new Response('{}') });
  };
  const sbg = { request: (fn: (raw: unknown) => Promise<unknown>) => fn({ POST: post }) } as unknown as SbgClient;
  const at = new Date('2026-10-20T07:15:00.000Z');
  const stampOf = async (call: () => Promise<unknown>) => {
    sent.length = 0;
    vi.useFakeTimers();
    vi.setSystemTime(at);
    try {
      await call();
    } finally {
      vi.useRealTimers();
    }
    expect(sent).toHaveLength(1);
    return sent[0];
  };

  it('on every step a shop’s counter queues: take-in, intake, the bus, arrival, a bag filled and sealed', async () => {
    const agent = createAgentApi(sbg);
    const steps = [
      () => agent.accept({ agentDid: 'did:a', parcelId: 'P1', destZone: 'Z', nothingForbidden: true, senderMobile: '+1', receiverMobile: '+2', dropoffPhotoRef: 'm1' }),
      () => agent.intake('P1', 'm1'),
      () => agent.handover('did:a', 'DRV-1-123456', ['P1']),
      () => agent.arrive('P1', 'did:a'),
      () => agent.fillBag('did:a', 'BAG-1', 'P1'),
      () => agent.sealBag('did:a', 'BAG-1', { acknowledgeShortShip: true, shortShipReason: 'next bag' }),
    ];
    for (const step of steps) {
      const { path, body } = await stampOf(step);
      expect({ path, observedAt: body.observedAt }).toEqual({ path, observedAt: at.toISOString() });
    }
  });

  it('keeps what the step said beside it', async () => {
    const agent = createAgentApi(sbg);
    expect((await stampOf(() => agent.accept({ agentDid: 'did:a', parcelId: 'P1', destZone: 'Z', nothingForbidden: true, senderMobile: '+1', receiverMobile: '+2', dropoffPhotoRef: 'm1' }))).body).toMatchObject({ parcelId: 'P1', dropoffPhotoRef: 'm1' });
    expect((await stampOf(() => agent.sealBag('did:a', 'BAG-1', { acknowledgeShortShip: true, shortShipReason: 'next bag' }))).body).toMatchObject({ acknowledgeShortShip: true, shortShipReason: 'next bag' });
  });

  it('on a temperature read and a shift ended (round 24)', async () => {
    const driver = createDriverApi(sbg);
    expect((await stampOf(() => driver.recordTemp('F1', 'did:d', 4.5))).body).toEqual({ driverDid: 'did:d', celsius: 4.5, observedAt: at.toISOString() });
    expect((await stampOf(() => driver.endSession('did:d', 15230))).body).toEqual({ odometerKm: 15230, observedAt: at.toISOString() });
    expect((await stampOf(() => driver.endSession('did:d'))).body).toEqual({ observedAt: at.toISOString() });
    // 2026-12-17 — with bags aboard, why (E13): the few words go only with "another reason", trimmed.
    expect((await stampOf(() => driver.endSession('did:d', undefined, { reason: 'breakdown' }))).body).toEqual({ leftAboard: 'breakdown', observedAt: at.toISOString() });
    expect((await stampOf(() => driver.endSession('did:d', 15230, { reason: 'other', note: '  The road was flooded  ' }))).body).toEqual({ odometerKm: 15230, leftAboard: 'other', leftAboardNote: 'The road was flooded', observedAt: at.toISOString() });
  });

  it('on a bag loaded onto a vehicle, by the driver or at a hub', async () => {
    for (const load of [() => createDriverApi(sbg).loadBag('BAG-1', 'DRV-1'), () => createMdpApi(sbg).loadBag('BAG-1', 'DRV-1')]) {
      const { body } = await stampOf(load);
      expect(body).toEqual({ driverBadgeId: 'DRV-1', observedAt: at.toISOString() });
    }
  });

  it('sends the bag’s tag as scanned, or its check code typed — one of them, never both (2026-12-03)', async () => {
    const driver = createDriverApi(sbg);
    expect((await stampOf(() => driver.loadBag('BAG-1', 'DRV-1', undefined, undefined, { qr: 'BAG-1:K7M2QXABCDEFGHJK23456789' }))).body).toEqual({ driverBadgeId: 'DRV-1', observedAt: at.toISOString(), bagQr: 'BAG-1:K7M2QXABCDEFGHJK23456789' });
    expect((await stampOf(() => driver.loadBag('BAG-1', 'DRV-1', undefined, undefined, { check: 'K7M2QX' }))).body).toEqual({ driverBadgeId: 'DRV-1', observedAt: at.toISOString(), bagCheck: 'K7M2QX' });
    expect((await stampOf(() => createAgentApi(sbg).receiveBag('did:a', 'BAG-1', undefined, { check: 'K7M2QX' }))).body).toEqual({ code: 'BAG-1', bagCheck: 'K7M2QX' });
    expect((await stampOf(() => createMdpApi(sbg).dropBag('MDP-1', 'BAG-1', undefined, undefined, { qr: 'BAG-1:K7M2QXABCDEFGHJK23456789' }))).body).toMatchObject({ bagQr: 'BAG-1:K7M2QXABCDEFGHJK23456789' });
  });

  it('on loads taken over from a broken-down vehicle: the position’s age is judged on this phone’s clock (2026-12-04)', async () => {
    const { body } = await stampOf(() => createDriverApi(sbg).takeOver('did:d', { breakdownId: 'bd_1', pass: 'DRV-1-123456' }));
    expect(body).toEqual({ breakdownId: 'bd_1', pass: 'DRV-1-123456', observedAt: at.toISOString() });
  });
});

/**
 * 2026-12-04 — A VEHICLE'S STICKER SECRET GOES TO THE START OF A SHIFT ALONE (the review of 12-04): the daily check asks by
 * the vehicle's number, so the secret never rides in an address, a log or a kept read.
 */
describe('the daily check asks by the vehicle’s number, never its sticker’s secret', () => {
  type Init = { params?: { query?: Record<string, unknown> }; body?: Record<string, unknown> };
  const seen: Array<{ method: string; init: Init }> = [];
  const record = (method: string) => (_path: string, init: Init) => {
    seen.push({ method, init });
    return Promise.resolve({ data: {}, response: new Response('{}') });
  };
  const sbg = { request: (fn: (raw: unknown) => Promise<unknown>) => fn({ GET: record('GET'), POST: record('POST') }) } as unknown as SbgClient;
  const SECRET = 'K7M2QXABCDEFGHJK23456789';

  it('cuts the secret off the vehicle’s QR text, in the question and in the answers', async () => {
    const driver = createDriverApi(sbg);
    await driver.checkSheet('did:d', { vehicleQr: `sbg:vehicle:KDA 123A:${SECRET}` });
    await driver.submitCheck('did:d', { vehicleQr: `sbg:vehicle:KDA 123A:${SECRET}`, answers: [{ item: 'tyres', ok: true }] });
    await driver.checkSheet('did:d', { vehicleId: 'veh_1' });
    await driver.checkSheet('did:d', { vehicleQr: 'KDA 123A' });
    expect(seen.map((s) => [s.method, s.init.params?.query ?? s.init.body])).toEqual([
      ['GET', { vehicleQr: 'KDA 123A' }],
      ['POST', { vehicleQr: 'KDA 123A', answers: [{ item: 'tyres', ok: true }] }],
      ['GET', { vehicleId: 'veh_1' }],
      ['GET', { vehicleQr: 'KDA 123A' }],
    ]);
    expect(JSON.stringify(seen)).not.toContain(SECRET);
  });
});
