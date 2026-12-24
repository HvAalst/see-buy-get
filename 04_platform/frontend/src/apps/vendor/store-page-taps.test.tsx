// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { toPlaceWords } from '../../shared/placewords';
import { tap, withText } from '../../shared/taps';
import { StoreScreen } from './screens/StoreScreen';
import { storePlace } from './logic';
import { STORE, later, runVendorApp, standInServer, storeRecord } from './hookHarness';
import type { VendorActions, VendorState } from './useVendorApp';

/*
 * 2026-12-24 — MY STORE IN GROUPS, ITS ADDRESS FIRST (the owner, with a picture of the page: "The store app needs alignment, besides the
 * three words, the address if available is preferred. Fix as before and per common practice"). Who the store is, where it is, then rows
 * that open; the address said is the store's own, else the one its pin stands at, else none; and nothing is put on its papers unasked.
 */
const HERE = { lat: -1.2921, lng: 36.8219 };
const THERE = { lat: -1.3, lng: 36.8 };
const PIN_AT = '12 Moi Avenue, Nairobi 00100, Kenya';

describe('which address says where the store is', () => {
  it('its own first; the pin’s where it gave none; the town where no more is known; else nothing', () => {
    expect(storePlace('Dorpsstraat 12, Utrecht', null)).toEqual({ address: 'Dorpsstraat 12, Utrecht', from: 'own' });
    expect(storePlace(undefined, { address: PIN_AT, street: true })).toEqual({ address: PIN_AT, from: 'pin', offer: PIN_AT });
    expect(storePlace('  ', { address: 'Nairobi, Kenya', street: false })).toEqual({ near: 'Nairobi, Kenya' });
    expect(storePlace('Stall 4', { address: 'Nairobi, Kenya', street: false })).toEqual({ address: 'Stall 4', from: 'own' });
    for (const none of [null, undefined, {}, { street: true }]) expect(storePlace(undefined, none)).toEqual({});
  });

  it('the pin’s is offered beside its own only where it is in another street, however the two are written', () => {
    const found = { address: 'Dorpsstraat 14, 3511 AB Utrecht, Nederland', street: true };
    for (const same of ['Dorpsstraat 12, Utrecht', 'dorpsstraat 14a 3511AB utrecht', 'Bakkerij Jansen, Dorpsstraat 14']) expect(storePlace(same, found)).toEqual({ address: same, from: 'own' });
    expect(storePlace('Stationsweg 3, Utrecht', found)).toMatchObject({ address: 'Stationsweg 3, Utrecht', from: 'own', offer: found.address });
    // A street that only holds the other's name is another street.
    expect(storePlace('Nieuwe Dorpsstraatweg 1', found)).toMatchObject({ offer: found.address });
    expect(storePlace('12, Moi Ave, Nairobi', { address: PIN_AT, street: true })).toMatchObject({ offer: PIN_AT });
    expect(storePlace('Moi Avenue 12', { address: PIN_AT, street: true })).not.toHaveProperty('offer');
    expect(storePlace('Rue de l’Église 4', { address: '4 Rue de l’Eglise, Lyon, France', street: true })).not.toHaveProperty('offer');
  });
});

