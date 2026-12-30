// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { EXAMPLE_PAGE, EXAMPLE_SELLER, exampleLinkPath } from '../../shared/exampleSeller';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { ProfileView } from './api';
import { fetchProfile } from './api';
import './english';
import { codeInAddress } from './order';
import { exampleOf, examplePage, examplePhoto } from './orderExample';
import { ORDER_PAGE } from './sitePaths';
import { PayCodeGuide } from './screens/PayCodeGuide';
import { ProfileScreen } from './screens/ProfileScreen';
import { SellerPage } from './screens/SellerPage';
import { townPrice } from './townPrice';
import type { HomeActions, HomeState } from './useHomeApp';

/*
 * 2026-12-30 — THE PAGE OF SOMEBODY WHO SELLS IN A CHAT (/@name), and how a buyer pays with their code. What is said of the seller is what
 * is known of them: that one of us looked at their ID, and the day. Each thing opens where it is ordered, under the seller's own page.
 */
let host: HTMLElement;
const text = () => (host.textContent ?? '').replace(/\s+/g, ' ');
const show = (page: ProfileView) => act(async () => render(<SellerPage page={page} />, host));
const page = (more: Partial<ProfileView> = {}, sale: Partial<NonNullable<ProfileView['sale']>> = {}): ProfileView => ({
  handle: 'zawadi', kind: 'seller', name: 'Zawadi Bags', country: 'KE', since: '2026-12-01T00:00:00Z', does: '', verified: [],
  sale: { idSeenAt: '2026-12-02T09:00:00Z', takes: true, links: [{ code: 'ABCDEFGHJK', what: 'Leather bag', price: 1500, currency: 'KES', left: 1, until: '2027-01-06T00:00:00Z' }, { code: 'BCDEFGHJKM', what: 'Belt', price: 400, currency: 'KES', left: 4, until: '2027-01-06T00:00:00Z' }], ...sale },
  ...more,
});

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  history.replaceState(null, '', '/@zawadi');
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('a seller’s page', () => {
  it('says who they are and what they sell now, each opening where it is ordered', async () => {
    await show(page());
    expect(host.querySelector('h1')!.textContent).toBe('Zawadi Bags');
    expect(text()).toContain('@zawadi');
    expect(text()).toContain(t('order.page.how'));
    const goods = [...host.querySelectorAll<HTMLAnchorElement>('a.ord__good')];
    expect(goods.map((a) => a.getAttribute('href'))).toEqual(['/@zawadi/ABCDE-FGHJK', '/@zawadi/BCDEF-GHJKM']);
    expect(goods[0]!.textContent).toContain('Leather bag');
    expect(goods[0]!.textContent).toContain(townPrice(1500, 'KES'));
    // "The last one" stands on what there is one of, and on nothing else.
    expect(goods.map((a) => a.textContent!.includes(t('order.page.last')))).toEqual([true, false]);
    expect(goods[0]!.querySelector('img')!.src).toMatch(/\/v1\/sbg\/order-links\/ABCDEFGHJK\/photo\?size=small$/);
    expect(text()).not.toContain(t('order.page.example'));
  });

  it('in a language keeps it on every link', async () => {
    history.replaceState(null, '', '/sw/@zawadi');
    await show(page());
    expect(host.querySelector('a.ord__good')!.getAttribute('href')).toBe('/sw/@zawadi/ABCDE-FGHJK');
  });

  it('with nothing on it, or while they take no orders, says so', async () => {
    await show(page({}, { links: [] }));
    expect(text()).toContain(t('order.page.none'));
    await show(page({}, { takes: false, links: [] }));
    expect(text()).toContain(t('order.page.off', { seller: 'Zawadi Bags' }));
    expect(text()).not.toContain(t('order.page.none'));
  });

  it('a page that did not arrive is said as that, with a way to try again; only a name nobody holds is said to be nobody’s', async () => {
    const openProfile = vi.fn(async () => undefined);
    const failed = (code: 'NETWORK' | 'TIMEOUT' | 'NOT_FOUND') =>
      act(async () => render(<ProfileScreen state={{ profileState: 'error', profileHandle: 'zawadi', profile: null, profileError: { code, detail: 'x', retryable: code !== 'NOT_FOUND' } } as unknown as HomeState} actions={{ openProfile } as unknown as HomeActions} />, host));
    for (const code of ['NETWORK', 'TIMEOUT'] as const) {
      await failed(code);
      expect(text()).not.toContain(t('home.profile.notFoundTitle'));
      await tap(withText(host, 'button', t('common.retry')));
      expect(openProfile).toHaveBeenLastCalledWith('zawadi');
    }
    await failed('NOT_FOUND');
    expect(text()).toContain(t('home.profile.notFoundTitle') + t('home.profile.notFoundBody'));
    expect(host.querySelector('button')).toBeNull();
  });

  it('the example: said to be one, asks no server for anything, and its three things open the example of an order', async () => {
    const asked = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', asked);
    const r = await fetchProfile(EXAMPLE_PAGE);
    expect(asked).not.toHaveBeenCalled();
    expect(r.data).toMatchObject({ kind: 'seller', name: EXAMPLE_SELLER });
    await show(await examplePage('?example=NL'));
    expect(text()).toContain(t('order.page.example'));
    const links = [...host.querySelectorAll<HTMLAnchorElement>('a.ord__good')].map((a) => a.getAttribute('href')!);
    expect(links).toEqual([1, 2, 3].map((i) => `/${exampleLinkPath('NL', i as 1 | 2 | 3)}`));
    for (const [i, l] of links.entries()) {
      expect(ORDER_PAGE.test(l), l).toBe(true);
      const code = codeInAddress(new URL(l, 'https://seebuyget.com'));
      expect(exampleOf(code)).toEqual({ country: 'NL', item: i + 1 });
      expect(examplePhoto(code!)).toMatch(/^\/img\/landing\/order-example/);
    }
    // A real code is no example's.
    expect([exampleOf('ABCDEFGHJK'), examplePhoto('ABCDEFGHJK')]).toEqual([null, undefined]);
  });
});

describe('how a buyer pays with a code', () => {
  it('is four steps: the code kept as a picture, opened in the payment app, the name looked at, or the shop shows it', async () => {
    const done = vi.fn();
    await act(async () => render(<PayCodeGuide code="PAYCODE" seller="Zawadi Bags" name="Zawadi Otieno" sum="KES 1,650" onClose={done} />, host));
    const said = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const button = (words: string) => withText(document.body, 'button', words) as HTMLButtonElement;
    expect(said()).toContain(t('order.guide.save.t'));
    expect(button(t('order.guide.save.do'))).toBeTruthy();
    for (const next of ['open', 'pay', 'shop'] as const) {
      await tap(button(t('common.next')));
      expect(said()).toContain(t(`order.guide.${next}.t`));
      if (next === 'pay') for (const what of ['Zawadi Otieno', 'KES 1,650']) expect(said()).toContain(what);
    }
    await tap(button(t('common.done')));
    expect(done).toHaveBeenCalledTimes(1);
  });
});
