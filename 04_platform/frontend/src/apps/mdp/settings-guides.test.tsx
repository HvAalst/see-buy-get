// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { SHELF_COLORS, slotName } from '../../shared/shelfSlot';
import { tap, withText } from '../../shared/taps';
import './english';
import { counterPlaces, CUT_OFF_TELL_MIN, cutOffMoment, zoneHubFor } from './hubRules';
import { sortSummary } from './logic';
import type { HubCutOffsView } from './outOnTime';
import { CarriersCard } from './screens/CarriersCard';
import { HubBaysCard } from './screens/HubBaysCard';
import { HubCounterCard } from './screens/HubCounterCard';
import { HubCutOffsCard } from './screens/HubCutOffsCard';
import { ZonesServedCard } from './screens/ZonesServedCard';
import type { SortView } from './types';

/*
 * 2026-12-10 — "LEARN MORE" FOR BAYS, CUT-OFF TIMES, THE HUB COUNTER AND ZONES SERVED (the owner picked the four). Each card: its
 * explaining paragraph gone, "Learn more" beside its own action; the steps forward and back; an example worked out by the app's own
 * rule (imported, never copied) that asks the server nothing; and the last step opening the card's real action in one tap — only
 * for whoever may, everyone else told who decides, with no button. And "Carriers on the move" folded into the Pallets card.
 */

const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const settle = async (rounds = 6) => {
  for (let i = 0; i < rounds; i += 1) await wait(0);
};
const next = () => tap(withText(document.body, 'button', t('common.next')));
const back = () => tap(withText(document.body, 'button', t('common.back')));
const stepSaid = (at: number, total: number) => t('screens.learn.stepOf', { at, total });
const byLabel = (label: string) => document.body.querySelector(`[aria-label="${label}"]`) as HTMLElement | null;
const said = () => document.body.textContent ?? '';
const finalSays = () => document.body.querySelector('.learn__final')?.textContent ?? '';

/** A stand-in for the Hub app's server: answers the reads it is given by path, and counts every call. */
function serverOf(reads: Record<string, unknown>) {
  const calls: string[] = [];
  const ok = (data: unknown, status = 200) => ({ data, error: undefined, response: new Response(null, { status }) });
  const client = {
    GET: async (path: string) => (calls.push(`GET ${path}`), ok(reads[path])),
    POST: async (path: string) => (calls.push(`POST ${path}`), ok(reads[path] ?? {}, 201)),
    PUT: async (path: string) => (calls.push(`PUT ${path}`), ok(reads[path] ?? {})),
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, calls };
}

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});

