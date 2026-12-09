// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import { saveStaff, readStaff } from '../agent/staff';
import { errorSentence } from '../../shared/ui/ErrorNote';
import { useLiveTick } from '../../shared/useLiveTick';
import { runHook } from '../../shared/hookHarness';
import './english';
import { HUB, HUB_ID, openHub, runHubApp, settle, standInServer } from './hookHarness';
import { FLOOR_LIVE, HUB_LIVE_SETTLE_MS, forThisHub, gatherLive, readEvery, readWhoAgain, roleNow, HUB_LIVE_SLOW_MS } from './hubLive';
import { HUB_STAFF_KEY } from './useMdpApp';

/*
 * 2026-12-09 — A HUB RECEIVES THE LIVE VIEW (weakness A), RUN. The Hub app's own hook, with a stand-in server and a stand-in live
 * stream: told its floor changed, it reads the floor again once the telling settles — never for another hub's; told the person on
 * this phone was named, it reads who they are again, and a changed role reaches the phone at once, said in their words; somebody
 * taken out is signed out of the shared phone, told why; and with no signal it does not listen.
 */

type App = Awaited<ReturnType<typeof runHubApp>>;
let app: App | null = null;

/** A stand-in live stream: what the app opened, and a way to say frames on it as the server does. */
function standInStream() {
  const opened: Array<{ url: string; auth: string | undefined; closed: boolean }> = [];
  let say: ((frame: string) => void) | null = null;
  const fetch = vi.fn(async (url: string, init: { headers?: Record<string, string>; signal?: AbortSignal }) => {
    const mine = { url, auth: init.headers?.authorization, closed: false };
    opened.push(mine);
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        say = (frame) => controller.enqueue(encoder.encode(frame));
        init.signal?.addEventListener('abort', () => {
          mine.closed = true;
          try {
            controller.error(new Error('aborted'));
          } catch {
            /* closed already */
          }
        });
      },
    });
    return { status: 200, ok: true, body } as unknown as Response;
  });
  return {
    fetch,
    opened,
    /** One `changed` frame, as live.controller.ts writes it. */
    async changed(data: { topics: string[]; hub?: string; members?: string[] }) {
      say?.(`event: changed\ndata: ${JSON.stringify(data)}\n\n`);
      await settle();
    },
    async open() {
      say?.('event: live\ndata: {"topics":[]}\n\n');
      await settle();
    },
  };
}

/** The telling settles: the app reads once it has been quiet this long. */
const quiet = async () => {
  await new Promise((done) => setTimeout(done, HUB_LIVE_SETTLE_MS + 150));
  await settle();
};

let stream: ReturnType<typeof standInStream>;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  stream = standInStream();
  vi.stubGlobal('fetch', stream.fetch);
  Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
});
afterEach(async () => {
  await app?.stop();
  app = null;
  vi.unstubAllGlobals();
});

/** The Hub app, signed in with a token the live view can be opened with. */
async function hubWith(answers: Parameters<typeof openHub>[0] = {}) {
  const server = standInServer(openHub(answers));
  (server.make() as unknown as { client: { session: Record<string, unknown> } }).client.session.getToken = async () => 'tok_hub';
  app = await runHubApp(server);
  await stream.open();
  return server;
}

const OTIENO = { shopDid: HUB, shopName: 'Juja Hub', name: 'Otieno', memberId: 'ssm_otieno', role: 'supervisor' as const };

