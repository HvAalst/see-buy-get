// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatMoney, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { SaleForStaff } from './cases';
import { SellerPanel } from './screens/SellerPanel';
import { SoldInChatPanel } from './screens/SoldInChatPanel';
import { ThingsPanel, thingStands } from './screens/ThingsPanel';
import { stamp, stampDay, standardStamps } from './stamp';
import type { SaleThing } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-31 — THE PHOTO CHECK AND THE BUYER LIMIT IN THE CONSOLE, TAPPED THROUGH: a new seller's photo before it stands on our own page, what
 * somebody told us of, one thing taken down from a seller's own panel, and a buyer who may order again. Everybody here is made up.
 */
const at = (d: number, h = 8) => new Date(Date.UTC(2026, 11, d, h)).toISOString();
const thing = (over: Partial<SaleThing> = {}): SaleThing => ({ linkId: 'lnk_1', code: 'ABCDEFGHJK', vendorId: 'vnd_1', seller: 'Wanjiku’s bags', country: 'KE', what: 'A brown bag', price: 1500, currency: 'KES', at: at(28), until: at(35), open: true, openOrders: 0, onPage: true, ours: 'waits', photo: true, reports: [], wentWell: 1, downBefore: 0, since: at(29), ...over });
const told = { at: at(30), why: 'fake' as const, words: 'The label is not right', hears: true };