describe('bays: learn more', () => {
  const stops = [
    { nextStopId: 'did:mdp:nakuru', label: 'Nakuru Hub', kind: 'mdp' as const, bay: 'Bay 1', bags: 2 },
    { nextStopId: 'did:shop:thika', label: 'Thika Shop', kind: 'pudo' as const, bags: 1 },
  ];
  const reads = (s = stops) => ({ '/v1/sbg/mdps/{id}/bays': { mdpId: 'mdp_juja', stops: s } });
  const card = (sbg: never, staff: boolean) => <HubBaysCard sbg={sbg} mdpId="mdp_juja" hubName="Juja" staff={staff} onPrint={() => undefined} />;

  it('the card: no paragraph, "Learn more" beside "Print the bay cards"; the sort answer is the app’s own sentence; the last step opens the bay with no name', async () => {
    const { sbg, calls } = serverOf(reads());
    await act(async () => render(card(sbg, false), host));
    await settle();
    expect(host.querySelector('.card')?.querySelector('.card__note')).toBeNull();
    const row = host.querySelector('.card .btnrow');
    expect(withText(row as HTMLElement, 'button', t('mdp.bays.print'))).toBeDefined();
    expect(withText(row as HTMLElement, 'button', t('mdp.baysGuide.learnMore'))).toBeDefined();
    const before = calls.length;
    await tap(withText(host, 'button', t('mdp.baysGuide.learnMore')));
    expect(said()).toContain(stepSaid(1, 4));
    expect(byLabel(t('mdp.baysGuide.drawFloor'))).not.toBeNull();
    await next();
    expect(said()).toContain(t('screens.learn.example'));
    const answer = (bay?: string) => sortSummary(3, { parcelId: 'SBG-1042', toteCode: 'BAG-17', toteId: 'x', fillPct: 40, nextDestination: {}, ...(bay ? { bay } : {}) } as unknown as SortView, t);
    const bay4 = t('mdp.baysGuide.sampleBay', { n: 4 });
    expect(byLabel(t('mdp.baysGuide.drawSort'))?.textContent).toBe(answer(bay4));
    expect(answer(bay4)).toBe(t('mdp.logic.sortPlaceBay', { id: 'SBG-1042', bag: 'BAG-17', bay: bay4, count: 3 }));
    // No name: the answer says the bag only. The chosen one says so in words and by being pressed.
    await tap(withText(document.body, 'button', t('mdp.baysGuide.noName')));
    expect(byLabel(t('mdp.baysGuide.drawSort'))?.textContent).toBe(answer());
    const chosen = withText(document.body, 'button', `✓ ${t('mdp.baysGuide.noName')}`);
    expect(chosen?.getAttribute('aria-pressed')).toBe('true');
    expect(withText(document.body, 'button', bay4)?.getAttribute('aria-pressed')).toBe('false');
    await back();
    expect(said()).toContain(stepSaid(1, 4));
    await next();
    await next();
    expect(byLabel(t('mdp.baysGuide.drawCard'))?.textContent).toContain(bay4);
    await next();
    expect(said()).toContain(stepSaid(4, 4));
    expect(calls.length).toBe(before);
    await tap(withText(document.body, 'button', t('mdp.baysGuide.nameNow')));
    await settle();
    // The stop with no bay yet is opened.
    expect(document.getElementById('bay-name')).not.toBeNull();
    expect(said()).toContain(t('mdp.bays.sheetTitle', { stop: 'Thika Shop' }));
    expect(said()).not.toContain(stepSaid(4, 4));
  });

  it('the hub’s people learn, but the last step says the owner names them, with no button', async () => {
    const { sbg } = serverOf(reads());
    await act(async () => render(card(sbg, true), host));
    await settle();
    await tap(withText(host, 'button', t('mdp.baysGuide.learnMore')));
    for (let i = 0; i < 3; i += 1) await next();
    expect(withText(document.body, 'button', t('mdp.baysGuide.nameNow'))).toBeUndefined();
    expect(finalSays()).toContain(t('mdp.bays.ownerNames'));
  });

  it('no next stop yet: the owner is told why there is nothing to name', async () => {
    const { sbg } = serverOf(reads([]));
    await act(async () => render(card(sbg, false), host));
    await settle();
    await tap(withText(host, 'button', t('mdp.baysGuide.learnMore')));
    for (let i = 0; i < 3; i += 1) await next();
    expect(withText(document.body, 'button', t('mdp.baysGuide.nameNow'))).toBeUndefined();
    expect(finalSays()).toContain(t('mdp.bays.none'));
  });
});

