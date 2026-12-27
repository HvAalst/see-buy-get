// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComponentChildren } from 'preact';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../lib/sbg';
import type { BusinessClient, BusinessView, PostedLoad } from '../apps/business/api';
import { LoadDetail } from '../apps/business/screens/LoadsScreen';
import { FreightScreen } from '../apps/agent/screens/FreightScreen';
import type { AgentActions, AgentState } from '../apps/agent/useAgentApp';
import { SHOP_A, SHOP_B, runSendApp, standInDoors, standInServer, wizardDoors } from '../apps/genesis/hookHarness';
import { EMPTY_PERSON_LOAD, FAR_BY_ROAD_KM, farByRoad } from '../apps/genesis/personLoads';
import { LoadPostScreen, PersonLoadsGroup } from '../apps/genesis/screens/PersonLoad';
import type { SendActions, SendState } from '../apps/genesis/useSendApp';
import { setLocale, t } from './i18n';
import { tap, withText } from './taps';

/*
 * 2026-12-27 — A DRIVER'S PRICE STANDS FIRST ON THE LOAD (the owner: "The price offer for a load should be shown on higher up the top of the
 * load info"), in every app a load is posted from: above what the load is, its labels and its papers. And a load's address is found
 * ANYWHERE ("In the Netherlands the destination doesn't find a foreign address"): the countries our shops are in say nothing about where a
 * load goes. Found that far, it is said when no driver goes there by road.
 */
let host: HTMLElement;
afterEach(async () => {
  if (host) {
    await act(async () => render(null, host));
    host.remove();
  }
  localStorage.clear();
  setLocale('en');
  vi.unstubAllGlobals();
});
const mount = async (what: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(what, host));
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
/** Whether these words are on the screen, each one after the one before it. */
const inOrder = (...words: string[]) => {
  const text = host.textContent ?? '';
  const at = words.map((w) => text.indexOf(w));
  expect(words.filter((_, i) => at[i] < 0)).toEqual([]);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};
const OFFER = { proposalId: 'p1', price: 275, status: 'open', note: 'I pass by on Friday' };

describe('a person’s load, in the Send app', () => {
  const drawn = (row: Record<string, unknown>, offers: unknown[] = [], payment: unknown = {}) => {
    const load = { freightId: 'frt_1', code: 'FRT-001', description: 'A cupboard', destLabel: 'Berlin', status: 'available', currency: 'EUR', trackingKey: 'T-0A1B2C3D4E', labelsOpen: true, ...row };
    const answers: Record<string, unknown> = { '/v1/sbg/dispatch/posted': { items: [load] }, '/v1/sbg/dispatch/freight/{id}/proposals': { items: offers }, '/v1/sbg/dispatch/freight/{id}/payment': payment };
    const raw = { GET: async (path: string) => ({ data: answers[path] ?? {}, error: null }), POST: async () => ({ data: {}, error: null }) };
    return mount(<PersonLoadsGroup client={{ request: (fn: (c: unknown) => unknown) => fn(raw) } as unknown as SbgClient} upload={async () => 'm'} />);
  };

  it('shows the driver’s price right under where the load stands, above its tracking code, its papers and its labels', async () => {
    await drawn({}, [OFFER]);
    inOrder(t('send.load.waiting'), 'I pass by on Friday', t('send.load.accept'), t('send.load.counter'), t('send.load.decline'), t('send.track.codeLabel'), t('common.cmr.open'), t('send.load.payDirect'));
    // Its three choices stand under each other, each beginning where the words above it do.
    const choices = withText(host, 'button', t('send.load.accept'))!.parentElement!;
    expect(choices.className).toBe('linkcol');
    expect(choices.querySelectorAll(':scope > button')).toHaveLength(3);
  });

  it('says there is none yet in the same place', async () => {
    await drawn({});
    inOrder(t('send.load.waiting'), t('send.load.noOffers'), t('send.track.codeLabel'));
  });

  it('a payment whose time runs, and the code to give at the door, stand there too', async () => {
    await drawn({ escrow: true, awaitingPayment: 'p1' }, [], { state: 'awaiting', amount: 300, currency: 'EUR', until: new Date(Date.now() + 600_000).toISOString(), link: 'https://pay.example/1' });
    inOrder(t('send.load.payOpenPage'), t('send.load.checkAgain'), t('send.track.codeLabel'));
    await act(async () => render(null, host));
    await drawn({ status: 'in_transit', deliveryCode: '482913' });
    inOrder('482913', t('send.load.arrived'), t('send.track.codeLabel'), t('common.cmr.open'));
  });
});