let host: HTMLElement;
beforeEach(() => {
  standardStamps();
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:thing', revokeObjectURL: () => undefined }));
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  standardStamps(false);
});
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const text = () => host.textContent ?? '';
const buttons = (root: ParentNode, key: Parameters<typeof t>[0]) => [...root.querySelectorAll('button')].filter((b) => b.textContent?.trim() === t(key)) as HTMLButtonElement[];
async function write(el: HTMLTextAreaElement, words: string) {
  await act(async () => {
    el.value = words;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('what sellers show on our own page, looked at first', () => {
  let look: ReturnType<typeof vi.fn>;
  let photo: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    look = vi.fn(async () => undefined);
    photo = vi.fn(async () => ({ data: new Blob(['png'], { type: 'image/png' }), error: undefined }));
  });
  const show = async (things: SaleThing[] | null, busyId: string | null = null) => {
    const state = { things, busyId, catalogue: null } as unknown as TowerState;
    const actions = { client: () => ({ api: { thingPhotoBlob: photo } }), lookAtThing: look } as unknown as TowerActions;
    await act(async () => render(<ThingsPanel state={state} actions={actions} />, host));
    await settle();
  };

  it('shows what it is, for how much, whose, since when it waits, the photo through its own door and what to look at', async () => {
    await show([thing()]);
    for (const said of ['A brown bag', formatMoney(1500, 'KES'), 'Wanjiku’s bags', stamp(at(29)), `${t('tower.seller.well')}: 1`]) expect(text()).toContain(said);
    expect(photo.mock.calls).toEqual([['vnd_1', 'lnk_1']]);
    expect([...host.querySelectorAll('[data-things-look] li')].map((li) => li.textContent)).toEqual([t('tower.things.look.shows'), t('tower.things.look.allowed'), t('tower.things.look.decent'), t('tower.things.look.fits')]);
    expect(host.querySelector('[data-things-told]')).toBeNull();
    expect(host.querySelector('[data-things-before]')).toBeNull();
  });

  it('one tap lets it stand on our page', async () => {
    const row = thing();
    await show([row]);
    await tap(buttons(host, 'tower.things.yes')[0]);
    expect(look.mock.calls).toEqual([[row, 'ok']]);
  });

  it('not on our page, or taken down: what each does is said, and neither goes without a reason the seller reads', async () => {
    const row = thing({ openOrders: 2 });
    await show([row]);
    expect(host.querySelector('textarea')).toBeNull();
    await tap(buttons(host, 'tower.things.off')[0]);
    expect(host.querySelector('[data-things-does]')!.textContent).toBe(t('tower.things.offDoes'));
    const send = () => host.querySelector('.cbtn--danger') as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    await write(host.querySelector('textarea')!, ' no ');
    expect(send().disabled).toBe(true);
    await write(host.querySelector('textarea')!, ' The photo is dark ');
    await tap(send());
    expect(look.mock.calls).toEqual([[row, 'off', 'The photo is dark']]);
    // The other no keeps the words, and says what it does to the orders there are.
    await tap(buttons(host, 'tower.things.down')[0]);
    expect(host.querySelector('[data-things-does]')!.textContent).toBe(t('tower.things.downDoes'));
    expect(text()).toContain(t('tower.things.openOrders', { n: 2 }));
    await tap(send());
    expect(look.mock.calls[1]).toEqual([row, 'down', 'The photo is dark']);
    // Pressed again it is put away.
    await tap(buttons(host, 'tower.things.down')[0]);
    expect(host.querySelector('textarea')).toBeNull();
  });

  it('what somebody told us stands above the photo, with whether they hear back; a thing only on the seller’s link is not ours to leave off', async () => {
    await show([thing({ reports: [told, { at: at(31), why: 'other', hears: false }], ours: undefined, onPage: false, downBefore: 1, since: at(30) })]);
    const about = host.querySelector('[data-things-told]')!.textContent!;
    for (const said of [t('tower.things.told', { n: 2 }), stamp(at(30)), t('tower.things.why.fake'), 'The label is not right', t('tower.things.hears'), t('tower.things.why.other')]) expect(about).toContain(said);
    expect(about.split(t('tower.things.hears'))).toHaveLength(2);
    expect(host.querySelector('[data-things-before]')!.textContent).toContain(t('tower.things.downBefore', { n: 1 }));
    expect(buttons(host, 'tower.things.yes')).toHaveLength(0);
    expect(buttons(host, 'tower.things.off')).toHaveLength(0);
    await tap(buttons(host, 'tower.things.fine')[0]);
    expect(look.mock.calls[0]![1]).toBe('ok');
  });

  it('a photo that is gone says so; nothing is pressed while it is answered; none and not read yet are two sentences', async () => {
    await show([thing({ photo: false })], 'lnk_1');
    expect(text()).toContain(t('tower.things.noPhoto'));
    expect(photo).not.toHaveBeenCalled();
    expect([...host.querySelectorAll('.twr-clear__act button')].every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    await show([]);
    expect(text()).toContain(t('tower.things.none'));
    await show(null);
    expect(text()).toContain(t('tower.queues.loading'));
  });

  it('stands on the screen “Joining the network”, before the sellers’ IDs', () => {
    const src = readFileSync(join('src', 'apps/tower/screens/QueuesScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(src).toMatch(/<ThingsPanel state=\{state\} actions=\{actions\} \/>\s*<SellerIdsPanel /);
  });
});

describe('one thing of a seller, from their own panel', () => {
  it('where each stands is said; one is taken down with a reason, and put back', async () => {
    const calls: unknown[][] = [];
    let things = [thing({ ours: 'shown' }), thing({ linkId: 'lnk_2', what: 'A black bag', ours: 'no', look: { at: at(30), by: 'Amina Otieno', say: 'off', reason: 'The photo is dark' } })];
    const seller = () => ({ vendorId: 'vnd_1', name: 'Wanjiku’s bags', country: 'KE', since: at(1), check: { state: 'ok' }, openLinks: 2, openOrders: 1, wentWell: 4, things });
    const api = {
      sellerForStaff: async () => ({ data: seller() }),
      thingPhotoBlob: async () => ({ data: null, error: { status: 404 } }),
      takeThingDown: async (...said: [string, string, { down: boolean; reason?: string }]) => {
        calls.push(said);
        const { down, reason } = said[2];
        things = things.map((x) => (x.linkId !== said[1] ? x : down ? { ...x, open: false, ours: 'no' as const, look: { at: at(31), by: 'Brian Kip', say: 'down' as const, reason } } : { ...x, open: true, ours: 'shown' as const, look: { at: at(31), by: 'Brian Kip', say: 'ok' as const } }));
        return { data: seller() };
      },
    };
    const client = { api };
    await act(async () => render(<SellerPanel vendorId="vnd_1" actions={{ client: () => client } as unknown as TowerActions} />, host));
    await settle();
    const row = (stands: string) => host.querySelector(`[data-thing="${stands}"]`)!;
    expect(row('shown').textContent).toContain(t('tower.seller.thing.shown'));
    expect(row('off').textContent).toContain(t('tower.seller.thing.by', { who: 'Amina Otieno', when: stampDay(at(30)), reason: 'The photo is dark' }));

    await tap(buttons(row('shown'), 'tower.things.down')[0]);
    const sheet = () => document.querySelector('[role="dialog"]') as HTMLElement;
    expect(sheet().textContent).toContain('A brown bag');
    expect(sheet().textContent).toContain(t('tower.things.downDoes'));
    const send = () => buttons(sheet(), 'tower.things.down').pop()!;
    expect(send().disabled).toBe(true);
    await write(sheet().querySelector('textarea')!, ' This may not be sold ');
    await tap(send());
    await settle();
    expect(calls).toEqual([['vnd_1', 'lnk_1', { down: true, reason: 'This may not be sold' }]]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(row('down').textContent).toContain('This may not be sold');

    await tap(buttons(row('down'), 'tower.things.up')[0]);
    await settle();
    expect(calls[1]).toEqual(['vnd_1', 'lnk_1', { down: false }]);
    expect(row('down')).toBeNull();
    // Stopping them is asked with an empty box: what was written about the thing is not sent with it.
    await tap(buttons(host, 'tower.seller.stop')[0]);
    expect(sheet().querySelector('textarea')!.value).toBe('');
  });

  it('what is told of waits for one of us; only for whoever has the link where it is not on their page', () => {
    expect([thingStands({ ours: 'waits' }), thingStands({ ours: 'shown' }), thingStands({}), thingStands({ look: { at: at(30), by: 'A', say: 'ok' } }), thingStands({ look: { at: at(30), by: 'A', say: 'off' } }), thingStands({ ours: 'no', look: { at: at(30), by: 'A', say: 'down' } })]).toEqual(['waits', 'shown', 'link', 'link', 'off', 'down']);
  });
});

describe('what was sold in a chat, beside the parcel', () => {
  const SALE: SaleForStaff = { orderId: 'SO-1', vendorId: 'vnd_7', parcelId: 'SBG-TEST7', state: 'at_shop', seller: 'Wanjiku’s bags', buyer: 'Otieno', tail: '482', what: 'A brown bag', total: 1500, currency: 'KES', at: at(7), shopDid: 'did:shop' };
  const show = async (api: Record<string, unknown>) => {
    const client = { api };
    await act(async () => render(<SoldInChatPanel parcelId="SBG-TEST7" actions={{ client: () => client } as unknown as TowerActions} />, host));
    await settle();
  };

  it('says between whom, and nothing of a pause where there is none', async () => {
    await show({ saleForStaff: async () => ({ data: SALE }) });
    for (const said of ['A brown bag', formatMoney(1500, 'KES'), 'Otieno', '482']) expect(host.querySelector('[data-sale-facts]')!.textContent).toContain(said);
    expect(host.querySelector('[data-buyer-paused]')).toBeNull();
  });

  it('a buyer who cannot order: until when and why, and one tap lets them again', async () => {
    const asked: string[] = [];
    await show({ saleForStaff: async () => ({ data: { ...SALE, buyerPausedUntil: at(90), buyerMissed: 2 } }), letBuyerOrder: async (id: string) => (asked.push(id), { data: SALE }) });
    const box = () => host.querySelector('[data-buyer-paused]');
    expect(box()!.textContent).toContain(t('tower.sale.paused', { date: stampDay(at(90)) }));
    expect(box()!.textContent).toContain(t('tower.sale.pausedNote', { n: 2 }));
    await tap(buttons(host, 'tower.sale.orderAgain')[0]);
    await settle();
    expect(asked).toEqual(['SBG-TEST7']);
    expect(box()).toBeNull();
    expect(text()).toContain(t('tower.sale.ordersAgain'));
  });

  it('what the server refuses is said, and the button stays', async () => {
    const refusal = { code: 'FORBIDDEN', status: 403, title: 'Not yours', detail: 'This is for the support staff', retryable: false };
    await show({ saleForStaff: async () => ({ data: { ...SALE, buyerPausedUntil: at(90), buyerMissed: 2 } }), letBuyerOrder: async () => ({ error: refusal }) });
    await tap(withText(host, 'button', t('tower.sale.orderAgain')));
    await settle();
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('This is for the support staff');
    expect(buttons(host, 'tower.sale.orderAgain')).toHaveLength(1);
  });

  it('stands under the parcel only where one was sold in a chat', () => {
    const src = readFileSync(join('src', 'apps/tower/screens/SupportScreen.tsx'), 'utf8');
    expect(src).toMatch(/p\.soldInChat \? <SoldInChatPanel parcelId=\{p\.parcelId\} actions=\{actions\} \/> : null/);
  });
});