describe('cut-off times: learn more', () => {
  const stop = { nextStopId: 'did:shop:nakuru', label: 'Nakuru Shop', kind: 'pudo' as const, days: {}, bags: 2, parcels: 5 };
  const view = (v: Partial<HubCutOffsView> = {}): HubCutOffsView => ({ mdpId: 'mdp_juja', zone: 'Africa/Nairobi', zoneName: 'East Africa Time', required: false, missing: false, stops: [stop], ...v });
  const reads = (v?: Partial<HubCutOffsView>) => ({ '/v1/sbg/mdps/{id}/cut-offs': view(v) });

  it('the card: no paragraph; the half hour before is the app’s own rule, moved by the reader; the last step opens the stop’s week', async () => {
    const { sbg, calls } = serverOf(reads({ required: true }));
    await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="mdp_juja" staff={false} />, host));
    await settle();
    expect(host.querySelector('.card')?.querySelector('.card__note')).toBeNull();
    expect(withText(host.querySelector('.card .btnrow') as HTMLElement, 'button', t('mdp.cutOffsGuide.learnMore'))).toBeDefined();
    const before = calls.length;
    await tap(withText(host, 'button', t('mdp.cutOffsGuide.learnMore')));
    expect(said()).toContain(stepSaid(1, 4));
    await next();
    expect(said()).toContain(t('mdp.cutOffsGuide.halfBodyMany', { min: CUT_OFF_TELL_MIN }));
    expect(CUT_OFF_TELL_MIN).toBe(30);
    // 15:00, a 16:00 cut-off: filling. Ten minutes a tap.
    const result = () => document.body.querySelector('.learn__result')?.textContent;
    expect(cutOffMoment(60)).toBe('filling');
    expect(result()).toBe(t('mdp.cutOffsGuide.momentFilling'));
    const more = () => tap(byLabel(t('screens.learn.more', { what: t('mdp.cutOffsGuide.nowLabel') })) ?? undefined);
    await more();
    await more();
    expect(byLabel(t('mdp.cutOffsGuide.drawTimes'))?.textContent).toContain('15:20');
    expect(result()).toBe(t('mdp.cutOffsGuide.momentFilling'));
    await more();
    // 15:30: the half hour has come — told to close the bags.
    expect(cutOffMoment(30)).toBe('closeNow');
    expect(result()).toBe(t('mdp.cutOffsGuide.momentClose', { left: 30 }));
    for (let i = 0; i < 3; i += 1) await more();
    expect(cutOffMoment(0)).toBe('gone');
    expect(result()).toBe(t('mdp.cutOffsGuide.momentGone'));
    await next();
    expect(said()).toContain(t('mdp.cutOffs.clock', { zone: 'East Africa Time' }));
    expect(said()).toContain(t('mdp.cutOffsGuide.required'));
    await back();
    expect(said()).toContain(stepSaid(2, 4));
    await next();
    await next();
    expect(calls.length).toBe(before);
    await tap(withText(document.body, 'button', t('mdp.cutOffsGuide.setNow')));
    await settle();
    expect(document.getElementById('cut-off-sun')).not.toBeNull();
    expect(said()).toContain(t('mdp.cutOffs.sheetTitle', { stop: 'Nakuru Shop' }));
  });

  it('the hub’s people, and a hub whose clock is not known: the last step says why, with no button', async () => {
    for (const [staff, v, why] of [
      [true, {}, 'mdp.cutOffs.ownerSets'],
      [false, { zone: undefined, zoneName: undefined }, 'mdp.cutOffs.noClock'],
    ] as const) {
      const { sbg } = serverOf(reads(v as Partial<HubCutOffsView>));
      await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="mdp_juja" staff={staff} />, host));
      await settle();
      await tap(withText(host, 'button', t('mdp.cutOffsGuide.learnMore')));
      for (let i = 0; i < 3; i += 1) await next();
      expect(withText(document.body, 'button', t('mdp.cutOffsGuide.setNow'))).toBeUndefined();
      expect(finalSays()).toContain(t(why));
      await act(async () => render(null, host));
    }
  });
});

describe('cut-off times: learn more, with the clock not known (2026-12-10)', () => {
  const stop = { nextStopId: 'did:shop:nakuru', label: 'Nakuru Shop', kind: 'pudo' as const, days: {}, bags: 2, parcels: 5 };
  const clocks = [
    { zone: 'Africa/Kinshasa', now: '10:00' },
    { zone: 'Africa/Lubumbashi', now: '11:00' },
  ];
  const reads = { '/v1/sbg/mdps/{id}/cut-offs': { mdpId: 'mdp_kis', required: false, missing: false, stops: [stop], clocks } };

  it('its owner: the last step chooses the hub’s clock, in one tap', async () => {
    const { sbg } = serverOf(reads);
    await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="mdp_kis" staff={false} owner />, host));
    await settle();
    await tap(withText(host, 'button', t('mdp.cutOffsGuide.learnMore')));
    await next();
    await next();
    expect(said()).toContain(t('mdp.cutOffs.noClock'));
    await next();
    expect(withText(document.body, 'button', t('mdp.cutOffsGuide.setNow'))).toBeUndefined();
    // The button of the guide's last step, not the card's own behind it.
    const final = document.body.querySelector('.learn__final') as HTMLElement;
    expect(withText(final, 'button', t('mdp.cutOffs.chooseClock'))).toBeDefined();
    await tap(withText(final, 'button', t('mdp.cutOffs.chooseClock')));
    await settle();
    expect(said()).toContain(t('mdp.hubClock.body'));
    expect(said()).not.toContain(t('mdp.cutOffsGuide.title'));
  });

  it('a supervisor: the last step says the owner chooses, with no button', async () => {
    const { sbg } = serverOf(reads);
    await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="mdp_kis" staff={false} />, host));
    await settle();
    await tap(withText(host, 'button', t('mdp.cutOffsGuide.learnMore')));
    for (let i = 0; i < 3; i += 1) await next();
    expect(withText(document.body, 'button', t('mdp.cutOffs.chooseClock'))).toBeUndefined();
    expect(finalSays()).toContain(t('mdp.cutOffs.clockOwnerChooses'));
  });
});

