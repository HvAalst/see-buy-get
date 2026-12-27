import { beforeEach, describe, expect, it, vi } from 'vitest';
import specRaw from '../../../backend/contracts/openapi.json?raw';
import type { SbgClient } from '../lib/sbg/client';
import { createDriverApi } from '../lib/sbg/personas/driver';
import { createMdpApi } from '../lib/sbg/personas/mdp';
import { setLocale, t, wordsReady } from './i18n';
import { drain, enqueue, offlineFetch, onOutboxSent, outboxCount, outboxItems, ownLoadKeepable, queueableLabel, queueablePatterns, queueableWord, retry, sendAsMine, setOutboxActor, waitForSignalOn, waitingForOthers } from './outbox';
import { stepSaid, whyStuck } from './outboxWhy';

/**
 * The outbox — the handover that happens whether or not there is a signal.
 *
 * Everything in this network reduces to one event: did this parcel move from A's hands to B's. Until this
 * existed that event needed connectivity, which is not a thing a shopkeeper in a dead spot or a driver on
 * the road between two towns has. These tests pin the three properties that make a queued write honest
 * rather than merely optimistic: the attempt is named before it is first sent, only custody events queue,
 * and the queue stops at the first item that cannot go.
 */
/**
 * The suite runs in the node environment (see vitest.config.ts), so the browser's store is supplied here
 * rather than by pulling in a whole DOM for a string map. Faithful on the two behaviours the outbox
 * actually leans on: values are STRINGS, and a missing key is null.
 */
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});