describe('a load a shop posted', () => {
  const PRICE = { proposalId: 'p1', price: 9000, status: 'open', deadheadKm: 4, loadedKm: 80, note: 'I pass by on Friday' };
  const draw = (prices: unknown[], over: Record<string, unknown> = {}) => {
    const f = { freightId: 'frt_4', code: 'FRT-4', description: 'Maize, 40 bags', destLabel: 'Nakuru', weightKg: 2000, status: 'available', commitMode: 'negotiate', currency: 'KES', openProposals: prices.length, instructionsMode: 'set', createdAt: '2026-12-01T08:00:00.000Z', ...over };
    const state = { posted: [f], pricesFor: 'frt_4', prices, pricesState: 'ready', postedState: 'ready', busy: null, agent: null } as unknown as AgentState;
    return mount(<FreightScreen state={state} actions={{ chatApi: null, loadPosted: async () => undefined } as unknown as AgentActions} />);
  };
  it('its open prices stand above its instructions and its papers; the ones already answered, under them', async () => {
    await draw([PRICE, { ...PRICE, proposalId: 'p2', note: 'An older price', status: 'declined' }]);
    inOrder('Maize, 40 bags', 'I pass by on Friday', t('agent.freight.accept'), t('common.instructions.title'), t('common.cmr.open'), 'An older price', t('agent.freight.back'));
  });
  it('says no driver has named one while it waits, and not once a driver has it', async () => {
    await draw([]);
    inOrder(t('agent.freight.pricesEmpty'), t('common.instructions.title'));
    await act(async () => render(null, host));
    await draw([], { status: 'delivered' });
    expect(host.textContent).not.toContain(t('agent.freight.pricesEmpty'));
  });
});

it('a load a business posted: its prices stand above what the load is and its papers', async () => {
  const row = { freightId: 'frt_1', code: 'FRT-001', description: 'Pallets of tiles', pickupLabel: 'Yard', destLabel: 'Kisumu', weightKg: 800, status: 'available', commitMode: 'negotiate', openProposals: 1, currency: 'KES', createdAt: '2026-12-01T08:00:00.000Z' } as unknown as PostedLoad;
  const business = { entityId: 'biz_1', name: 'Jenga Bricks Ltd', country: 'KE', activities: ['shipper'], you: { role: 'owner', name: 'Baraka' } } as unknown as BusinessView;
  const nothing = async () => ({ error: { code: 'NOT_FOUND', status: 404, title: 'Nothing', detail: 'Nothing here.', retryable: false } });
  /** Every other question the page asks of the server is answered with "nothing here". */
  const answering = (own: Record<string, unknown>) => new Proxy(own, { get: (o, k: string) => o[k] ?? nothing });
  const client = answering({
    client: { sbg: { request: nothing } },
    shipping: answering({ freightProposals: async () => ({ data: { items: [OFFER] }, error: null }) }),
  }) as unknown as BusinessClient;
  await mount(<LoadDetail row={row} business={business} client={client} act onClose={() => undefined} onChanged={() => undefined} />);
  const text = document.body.textContent ?? '';
  const at = [t('business.loads.offersTitle'), 'I pass by on Friday', t('business.loads.fact.to'), t('business.loads.note')].map((w) => text.indexOf(w));
  expect(at.every((x) => x >= 0)).toBe(true);
  expect(at).toEqual([...at].sort((a, b) => a - b));
});