describe('the hub counter: learn more', () => {
  const reads = (v: Record<string, unknown>) => ({ '/v1/sbg/mdps/{id}/counter': { mdpId: 'mdp_juja', mode: 'sort', hoursSet: true, ...v } });

  it('the card: no paragraph, "Learn more" beside "Hand out too"; the shelf worked out by the app’s own rules; the last step opens the real sheet', async () => {
    const { sbg, calls } = serverOf(reads({}));
    await act(async () => render(<HubCounterCard sbg={sbg} mdpId="mdp_juja" staff={false} currency="KES" />, host));
    await settle();
    expect(host.querySelector('.card')?.querySelector('.card__note')).toBeNull();
    const row = host.querySelector('.card .btnrow') as HTMLElement;
    expect(withText(row, 'button', t('mdp.counter.toHandOut'))).toBeDefined();
    expect(withText(row, 'button', t('mdp.counterGuide.learnMore'))).toBeDefined();
    const before = calls.length;
    await tap(withText(host, 'button', t('mdp.counterGuide.learnMore')));
    expect(byLabel(t('mdp.counterGuide.drawWhat'))).not.toBeNull();
    await next();
    const shelfSaid = (rows: number, cols: number) =>
      `${t('mdp.counterGuide.placesThen', { count: counterPlaces(rows, cols) })} ${t('mdp.counterGuide.lastPlace', { slot: slotName(`${SHELF_COLORS[cols - 1]}-${rows}`, t) })}`;
    const result = () => document.body.querySelector('.learn__result')?.textContent;
    expect(result()).toBe(shelfSaid(3, 4));
    expect(document.body.querySelectorAll('.guide__place')).toHaveLength(12);
    const cols = t('mdp.counterGuide.colsLabel');
    await tap(byLabel(t('screens.learn.more', { what: cols })) ?? undefined);
    expect(result()).toBe(shelfSaid(3, 5));
    // Ten columns at most: as many as the shelf has colours.
    for (let i = 0; i < 8; i += 1) await tap(byLabel(t('screens.learn.more', { what: cols })) ?? undefined);
    expect(result()).toBe(shelfSaid(3, SHELF_COLORS.length));
    // Rows past the six drawn are said in words.
    const rows = t('mdp.counter.rows');
    for (let i = 0; i < 5; i += 1) await tap(byLabel(t('screens.learn.more', { what: rows })) ?? undefined);
    expect(said()).toContain(t('mdp.counterGuide.moreRows', { count: 2 }));
    await next();
    await next();
    expect(said()).toContain(stepSaid(4, 4));
    expect(calls.length).toBe(before);
    await tap(withText(document.body, 'button', t('mdp.counterGuide.openNow')));
    await settle();
    expect(document.getElementById('counter-rows')).not.toBeNull();
  });

  it('whoever cannot open it is told why, with no button: the hub’s people, a hub with no hours, a hub that hands out already', async () => {
    for (const [staff, v, why] of [
      [true, {}, t('mdp.counter.ownerDecides')],
      [false, { hoursSet: false }, t('mdp.counter.hoursFirst')],
      [
        false,
        { mode: 'sort_and_hand_out', counter: { did: 'did:shop:c', shopName: 'Juja counter', open: true, pricePerParcel: 50, currency: 'KES', rows: 3, cols: 4, status: 'APPROVED' } },
        t('mdp.counterGuide.alreadyOpen', { sortOnly: t('mdp.counter.toSortOnly') }),
      ],
    ] as const) {
      const { sbg } = serverOf(reads(v));
      await act(async () => render(<HubCounterCard sbg={sbg} mdpId="mdp_juja" staff={staff} currency="KES" />, host));
      await settle();
      await tap(withText(host, 'button', t('mdp.counterGuide.learnMore')));
      for (let i = 0; i < 3; i += 1) await next();
      expect(withText(document.body, 'button', t('mdp.counterGuide.openNow'))).toBeUndefined();
      expect(finalSays()).toContain(why);
      await act(async () => render(null, host));
    }
  });
});

