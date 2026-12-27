// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import './english';
import { followLink, linkLeadsTo, onLaunch, resetLaunchForTests } from '../../shared/launch';
import { LoadFinderContext } from '../../shared/loadFinder';
import { tap, withText } from '../../shared/taps';
import { stateWith } from './loadHarness';
import { loadFilters, loadGroup, loadOfLabel, loadWaits } from './my-loads';
import { LoadsScreen } from './screens/LoadsScreen';
import type { DriverActions, DriverState } from './useDriverApp';
import type { Claimable } from './types';

/*
 * 2026-12-27 — MY LOADS IS A LIST (the owner: "In the driver app, the info of a freight is to much to list them on the tab. Make it rather a
 * list with a search filter and open the details in a slide up."). Tapped through a real page: one line a load, narrowed by a word or a
 * filter, the load on its own sheet by a tap, by its label or by the notice about it — and the sheet gone with the load, never from
 * under what is open over it.
 */
const load = (over: Partial<Claimable> = {}): Claimable =>
  ({ kind: 'freight', ref: 'frt_1', code: 'FRT-101', status: 'claimed', pickupLabel: 'Utrecht yard', destLabel: 'Breda store', weightKg: 240, lockedPrice: 80, currency: 'EUR', loadChecklist: [{ key: 'tied', label: 'Tied down' }], unloadChecklist: [{ key: 'clear', label: 'Area clear' }], ...over }) as unknown as Claimable;
const one = load({ labels: { key: 'T-AB12CD34EF', of: 2, expected: 2, ssccs: ['087123450000000011'] } } as Partial<Claimable>);
const two = load({ ref: 'frt_2', code: 'FRT-102', status: 'in_transit', pickupLabel: 'Leiden', destLabel: 'Katwijk', forName: 'Noor Bakker' });
const three = load({ ref: 'frt_3', code: 'FRT-103', pickupLabel: 'Leiden', destLabel: 'Delft', invoiceMissing: true } as Partial<Claimable>);
const bag = load({ kind: 'tote', ref: 'BAG-7', code: 'BAG-7', pickupLabel: 'on board', destLabel: 'Kisumu Corner', lockedPrice: undefined, status: undefined } as Partial<Claimable>);

let host: HTMLElement;
let refresh: ReturnType<typeof vi.fn>;
let find: ReturnType<typeof vi.fn>;
const draw = async (claims: Claimable[], over: Partial<DriverState> = {}) => {
  const actions = new Proxy({ refresh } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? vi.fn(async () => undefined) }) as unknown as DriverActions;
  await act(async () =>
    render(
      <LoadFinderContext.Provider value={{ find: find as never }}>
        <LoadsScreen state={stateWith({ claims, ...over })} actions={actions} />
      </LoadFinderContext.Provider>,
      host,
    ),
  );
};
const rows = () => [...document.querySelectorAll('.loadrow .load__ref')].map((el) => el.textContent);
const sheets = () => [...document.querySelectorAll('.sheet .sheet__title')].map((el) => el.textContent);
const chip = (words: string) => withText(host, '.chips button', words);
const type = (value: string) =>
  act(async () => {
    const box = document.querySelector<HTMLInputElement>('#find-load')!;
    box.value = value;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 320))));

beforeEach(() => {
  resetLaunchForTests();
  refresh = vi.fn(async () => undefined);
  find = vi.fn(async () => ({ data: null, error: { code: 'NOT_FOUND', status: 404, title: '', detail: '', retryable: false }, status: 404 }));
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  sessionStorage.clear();
  localStorage.clear();
});

describe('the list', () => {
  it('is one line a load, and nothing of a load is open until it is tapped', async () => {
    await draw([one, two, three, bag]);
    expect(rows()).toEqual(['FRT-101', 'FRT-102', 'FRT-103', 'BAG-7']);
    expect(sheets()).toEqual([]);
    expect(host.textContent).not.toContain(t('common.cmr.open'));
    // The first thing that waits stands on its line, in words.
    expect(document.querySelectorAll('.loadrow')[2].textContent).toContain(t('driver.loads.invoiceMissingShort'));
    expect(document.querySelectorAll('.loadrow')[0].querySelector('.loadrow__waits')).toBeNull();
  });

  it('is narrowed by a word: a code, a place, who it is for; nothing found says so, and the word away brings all back', async () => {
    await draw([one, two, three]);
    await type('leiden');
    expect(rows()).toEqual(['FRT-102', 'FRT-103']);
    await type('noor');
    expect(rows()).toEqual(['FRT-102']);
    // A code typed as a person types it narrows the list: no server is asked for it.
    await type('FRT-103');
    await settle();
    expect(rows()).toEqual(['FRT-103']);
    expect(find).not.toHaveBeenCalled();
    await type('Mombasa');
    expect(rows()).toEqual([]);
    expect(host.textContent).toContain(t('common.noMatches'));
    await type('');
    expect(rows()).toHaveLength(3);
  });

  it('is narrowed by what comes next, each filter with how many; one that would show all or none is not offered', async () => {
    await draw([one, two, three, bag]);
    expect([...host.querySelectorAll('.chips button')].map((b) => b.textContent)).toEqual([t('driver.loads.show.all', { n: 4 }), t('driver.loads.show.waits', { n: 1 }), t('driver.loads.show.collect', { n: 2 }), t('driver.loads.show.aboard', { n: 2 })]);
    await tap(chip(t('driver.loads.show.aboard', { n: 2 })));
    expect(rows()).toEqual(['FRT-102', 'BAG-7']);
    expect(chip(t('driver.loads.show.aboard', { n: 2 }))!.getAttribute('aria-pressed')).toBe('true');
    await tap(chip(t('driver.loads.show.waits', { n: 1 })));
    expect(rows()).toEqual(['FRT-103']);
    // The last of them gone: all are shown again, never an empty list under a filter that is no longer there.
    await draw([one, two]);
    expect(rows()).toEqual(['FRT-101', 'FRT-102']);
    // All alike: no filter worth a tap.
    await draw([one, load({ ref: 'frt_9', code: 'FRT-109' })]);
    expect(host.querySelector('.chips')).toBeNull();
    expect(loadFilters([one], () => false)).toEqual([]);
  });

  it('knows where each load is: to collect, with the driver, or waiting for somebody else', () => {
    expect([one, two, bag, load({ status: 'delivered' })].map(loadGroup)).toEqual(['collect', 'aboard', 'aboard', 'other']);
    // What cannot wait first: held before an invoice that is missing.
    expect(loadWaits(load({ held: { at: '2026-12-27T08:00:00Z' }, invoiceMissing: true } as unknown as Partial<Claimable>), stateWith(), t).map((w) => w.key)).toEqual(['held', 'invoice']);
  });
});