describe('where a load goes', () => {
  const UTRECHT = { lat: 52.0907, lng: 5.1214 };
  const NAIROBI = { lat: -1.2864, lng: 36.8172 };
  const BERLIN = { lat: 52.52, lng: 13.4 };

  it('is looked for anywhere, near its other end, in the language of the reader; a shop still where the shops are', async () => {
    const doors = standInDoors(wizardDoors({ 'GET /v1/sbg/geocode': { data: { location: BERLIN, confidence: 'approx', matched: 'Berlijn, Duitsland' } } }));
    const app = await runSendApp(standInServer({ networkPointsMine: { data: [SHOP_A, SHOP_B] } }), doors, { signedIn: true });
    try {
      setLocale('nl');
      await app.act((a) => a.loadPoints());
      doors.clear();
      let found: unknown;
      await app.act(async (a) => void (found = await a.findLoadPlace('Berlin', UTRECHT)));
      expect(found).toMatchObject({ matched: 'Berlijn, Duitsland' });
      // About where the other end is, to a tenth of a degree: never the door.
      expect(doors.called('GET /v1/sbg/geocode')[0].query).toEqual({ q: 'Berlin', near: '52.1,5.1', lang: 'nl' });
      await app.act((a) => a.findPlace('Westlands'));
      expect(doors.called('GET /v1/sbg/geocode')[1].query).toEqual({ q: 'Westlands', country: 'KE' });
      // Before there is another end: around a shop of ours in the person's own country (their number is Kenya's).
      await app.act((a) => a.findLoadPlace('Moi Avenue 4', null));
      expect(doors.called('GET /v1/sbg/geocode')[2].query).toEqual({ q: 'Moi Avenue 4', near: '-1.3,36.8', lang: 'nl' });
    } finally {
      await app.stop();
    }
  });

  it('both boxes of the form ask it, each with the other end', async () => {
    const findLoadPlace = vi.fn(async (q: string) => ({ location: q === 'Utrecht' ? UTRECHT : NAIROBI, confidence: 'approx' as const, matched: q }));
    const client = { request: vi.fn(async () => ({ data: {} })) } as unknown as SbgClient;
    const state = { authPhone: '+31612345678', dims: { kg: '' }, identity: { personId: 'did:sbg:person:w' } } as unknown as SendState;
    await mount(<LoadPostScreen state={state} actions={{ go: vi.fn(), findLoadPlace } as unknown as SendActions} client={client} />);
    const find = async (id: string, words: string) => {
      await act(async () => {
        const box = host.querySelector<HTMLInputElement>(`#${id}`)!;
        box.value = words;
        box.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await tap(withText(host.querySelector(`#${id}`)!.closest('.field')!, 'button', t('send.load.find')));
      await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    };
    await find('load-from', 'Utrecht');
    expect(host.textContent).not.toContain(t('send.load.farDetail'));
    await find('load-to', 'Nairobi');
    expect(findLoadPlace.mock.calls).toEqual([['Utrecht', null], ['Nairobi', UTRECHT]]);
    // Found, and said honestly: no driver goes there by road.
    expect(host.textContent).toContain(t('send.load.farTitle', { km: (6600).toLocaleString() }));
    expect(host.textContent).toContain(t('send.load.farDetail'));
  });

  it('is far only where no load goes by road', () => {
    const trip = (from: typeof UTRECHT | null, to: typeof UTRECHT | null) => farByRoad({ ...EMPTY_PERSON_LOAD(), from: { label: 'a', pin: from }, to: { label: 'b', pin: to } });
    expect(trip(UTRECHT, BERLIN)).toBeNull();
    expect(trip(UTRECHT, { lat: 41.01, lng: 28.98 })).toBeNull(); // Istanbul: lorries go there every day
    expect(trip(NAIROBI, { lat: -26.2, lng: 28.05 })).toBeNull(); // Johannesburg
    expect(trip(UTRECHT, NAIROBI)).toBe(6600);
    expect(trip(UTRECHT, null)).toBeNull();
    expect(FAR_BY_ROAD_KM).toBe(4000);
  });
});
