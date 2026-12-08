import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createSbgClient, readerHeaders } from './client';
import { createDriverApi } from './personas/driver';
import { createOperatorApi } from './personas/operator';
import { Session } from './session';
import { makeConfig } from './config';
import { setLocale } from '../../shared/i18n';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function setup(fetchImpl: typeof fetch) {
  const mint = vi.fn().mockResolvedValue({ access_token: 'tok', expires_in: 3600 });
  const session = new Session('sbg:test', mint);
  const sbg = createSbgClient({
    config: makeConfig('driver', '1.0.0', { baseUrl: 'http://api.test' }),
    session,
    traceId: () => 'trc_fixed',
    fetch: fetchImpl,
  });
  return { sbg, session, mint, driver: createDriverApi(sbg) };
}

describe('SbgClient envelope + resilience', () => {
  it('returns { data, error: null } for a 2xx', async () => {
    const { driver } = setup(async () => jsonResponse({ driverId: 'd1', did: 'did:x' }));
    const r = await driver.me('did:x');
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ driverId: 'd1' });
    expect(r.status).toBe(200);
  });

  it('turns a business failure into a typed error, never an exception', async () => {
    const { driver } = setup(async () => jsonResponse({ code: 'NOT_FOUND', detail: 'Driver not found', retryable: false }, 404));
    const r = await driver.me('nope');
    expect(r.data).toBeNull();
    expect(r.error?.code).toBe('NOT_FOUND');
    expect(r.error?.retryable).toBe(false);
    expect(r.status).toBe(404);
  });

  it('surfaces a 426 as CLIENT_OUTDATED (the shell shows the update screen)', async () => {
    const { driver } = setup(async () => jsonResponse({}, 426));
    const r = await driver.me('did:x');
    expect(r.error?.code).toBe('CLIENT_OUTDATED');
    expect(r.error?.retryable).toBe(false);
  });

  it('maps a network failure to NETWORK and an abort to TIMEOUT', async () => {
    const net = setup(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect((await net.driver.me('x')).error?.code).toBe('NETWORK');

    const abort = setup(async () => {
      const e = new Error('aborted');
      e.name = 'AbortError';
      throw e;
    });
    expect((await abort.driver.me('x')).error?.code).toBe('TIMEOUT');
  });

  it('re-mints once on 401 and retries, transparently', async () => {
    let n = 0;
    const { driver, mint } = setup(async () => {
      n += 1;
      return n === 1 ? jsonResponse({ code: 'UNAUTHORIZED' }, 401) : jsonResponse({ did: 'x' });
    });
    const r = await driver.me('did:x');
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ did: 'x' });
    expect(n).toBe(2);
    expect(mint).toHaveBeenCalledTimes(2); // initial mint + re-mint after clear
  });

  it('injects auth, client-version and trace headers on every request', async () => {
    let captured: Request | undefined;
    const { driver } = setup(async (input) => {
      captured = input as Request;
      return jsonResponse({ did: 'x' });
    });
    await driver.me('did:x');
    expect(captured?.headers.get('authorization')).toBe('Bearer tok');
    expect(captured?.headers.get('x-sbg-client')).toBe('driver/1.0.0');
    expect(captured?.headers.get('x-sbg-trace-id')).toBe('trc_fixed');
    expect(captured?.url).toBe('http://api.test/v1/sbg/fleet/drivers/did%3Ax');
    // 2026-11-26 — and the app's language, which the server says notices in.
    expect(captured?.headers.get('x-sbg-lang')).toBe('en');
    // 2026-11-27 — English needs no country's review; another language says whose words it reads.
    expect(captured?.headers.get('x-sbg-words-country')).toBeNull();
    setLocale('bg');
    try {
      await driver.me('did:x');
      expect(captured?.headers.get('x-sbg-lang')).toBe('bg');
      expect(captured?.headers.get('x-sbg-words-country')).toMatch(/^[A-Z]{2}$/);
    } finally {
      setLocale('en');
    }
  });

  /*
   * 2026-12-08 — THE SAME HEADERS ON A STEP KEPT WITHOUT A SIGNAL (the review of the refusals in the reader's words): the queue
   * sent neither, so the server answered a refusal of a kept step in English. One function says them, for both.
   */
  it('the reader’s headers are one answer, read as they are now, and the queue sends them too', () => {
    expect(readerHeaders()).toEqual({ 'x-sbg-lang': 'en' });
    setLocale('nl');
    try {
      const nl = readerHeaders();
      expect(nl['x-sbg-lang']).toBe('nl');
      expect(nl['x-sbg-words-country']).toMatch(/^[A-Z]{2}$/);
    } finally {
      setLocale('en');
    }
    // Both ways a kept step is sent ask for them: the page's loop, and the driver app's own send before a shift ends.
    const client = readFileSync('src/lib/sbg/client.ts', 'utf8');
    expect(client).toMatch(/startOutbox\(\{[^}]*headers: readerHeaders \}\)/);
    expect(readFileSync('src/apps/driver/useDriverApp.ts', 'utf8')).toMatch(/await drain\(\{[^}]*headers: readerHeaders \}\)/);
    // …and the middleware says the same, not a copy of it.
    expect(client).toMatch(/Object\.entries\(readerHeaders\(\)\)/);
  });
});

