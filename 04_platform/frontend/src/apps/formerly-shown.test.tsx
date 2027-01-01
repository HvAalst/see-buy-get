// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t } from '../shared/i18n';
import { withText, tap } from '../shared/taps';
import { NameSheet } from './agent/screens/HomeScreen';
import { SiteNameSheet } from '../shared/SiteNameSheet';
import { shopsToMoveTo } from './genesis/screens/MoveDropOff';
import type { NetworkPoint } from './genesis/types';

/*
 * 2026-12-09 — A RENAMED SHOP IS STILL FOUND BY ITS FORMER NAME FOR 90 DAYS (P3; settled by common practice: a renamed business
 * is listed "formerly …" for a while). The server says `formerly` only while the 90 days run, and finds the shop by it in its own
 * searches; every app that lists shops shows the name now first and "formerly …" under it, and finds it by that where it searches
 * on the phone. The shop renames itself from "Shop settings".
 */
const here = __dirname;
const src = (path: string) => readFileSync(join(here, path), 'utf8');

describe('a renamed shop: its name now first, "formerly …" beside it', () => {
  it('says "formerly" with the name it was known by, in every language the phrase has', () => {
    expect(t('shop.formerly', { name: 'Old Market Stall' })).toBe('formerly Old Market Stall');
  });

  it('the Send app finds a shop to move a parcel to by its former name', () => {
    const point = (did: string, over: Partial<NetworkPoint> = {}) => ({ did, shopName: `Shop ${did}`, zone: 'Z', openState: 'open', takesNew: true, ...over }) as NetworkPoint;
    const found = shopsToMoveTo([point('did:a'), point('did:b', { shopName: 'Riverside Parcel Point', formerly: 'Old Market Stall' }), point('did:c')], 'did:a', 'market stall');
    expect(found.map((p) => p.did)).toEqual(['did:b']);
  });

  // Every list of shops a person picks from or reads: the line under the name, and — where the phone itself searches the list —
  // the former name among the words it is found by.
  const SHOWN: Array<[file: string, searched?: RegExp]> = [
    ['genesis/screens/SendScreen.tsx', /words=\{\(p\) => \[p\.shopName, p\.formerly/],
    ['genesis/screens/MoveDropOff.tsx', /p\.formerly \?\? ''\)\.toLowerCase\(\)\.includes\(q\)/],
    ['genesis/screens/MyParcelsScreen.tsx'],
    ['driver/screens/ParcelsComing.tsx', /words=\{\(a\) => \[a\.hopLabel, a\.shopName, a\.formerly/],
    ['driver/screens/ShopClosedSheet.tsx'],
    ['tower/screens/NetworkScreen.tsx'],
    ['tower/screens/QueuesScreen.tsx'],
    ['agent/screens/HomeScreen.tsx'],
    // 2026-12-09 — hubs as shops: the hub's own settings show its former name.
    ['mdp/screens/SettingsScreen.tsx'],
  ];
  it.each(SHOWN)('%s shows "formerly …" under the name, and finds by it where it searches', (file, searched) => {
    const text = src(file);
    expect(text).toMatch(/formerly \? <(span|div|p) class="[a-z_ -]+">\{t\('shop\.formerly', \{ name: [a-z.]*formerly \}\)\}/);
    if (searched) expect(text).toMatch(searched);
  });
});

describe('the shop renames itself from "Shop settings"', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('saves the name as typed, its spaces tidied; the same name, or one letter, is not offered', async () => {
    const renameShop = vi.fn(async () => true);
    const onClose = vi.fn();
    const state = { agent: { did: 'did:shop:1', shopName: 'Old Market Stall' }, busy: null } as never;
    await act(async () => render(<NameSheet open onClose={onClose} state={state} actions={{ renameShop }} />, host));
    const field = host.querySelector('#site-name') as HTMLInputElement;
    const save = () => withText(host, 'button', t('agent.name.save')) as HTMLButtonElement;
    expect(field.value).toBe('Old Market Stall');
    expect(save().disabled).toBe(true);
    expect(host.textContent).toContain(t('agent.name.hint'));
    // 2026-12-09 — once every 30 days, said before anything is typed.
    expect(host.textContent).toContain(t('siteName.every30'));
    const type = async (value: string) =>
      act(async () => {
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    await type('R');
    expect(save().disabled).toBe(true);
    await type('  Riverside   Parcel Point ');
    expect(save().disabled).toBe(false);
    await tap(save());
    expect(renameShop).toHaveBeenCalledWith('Riverside Parcel Point');
    expect(onClose).toHaveBeenCalled();
  });
});

/*
 * 2026-12-09 — ONCE EVERY 30 DAYS, AND A NAME STAFF REFUSED (the coordinator, settled by common practice). While the 30 days run
 * the sheet says from which day, with nothing to type; a name SeeBuyGet refused is said with why, the next one does not wait, and
 * the refused name is not offered. The hub has the same sheet in its settings; the console finds a shop by its former name.
 */
describe('the name sheet says the 30 days, and a name refused', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const type = async (value: string) =>
    act(async () => {
      const field = host.querySelector('#site-name') as HTMLInputElement;
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });

  it('while the 30 days run: the day it may be changed, and nothing to type or save', async () => {
    const from = new Date(Date.now() + 12 * 86_400_000).toISOString();
    const state = { agent: { did: 'did:shop:1', shopName: 'Riverside Parcel Point', renameFrom: from }, busy: null } as never;
    await act(async () => render(<NameSheet open onClose={() => undefined} state={state} actions={{ renameShop: vi.fn(async () => true) }} />, host));
    expect(host.textContent).toContain(t('siteName.notBefore', { day: formatDate(from) }));
    expect(host.textContent).not.toContain(t('siteName.every30'));
    expect(host.querySelector('#site-name')).toBeNull();
    expect(withText(host, 'button', t('agent.name.save'))).toBeUndefined();
  });

  it('a day already past waits for nothing', async () => {
    const state = { agent: { did: 'did:shop:1', shopName: 'Riverside Parcel Point', renameFrom: new Date(Date.now() - 1000).toISOString() }, busy: null } as never;
    await act(async () => render(<NameSheet open onClose={() => undefined} state={state} actions={{ renameShop: vi.fn(async () => true) }} />, host));
    expect(host.querySelector('#site-name')).not.toBeNull();
    expect(host.textContent).toContain(t('siteName.every30'));
  });

  it('a name SeeBuyGet refused: which and why; the refused name is not offered, another is at once', async () => {
    const renameShop = vi.fn(async () => true);
    const state = { agent: { did: 'did:shop:1', shopName: 'Honest Corner', nameRefused: { name: 'Rude Word Shop', reason: 'The name insults a group of people.', at: '2026-12-09T10:00:00.000Z' } }, busy: null } as never;
    await act(async () => render(<NameSheet open onClose={() => undefined} state={state} actions={{ renameShop }} />, host));
    expect(host.textContent).toContain(t('siteName.refusedTitle', { name: 'Rude Word Shop' }));
    expect(host.textContent).toContain(t('siteName.refusedDetail', { reason: 'The name insults a group of people.' }));
    const save = () => withText(host, 'button', t('agent.name.save')) as HTMLButtonElement;
    await type(' rude  WORD shop ');
    expect(save().disabled).toBe(true);
    await type('Honest Parcel Corner');
    expect(save().disabled).toBe(false);
    await tap(save());
    expect(renameShop).toHaveBeenCalledWith('Honest Parcel Corner');
  });

  it('the hub’s own sheet: its words, the same rule', async () => {
    const save = vi.fn(async () => true);
    await act(async () => render(<SiteNameSheet open onClose={() => undefined} current="Ruiru Sort" standing={{}} busy={false} save={save} words={{ title: t('mdp.name.title'), label: t('mdp.name.label'), hint: t('mdp.name.hint'), save: t('mdp.name.save') }} doneLabel={t('mdp.wallScreens.done')} />, host));
    expect(host.textContent).toContain(t('mdp.name.hint'));
    expect(host.textContent).toContain(t('siteName.every30'));
    await type('Ruiru Sort Centre');
    await tap(withText(host, 'button', t('mdp.name.save')));
    expect(save).toHaveBeenCalledWith('Ruiru Sort Centre');
  });

  it('the hub’s settings give its owner the sheet — never one of its people — saved through the hub’s own door', () => {
    const settings = src('mdp/screens/SettingsScreen.tsx');
    expect(settings).toMatch(/\{state\.staff \? null : \(\s*<Card title=\{t\('mdp\.name\.card'\)\}>/);
    expect(settings).toMatch(/\{state\.staff \? null : \(\s*<SiteNameSheet[\s\S]*?save=\{actions\.renameHub\}/);
    expect(src('../lib/sbg/personas/mdp.ts')).toContain("c.POST('/v1/sbg/mdps/{id}/name'");
  });

  it('the console finds a shop by its former name where it picks one, and a pin says it', () => {
    // 2027-01-01 — whose a payment is is looked for by the server now, by the former name too (hand-credit.spec.ts); the list says that name.
    expect(src('tower/screens/NameSteps.tsx')).toMatch(/p\.formerly \? t\('shop\.formerly', \{ name: p\.formerly \}\)/);
    // 2026-12-09 — the pin's label is its name (with the former one), then "Placed from its address" where so (w2-shop).
    expect(src('tower/screens/NetworkScreen.tsx')).toMatch(/label: \[`\$\{a\.shopName \?\? t\('tower\.network\.unnamedShop'\)\}\$\{a\.formerly \?/);
  });
});
