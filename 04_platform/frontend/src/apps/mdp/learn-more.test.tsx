// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { bagPlaces, carrierHolds, hubLevelOf } from './hubRules';
import { CarriersCard } from './screens/CarriersCard';
import { HubLevelCard } from './screens/HubLevelCard';
import { LearnMoreSheet, type LearnStep } from '../../shared/tv/LearnMore';
import { EXAMPLE_CODE } from '../../shared/tv/ScreenGuide';
import { tvAddress, tvCodeSaid } from '../../shared/tv/tvCode';
import { WallScreensCard } from './screens/WallScreensCard';
import type { WallScreensView } from './wallScreen';

/*
 * 2026-12-09 — "LEARN MORE" ON THE HUB'S SETTINGS (the owner: "in place of the text I prefer a 'learn more about wall screens' and
 * the 'Pair a wall screen' button … informative and visual, preferably even interactive"; and "there are more abstract ones, like
 * 'pallets, cages and crates' and 'Doors and bag size'"). The shared step-through once, as a part; then each card: its explaining
 * paragraph gone, "Learn more" beside its own action; the steps forward and back; an example that calls no server; and the last
 * step opening the card's real sheet in one tap — only for whoever may, otherwise saying why not.
 */

const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const settle = async (rounds = 6) => {
  for (let i = 0; i < rounds; i += 1) await wait(0);
};
const next = () => tap(withText(document.body, 'button', t('common.next')));
const back = () => tap(withText(document.body, 'button', t('common.back')));
const stepSaid = (at: number, total: number) => t('screens.learn.stepOf', { at, total });
const byLabel = (label: string) => document.body.querySelector(`[aria-label="${label}"]`) as HTMLElement | null;

