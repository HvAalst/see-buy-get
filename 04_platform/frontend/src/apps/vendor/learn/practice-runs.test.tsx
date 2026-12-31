// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { resetLaunchForTests } from '../../../shared/launch';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import { practiceFetch, practiceRun, type PracticeLesson, type PracticeRun } from '../../../shared/learn/practice-boot';
import { tap } from '../../../shared/taps';
import '../english';
import { App } from '../app';
import { money } from '../logic';
import { createSellerClient, purgeSellerTokens, readSeller, readSellerPhone, sellsHere } from '../seller/api';
import { PRACTICE_SELLER, SELLER_TOKEN_PREFIX, STORE_LESSONS, seedSeller } from './boot';
import { firstSaleSteps } from './coach';
import { EXAMPLE_NUMBER, NEW_ORDER, storeLesson } from './world';

/*
 * 2026-12-30 — THE STORE APP OF SOMEBODY WHO SELLS IN A CHAT, RUN ON THE EXAMPLE SELLER. The whole app is drawn and tapped through, as in a
 * practice round: every call answered by the lesson's world, none sent on, and none it has no answer for. A change to the app that the
 * example no longer answers, or that takes a button away a step names, fails here, and not in front of somebody learning to sell.
 */
// The page is a round, as its boot makes it.
vi.mock('../../../shared/learn/practice-boot', async (original) => ({ ...(await original<typeof import('../../../shared/learn/practice-boot')>()), practiceRun: vi.fn(() => null) }));
vi.mock('virtual:pwa-register/preact', () => ({ useRegisterSW: () => ({ needRefresh: [false, () => undefined], offlineReady: [false, () => undefined], updateServiceWorker: async () => undefined }) }));
// The map is the shared one's own business; here it is only where a shop could be tapped.
vi.mock('../../../shared/ui/PlaceMap', () => ({ PlaceMap: () => null }));
vi.mock('../../../shared/media', async (original) => ({ ...(await original<typeof import('../../../shared/media')>()), downscaleImage: async () => ({ dataUrl: 'data:image/jpeg;base64,/9j/4AAQ', thumbDataUrl: undefined, bytes: 8 }) }));

let host: HTMLElement;
const settle = async (times = 12) => {
  for (let i = 0; i < times; i++) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};