describe('when the phone itself says it is offline', () => {
  it('names the failure OFFLINE — this call needed a connection and there is none', async () => {
    const before = (globalThis as { navigator?: unknown }).navigator;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });
    try {
      const { driver } = setup(async () => {
        throw new TypeError('Failed to fetch');
      });
      const r = await driver.me('did:x');
      expect(r.error?.code).toBe('OFFLINE');
      expect(r.error?.retryable).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: before });
    }
  });
});

/*
 * 2026-11-30 — the console's shops: the light list of all of them for the map and the count, and the rows a page at a
 * time with the total the server says in a header beside the bare list.
 */
describe('the console’s shops, light and by page', () => {
  it('asks for the light list of every shop', async () => {
    const seen: string[] = [];
    const { sbg } = setup(async (input) => {
      seen.push(String((input as Request).url ?? input));
      return jsonResponse([{ did: 'did:shop:1', shopName: 'Mama Njeri' }]);
    });
    const r = await createOperatorApi(sbg).agents();
    expect(r.error).toBeNull();
    expect(seen[0]).toContain('/v1/sbg/agents?view=light');
  });

  it('asks for a page with the words typed, and reads the total from the header', async () => {
    const seen: string[] = [];
    const { sbg } = setup(async (input) => {
      seen.push(String((input as Request).url ?? input));
      return new Response(JSON.stringify([{ did: 'did:shop:21' }, { did: 'did:shop:22' }]), { status: 200, headers: { 'content-type': 'application/json', 'X-Total-Count': '143' } });
    });
    const r = await createOperatorApi(sbg).agentsPage({ q: ' njeri ', limit: 20, offset: 20 });
    expect(seen[0]).toContain('q=njeri');
    expect(seen[0]).toContain('limit=20');
    expect(seen[0]).toContain('offset=20');
    expect(seen[0]).not.toContain('view=');
    expect(r.data).toMatchObject({ total: 143, items: [{ did: 'did:shop:21' }, { did: 'did:shop:22' }] });
  });

  it('one state is asked of the server (2026-11-30), and none when none is picked', async () => {
    const seen: string[] = [];
    const { sbg } = setup(async (input) => {
      seen.push(String((input as Request).url ?? input));
      return new Response(JSON.stringify([{ did: 'did:shop:9', state: 'offline' }]), { status: 200, headers: { 'content-type': 'application/json', 'X-Total-Count': '1' } });
    });
    const r = await createOperatorApi(sbg).agentsPage({ limit: 20, offset: 0, state: 'offline' });
    expect(seen[0]).toContain('state=offline');
    expect(seen[0]).toContain('limit=20');
    expect(r.data).toMatchObject({ total: 1, items: [{ state: 'offline' }] });
    await createOperatorApi(sbg).agentsPage({ limit: 20, offset: 0 });
    expect(seen[1]).not.toContain('state=');
  });

  it('a refusal stays a refusal — never an empty page', async () => {
    const { sbg } = setup(async () => jsonResponse({ code: 'FORBIDDEN', detail: 'Not yours', retryable: false }, 403));
    const r = await createOperatorApi(sbg).agentsPage({ limit: 20, offset: 0 });
    expect(r.data).toBeNull();
    expect(r.error?.code).toBe('FORBIDDEN');
  });
});