/** A stand-in for the Hub app's server: answers the reads it is given by path, and counts every call. */
function serverOf(reads: Record<string, unknown>) {
  const calls: string[] = [];
  const client = {
    GET: async (path: string) => {
      calls.push(`GET ${path}`);
      return { data: reads[path], error: undefined, response: new Response(null, { status: 200 }) };
    },
    POST: async (path: string) => (calls.push(`POST ${path}`), { data: {}, error: undefined, response: new Response(null, { status: 201 }) }),
    PUT: async (path: string) => (calls.push(`PUT ${path}`), { data: {}, error: undefined, response: new Response(null, { status: 200 }) }),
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

describe('the step-through, as a part', () => {
  const steps: LearnStep[] = [
    { id: 'a', title: 'First', drawing: <span>drawing one</span>, body: <p>body one</p> },
    { id: 'b', title: 'Second', drawing: <span>drawing two</span>, body: <p>body two</p>, example: 'nothing kept' },
    { id: 'c', title: 'Third', drawing: <span>drawing three</span>, body: <p>body three</p> },
  ];

  it('steps forward and back, says where it is in words and by the dots’ shape, the example marked, the last action on the last step only', async () => {
    let closed = 0;
    await act(async () => render(<LearnMoreSheet title="Learn" steps={steps} final={<button type="button">The action</button>} onClose={() => (closed += 1)} />, host));
    const body = () => document.body.textContent ?? '';
    expect(body()).toContain(stepSaid(1, 3));
    expect(body()).toContain('First');
    expect(withText(document.body, 'button', t('common.back'))).toBeUndefined();
    expect(body()).not.toContain(t('screens.learn.example'));
    expect(withText(document.body, 'button', 'The action')).toBeUndefined();
    // One dot is here: larger and filled, by its own class — never by a colour alone, and the step is said in words beside it.
    expect(document.body.querySelectorAll('.learn__dot')).toHaveLength(3);
    expect(document.body.querySelectorAll('.learn__dot--here')).toHaveLength(1);
    await next();
    expect(body()).toContain(stepSaid(2, 3));
    expect(body()).toContain('drawing two');
    expect(body()).toContain(t('screens.learn.example'));
    expect(body()).toContain('nothing kept');
    await back();
    expect(body()).toContain(stepSaid(1, 3));
    await next();
    await next();
    expect(body()).toContain(stepSaid(3, 3));
    expect(withText(document.body, 'button', t('common.next'))).toBeUndefined();
    expect(withText(document.body, 'button', 'The action')).toBeDefined();
    expect(closed).toBe(0);
  });
});

describe('wall screens: learn more', () => {
  const screens = (paired: number, most = 5): WallScreensView => ({
    items: Array.from({ length: paired }, (_, i) => ({ screenId: `wsc_${i}`, name: `Wall ${i}`, pairedAt: '2026-12-09T08:00:00.000Z', pairedBy: 'the owner', topics: [], sound: true })),
    paired,
    most,
    offered: [],
  });

  it('the card: no paragraph, "Learn more" beside "Connect a screen"; the example calls no server; the last step opens the real thing', async () => {
    const reduce = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
    try {
      const { sbg, calls } = serverOf({ '/v1/sbg/hub/wall-screens': screens(1) });
      await act(async () => render(<WallScreensCard sbg={sbg} />, host));
      await settle();
      expect(host.querySelector('.card')?.querySelector('.card__note')).toBeNull();
      expect(withText(host, 'button', t('screens.connect'))).toBeDefined();
      const before = calls.length;
      await tap(withText(host, 'button', t('screens.learnMore')));
      expect(document.body.textContent).toContain(stepSaid(1, 4));
      expect(byLabel(t('screens.guide.drawScreen'))).not.toBeNull();
      await next();
      // Step 2, on the screen: the address in its browser, then — tapped — the square code and the code under it, marked "Example".
      expect(byLabel(t('screens.guide.drawScreen'))?.textContent).toContain(tvAddress());
      expect(document.body.textContent).toContain(t('screens.learn.example'));
      await tap(withText(document.body, 'button', t('screens.guide.open')));
      expect(byLabel(t('screens.guide.drawScreen'))?.textContent).toContain(tvCodeSaid(EXAMPLE_CODE));
      expect(byLabel(t('screens.guide.drawPhone'))).toBeNull();
      await next();
      // Step 3, on the phone: scanned, and at once (less motion asked for) the example board on the drawn screen.
      await tap(withText(document.body, 'button', t('screens.connect.scan')));
      await settle();
      expect(byLabel(t('screens.guide.drawScreen'))?.textContent).toContain(t('screens.guide.sample'));
      expect(byLabel(t('screens.guide.drawScreen'))?.textContent).toContain(t('mdp.wall.toSort'));
      await next();
      expect(document.body.textContent).toContain(t('screens.guide.boardMost', { most: 5 }));
      expect(document.body.textContent).toContain(t('screens.guide.boardSleep'));
      expect(document.body.textContent).toContain(t('mdp.wallGuide.boardUpdate'));
      // The example asked the server nothing.
      expect(calls.length).toBe(before);
      await tap(withText(document.body, 'button', t('screens.guide.now')));
      await settle();
      expect(document.getElementById('screen-code')).not.toBeNull();
      expect(document.body.textContent).not.toContain(stepSaid(4, 4));
    } finally {
      window.matchMedia = reduce;
    }
  });

  it('full: no way to pair on the card or at the last step — the hub’s own note instead, with the server’s most', async () => {
    const { sbg } = serverOf({ '/v1/sbg/hub/wall-screens': screens(20, 20) });
    await act(async () => render(<WallScreensCard sbg={sbg} />, host));
    await settle();
    expect(withText(host, 'button', t('screens.connect'))).toBeUndefined();
    await tap(withText(host, 'button', t('screens.learnMore')));
    for (let i = 0; i < 3; i += 1) await next();
    expect(document.body.textContent).toContain(t('screens.guide.boardMost', { most: 20 }));
    expect(withText(document.body, 'button', t('screens.guide.now'))).toBeUndefined();
    expect(document.body.querySelector('.learn__final')?.textContent).toContain(t('screens.full', { most: 20 }));
  });
});

describe('pallets, cages and crates: learn more', () => {
  const reads = { '/v1/sbg/mdps/{id}/carriers': { carriers: [] }, '/v1/sbg/mdps/{id}/carrier-moves': { away: [], here: [] } };
  const holdsSaid = (d: { lengthCm: number; widthCm: number; heightCm: number; maxKg: number }) => {
    const h = carrierHolds(d);
    return t('mdp.carriers.holds', { holds: Math.floor(h.holds), bags: h.bags });
  };

  it('the card: no paragraph, "Learn more" beside "Add a kind"; the example works out what a pallet holds by the app’s own rule; the last step opens the real sheet', async () => {
    const { sbg, calls } = serverOf(reads);
    await act(async () => render(<CarriersCard sbg={sbg} mdpId="mdp_juja" staff={false} />, host));
    await settle();
    expect(host.querySelector('.card')?.querySelector('.card__note')).toBeNull();
    expect(withText(host, 'button', t('mdp.carriers.add'))).toBeDefined();
    const before = calls.length;
    await tap(withText(host, 'button', t('mdp.carriersGuide.learnMore')));
    expect(byLabel(t('mdp.carriersGuide.drawKinds'))).not.toBeNull();
    await next();
    expect(byLabel(t('mdp.carriersGuide.drawSides'))?.textContent).toContain('120');
    await next();
    // A Euro pallet loaded to 1.5 m: about 36, its space decides.
    expect(document.body.textContent).toContain(holdsSaid({ lengthCm: 120, widthCm: 80, heightCm: 150, maxKg: 1000 }));
    expect(Math.floor(carrierHolds({ lengthCm: 120, widthCm: 80, heightCm: 150, maxKg: 1000 }).holds)).toBe(36);
    const length = t('mdp.carriers.lengthLabel');
    await tap(byLabel(t('screens.learn.more', { what: length })) ?? undefined);
    await tap(byLabel(t('screens.learn.more', { what: length })) ?? undefined);
    expect(document.body.textContent).toContain(holdsSaid({ lengthCm: 140, widthCm: 80, heightCm: 150, maxKg: 1000 }));
    // What it may carry brought down far enough: its weight decides.
    const kg = t('mdp.carriers.kgLabel');
    for (let i = 0; i < 9; i += 1) await tap(byLabel(t('screens.learn.less', { what: kg })) ?? undefined);
    expect(document.body.textContent).toContain(holdsSaid({ lengthCm: 140, widthCm: 80, heightCm: 150, maxKg: 100 }));
    expect(document.body.textContent).toContain(t('mdp.carriers.boundBy.weight'));
    await next();
    expect(byLabel(t('mdp.carriersGuide.drawRoute'))).not.toBeNull();
    expect(calls.length).toBe(before);
    await tap(withText(document.body, 'button', t('mdp.carriersGuide.addNow')));
    await settle();
    expect(document.body.textContent).toContain(t('mdp.carriers.sheetNew'));
    expect(document.getElementById('carrier-name')).not.toBeNull();
  });

  it('the hub’s people: they learn, but the last step says the owner decides, and offers no way to add', async () => {
    const { sbg } = serverOf(reads);
    await act(async () => render(<CarriersCard sbg={sbg} mdpId="mdp_juja" staff />, host));
    await settle();
    await tap(withText(host, 'button', t('mdp.carriersGuide.learnMore')));
    for (let i = 0; i < 3; i += 1) await next();
    expect(withText(document.body, 'button', t('mdp.carriersGuide.addNow'))).toBeUndefined();
    expect(document.body.querySelector('.learn__final')?.textContent).toContain(t('mdp.carriers.ownerDecides'));
  });
});

describe('doors and bag size: learn more', () => {
  const view = { mdpId: 'mdp_juja', level: 'thin', sortPerDay: 100, people: 2, peopleMost: 3, doors: 1, bagUnits: 10, bagUnitsMin: 10, bagUnitsMax: 40, checkIn: false, checkInRequired: false, putToBag: false, putToBagRequired: false };
  const reads = { '/v1/sbg/mdps/{id}/level': view };

  it('the card: no paragraph, "Learn more" beside "Change doors and bag size"; the example moves the level and the bag places by the app’s own rules; the last step opens the real sheet', async () => {
    const { sbg, calls } = serverOf(reads);
    await act(async () => render(<HubLevelCard sbg={sbg} mdpId="mdp_juja" staff={false} />, host));
    await settle();
    expect(host.querySelector('.card')?.querySelector('.card__note')).toBeNull();
    expect(withText(host, 'button', t('mdp.level.change'))).toBeDefined();
    const before = calls.length;
    await tap(withText(host, 'button', t('mdp.levelGuide.learnMore')));
    expect(byLabel(t('mdp.levelGuide.drawHub', { doors: 1 }))).not.toBeNull();
    await next();
    expect(byLabel(t('mdp.levelGuide.drawBag'))).not.toBeNull();
    await next();
    const level = (doors: number) => t(`mdp.level.is.${hubLevelOf({ sortPerDay: 100, people: 2, doors })}` as never);
    expect(document.body.textContent).toContain(t('mdp.levelGuide.levelThen', { level: level(1) }));
    await tap(byLabel(t('screens.learn.more', { what: t('mdp.level.doorsLabel') })) ?? undefined);
    // Two doors: a sort centre, whatever it sorts a day.
    expect(level(2)).toBe(t('mdp.level.is.sort_centre'));
    expect(document.body.textContent).toContain(t('mdp.levelGuide.levelThen', { level: level(2) }));
    expect(byLabel(t('mdp.levelGuide.drawHub', { doors: 2 }))).not.toBeNull();
    for (let i = 0; i < 5; i += 1) await tap(byLabel(t('screens.learn.more', { what: t('mdp.level.bagLabel') })) ?? undefined);
    expect(bagPlaces(15)).toBe(2);
    expect(document.body.textContent).toContain(t('mdp.levelGuide.placesThen', { places: bagPlaces(15) }));
    await next();
    expect(calls.length).toBe(before);
    await tap(withText(document.body, 'button', t('mdp.levelGuide.changeNow')));
    await settle();
    expect(document.getElementById('hub-doors')).not.toBeNull();
  });

  it('the hub’s people: the last step says the owner says them, with no way to change', async () => {
    const { sbg } = serverOf(reads);
    await act(async () => render(<HubLevelCard sbg={sbg} mdpId="mdp_juja" staff />, host));
    await settle();
    expect(withText(host, 'button', t('mdp.level.change'))).toBeUndefined();
    await tap(withText(host, 'button', t('mdp.levelGuide.learnMore')));
    for (let i = 0; i < 3; i += 1) await next();
    expect(withText(document.body, 'button', t('mdp.levelGuide.changeNow'))).toBeUndefined();
    expect(document.body.querySelector('.learn__final')?.textContent).toContain(t('mdp.level.ownerSays'));
  });
});
