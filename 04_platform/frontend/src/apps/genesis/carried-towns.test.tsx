// @vitest-environment happy-dom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { resetLaunchForTests } from '../../shared/launch';
import { LAUNCH_NAMES } from '../../shared/launchNames';
import { tap, withText } from '../../shared/taps';
import { townSlug } from '../../shared/townSlug';
import { sendLink } from '../home/screens/PriceQuote';
import './english';
import { SHOP_A, SHOP_B, SHOP_C, runSendApp, standInDoors, standInServer, wizardDoors } from './hookHarness';
import { carriedTowns, shopsInTown } from './logic';
import { SendScreen } from './screens/SendScreen';

/*
 * 2026-12-17 — THE PRICE'S TOWNS, CARRIED INTO THE BOOKING (the coordinator, on the owner's standing "fix new ones while
 * building"). The front page's "What does it cost?" opens `/send/?from=<town>&to=<town>`: the drop-off and the collection shops
 * open on those towns' shops, the sender still picks each, and every shop is one tap away. A town unknown here, or with no
 * shop taking parcels, opens the app as before, saying nothing. The size is not carried: it is measured here.
 */
const DIMS = { l: '30', w: '20', h: '10', kg: '2.5' };
let app: Awaited<ReturnType<typeof runSendApp>> | null = null;
let host: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetLaunchForTests();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  await app?.stop();
  app = null;
  history.replaceState(null, '', '/');
});

const open = async (search: string) => {
  history.replaceState(null, '', `/send/${search}`);
  app = await runSendApp(standInServer(), standInDoors(wizardDoors()));
};
const draw = async () => {
  await act(async () => render(<SendScreen state={app!.state} actions={app!.actions} />, host));
};
const shopsShown = () => [...host.querySelectorAll('.rows .row__t')].map((r) => r.textContent);

describe('what the address carries', () => {
  it('a town’s address each way, as the front page writes it; anything else is no town', () => {
    expect(carriedTowns(new URL(sendLink('nairobi', 'dar-es-salaam'), 'https://x').search)).toEqual({ from: 'nairobi', to: 'dar-es-salaam' });
    expect(carriedTowns('?from=nairobi')).toEqual({ from: 'nairobi', to: null });
    expect(carriedTowns('')).toEqual({ from: null, to: null });
    for (const bad of ['Nairobi', '../x', 'a--b', '-a', 'a b', 'x'.repeat(121), '']) expect(carriedTowns(`?from=${encodeURIComponent(bad)}`).from).toBeNull();
    // A town in its own script (2026-12-17), as the front page's link encodes it.
    expect(carriedTowns(new URL(sendLink('አዲስ-አበባ', 'ባሕር-ዳር'), 'https://x').search)).toEqual({ from: 'አዲስ-አበባ', to: 'ባሕር-ዳር' });
  });

  it('names no launch link reserves, so the app’s opening never takes them away', () => {
    expect(LAUNCH_NAMES).not.toContain('from');
    expect(LAUNCH_NAMES).not.toContain('to');
  });

  it('a shop’s town is its zone, by the server’s own address for it', () => {
    expect(townSlug('Dar es Salaam')).toBe('dar-es-salaam');
    expect(townSlug(' Nairobi ')).toBe('nairobi');
    expect(townSlug('Mūranga')).toBe('muranga');
    expect(shopsInTown([{ zone: 'አዲስ አበባ' }, { zone: 'Bahir Dar' }], 'አዲስ-አበባ')).toEqual([{ zone: 'አዲስ አበባ' }]);
    const shops = [{ zone: 'Nairobi' }, { zone: 'Kisumu' }, { zone: 'nairobi ' }];
    expect(shopsInTown(shops, 'nairobi')).toEqual([shops[0], shops[2]]);
    expect(shopsInTown(shops, null)).toEqual([]);
    expect(shopsInTown(shops, 'eldoret')).toEqual([]);
    // 2026-12-17 — Busia is in Kenya and in Uganda: the front page carries `busia-ke` or `busia-ug`, and finds that country's shops.
    const border = [{ zone: 'Busia', country: 'KE' }, { zone: 'busia', country: 'UG' }, { zone: 'Busia ', country: 'KE' }];
    expect(shopsInTown(border, 'busia-ke')).toEqual([border[0], border[2]]);
    expect(shopsInTown(border, 'busia-ug')).toEqual([border[1]]);
    expect(carriedTowns('?from=busia-ke&to=busia-ug')).toEqual({ from: 'busia-ke', to: 'busia-ug' });
  });
});

describe('the Send app opened from a price', () => {
  it('reads both towns as it opens, and a new parcel starts without them', async () => {
    await open('?from=nairobi&to=kisumu');
    expect(app!.state.carried).toEqual({ from: 'nairobi', to: 'kisumu' });
    await app!.act((a) => a.startAgain());
    expect(app!.state.carried).toEqual({ from: null, to: null });
  });

  it('the drop-off on the first town’s shops, the collection on the second’s; every shop one tap away; the sender picks', async () => {
    await open('?from=nairobi&to=kisumu');
    await app!.act((a) => a.setDims(DIMS));
    await app!.act((a) => a.submitParcel());
    await app!.act((a) => a.loadPoints());
    expect(app!.state.step).toBe('from');
    await draw();
    expect(shopsShown()).toEqual([SHOP_A.shopName]);
    expect(host.textContent).toContain(t('send.point.inTown', { town: SHOP_A.zone, count: 1 }));
    await tap(withText(host, 'button', t('send.point.everyShop')));
    expect(shopsShown().sort()).toEqual([SHOP_A.shopName, SHOP_B.shopName, SHOP_C.shopName].sort());
    expect(host.textContent).not.toContain(t('send.point.everyShop'));
    // Nothing is picked for the sender.
    expect(app!.state.fromDid).toBeNull();
    await app!.act((a) => a.pickFrom(SHOP_A.did));
    await draw();
    expect(app!.state.step).toBe('to');
    // The drop-off's "every shop" is not the collection's.
    expect(shopsShown()).toEqual([SHOP_B.shopName]);
    expect(app!.state.toDid).toBeNull();
  });

  it('a town unknown here, or with no shop taking parcels: every shop, as before, and nothing said', async () => {
    await open('?from=eldoret&to=Kisumu');
    expect(app!.state.carried).toEqual({ from: 'eldoret', to: null });
    await app!.act((a) => a.setDims(DIMS));
    await app!.act((a) => a.submitParcel());
    await app!.act((a) => a.loadPoints());
    await draw();
    expect(shopsShown().length).toBe(3);
    expect(host.querySelector('.hint[role="status"]')).toBeNull();
    expect(host.textContent).not.toContain(t('send.point.everyShop'));
  });
});