describe('the hub listens to its own live view', () => {
  it('opens the one live view with its own sign-in, and says so', async () => {
    await hubWith();
    expect(stream.opened).toHaveLength(1);
    expect(stream.opened[0].url).toMatch(/\/v1\/sbg\/live$/);
    expect(stream.opened[0].auth).toBe('Bearer tok_hub');
    expect(app!.state.live).toBe('live');
  });

  it('told its floor changed, reads the floor again once the telling settles — a run of acts costs one read', async () => {
    const server = await hubWith();
    server.clear();
    await stream.changed({ topics: ['floor', 'attention'], hub: HUB });
    await stream.changed({ topics: ['floor'], hub: HUB });
    await stream.changed({ topics: ['floor', 'attention'], hub: HUB });
    expect(server.called('floor')).toEqual([]); // not yet: still settling
    await quiet();
    expect(server.called('floor')).toEqual([[HUB_ID, { limit: 1000 }]]);
  });

  it('a message for another hub is never acted on, and a kind it does not show reads nothing', async () => {
    const server = await hubWith();
    server.clear();
    await stream.changed({ topics: ['floor'], hub: 'did:sbg:mdp:thika' });
    await stream.changed({ topics: ['cutoffs'], hub: HUB });
    await quiet();
    expect(server.called('floor')).toEqual([]);
  });

  it('tells its screens what changed, once settled: a board listening for the floor moves', async () => {
    await hubWith();
    const board = await runHook(() => useLiveTick(FLOOR_LIVE));
    const before = board.current;
    await stream.changed({ topics: ['attention'], hub: HUB });
    expect(board.current).toBe(before);
    await quiet();
    expect(board.current).toBe(before + 1);
    await board.stop();
  });
});

describe('a role changed reaches the phone at once', () => {
  it('named, a supervisor made a clerk reads who they are, is a clerk on this phone, and is told so in their words', async () => {
    saveStaff(OTIENO, HUB_STAFF_KEY);
    const server = await hubWith({ me: { data: { hubDid: HUB, hand: 'clerk', memberId: 'ssm_otieno' } } });
    expect(app!.state.staff?.role).toBe('supervisor');
    // Somebody else named: nothing to read about this phone.
    await stream.changed({ topics: ['people'], hub: HUB, members: ['ssm_achieng'] });
    await quiet();
    expect(server.called('me')).toEqual([]);
    // Otieno named.
    await stream.changed({ topics: ['people'], hub: HUB, members: ['ssm_otieno'] });
    await quiet();
    expect(server.called('me')).toHaveLength(1);
    expect(app!.state.staff).toEqual({ ...OTIENO, role: 'clerk' });
    expect(readStaff(HUB, HUB_STAFF_KEY)?.role).toBe('clerk');
    expect(app!.state.toasts.map((x) => [x.title, x.detail])).toContainEqual([t('mdp.live.roleClerk'), t('mdp.live.roleClerkDetail')]);
  });

  it('the hub’s own sign-in is never asked who it is: it is the owner', async () => {
    const server = await hubWith();
    await stream.changed({ topics: ['people'], hub: HUB, members: ['ssm_otieno'] });
    await quiet();
    expect(server.called('me')).toEqual([]);
  });

  it('somebody taken out is signed out of the shared phone, and the sign-in screen says why', async () => {
    saveStaff({ ...OTIENO, role: 'clerk' }, HUB_STAFF_KEY);
    await hubWith({ me: { error: { code: 'UNAUTHORIZED', status: 401, title: 'Please sign in again', detail: 'Please sign in again', retryable: false, params: { source: 'mint' } } } });
    await stream.changed({ topics: ['people', 'level'], hub: HUB, members: ['ssm_otieno'] });
    await quiet();
    expect(app!.state.phase).toBe('signin');
    expect(app!.state.staff).toBeNull();
    expect(errorSentence(app!.state.error!)).toBe(t('mdp.live.signedOut'));
    // The stream it listened on is closed with the sign-in.
    expect(stream.opened.every((s) => s.closed)).toBe(true);
  });

  it('with no signal, a role read that does not arrive changes nothing: as they were, read again when it is back', async () => {
    saveStaff(OTIENO, HUB_STAFF_KEY);
    await hubWith({ me: { error: { code: 'NETWORK', status: 0, title: 'No signal', detail: 'No signal', retryable: true } } });
    await stream.changed({ topics: ['people'], hub: HUB, members: ['ssm_otieno'] });
    await quiet();
    expect(app!.state.phase).toBe('ready');
    expect(app!.state.staff?.role).toBe('supervisor');
  });
});