describe('the page', () => {
  let host: HTMLElement;
  let actions: Record<string, ReturnType<typeof vi.fn>> & { gs1: unknown };
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    actions = {
      go: vi.fn(),
      signOut: vi.fn(),
      saveLocation: vi.fn(async () => true),
      saveAddress: vi.fn(async () => true),
      setEmailCode: vi.fn(async () => undefined),
      savePolicy: vi.fn(async () => undefined),
      gs1: null,
    } as never;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });
  const body = () => document.body;
  const show = async (vendor: Record<string, unknown> = {}, more: Partial<VendorState> = {}) => {
    const state = { vendor: storeRecord({ location: HERE, ...vendor }), pinAddress: null, points: [], busy: null, error: null, storeState: 'ready', ...more } as unknown as VendorState;
    await act(async () => render(<StoreScreen state={state} actions={actions as unknown as VendorActions} />, host));
  };
  const box = () => body().querySelector('[data-store-place] [data-place-chosen]');
  const row = (title: string) => withText(body(), '.row__t', title)?.closest('button');
  const sheet = () => body().querySelector('.sheet[role="dialog"]');

  it('is groups of rows, each under its own heading, and no title shares its line with a link', async () => {
    await show();
    expect([...body().querySelectorAll('.scr > .sect > h2')].map((h) => h.textContent)).toEqual([
      t('vendor.store.whereTitle'),
      t('vendor.store.group.selling'),
      t('vendor.store.group.systems'),
      t('vendor.store.group.money'),
    ]);
    expect(body().querySelector('.card__aside')).toBeNull();
    // Every group is a section beside the next: that is what draws the line between them.
    expect([...body().querySelectorAll('.scr > *')].slice(1).every((n) => n.classList.contains('sect'))).toBe(true);
    expect([...body().querySelectorAll('.scr .row__t')].map((n) => n.textContent)).toEqual([
      'Duka Bora',
      t('vendor.store.buyerPaysTitle'),
      t('vendor.record.title'),
      t('vendor.store.emailCodeTitle'),
      t('vendor.connect.title'),
      t('vendor.gs1.title'),
      t('vendor.store.settlementTitle'),
    ]);
    expect(body().textContent).toContain(STORE);
    expect(body().textContent).toContain('Kenya');
    expect(body().querySelectorAll('.btn--primary')).toHaveLength(0);
  });

  it('its own address is the main thing said, the street before the town, with the three words under it', async () => {
    await show({ address: '12 Moi Avenue, Nairobi 00100' });
    expect(box()?.getAttribute('data-place-said')).toBe('address');
    expect(box()?.querySelector('.placechosen__label')?.textContent).toBe(t('vendor.store.addressLabel'));
    expect(box()?.querySelector('.placechosen__name')?.textContent).toBe('12 Moi Avenue');
    expect(box()?.querySelector('.placechosen__rest')?.textContent).toBe('Nairobi 00100');
    expect(box()?.querySelector('.placechosen__also .placechosen__label')?.textContent).toBe(t('vendor.store.yourWords'));
    expect(box()?.querySelector('.placechosen__also .words')?.textContent).toBe(toPlaceWords(HERE));
    // The box stands above its map and the button that changes it.
    const parts = [...body().querySelector('[data-pin-on-map]')!.children].map((n) => (n.matches('[data-place-chosen]') ? 'box' : n.matches('.pinonmap__preview') ? 'map' : 'button'));
    expect(parts).toEqual(['box', 'map', 'button']);
    expect(withText(body(), 'button', t('vendor.store.addressChange'))).toBeDefined();
    expect(body().textContent).not.toContain(t('vendor.store.addressNone'));
  });

  it('it gave none: the address its pin stands at, and one tap makes it the store’s', async () => {
    await show({}, { pinAddress: { address: PIN_AT, street: true } });
    expect(box()?.querySelector('.placechosen__label')?.textContent).toBe(t('vendor.store.pinAt'));
    expect(box()?.querySelector('.placechosen__name')?.textContent).toBe('12 Moi Avenue');
    expect(body().textContent).toContain(t('vendor.store.addressNone'));
    expect(actions.saveAddress).not.toHaveBeenCalled();
    await tap(withText(body(), 'button', t('vendor.store.addressUse')));
    expect(actions.saveAddress).toHaveBeenCalledWith(PIN_AT);
  });

  it('its pin in another street: its own stays the one said, and the other is offered', async () => {
    await show({ address: 'Stall 4, Gikomba market' }, { pinAddress: { address: PIN_AT, street: true } });
    expect(box()?.querySelector('.placechosen__name')?.textContent).toBe('Stall 4');
    expect(body().textContent).toContain(t('vendor.store.pinAtOther', { address: PIN_AT }));
    expect(withText(body(), 'button', t('vendor.store.addressUse'))).toBeDefined();
    await show({ address: 'Moi Avenue 12, Nairobi' }, { pinAddress: { address: PIN_AT, street: true } });
    expect(withText(body(), 'button', t('vendor.store.addressUse'))).toBeUndefined();
  });

  it('no more than the town known, or nothing: the three words are what is said, and no address is made up', async () => {
    await show({}, { pinAddress: { address: 'Nairobi, Kenya', street: false } });
    expect(box()?.getAttribute('data-place-said')).toBe('words');
    expect(box()?.querySelector('.placechosen__label')?.textContent).toBe(t('vendor.store.yourWords'));
    expect(box()?.textContent).toContain(t('vendor.store.wordsNear', { place: 'Nairobi, Kenya' }));
    expect(withText(body(), 'button', t('vendor.store.addressUse'))).toBeUndefined();
    await show({}, { pinAddress: {} });
    expect(box()?.querySelector('.words')?.textContent).toBe(toPlaceWords(HERE));
    expect(box()?.querySelector('.hint')).toBeNull();
    expect(withText(body(), 'button', t('vendor.store.addressType'))).toBeDefined();
  });

  it('typed: the sheet starts from what is kept, and closes only once it is', async () => {
    await show({ address: 'Stall 4' });
    await tap(withText(body(), 'button', t('vendor.store.addressChange')));
    const field = () => body().querySelector('#store-own-address') as HTMLInputElement;
    expect(field().value).toBe('Stall 4');
    const save = () => withText(body(), '.sheet button', t('vendor.store.addressSave')) as HTMLButtonElement;
    expect(save().disabled).toBe(true); // nothing changed yet
    await act(async () => {
      field().value = 'Moi Avenue 12, Nairobi';
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
    actions.saveAddress.mockResolvedValueOnce(false);
    await tap(save());
    expect(actions.saveAddress).toHaveBeenCalledWith('Moi Avenue 12, Nairobi');
    expect(field()).not.toBeNull(); // refused: the sheet stays, with what was typed
    await tap(save());
    expect(field()).toBeNull();
  });

  const search = async (words: string) => {
    const input = body().querySelector('#store-pin-search') as HTMLInputElement;
    await act(async () => {
      input.value = words;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => void body().querySelector('form.placesearch')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  };

  it('a pin moved on the map is kept by "Use this place", with no second button', async () => {
    await show({ address: '12 Moi Avenue, Nairobi' });
    await tap(withText(body(), 'button', t('place.pin.move')));
    await search(toPlaceWords(THERE));
    expect(actions.saveLocation).not.toHaveBeenCalled();
    await tap(withText(body(), 'button', t('place.sheet.use')));
    expect(actions.saveLocation).toHaveBeenCalledTimes(1);
    const [kept] = actions.saveLocation.mock.calls[0] as [{ lat: number; lng: number }];
    expect(toPlaceWords(kept)).toBe(toPlaceWords(THERE));
    expect(withText(body(), 'button', t('vendor.store.savePin'))).toBeUndefined();
  });

  it('left without choosing, the pin is where it was; not kept, it stays to be saved again or taken back', async () => {
    await show({ address: '12 Moi Avenue, Nairobi' });
    await tap(withText(body(), 'button', t('place.pin.move')));
    await search(toPlaceWords(THERE));
    await tap(body().querySelector('.placesearch__icon'));
    expect(actions.saveLocation).not.toHaveBeenCalled();
    expect(box()?.querySelector('.words')?.textContent).toBe(toPlaceWords(HERE));

    actions.saveLocation.mockResolvedValueOnce(false);
    await tap(withText(body(), 'button', t('place.pin.move')));
    await search(toPlaceWords(THERE));
    await tap(withText(body(), 'button', t('place.sheet.use')));
    // The new place is not said with the old one's address.
    expect(box()?.getAttribute('data-place-said')).toBe('words');
    expect(box()?.querySelector('.words')?.textContent).toBe(toPlaceWords(THERE));
    expect(withText(body(), 'button', t('vendor.store.savePin'))).toBeDefined();
    await tap(withText(body(), 'button', t('vendor.store.undo')));
    expect(box()?.querySelector('.words')?.textContent).toBe(toPlaceWords(HERE));
    expect(box()?.querySelector('.placechosen__name')?.textContent).toBe('12 Moi Avenue');
  });

  it('a street typed on the map is looked for in the store’s own country', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (asked.push(String(url)), new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404, headers: { 'content-type': 'application/json' } }))));
    await show();
    await tap(withText(body(), 'button', t('place.pin.move')));
    await search('Moi Avenue');
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    expect(asked.find((u) => u.includes('/v1/sbg/geocode'))).toContain('country=KE');
  });

  it('each row opens its own sheet or page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404, headers: { 'content-type': 'application/json' } })));
    await show();
    for (const title of [t('vendor.store.buyerPaysTitle'), t('vendor.record.title'), t('vendor.store.emailCodeTitle'), t('vendor.gs1.title')]) {
      expect(sheet()).toBeNull();
      await tap(row(title));
      expect(sheet()?.getAttribute('aria-label')).toBe(title);
      await tap(body().querySelector('.sheet__backdrop'));
    }
    await tap(row(t('vendor.connect.title')));
    expect(actions.go).toHaveBeenLastCalledWith('connect');
    await tap(row(t('vendor.store.settlementTitle')));
    expect(actions.go).toHaveBeenLastCalledWith('books');
  });

  it('the rows say how things stand: the code by email on or off, the GS1 prefix or none', async () => {
    await show();
    expect(row(t('vendor.store.emailCodeTitle'))?.textContent).toContain(t('vendor.store.emailCodeRowOff'));
    expect(row(t('vendor.gs1.title'))?.textContent).toContain('GS1');
    await show({ emailCodeToBuyers: true, gs1: { companyPrefix: '6161234', extensionDigit: 3, left: 5 } });
    expect(row(t('vendor.store.emailCodeTitle'))?.textContent).toContain(t('vendor.store.emailCodeRowOn'));
    expect(row(t('vendor.gs1.title'))?.textContent).toContain('6161234');
  });

  it('a prefix somebody else says is theirs is said on the row, for the answer is wanted within the week', async () => {
    const dispute = { disputeId: 'gd_1', companyPrefix: '6161234', extensionDigit: 3, state: 'open', side: 'holder', claimantName: 'Mama Njeri Foods', holderNames: ['Duka Bora'], openedAt: '2026-12-20T08:00:00.000Z', answerBy: '2026-12-27T08:00:00.000Z', licenceSent: false };
    actions.gs1 = { disputes: vi.fn(async () => [dispute]) };
    await show({ gs1: { companyPrefix: '6161234', extensionDigit: 3, left: 5 } });
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    const said = row(t('vendor.gs1.title'))?.querySelector('.row__s');
    expect(said?.textContent).toContain('Mama Njeri Foods');
    expect(said?.classList.contains('row__s--warn')).toBe(true);
  });

  it('the tick for the code by email goes back to what is kept when it was not saved', async () => {
    let answer: () => void = () => undefined;
    actions.setEmailCode = vi.fn(() => new Promise<void>((done) => (answer = done)));
    await show();
    await tap(row(t('vendor.store.emailCodeTitle')));
    const box = () => sheet()!.querySelector('input[type="checkbox"]') as HTMLInputElement;
    await act(async () => {
      box().checked = true;
      box().dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(actions.setEmailCode).toHaveBeenCalledWith(true);
    expect(box().checked).toBe(true);
    await act(async () => answer());
    expect(box().checked).toBe(false);
  });
});