describe('zones served: learn more', () => {
  const view = (nearby: Array<{ code: string; name: string; km: number }>) => ({
    '/v1/sbg/mdps/{id}/zones-served': { mdpId: 'mdp_juja', mapVersion: 3, standsIn: { code: 'KE-JUJ', name: 'Juja', how: 'stands' }, serves: [{ code: 'KE-JUJ', name: 'Juja', how: 'stands' }], taken: [], nearby },
  });
  const near = [{ code: 'KE-THK', name: 'Thika', km: 12 }];

  it('the card: no paragraph; which hub a shop sends to is the app’s own rule, changed by the reader; the last step brings the reader to the zones near', async () => {
    const { sbg, calls } = serverOf(view(near));
    await act(async () => render(<ZonesServedCard sbg={sbg} mdpId="mdp_juja" staff={false} />, host));
    await settle();
    expect(host.querySelector('.card')?.querySelector('.card__note')).toBeNull();
    expect(withText(host.querySelector('.card .btnrow') as HTMLElement, 'button', t('mdp.zonesGuide.learnMore'))).toBeDefined();
    const before = calls.length;
    await tap(withText(host, 'button', t('mdp.zonesGuide.learnMore')));
    expect(byLabel(t('mdp.zonesGuide.drawZones'))).not.toBeNull();
    await next();
    const hub = (letter: string) => t('mdp.zonesGuide.sampleHub', { letter });
    const result = () => document.body.querySelector('.learn__result')?.textContent;
    const hubs = (room: Record<string, boolean>) => [
      { id: 'A', km: 5, fee: 40, room: room.A },
      { id: 'B', km: 5.4, fee: 30, room: room.B },
      { id: 'C', km: 9, fee: 20, room: room.C },
    ];
    // All with room: B, cheaper and within a tenth farther than A; C, cheaper still, is too far.
    expect(zoneHubFor(hubs({ A: true, B: true, C: true }))).toBe('B');
    expect(result()).toBe(t('mdp.zonesGuide.goesTo', { hub: hub('B') }));
    expect(document.body.querySelector('.guide__hub--chosen')?.textContent).toContain(hub('B'));
    expect(byLabel(t('mdp.zonesGuide.drawWhich'))?.textContent).toContain(t('mdp.zonesGuide.fee', { fee: 30 }));
    // B full: A, the nearest with room.
    await tap(withText(document.body, 'button', t('mdp.zonesGuide.roomOn', { hub: hub('B') })));
    expect(zoneHubFor(hubs({ A: true, B: false, C: true }))).toBe('A');
    expect(result()).toBe(t('mdp.zonesGuide.goesTo', { hub: hub('A') }));
    expect(withText(document.body, 'button', t('mdp.zonesGuide.roomOff', { hub: hub('B') }))?.getAttribute('aria-pressed')).toBe('false');
    // A full too: C, the only one with room, however far.
    await tap(withText(document.body, 'button', t('mdp.zonesGuide.roomOn', { hub: hub('A') })));
    expect(result()).toBe(t('mdp.zonesGuide.goesTo', { hub: hub(zoneHubFor(hubs({ A: false, B: false, C: true }))!) }));
    expect(zoneHubFor(hubs({ A: false, B: false, C: true }))).toBe('C');
    // None with room: the nearest.
    await tap(withText(document.body, 'button', t('mdp.zonesGuide.roomOn', { hub: hub('C') })));
    expect(zoneHubFor(hubs({ A: false, B: false, C: false }))).toBe('A');
    expect(result()).toBe(t('mdp.zonesGuide.goesTo', { hub: hub('A') }));
    await next();
    expect(said()).toContain(stepSaid(3, 3));
    expect(calls.length).toBe(before);
    await tap(withText(document.body, 'button', t('mdp.zonesGuide.serveNow')));
    await settle();
    expect(said()).not.toContain(stepSaid(3, 3));
    // The reader is brought to the first zone near, its "Serve it" in focus — a button of the card's own, not the page.
    const focused = document.activeElement as HTMLElement | null;
    expect(focused?.tagName).toBe('BUTTON');
    expect(focused?.textContent?.trim()).toBe(t('mdp.zones.serve'));
    expect(host.querySelector('.card')?.contains(focused)).toBe(true);
  });

  it('the hub’s people, and a hub with no zone near: the last step says why, with no button', async () => {
    for (const [staff, nearby, why] of [
      [true, near, 'mdp.zones.ownerDecides'],
      [false, [], 'mdp.zonesGuide.noneNear'],
    ] as const) {
      const { sbg } = serverOf(view([...nearby]));
      await act(async () => render(<ZonesServedCard sbg={sbg} mdpId="mdp_juja" staff={staff} />, host));
      await settle();
      await tap(withText(host, 'button', t('mdp.zonesGuide.learnMore')));
      for (let i = 0; i < 2; i += 1) await next();
      expect(withText(document.body, 'button', t('mdp.zonesGuide.serveNow'))).toBeUndefined();
      expect(finalSays()).toContain(t(why));
      await act(async () => render(null, host));
    }
  });
});