describe('the outbox', () => {
  const ORIGIN = 'https://api.test';

  beforeEach(() => {
    localStorage.clear();
    setOutboxActor(null);
  });

  describe('what may be queued at all', () => {
    it('accepts the custody events — the ones a person can see with their own eyes', () => {
      expect(queueableLabel('POST', '/v1/sbg/parcels/PUD-1/intake')).toBe('Parcel taken in');
      expect(queueableLabel('POST', '/v1/sbg/parcels/PUD-1/shelve')).toBe('Parcel shelved');
    });

    it('2026-12-04 — refuses parcels handed to a driver at a counter: only the server can say the pass is this shift’s', () => {
      // The owner: "a counter should wait for signal for handing a bag to a driver", and on parcels: "I agree with your
      // recommendation".
      expect(queueableLabel('POST', '/v1/sbg/parcels/handover')).toBeNull();
    });

    it('accepts what a driver sees on the road: a breakdown, a road hazard, a word on one (2026-10-18)', () => {
      expect(queueableLabel('POST', '/v1/sbg/fleet/drivers/did:glos:d1/breakdown')).toBe('Breakdown reported');
      expect(queueableLabel('POST', '/v1/sbg/route-constraints')).toBe('Road hazard reported');
      expect(queueableLabel('POST', '/v1/sbg/route-constraints/rc_1/confirm')).toBe('Road hazard answered');
      expect(queueableLabel('POST', '/v1/sbg/route-constraints/rc_1/refute')).toBe('Road hazard answered');
      // Round 14 — at a border post, cleared it, at a hub: said where the signal is worst.
      expect(queueableLabel('POST', '/v1/sbg/dispatch/freight/frt_1/passages')).toBe('Border or hub said');
      // Held by the police or customs, and let go: said at a checkpoint.
      expect(queueableLabel('POST', '/v1/sbg/dispatch/freight/frt_1/held')).toBe('Held or let go said');
      expect(queueableLabel('POST', '/v1/sbg/dispatch/freight/frt_1/let-go')).toBe('Held or let go said');
      expect(queueableLabel('POST', '/v1/sbg/dispatch/freight/frt_1/still-coming')).toBe('When it comes, said');
      // Round 15 — a seal found broken on the road. Writing a seal is the shipper's, at its desk: it does not wait.
      expect(queueableLabel('POST', '/v1/sbg/dispatch/freight/frt_1/seals/seal_1/broken')).toBe('Broken seal reported');
      expect(queueableLabel('POST', '/v1/sbg/dispatch/freight/frt_1/seals')).toBeNull();
      // Round 37 — a driver reading the bag they carry; the bag received is the receiver's, and needs the server's answer.
      expect(queueableLabel('POST', '/v1/sbg/totes/BAG-001/take')).toBe('Bag’s seal read');
      expect(queueableLabel('POST', '/v1/sbg/agents/did:glos:a1/receive-bag')).toBeNull();
      // An operator clearing one is a decision, and the office's breakdown typed from a phone call is a desk's: neither waits.
      expect(queueableLabel('POST', '/v1/sbg/route-constraints/rc_1/clear')).toBeNull();
      expect(queueableLabel('POST', '/v1/sbg/vehicles/veh_1/breakdowns')).toBeNull();
      // A chat message waits for a signal (2026-11-01); a price, its answer, an agreement and a voice message do not —
      // the first three are decisions, and a recording is too big to keep on the phone's queue.
      expect(queueableLabel('POST', '/v1/sbg/conversations/cv_1/messages')).toBe('Message written');
      expect(queueableLabel('POST', '/v1/sbg/conversations/cv_1/proposals')).toBeNull();
      expect(queueableLabel('POST', '/v1/sbg/conversations/cv_1/proposals/pr_1/accept')).toBeNull();
      expect(queueableLabel('POST', '/v1/sbg/conversations/cv_1/messages/4/agree')).toBeNull();
      expect(queueableLabel('POST', '/v1/sbg/conversations/cv_1/voice')).toBeNull();
    });

    it('refuses everything whose answer the person is WAITING to read', () => {
      // Queueing these would be a promise this file cannot keep: a sign-in has to be checked, a top-up
      // has to land, and a quote's whole value is the number that comes back.
      expect(queueableLabel('POST', '/v1/sbg/agents/login')).toBeNull();
      expect(queueableLabel('POST', '/v1/sbg/agents/did:glos:a1/top-up')).toBeNull();
      expect(queueableLabel('POST', '/v1/sbg/shipping/quotes')).toBeNull();
      // RELEASE, most importantly. It is a custody event AND an authorisation: the shop never learns the
      // code, so only the server can say whether the one offered is right. Queue it and a shop in a dead
      // spot gives somebody's parcel away on a code nobody checked.
      expect(queueableLabel('POST', '/v1/sbg/parcels/collect')).toBeNull();
      expect(queueableLabel('POST', '/v1/sbg/parcels/PUD-1/collect-confirm')).toBeNull();
      expect(queueableLabel('GET', '/v1/sbg/parcels/PUD-1/intake')).toBeNull(); // a read is not a write
    });
  });

  it('every pattern matches a REAL endpoint — the guard against the mistake this list already made', () => {
    // The first version of this allowlist shipped with half its paths wrong: /parcels/{id}/accept and
    // /agents/{did}/handover do not exist, so those writes would have silently never queued and the
    // feature would have looked built. A regex that matches nothing is indistinguishable from a feature
    // nobody uses, which is exactly why it needs a test rather than a careful reading.
    const spec = JSON.parse(specRaw) as { paths: Record<string, Record<string, unknown>> };
    const posts = Object.entries(spec.paths)
      .filter(([, ops]) => ops.post)
      // OpenAPI writes parameters as {id}; a live URL has a value there. Any non-empty segment will do.
      .map(([path]) => path.replace(/{[^}]+}/g, 'X'));
    const orphans = queueablePatterns().filter((re) => !posts.some((p) => re.test(p)));
    expect(orphans.map(String)).toEqual([]);
  });

  describe('the fetch wrapper', () => {
    const wrap = (base: typeof fetch) => offlineFetch(base, () => ORIGIN);

    it('NAMES THE ATTEMPT BEFORE IT IS FIRST SENT', async () => {
      // The failure most feared is not "it did not go through", it is "it went through and the answer
      // never came back". A key minted at enqueue time would not cover that: by then the server may
      // already have done the work, and the retry would arrive anonymous.
      const seen: Array<string | null> = [];
      const base = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        seen.push(new Headers(init?.headers).get('idempotency-key'));
        return new Response('{}', { status: 200 });
      }) as unknown as typeof fetch;

      await wrap(base)(`${ORIGIN}/v1/sbg/parcels/PUD-1/intake`, { method: 'POST', body: '{}' });
      expect(seen[0]).toBeTruthy();
    });

    it('does not touch a request it may not queue', async () => {
      const seen: Array<string | null> = [];
      const base = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        seen.push(new Headers(init?.headers).get('idempotency-key'));
        return new Response('{}', { status: 200 });
      }) as unknown as typeof fetch;

      await wrap(base)(`${ORIGIN}/v1/sbg/agents/login`, { method: 'POST', body: '{}' });
      expect(seen[0]).toBeNull();
    });

    it('queues on a dead network and answers 202 — the parcel HAS moved', async () => {
      // Telling somebody their scan failed, when the box is in their hands and they have already given
      // it to the driver, is the app arguing with something they can see.
      const base = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;

      const res = await wrap(base)(`${ORIGIN}/v1/sbg/parcels/PUD-9/intake`, { method: 'POST', body: JSON.stringify({ agentDid: 'did:a' }) });
      expect(res.status).toBe(202); // accepted, NOT completed — a caller must be able to tell
      await expect(res.json()).resolves.toMatchObject({ queued: true, label: 'Parcel taken in' });

      const [item] = outboxItems();
      expect(item).toMatchObject({ method: 'POST', path: '/v1/sbg/parcels/PUD-9/intake', label: 'Parcel taken in', state: 'pending' });
      expect(item.body).toEqual({ agentDid: 'did:a' });
      expect(item.key).toBeTruthy();
    });

    it('2026-12-09 — a bag taken in at a sort centre’s desk waits for signal: not kept, while the desk says so; kept again after (the owner’s answer H2)', async () => {
      const base = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      const drop = (hub: string) => wrap(base)(`${ORIGIN}/v1/sbg/mdps/${hub}/drop-bag`, { method: 'POST', body: JSON.stringify({ toteCode: 'BAG-1' }) });
      waitForSignalOn('/v1/sbg/mdps/MDP-SC/drop-bag', true);
      try {
        await expect(drop('MDP-SC')).rejects.toThrow('Failed to fetch');
        expect(outboxItems()).toHaveLength(0);
        // Another hub's path is not told: a phone at a hub below a sort centre keeps the bag as before.
        expect((await drop('MDP-SMALL')).status).toBe(202);
        expect(outboxItems()).toHaveLength(1);
      } finally {
        waitForSignalOn('/v1/sbg/mdps/MDP-SC/drop-bag', false);
      }
      // The desk closed: the same hub's path keeps the bag again.
      expect((await drop('MDP-SC')).status).toBe(202);
      expect(outboxItems()).toHaveLength(2);
    });

    it('queues a write sent as a Request, whose body the failed fetch has already spent — as the app sends every write', async () => {
      // The generated client hands fetch a Request object. Calling fetch with it spends its body, signal or no signal,
      // so the body must be read BEFORE the attempt: read after it, the copy throws, and a take-in at a counter with no
      // signal was answered "you are offline" instead of being queued.
      const base = (async (input: RequestInfo | URL) => {
        if (input instanceof Request) await input.text(); // what fetch does to a Request before the network fails
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;

      const req = new Request(`${ORIGIN}/v1/sbg/parcels/accept`, { method: 'POST', body: JSON.stringify({ parcelId: 'PUD-7' }), headers: { 'content-type': 'application/json' } });
      const res = await wrap(base)(req);
      expect(res.status).toBe(202);
      expect(outboxItems()[0]).toMatchObject({ path: '/v1/sbg/parcels/accept', body: { parcelId: 'PUD-7' } });
    });

    it('does NOT queue a parcel abroad: its price, route and papers come while the sender stands there (2026-11-18)', async () => {
      const base = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      await expect(wrap(base)(`${ORIGIN}/v1/sbg/parcels/accept`, { method: 'POST', body: JSON.stringify({ parcelId: 'PUD-AB', abroad: { contents: 'Shoes' } }) })).rejects.toThrow('Failed to fetch');
      expect(outboxCount()).toBe(0);
      // The same take-in at home is kept, as before.
      expect((await wrap(base)(`${ORIGIN}/v1/sbg/parcels/accept`, { method: 'POST', body: JSON.stringify({ parcelId: 'PUD-HOME' }) })).status).toBe(202);
      expect(outboxCount()).toBe(1);
    });

    it('2026-12-27 — does NOT queue a parcel paid by phone or QR code to our own company: a payment nobody used goes back by itself; one paid to a partner, or in cash, is kept as before', async () => {
      const base = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      for (const path of ['/v1/sbg/parcels/accept', '/v1/sbg/parcels/PUD-1/intake']) {
        const send = (body: object) => wrap(base)(`${ORIGIN}${path}`, { method: 'POST', body: JSON.stringify(body) });
        await expect(send({ parcelId: 'PUD-1', paymentId: 'cp_12' }), path).rejects.toThrow('Failed to fetch');
        expect((await send({ parcelId: 'PUD-1', paymentId: 'hp_12' })).status, path).toBe(202);
        expect((await send({ parcelId: 'PUD-1' })).status, path).toBe(202);
      }
    });

    it('does NOT queue a bag loaded on its number and check code: only the server can say the code is the tag’s (2026-12-04)', async () => {
      // The reason a release waits: a code nobody checked, kept on the phone, would say a bag was taken when the code was
      // wrong or the phone was nowhere near it. Scanned where the phone surely stood by the bag, it is kept — said as not
      // yet confirmed.
      const base = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      const take = { photoRef: 'p', asClosed: true };
      const sure = { lat: -1.28, lng: 36.82, accuracyM: 12, fixAt: new Date().toISOString() };
      await expect(wrap(base)(`${ORIGIN}/v1/sbg/totes/BAG-7Q4M2K/load`, { method: 'POST', body: JSON.stringify({ bagCheck: 'K7M2QX', take, position: sure }) })).rejects.toThrow('Failed to fetch');
      expect(outboxCount()).toBe(0);
      const scanned = await wrap(base)(`${ORIGIN}/v1/sbg/totes/BAG-7Q4M2K/load`, { method: 'POST', body: JSON.stringify({ bagQr: 'BAG-7Q4M2K:K7M2QXABCDEFGHJK23456789', take, position: sure }) });
      expect(scanned.status).toBe(202);
      await expect(scanned.json()).resolves.toMatchObject({ queued: true, label: 'Bag moved' });
      expect(outboxItems()).toEqual([expect.objectContaining({ path: '/v1/sbg/totes/BAG-7Q4M2K/load' })]);
    });

    it('2026-12-04 — keeps a driver’s own scanned load only from where the phone surely stood; a counter’s load waits for signal', async () => {
      // The owner: "I love the idea of point 1 and 2" — the code on the holder's screen changes every 30 seconds, so by the
      // time a kept step reaches the server only a sure position by the bag counts; and "a counter should wait for signal".
      const base = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      const take = { photoRef: 'p', asClosed: true };
      const qr = 'sbg:tote:BAG-7Q4M2K:K7M2QXABCDEFGHJK23456789';
      const load = (body: unknown) => wrap(base)(`${ORIGIN}/v1/sbg/totes/BAG-7Q4M2K/load`, { method: 'POST', body: JSON.stringify(body) });
      const at = (accuracyM: number, ageMs: number) => ({ lat: -1.28, lng: 36.82, accuracyM, fixAt: new Date(Date.now() - ageMs).toISOString() });
      // The driver's own badge is in it, as the Driver app sends it.
      const own = { driverBadgeId: 'DRV-1', bagQr: qr, take };
      for (const position of [undefined, { none: true }, at(150, 0), at(20, 3 * 60_000), { lat: -1.28, lng: 36.82 }]) {
        await expect(load({ ...own, ...(position ? { position } : {}) })).rejects.toThrow('Failed to fetch');
      }
      // Without the seal photographed the server refuses it, so it is not kept to be refused later.
      await expect(load({ driverBadgeId: 'DRV-1', bagQr: qr, position: at(20, 0) })).rejects.toThrow('Failed to fetch');
      // A counter loading onto a driver's pass: never kept.
      await expect(load({ driverBadgeId: 'DRV-1-123456' })).rejects.toThrow('Failed to fetch');
      expect(outboxCount()).toBe(0);
      expect((await load({ ...own, position: at(60, 30_000) })).status).toBe(202);
      expect(outboxCount()).toBe(1);
    });

    it('2026-12-04 — judges the bodies the apps really build: the Driver app’s own load is kept, the Hub’s load onto a pass is not', async () => {
      // The review of 12-04: this rule first refused any body with a badge in it, and the Driver app names the driver's own
      // badge in every load — so no load was ever kept, while a test with a hand-made body passed. Built here by the apps'
      // own request makers, and sent as their client sends it: a Request.
      const bodies: unknown[] = [];
      const capture = {
        request: (fn: (raw: unknown) => Promise<unknown>) =>
          fn({
            POST: (_path: string, init: { body: unknown }) => {
              bodies.push(init.body);
              return Promise.resolve({ data: {}, response: new Response('{}') });
            },
          }),
      } as unknown as SbgClient;
      const qr = 'sbg:tote:BAG-7Q4M2K:K7M2QXABCDEFGHJK23456789';
      const sure = { lat: -1.28, lng: 36.82, accuracyM: 12, fixAt: new Date().toISOString() };
      const take = { photoRef: 'local:seal-1', asClosed: true };
      await createDriverApi(capture).loadBag('BAG-7Q4M2K', 'DRV-1', take, sure, { qr });
      await createDriverApi(capture).loadBag('BAG-7Q4M2K', 'DRV-1', take, sure, { check: 'K7M2QX' });
      await createDriverApi(capture).loadBag('BAG-7Q4M2K', 'DRV-1', take, { none: true }, { qr });
      await createMdpApi(capture).loadBag('BAG-7Q4M2K', 'DRV-1-123456');
      expect(bodies.map((b) => ownLoadKeepable(b))).toEqual([true, false, false, false]);
      const base = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      const send = (body: unknown) => wrap(base)(new Request(`${ORIGIN}/v1/sbg/totes/BAG-7Q4M2K/load`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));
      expect((await send(bodies[0])).status).toBe(202);
      await expect(send(bodies[3])).rejects.toThrow('Failed to fetch');
      expect(outboxItems()).toEqual([expect.objectContaining({ path: '/v1/sbg/totes/BAG-7Q4M2K/load', label: 'Bag moved' })]);
    });

    it('2026-12-04 — does NOT queue parcels handed to a driver: the counter is told it needs signal', async () => {
      const base = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      await expect(wrap(base)(`${ORIGIN}/v1/sbg/parcels/handover`, { method: 'POST', body: JSON.stringify({ agentDid: 'did:a', driverBadgeId: 'DRV-1-123456', parcelIds: ['PUD-1'] }) })).rejects.toThrow('Failed to fetch');
      expect(outboxCount()).toBe(0);
    });

    it('does NOT queue a refusal that actually arrived', async () => {
      // An answer — even a bad one — must reach the caller rather than being quietly written to disk.
      const base = (async () => new Response(JSON.stringify({ detail: 'no' }), { status: 409 })) as unknown as typeof fetch;
      const res = await wrap(base)(`${ORIGIN}/v1/sbg/parcels/PUD-2/intake`, { method: 'POST', body: '{}' });
      expect(res.status).toBe(409);
      expect(outboxCount()).toBe(0);
    });
  });

  describe('draining', () => {
    const deps = (fetchImpl: typeof fetch) => ({ baseUrl: ORIGIN, token: async () => 'tok', fetch: fetchImpl });

    function queue(id: string, path: string, label = 'Parcel taken in') {
      enqueue({ id, key: `key-${id}`, method: 'POST', path, body: { n: id }, label, at: new Date().toISOString() });
    }

    it('sends oldest first and clears what lands', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      queue('b', '/v1/sbg/parcels/B/intake');
      const order: string[] = [];
      const ok = (async (url: RequestInfo | URL) => {
        order.push(String(url));
        return new Response('{}', { status: 200 });
      }) as unknown as typeof fetch;

      expect(await drain(deps(ok))).toEqual({ sent: 2, blocked: 0 });
      expect(order).toEqual([`${ORIGIN}/v1/sbg/parcels/A/intake`, `${ORIGIN}/v1/sbg/parcels/B/intake`]);
      expect(outboxCount()).toBe(0);
    });

    it('runs once at a time: a second drain joins the first, so each item is sent — and told — once', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      let sends = 0;
      const told: string[] = [];
      const stop = onOutboxSent((item) => told.push(item.id));
      const slow = (async () => {
        sends += 1;
        await new Promise((r) => setTimeout(r, 20));
        return new Response('{}', { status: 200 });
      }) as unknown as typeof fetch;
      const [one, two] = await Promise.all([drain(deps(slow)), drain(deps(slow))]);
      stop();
      expect([sends, told, one, two]).toEqual([1, ['a'], { sent: 1, blocked: 0 }, { sent: 1, blocked: 0 }]);
    });

    it('replays under the SAME name it was first sent with', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      let key: string | null = null;
      const ok = (async (_u: RequestInfo | URL, init?: RequestInit) => {
        key = new Headers(init?.headers).get('idempotency-key');
        return new Response('{}', { status: 200 });
      }) as unknown as typeof fetch;
      await drain(deps(ok));
      expect(key).toBe('key-a'); // …which is what makes a replay free rather than a second parcel
    });

    it('says it was done without a signal, and when — so what already happened is recorded, not refused (2026-11-06)', async () => {
      queue('a', '/v1/sbg/parcels/A/shelve', 'Parcel shelved');
      let queuedAt: string | null = null;
      const ok = (async (_u: RequestInfo | URL, init?: RequestInit) => {
        queuedAt = new Headers(init?.headers).get('sbg-queued-at');
        return new Response('{}', { status: 200 });
      }) as unknown as typeof fetch;
      await drain(deps(ok));
      expect(queuedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it('STOPS at the first item that cannot go — order is part of the meaning', async () => {
      // Shelving a parcel the server has not been told arrived would fail in a way nobody could read,
      // and the queue would look like it was working.
      queue('a', '/v1/sbg/parcels/A/intake');
      queue('b', '/v1/sbg/parcels/B/shelve', 'Parcel shelved');
      const seen: string[] = [];
      const flaky = (async (url: RequestInfo | URL) => {
        seen.push(String(url));
        return new Response(JSON.stringify({ detail: 'server having a moment' }), { status: 503 });
      }) as unknown as typeof fetch;

      await drain(deps(flaky));
      expect(seen).toHaveLength(1); // the second was never attempted
      expect(outboxItems()[0]).toMatchObject({ id: 'a', attempts: 1, state: 'pending' });
    });

    it('keeps trying a transient failure, and gives up on a refusal', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      const refuse = (async () => new Response(JSON.stringify({ detail: 'That parcel was already collected' }), { status: 409 })) as unknown as typeof fetch;
      await drain(deps(refuse));
      // A 409 will be a 409 forever. It stops asking and waits for a person, with the server's own words.
      expect(outboxItems()[0]).toMatchObject({ state: 'blocked', refusal: { status: 409, detail: 'That parcel was already collected' } });
      expect(whyStuck(outboxItems()[0])).toBe('That parcel was already collected');
    });

    /*
     * 2026-12-08 — WHY IT STOPPED, IN THE READER'S LANGUAGE (a gap found while fixing W1): the queue kept a sentence — the server's
     * English title, or "Error 409", where the server wrote none — and is now keeping the refusal as answered, said where it is
     * shown. The code's own line where the server wrote nothing; what this phone found itself in its own words.
     */
    it('keeps a refusal as the server answered it — never its English title, never "Error 409" — and says it in the reader’s language', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      const titled = (async () => new Response(JSON.stringify({ code: 'CONFLICT', title: 'Conflict with the current state' }), { status: 409 })) as unknown as typeof fetch;
      await drain(deps(titled));
      const stuck = outboxItems()[0];
      expect(stuck).toMatchObject({ state: 'blocked', refusal: { status: 409, code: 'CONFLICT' } });
      expect(stuck.refusal?.detail).toBeUndefined();
      expect(stuck.error).toBeUndefined();
      expect(whyStuck(stuck)).toBe(t('error.conflict'));
      // No body at all: the line for its status, never "Error 409".
      retry('a');
      const bare = (async () => new Response('', { status: 409 })) as unknown as typeof fetch;
      await drain(deps(bare));
      expect(outboxItems()[0].refusal).toEqual({ status: 409 });
      expect(whyStuck(outboxItems()[0])).not.toMatch(/Error 409|Conflict with/);
      expect(whyStuck(outboxItems()[0])).toBe(t('error.conflict'));
      // A reason an older version of the app kept as a sentence is said as it was kept; none at all, the queue's own line.
      expect(whyStuck({ error: 'That parcel was already collected' })).toBe('That parcel was already collected');
      expect(whyStuck({})).toBe(t('common.outbox.unknown'));
      // What this phone found itself.
      expect(whyStuck({ refusal: { status: 0, code: 'PHOTO_GONE' } })).toBe(t('common.outbox.photoGone'));
      expect(whyStuck({ refusal: { status: 0, code: 'PHOTO_NOT_TAKEN' } })).toBe(t('common.outbox.photoNotTaken'));
      // …and what an older version of the app kept in English for them, or as "Error 409", is said as now.
      expect(whyStuck({ error: 'The photo kept on this phone for it is gone. Take it again and do this once more.' })).toBe(t('common.outbox.photoGone'));
      expect(whyStuck({ error: 'The photo was not taken by the server. Take it again and do this once more.' })).toBe(t('common.outbox.photoNotTaken'));
      expect(whyStuck({ error: 'Error 409' })).toBe(t('error.conflict'));
      expect(whyStuck({ error: 'Error 503' })).not.toMatch(/Error 503/);
      // An older version of another app on the phone wrote its reason after this one kept a refusal: the newer reason is said.
      expect(whyStuck({ refusal: { status: 503, code: 'INTERNAL' }, error: 'That parcel was already collected' })).toBe('That parcel was already collected');
      // In English the old sentence and the new word read alike; in another language the difference is the point.
      const old = 'The photo kept on this phone for it is gone. Take it again and do this once more.';
      setLocale('nl');
      try {
        await wordsReady('nl');
        expect(whyStuck({ error: old })).toBe(t('common.outbox.photoGone'));
        expect(whyStuck({ error: old })).not.toBe(old);
        expect(whyStuck({ error: 'Error 409' })).toBe(t('error.conflict'));
      } finally {
        setLocale('en');
      }
    });

    /*
     * 2026-12-08 — IN THE READER'S LANGUAGE WHEN IT IS SENT (the review of this change): every call carries the reader's language,
     * and the server writes a refusal in it; the queue sent none, so a kept step refused later was answered in English. Read at
     * each send — the language may have been changed since — and a reader that cannot be read does not stop the queue.
     */
    it('sends the reader’s headers with a kept step, read as it is sent; its own headers win; a reader that cannot be read sends anyway', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      queue('b', '/v1/sbg/parcels/B/intake');
      const seen: string[] = [];
      let lang = 'nl';
      const ok = (async (_u: RequestInfo | URL, init?: RequestInit) => {
        const h = new Headers(init?.headers);
        seen.push(`${h.get('x-sbg-lang')}|${h.get('x-sbg-words-country')}|${h.get('authorization')}|${h.get('idempotency-key')}`);
        lang = 'sw';
        return new Response('{}', { status: 200 });
      }) as unknown as typeof fetch;
      await drain({ ...deps(ok), headers: () => ({ 'x-sbg-lang': lang, 'x-sbg-words-country': 'KE', authorization: 'not this' }) });
      // The sign-in and the step's own name are never the reader's to change.
      expect(seen).toEqual(['nl|KE|Bearer tok|key-a', 'sw|KE|Bearer tok|key-b']);
      queue('c', '/v1/sbg/parcels/C/intake');
      const broken = (): Record<string, string> => {
        throw new Error('no language');
      };
      expect(await drain({ ...deps(ok), headers: broken })).toEqual({ sent: 1, blocked: 0 });
    });

    it('2026-12-04 — waits out "too many for now" without counting it: eight of them do not give a kept step up', async () => {
      // The second review of 12-04: some doors allow so many knocks a quarter of an hour; a wait is not a try.
      queue('a', '/v1/sbg/parcels/A/intake');
      const busy = (async () => new Response(JSON.stringify({ detail: 'Too many requests', params: { retryAfterSec: 60 } }), { status: 429 })) as unknown as typeof fetch;
      for (let i = 0; i < 10; i += 1) await drain(deps(busy));
      expect(outboxItems()[0]).toMatchObject({ attempts: 0, state: 'pending' });
      const ok = (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
      expect(await drain(deps(ok))).toEqual({ sent: 1, blocked: 0 });
    });

    it('2026-12-08 — a sign-in that has ended is waited out, uncounted, for the next sign-in: never blocked for a person to resend', async () => {
      // Hub plan part 2: a hub's sign-in kept on its phone ends after its own hours, with kept floor steps still waiting.
      queue('a', '/v1/sbg/parcels/A/intake');
      queue('b', '/v1/sbg/parcels/B/intake');
      const ended = (async () => new Response(JSON.stringify({ detail: 'Your sign-in has ended' }), { status: 401 })) as unknown as typeof fetch;
      for (let i = 0; i < 10; i += 1) expect(await drain(deps(ended))).toEqual({ sent: 0, blocked: 0 });
      expect(outboxItems().map((i) => [i.id, i.attempts, i.state])).toEqual([
        ['a', 0, 'pending'],
        ['b', 0, 'pending'],
      ]);
      const ok = (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
      expect(await drain(deps(ok))).toEqual({ sent: 2, blocked: 0 });
    });

    it('does not punish an item for a network that is still down', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      const dead = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      await drain(deps(dead));
      expect(outboxItems()[0]).toMatchObject({ attempts: 0, state: 'pending' });
    });

    it('steps over a blocked item to send the ones behind it, once a person has been told', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      queue('b', '/v1/sbg/parcels/B/intake');
      const refuseFirst = (async (url: RequestInfo | URL) =>
        String(url).includes('/A/') ? new Response(JSON.stringify({ detail: 'gone' }), { status: 409 }) : new Response('{}', { status: 200 })) as unknown as typeof fetch;

      const result = await drain(deps(refuseFirst));
      // 'a' is stuck and stays visible; 'b' is not held hostage by a case that will never resolve itself.
      expect(result).toEqual({ sent: 1, blocked: 1 });
      expect(outboxItems().map((i) => i.id)).toEqual(['a']);
    });

    it('lets a person put a blocked item back in the queue', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      const refuse = (async () => new Response('{}', { status: 409 })) as unknown as typeof fetch;
      await drain(deps(refuse));
      expect(outboxItems()[0].state).toBe('blocked');

      retry('a');
      expect(outboxItems()[0]).toMatchObject({ state: 'pending', attempts: 0 });
      // Asserted separately: the store round-trips through JSON, so a cleared field is ABSENT rather
      // than present-and-undefined, and toMatchObject tells those two apart.
      expect(outboxItems()[0].error).toBeUndefined();
      expect(outboxItems()[0].refusal).toBeUndefined();
    });

    it('never queues the same attempt twice', async () => {
      // A double tap, or a re-render mid-send. The second copy would replay a spent name and be refused.
      queue('a', '/v1/sbg/parcels/A/intake');
      queue('a', '/v1/sbg/parcels/A/intake');
      expect(outboxCount()).toBe(1);
    });

    /**
     * A SHOP'S COUNTER IS SEVERAL PEOPLE'S PHONE (the user, 2026-10-18: "who is at the counter"). What one of them did
     * without a signal goes under their own sign-in — never under whoever is signed in when the signal comes back.
     */
    describe('on a phone several people sign in on', () => {
      const WANJIRU = { key: 'staff:did:shop:ssm_1', name: 'Wanjiru' };
      const OWNER = { key: 'shop:did:shop', name: 'the shop’s own sign-in' };
      const ok = (sent: string[]) =>
        (async (url: RequestInfo | URL) => {
          sent.push(String(url).replace(ORIGIN, ''));
          return new Response('{}', { status: 200 });
        }) as unknown as typeof fetch;

      it('sends an act only under the sign-in that made it, and in order: the owner’s shelving waits behind her take-in', async () => {
        setOutboxActor(WANJIRU);
        queue('a', '/v1/sbg/parcels/A/intake');
        setOutboxActor(OWNER);
        queue('b', '/v1/sbg/parcels/A/shelve', 'Parcel shelved');
        expect(outboxItems().map((i) => i.by?.name)).toEqual(['Wanjiru', 'the shop’s own sign-in']);

        const sent: string[] = [];
        expect(await drain(deps(ok(sent)))).toEqual({ sent: 0, blocked: 0 });
        expect(sent).toEqual([]);
        // Whoever is signed in is told whose acts are waiting — and nothing is marked stuck.
        expect(waitingForOthers()).toEqual([{ by: WANJIRU, items: [expect.objectContaining({ id: 'a' })] }]);
        expect(outboxItems().every((i) => i.state === 'pending' && i.attempts === 0)).toBe(true);

        // She signs in again: hers goes, and the owner's behind it waits for the owner.
        setOutboxActor(WANJIRU);
        expect(await drain(deps(ok(sent)))).toEqual({ sent: 1, blocked: 0 });
        setOutboxActor(OWNER);
        expect(await drain(deps(ok(sent)))).toEqual({ sent: 1, blocked: 0 });
        expect(sent).toEqual(['/v1/sbg/parcels/A/intake', '/v1/sbg/parcels/A/shelve']);
      });

      it('sends nothing stamped while nobody is signed in, and sends what nobody stamped as it always did', async () => {
        setOutboxActor(WANJIRU);
        queue('a', '/v1/sbg/parcels/A/intake');
        setOutboxActor(null);
        const sent: string[] = [];
        await drain(deps(ok(sent)));
        expect(sent).toEqual([]);
        localStorage.clear();
        queue('b', '/v1/sbg/parcels/B/intake'); // one person to a phone: a driver's, a hub's
        await drain(deps(ok(sent)));
        expect(sent).toEqual(['/v1/sbg/parcels/B/intake']);
      });

      it('lets whoever is signed in send them as their own — recorded as theirs, by their choice', async () => {
        setOutboxActor(WANJIRU);
        queue('a', '/v1/sbg/parcels/A/intake');
        queue('b', '/v1/sbg/parcels/B/intake');
        setOutboxActor(OWNER);
        sendAsMine(WANJIRU.key);
        expect(outboxItems().map((i) => i.by?.key)).toEqual([OWNER.key, OWNER.key]);
        expect(waitingForOthers()).toEqual([]);
        const sent: string[] = [];
        expect(await drain(deps(ok(sent)))).toEqual({ sent: 2, blocked: 0 });
      });
    });

    it('waits rather than failing when there is no credential yet', async () => {
      queue('a', '/v1/sbg/parcels/A/intake');
      const never = (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
      const result = await drain({ baseUrl: ORIGIN, fetch: never, token: async () => { throw new Error('signed out'); } });
      expect(result).toEqual({ sent: 0, blocked: 0 });
      expect(outboxItems()[0]).toMatchObject({ state: 'pending', attempts: 0 }); // not the item's fault
    });
  });
});

describe('a step waiting on this phone, in the reader’s words (2026-12-08)', () => {
  it('says each step that can wait by its word, and one an older app kept as it was kept', async () => {
    expect(queueableWord('POST', '/v1/sbg/parcels/P1/arrive')).toBe('common.outbox.step.parcelArrived');
    expect(queueableWord('GET', '/v1/sbg/parcels/P1/arrive')).toBeNull();
    setLocale('nl');
    await wordsReady('nl');
    try {
      const said = stepSaid({ method: 'POST', path: '/v1/sbg/parcels/P1/arrive', label: 'Parcel arrived' });
      expect(said).toBe(t('common.outbox.step.parcelArrived'));
      expect(said).not.toBe('Parcel arrived');
      expect(stepSaid({ method: 'POST', path: '/v1/sbg/no-such-step', label: 'Kept as it was' })).toBe('Kept as it was');
    } finally {
      setLocale('en');
    }
  });
});