async function round(asked = 'practice=first-sale&country=UG&currency=UGX') {
  seedSeller(localStorage, sessionStorage);
  const reached: string[] = [];
  /** A call the example world had no answer for: a read is answered with nothing, a write refused. */
  const unanswered: string[] = [];
  const server = async (input: RequestInfo | URL) => {
    reached.push(input instanceof Request ? input.url : String(input));
    return new Response('null', { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson: 'first-sale',
    asked: new URLSearchParams(asked),
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: true,
  };
  const world = storeLesson('first-sale', run.asked);
  const watched: PracticeLesson = {
    notPart: world.notPart,
    answer: (c) => {
      const a = world.answer(c);
      if (!a) unanswered.push(`${c.method} ${decodeURIComponent(c.path)}`);
      return a;
    },
  };
  vi.stubGlobal('fetch', practiceFetch(run, Promise.resolve(watched), server as unknown as typeof fetch, told));
  vi.mocked(practiceRun).mockReturnValue(run);
  await act(async () => render(<App />, host));
  await settle();
  return { run, reached, unanswered };
}

/** Every space as a plain one: a sum is written with a space that does not break. */
const plain = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const page = () => plain(document.body.textContent);
const button = (word: string) => [...document.querySelectorAll('button')].find((b) => plain(b.textContent) === plain(word));
const row = (starts: string) => [...document.querySelectorAll('button.row')].find((b) => plain(b.querySelector('.row__t')?.textContent) === plain(starts));
const nav = async (label: string) => {
  await tap([...document.querySelectorAll('nav button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(label)));
  await settle();
};
const press = async (word: string) => {
  const b = button(word);
  if (!b) throw new Error(`no button “${word}” on: ${page().slice(0, 600)}`);
  await tap(b);
  await settle();
};
const type = async (selector: string, text: string) => {
  const el = document.querySelector(selector) as HTMLInputElement;
  await act(async () => {
    el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const photo = async (selector: string) => {
  const el = document.querySelector(selector) as HTMLInputElement;
  Object.defineProperty(el, 'files', { value: [new File(['x'], 'goods.jpg', { type: 'image/jpeg' })], configurable: true });
  await act(async () => void el.dispatchEvent(new Event('change', { bubbles: true })));
  await settle();
};

beforeEach(() => {
  history.replaceState(null, '', '/vendor/');
  resetLaunchForTests();
  globalThis.scrollTo = (() => undefined) as typeof globalThis.scrollTo;
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.mocked(practiceRun).mockReturnValue(null);
  localStorage.clear();
  sessionStorage.clear();
});

describe('the example sign-in', () => {
  it('is kept under the names the Store app itself reads, with no phone number', async () => {
    seedSeller(localStorage, sessionStorage);
    expect(readSeller()).toBe(PRACTICE_SELLER);
    expect(readSellerPhone()).toBeNull();
    expect(sellsHere()).toBe(true);
    expect(await createSellerClient(PRACTICE_SELLER).client.session.getToken()).toBe('practice');
    purgeSellerTokens(null);
    expect(sessionStorage.getItem(SELLER_TOKEN_PREFIX + PRACTICE_SELLER)).toBeNull();
    expect(STORE_LESSONS).toContain('first-sale');
  });
});

describe('“Your first sale”, as the app runs it', () => {
  it('goes from the number they are paid on to goods that come back, each step passed by what the app did', async () => {
    const { run, reached, unanswered } = await round();
    const steps = firstSaleSteps();
    let at = 0;
    /** The step the strip stands at; one done by the reader's own tap is passed here as if they tapped. */
    const stands = (id: string, readFirst = false) => {
      at = stepAfter(steps, at, run.calls);
      if (readFirst) at = stepAfter(steps, at + 1, run.calls);
      expect(steps[at]?.id).toBe(id);
    };
    stands('pay');
    // One tap from the first page to where it is done.
    await tap(row(t('seller.start.pay')));
    await settle();
    await type('#seller-payto', EXAMPLE_NUMBER);
    await press(t('seller.pay.save'));
    stands('id');
    // Kept as a seller reads it back: its end alone.
    expect(page()).toContain(t('seller.pay.ends', { ends: EXAMPLE_NUMBER.replace(/\D/g, '').slice(-4) }));

    await tap(row(t('seller.id.title')));
    await settle();
    expect((button(t('seller.id.send')) as HTMLButtonElement).disabled).toBe(true);
    await photo('#seller-id');
    await press(t('seller.id.send'));
    stands('link');
    expect(page()).toContain(t('seller.id.waiting'));

    await nav(t('seller.nav.sell'));
    expect(page()).toContain(t('seller.new.need.photo'));
    await photo('#seller-goods');
    await type('#seller-what', 'Blue scarf');
    await type('#seller-price', '45.000');
    expect(page()).toContain(plain(t('seller.new.priceSaid', { sum: money(45_000, 'UGX') })));
    await tap([...document.querySelectorAll('.sizes__one')][1]);
    await press(t('seller.new.next'));
    expect(page()).toContain(t('seller.new.need.shop'));
    await press(t('seller.way.chooseShop'));
    await tap(row(t('seller.practice.world.shopNear')));
    await settle();
    expect(page()).toContain(t('seller.practice.world.shopNear'));
    await tap(document.querySelector('[role=checkbox]'));
    await press(t('seller.way.make'));
    expect(run.calls.find((c) => c.method === 'POST' && c.path.endsWith('/links'))?.body).toMatchObject({ what: 'Blue scarf', price: 45_000, size: 'M', deliveryBy: 'buyer', lookFirst: true, days: 7, pieces: 1, nothingForbidden: true, dropOffDid: 'did:practice:shop-near' });
    stands('share');
    expect(page()).toContain(t('seller.made.waiting'));

    await press(t('seller.made.orders'));
    stands('handIn');
    expect(page()).toContain(t('seller.bar.waitsMany', { n: 3 }));
    await tap(row('Blue scarf'));
    await settle();
    expect(document.querySelector('.salecode svg')?.getAttribute('aria-label')).toBe(NEW_ORDER);
    await press(t('common.done'));

    stands('tell', true);
    await tap(row(t('seller.practice.world.shoes')));
    await settle();
    expect(page()).toContain(plain(t('seller.tell.words', { name: t('seller.practice.world.buyerC'), what: t('seller.practice.world.shoes'), shop: t('seller.practice.world.shopFar') })));
    await press(t('common.done'));

    stands('money', true);
    await tap(row(t('seller.practice.world.dress')));
    await settle();
    // Saying that it is not there yet asks again; it does not pass the step.
    await press(t('seller.money.notHere'));
    stands('money');
    await press(t('seller.money.here'));
    stands('back');
    await press(t('common.done'));

    await tap(row(t('seller.practice.world.bag')));
    await settle();
    await press(t('seller.back.here', { shop: t('seller.practice.world.shopFar') }));
    stands('around');
    expect(document.querySelector('.saleask')?.textContent).toContain('4821');

    // Not one call went to a server, and nothing the app asked was left without an answer that the seller's screens stand on.
    expect(reached).toEqual([]);
    expect(unanswered.filter((c) => /seller|sales|points|media/.test(c))).toEqual([]);
  });

  it('names every button in its steps as the app says it', () => {
    for (const s of firstSaleSteps()) {
      const said = s.say(t);
      expect(said, s.id).not.toMatch(/[{}]/);
      expect(said, s.id).not.toMatch(/seller\.[a-z]/);
    }
  });
});