describe('a load on its own sheet', () => {
  it('opens by a tap on its line and closes again; what comes next is the one filled button', async () => {
    await draw([one, two]);
    await tap(document.querySelectorAll('.loadrow')[1]);
    expect(sheets()).toEqual(['FRT-102']);
    const filled = [...document.querySelectorAll('.sheet .btn--primary')].map((b) => b.textContent);
    expect(filled).toEqual([t('driver.loads.deliver')]);
    await tap(withText(document.body, '.sheet button', t('driver.close')));
    expect(sheets()).toEqual([]);
  });

  it('“I cannot take this load” opens that alone: no checks to go through first, and Keep it goes back to the load', async () => {
    await draw([one]);
    await tap(document.querySelector('.loadrow'));
    await tap(withText(document.body, 'button', t('driver.loads.handBackOpen')));
    expect(sheets()).toEqual(['FRT-101', t('driver.loads.handBackOpen')]);
    const over = [...document.querySelectorAll('.sheet')].pop()!;
    expect(over.textContent).toContain(t('driver.loads.handBackWhy'));
    expect(over.textContent).not.toContain('Tied down');
    await tap(withText(over, 'button', t('driver.loads.handBackKeep')));
    expect(sheets()).toEqual(['FRT-101']);
  });

  it('what went wrong with it is said on it, beside its button: the screen that says it lies under the sheet', async () => {
    await draw([one]);
    await tap(document.querySelector('.loadrow'));
    await draw([one], { error: { code: 'NETWORK', status: 0, title: '', detail: '', retryable: true } as never });
    expect(document.querySelector('.loadsheet__foot .note, .loadsheet__foot [role="alert"]')).toBeTruthy();
  });

  it('goes with its load: delivered or handed back, its sheet closes — but never from under what is open over it', async () => {
    await draw([one, two]);
    await tap(document.querySelectorAll('.loadrow')[0]);
    await draw([two]);
    expect(sheets()).toEqual([]);
    // Read again with it there after all: it is in the list, and nothing opens by itself.
    await draw([one, two]);
    expect(sheets()).toEqual([]);
    await draw([two]);
    await tap(document.querySelector('.loadrow'));
    await tap(withText(document.body, 'button', t('driver.loads.couldNotDeliver')));
    expect(sheets()).toHaveLength(2);
    await draw([one]);
    expect(sheets()).toHaveLength(2);
    const over = [...document.querySelectorAll('.sheet')].pop()!;
    await tap(withText(over, 'button', t('driver.loads.failBack')));
    expect(sheets()).toEqual([]);
  });
});

describe('a load opened by its label', () => {
  const LABEL = 'https://track.example.test/?track=T-AB12CD34EF&p=2';

  it('one of theirs opens at once, by what the phone holds: no signal needed', async () => {
    await draw([one, two]);
    await type(LABEL);
    await settle();
    expect(sheets()).toEqual(['FRT-101']);
    expect(find).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLInputElement>('#find-load')!.value).toBe('');
    expect(rows()).toHaveLength(2);
    // …by our label, and by the shipper's own barcode.
    expect(loadOfLabel([two, one], LABEL)?.ref).toBe('frt_1');
    expect(loadOfLabel([two, one], '00087123450000000011')?.ref).toBe('frt_1');
    expect(loadOfLabel([two], LABEL)).toBeNull();
  });

  it('one that is not theirs is said to be no load of theirs, and nothing opens', async () => {
    await draw([two]);
    await type(LABEL);
    await settle();
    expect(find).toHaveBeenCalledWith(LABEL);
    expect(sheets()).toEqual([]);
    expect(host.textContent).toContain(t('common.loadScan.none'));
  });
});

describe('a load opened by the notice about it', () => {
  const LINK = '/?go=loads&load=frt_2';

  it('on My loads: that load, in one tap', async () => {
    await draw([one, two]);
    expect(linkLeadsTo(LINK)).toBe('load');
    await act(async () => void followLink(LINK));
    expect(sheets()).toEqual(['FRT-102']);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('from another screen: My loads first, then that load on it', async () => {
    const went: string[] = [];
    const off = onLaunch('go', (to) => void went.push(to));
    expect(linkLeadsTo(LINK)).toBe('go');
    await act(async () => void followLink(LINK));
    expect(went).toEqual(['loads']);
    await draw([one, two]);
    expect(sheets()).toEqual(['FRT-102']);
    off();
  });

  it('put on them a moment ago, and not read yet: read again, and it opens once it is there', async () => {
    await draw([one]);
    await act(async () => void followLink(LINK));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sheets()).toEqual([]);
    await draw([one, two]);
    expect(sheets()).toEqual(['FRT-102']);
  });
});