describe('carriers on the move, inside the Pallets card', () => {
  it('the list of carriers between hubs is a section of the Pallets, cages and crates card, its own card gone; what it said is the guide’s last step', async () => {
    const { sbg } = serverOf({ '/v1/sbg/mdps/{id}/carriers': { carriers: [] }, '/v1/sbg/mdps/{id}/carrier-moves': { away: [], here: [] } });
    await act(async () => render(<CarriersCard sbg={sbg} mdpId="mdp_juja" staff={false} />, host));
    await settle();
    expect(host.querySelectorAll('.card')).toHaveLength(1);
    const section = host.querySelector('.card .carriers__moves');
    expect(section).not.toBeNull();
    expect(section?.querySelector('h2')?.textContent).toBe(t('mdp.moves.title'));
    expect(host.textContent).not.toContain(t('mdp.moves.lede'));
    await tap(withText(host, 'button', t('mdp.carriersGuide.learnMore')));
    for (let i = 0; i < 3; i += 1) await next();
    expect(said()).toContain(t('mdp.moves.lede'));
    expect(said()).toContain(t('mdp.carriersGuide.movesWhere', { title: t('mdp.moves.title') }));
  });
});

describe('the hub counter closed: its guide says it opens again as it was (2026-12-10)', () => {
  const counter = { did: 'did:shop:c', shopName: 'Juja counter', open: false, pricePerParcel: 50, currency: 'KES', rows: 3, cols: 4, status: 'APPROVED' };
  const reopens = t('mdp.counterGuide.reopens', { openNow: t('mdp.counterGuide.openNow') });

  it('a counter opened once and closed now: the last step says so beside its button; never opened, or open: not said', async () => {
    for (const [v, says] of [
      [{ mode: 'sort', counter }, true],
      [{ mode: 'sort' }, false],
      [{ mode: 'sort_and_hand_out', counter: { ...counter, open: true } }, false],
    ] as const) {
      const { sbg } = serverOf({ '/v1/sbg/mdps/{id}/counter': { mdpId: 'mdp_juja', hoursSet: true, ...v } });
      await act(async () => render(<HubCounterCard sbg={sbg} mdpId="mdp_juja" staff={false} currency="KES" />, host));
      await settle();
      await tap(withText(host, 'button', t('mdp.counterGuide.learnMore')));
      for (let i = 0; i < 3; i += 1) await next();
      expect(said()).toContain(stepSaid(4, 4));
      expect([v.mode, 'counter' in v, said().includes(reopens)]).toEqual([v.mode, 'counter' in v, says]);
      await act(async () => render(null, host));
    }
  });
});