describe('no listening without signal', () => {
  it('the phone goes offline: the stream is closed and not tried; back online, it is opened again', async () => {
    await hubWith();
    expect(stream.opened).toHaveLength(1);
    Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true });
    window.dispatchEvent(new Event('offline'));
    await settle();
    expect(stream.opened[0].closed).toBe(true);
    expect(app!.state.live).toBe('off');
    await new Promise((done) => setTimeout(done, 50));
    expect(stream.opened).toHaveLength(1);
    Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(stream.opened).toHaveLength(2);
  });
});

describe('the hub’s live view, in parts', () => {
  it('gathers what is told until it is quiet, then hands it over once — each name and person once; stopped, nothing', () => {
    vi.useFakeTimers();
    try {
      const got: Array<[string[], string[]]> = [];
      const g = gatherLive((topics, members) => got.push([topics, members]), 1000);
      g.tell(['floor'], { hub: HUB });
      vi.advanceTimersByTime(900);
      g.tell(['people', 'floor'], { hub: HUB, members: ['ssm_a'] });
      vi.advanceTimersByTime(900);
      expect(got).toEqual([]);
      vi.advanceTimersByTime(100);
      expect(got).toEqual([[['floor', 'people'], ['ssm_a']]]);
      g.tell(['level']);
      g.stop();
      vi.advanceTimersByTime(2000);
      expect(got).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads slowly while the live view is open, as before while it is not', () => {
    expect(readEvery('live', 45_000)).toBe(HUB_LIVE_SLOW_MS);
    expect(readEvery('connecting', 45_000)).toBe(45_000);
    expect(readEvery('off', 60_000)).toBe(60_000);
  });

  it('acts only on its own hub, and reads who is signed in only where the message named them', () => {
    expect(forThisHub({ hub: HUB }, HUB)).toBe(true);
    expect(forThisHub({ hub: 'did:sbg:mdp:thika' }, HUB)).toBe(false);
    expect(forThisHub(undefined, HUB)).toBe(true);
    expect(readWhoAgain(null, ['people', 'changed'], ['ssm_otieno'])).toBe(false);
    expect(readWhoAgain(OTIENO, ['people'], ['ssm_achieng'])).toBe(false);
    expect(readWhoAgain(OTIENO, ['people'], ['ssm_otieno'])).toBe(true);
    expect(readWhoAgain(OTIENO, ['floor'], ['ssm_otieno'])).toBe(false);
    expect(readWhoAgain(OTIENO, ['changed'], [])).toBe(true); // back after a drop
  });

  it('the role as it stands now: changed, or nothing — never another person’s, another hub’s, or the owner’s', () => {
    expect(roleNow(OTIENO, { hubDid: HUB, hand: 'clerk', memberId: 'ssm_otieno' })).toEqual({ ...OTIENO, role: 'clerk' });
    expect(roleNow({ ...OTIENO, role: undefined }, { hubDid: HUB, hand: 'supervisor', memberId: 'ssm_otieno' })).toEqual({ ...OTIENO, role: 'supervisor' });
    expect(roleNow(OTIENO, { hubDid: HUB, hand: 'supervisor', memberId: 'ssm_otieno' })).toBeNull();
    expect(roleNow({ ...OTIENO, role: undefined }, { hubDid: HUB, hand: 'clerk', memberId: 'ssm_otieno' })).toBeNull();
    expect(roleNow(OTIENO, { hubDid: HUB, hand: 'clerk', memberId: 'ssm_achieng' })).toBeNull();
    expect(roleNow(OTIENO, { hubDid: 'did:sbg:mdp:thika', hand: 'clerk', memberId: 'ssm_otieno' })).toBeNull();
    expect(roleNow(OTIENO, { hubDid: HUB, hand: 'owner' })).toBeNull();
    expect(roleNow(null, { hubDid: HUB, hand: 'clerk', memberId: 'ssm_otieno' })).toBeNull();
  });
});