/*
 * 2026-12-08 — a shop or hub found by part of its name on Badge photos (W1's review): the words trimmed and the page asked, and
 * the rows handed back with how many in all, as the list interceptor adds it.
 */
describe('the console’s shops and hubs found by part of their name', () => {
  it('asks with the words trimmed and the page, and hands back the rows with how many in all', async () => {
    const seen: string[] = [];
    const { sbg } = setup(async (input) => {
      seen.push(String((input as Request).url ?? input));
      return jsonResponse({ items: [{ did: 'did:glos:shop-mawe', name: 'Mawe Shop' }], total: 21 });
    });
    const r = await createOperatorApi(sbg).findCounters({ q: '  mawe shop ', limit: 20, offset: 20 });
    const url = new URL(seen[0]);
    expect(url.pathname).toBe('/v1/sbg/fleet/counters/find');
    expect(url.searchParams.get('q')).toBe('mawe shop');
    expect(url.searchParams.get('limit')).toBe('20');
    expect(url.searchParams.get('offset')).toBe('20');
    expect(r.data).toEqual({ items: [{ did: 'did:glos:shop-mawe', name: 'Mawe Shop' }], total: 21 });
  });

  it('a refusal stays a refusal — never an empty page', async () => {
    const { sbg } = setup(async () => jsonResponse({ code: 'FIELD_REQUIRED', detail: 'Type part of the shop’s or hub’s name', retryable: false }, 400));
    const r = await createOperatorApi(sbg).findCounters({ q: 'mawe', limit: 20, offset: 0 });
    expect(r.data).toBeNull();
    expect(r.error?.code).toBe('FIELD_REQUIRED');
  });
});

/* 2026-11-30 — the hubs the same way, and the bags on the road as a count read off a page of one. */
describe('the console’s hubs by page, and the bags on the road as a count', () => {
  const answering = (rows: unknown[], total: string) => {
    const seen: string[] = [];
    const { sbg } = setup(async (input) => {
      seen.push(String((input as Request).url ?? input));
      return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json', 'X-Total-Count': total } });
    });
    return { seen, api: createOperatorApi(sbg) };
  };

  it('the light list of every hub, and a page of them with the total', async () => {
    const { seen, api } = answering([{ mdpId: 'HUB-1' }], '37');
    await api.hubs();
    expect(seen[0]).toContain('/v1/sbg/mdps?view=light');
    const r = await api.hubsPage({ q: 'ruiru', limit: 20, offset: 0 });
    expect(seen[1]).toContain('q=ruiru');
    expect(seen[1]).toContain('limit=20');
    expect(seen[1]).not.toContain('view=');
    expect(r.data).toMatchObject({ total: 37, items: [{ mdpId: 'HUB-1' }] });
    // 2026-11-30 — one state is asked of the server, and none when none is picked.
    expect(seen[1]).not.toContain('state=');
    await api.hubsPage({ limit: 20, offset: 0, state: 'down' });
    expect(seen[2]).toContain('state=down');
  });

  it('bags on the road: one row asked, the count read from the header', async () => {
    const { seen, api } = answering([{ toteId: 't1' }], '12');
    const r = await api.bagsOnRoad();
    expect(seen[0]).toContain('status=in_transit');
    expect(seen[0]).toContain('limit=1');
    expect(r.data).toMatchObject({ total: 12 });
  });
});