describe('what the app does with the pin and the address', () => {
  it('reads the address its pin stands at when My store opens; one that cannot be read is no error', async () => {
    const server = standInServer({ me: { data: storeRecord({ location: HERE, address: 'Stall 4' }) }, pinAddress: { data: { address: PIN_AT, street: true } } });
    const app = await runVendorApp(server);
    expect(server.called('pinAddress')).toEqual([]);
    await app.act((a) => a.go('store'));
    expect(server.called('pinAddress')).toEqual([[STORE]]);
    expect(app.state.pinAddress).toEqual({ address: PIN_AT, street: true });
    server.answers.pinAddress = { error: { code: 'NETWORK', message: 'no signal' } as never };
    await app.act((a) => a.go('store'));
    expect(app.state.error).toBeNull();
    expect(app.state.pinAddress).toEqual({ address: PIN_AT, street: true });
    await app.stop();
  });

  // 2026-12-24 — a store that never gave an address is asked for it on every screen (AddressAsk), with its pin's address filled in.
  it('of a store without an address of its own, reads it as the app opens', async () => {
    const server = standInServer({ me: { data: storeRecord({ location: HERE }) }, pinAddress: { data: { address: PIN_AT, street: true } } });
    const app = await runVendorApp(server);
    expect(server.called('pinAddress')).toEqual([[STORE]]);
    expect(app.state.pinAddress).toEqual({ address: PIN_AT, street: true });
    await app.stop();
  });

  it('a pin kept: the old one’s address goes at once, and the new one’s is asked for; the store’s own is left alone', async () => {
    const next = later();
    const server = standInServer({ me: { data: storeRecord({ location: HERE, address: 'Stall 4' }) }, pinAddress: { data: { address: PIN_AT, street: true } }, update: { data: {} } });
    const app = await runVendorApp(server);
    await app.act((a) => a.go('store'));
    server.answers.pinAddress = () => next.promise;
    server.answers.me = { data: storeRecord({ location: THERE, address: 'Stall 4' }) };
    let kept: unknown;
    await app.act(async (a) => (kept = await a.saveLocation(THERE)));
    expect(kept).toBe(true);
    expect(server.called('update')).toEqual([[STORE, { location: THERE }]]);
    expect(app.state.pinAddress).toBeNull();
    await app.act(() => next.resolve({ data: { address: 'Haile Selassie Avenue, Nairobi, Kenya', street: true } }));
    expect(app.state.pinAddress?.address).toBe('Haile Selassie Avenue, Nairobi, Kenya');
    expect(app.state.vendor?.address).toBe('Stall 4');
    server.answers.update = { error: { code: 'NETWORK', message: 'no signal' } as never };
    await app.act(async (a) => (kept = await a.saveLocation(HERE)));
    expect(kept).toBe(false);
    expect(app.state.vendor?.location).toEqual(THERE);
    await app.stop();
  });

  it('an answer still on its way for the old pin is not taken for the new one', async () => {
    const old = later();
    const server = standInServer({ me: { data: storeRecord({ location: HERE }) }, pinAddress: () => old.promise, update: { data: {} } });
    const app = await runVendorApp(server);
    await app.act((a) => a.go('store'));
    server.answers.pinAddress = { data: { address: 'Haile Selassie Avenue, Nairobi, Kenya', street: true } };
    await app.act((a) => a.saveLocation(THERE));
    await app.act(() => old.resolve({ data: { address: PIN_AT, street: true } }));
    expect(app.state.pinAddress?.address).toBe('Haile Selassie Avenue, Nairobi, Kenya');
    await app.stop();
  });

  it('its own address, kept as it was typed without the spaces around it — and not where it was refused', async () => {
    const server = standInServer({ update: { data: {} } });
    const app = await runVendorApp(server);
    let kept: unknown;
    await app.act(async (a) => (kept = await a.saveAddress('  Moi Avenue 12, Nairobi ')));
    expect(kept).toBe(true);
    expect(server.called('update')).toEqual([[STORE, { address: 'Moi Avenue 12, Nairobi' }]]);
    expect(app.state.vendor?.address).toBe('Moi Avenue 12, Nairobi');
    expect(app.state.toasts[app.state.toasts.length - 1]?.title).toBe(t('vendor.toast.addressSaved'));
    server.answers.update = { error: { code: 'VALIDATION_FAILED', message: 'too long' } as never };
    await app.act(async (a) => (kept = await a.saveAddress('Elsewhere 1')));
    expect(kept).toBe(false);
    expect(app.state.vendor?.address).toBe('Moi Avenue 12, Nairobi');
    await app.stop();
  });
});
