// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { TownPrices } from './api';
import { quoteCountries, startCountry, firstTo, sizesOf } from './quote';
import { PriceQuote, currencyName } from './screens/PriceQuote';
import { townPrice } from './screens/TownScreen';
import { PublicShell } from './screens/PublicShell';
import { WelcomeScreen } from './screens/WelcomeScreen';
import type { HomeActions } from './useHomeApp';

/*
 * 2026-12-17 — "WHAT DOES IT COST?" ON THE FRONT PAGE (the owner: "Build 1 to 5 now"; proposals 1 and 3). Two towns and a
 * size, and the real price from the town pages' own numbers, in that country's money; the visitor's country first, any
 * other with prices one tap away; nothing at all until there is a price — the network is empty in production today.
 */
const KE_NAI: TownPrices = {
  slug: 'nairobi',
  town: 'Nairobi',
  country: 'KE',
  currency: 'KES',
  to: [
    { slug: 'nairobi', town: 'Nairobi', from: { S: 200, M: 250, L: 400 } },
    { slug: 'kisumu', town: 'Kisumu', from: { S: 350, M: 420 } },
    { slug: 'nakuru', town: 'Nakuru', from: { S: 300, M: 380, L: 520 } },
  ],
};
const KE_KIS: TownPrices = { slug: 'kisumu', town: 'Kisumu', country: 'KE', currency: 'KES', to: [{ slug: 'nairobi', town: 'Nairobi', from: { S: 360 } }] };
const UG_KLA: TownPrices = { slug: 'kampala', town: 'Kampala', country: 'UG', currency: 'UGX', to: [{ slug: 'jinja', town: 'Jinja', from: { S: 9000, M: 12000, L: 15000 } }] };
// A town the engine could price to nowhere is no choice; nor is a town with no currency.
const NOWHERE: TownPrices = { slug: 'arusha', town: 'Arusha', country: 'TZ', currency: 'TZS', to: [] };
const PRICES = [KE_NAI, KE_KIS, UG_KLA, NOWHERE];
const TOWNS = [
  { slug: 'nairobi', shops: 9 },
  { slug: 'kisumu', shops: 3 },
  { slug: 'kampala', shops: 4 },
  { slug: 'arusha', shops: 20 },
];

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});

const draw = async (prices: TownPrices[], guess?: string) => {
  await act(async () => render(<PriceQuote townList={TOWNS} load={async () => ({ prices, guess })} />, host));
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
const priceShown = () => host.querySelector('.fr__quoteprice')?.textContent ?? '';
const said = (price: number, currency: string) => t('front.quote.price', { price: townPrice(price, currency) }).replace(/\*/g, '');

describe('the choices it offers', () => {
  it('only countries with a priced town, the one with the most trading shops first', () => {
    const c = quoteCountries(PRICES, TOWNS);
    expect(c.map((x) => [x.code, x.shops, x.towns.map((p) => p.slug)])).toEqual([
      ['KE', 12, ['nairobi', 'kisumu']],
      ['UG', 4, ['kampala']],
    ]);
    // With no shop counts, the country with more priced towns first.
    expect(quoteCountries([UG_KLA, KE_NAI, KE_KIS]).map((x) => x.code)).toEqual(['KE', 'UG']);
    expect(quoteCountries([NOWHERE])).toEqual([]);
  });

  it('starts in the guessed country where it has prices, else the busiest', () => {
    const c = quoteCountries(PRICES, TOWNS);
    expect(startCountry(c, 'UG')?.code).toBe('UG');
    expect(startCountry(c, 'TZ')?.code).toBe('KE');
    expect(startCountry(c, undefined)?.code).toBe('KE');
    expect(startCountry([], 'KE')).toBeUndefined();
  });

  it('prices first to another town, within the town only where nothing else is priced; offers only the sizes priced', () => {
    expect(firstTo(KE_NAI)?.slug).toBe('kisumu');
    expect(firstTo({ ...KE_NAI, to: [KE_NAI.to[0]] })?.slug).toBe('nairobi');
    expect(sizesOf(KE_NAI.to[1])).toEqual(['S', 'M']);
    expect(sizesOf(undefined)).toEqual([]);
  });
});

describe('the block on the front page', () => {
  it('draws nothing while the network has no price — not a heading, not an empty box', async () => {
    await draw([]);
    expect(host.innerHTML).toBe('');
    await draw([NOWHERE], 'TZ');
    expect(host.innerHTML).toBe('');
  });

  it('shows a price at once, in the guessed country’s money, as paid at the counter', async () => {
    await draw(PRICES, 'UG');
    expect(host.querySelector('#fr-quote')!.textContent).toBe(t('front.quote.title'));
    expect(host.querySelector('#quote-from')!.textContent).toContain('Kampala');
    expect(host.querySelector('#quote-to')!.textContent).toContain('Jinja');
    expect(priceShown()).toBe(said(9000, 'UGX'));
    expect(host.querySelector('.fr__quotenote')!.textContent).toBe(t('front.quote.counter', { currency: currencyName('UGX', undefined) }));
    expect(currencyName('UGX', undefined)).toMatch(/Ugandan Shilling, UGX/);
    // The price is said again to a screen reader when a choice changes it.
    expect(host.querySelector('.fr__quoteprice')!.getAttribute('aria-live')).toBe('polite');
  });

  it('a guess with no prices starts in the busiest country; another country is one tap away', async () => {
    await draw(PRICES, 'TZ');
    expect(priceShown()).toBe(said(350, 'KES'));
    // Two countries with prices: each a chip; Tanzania, priced to nowhere, is not offered.
    const chips = [...host.querySelectorAll('[aria-labelledby="quote-country-label"] [role="radio"]')];
    expect(chips.length).toBe(2);
    expect(chips.map((c) => c.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    await tap(chips[1]);
    expect(priceShown()).toBe(said(9000, 'UGX'));
    expect(host.querySelector('#quote-from')!.textContent).toContain('Kampala');
  });

  it('one country only: no country to choose', async () => {
    await draw([KE_NAI, KE_KIS], 'KE');
    expect(host.querySelector('[aria-labelledby="quote-country-label"]')).toBeNull();
    expect(priceShown()).toBe(said(350, 'KES'));
  });

  it('the to-towns are the from-town’s own table, its own town said as within it; a size is one tap', async () => {
    await draw(PRICES, 'KE');
    await tap(host.querySelector('#quote-to'));
    const rows = [...host.querySelectorAll('[role="option"]')].map((r) => r.textContent?.trim());
    expect(rows).toEqual([t('home.town.within', { town: 'Nairobi' }), 'Kisumu', 'Nakuru']);
    await tap(withText(host, '[role="option"]', 'Nakuru'));
    expect(priceShown()).toBe(said(300, 'KES'));
    await tap(withText(host, '[role="radio"]', t('home.town.large')));
    expect(priceShown()).toBe(said(520, 'KES'));
    // To Kisumu no large is priced: only the sizes that are, and the size falls back to one that is.
    await tap(host.querySelector('#quote-to'));
    await tap(withText(host, '[role="option"]', 'Kisumu'));
    const sizes = [...host.querySelectorAll('[aria-labelledby="quote-size-label"] [role="radio"]')].map((r) => r.textContent);
    expect(sizes).toEqual([t('home.town.small'), t('home.town.medium')]);
    expect(priceShown()).toBe(said(350, 'KES'));
  });

  it('a new from-town starts its own table again', async () => {
    await draw(PRICES, 'KE');
    await tap(host.querySelector('#quote-from'));
    await tap(withText(host, '[role="option"]', 'Kisumu'));
    expect(host.querySelector('#quote-to')!.textContent).toContain('Nairobi');
    expect(priceShown()).toBe(said(360, 'KES'));
  });

  it('leads to the Send app on the two towns’ shops, and to every price from the town', async () => {
    await draw(PRICES, 'KE');
    // Both towns carried (genesis carriedTowns reads them back); the size is not — it is measured there.
    expect(withText(host, 'a', t('front.quote.send'))!.getAttribute('href')).toBe('/send/?from=nairobi&to=kisumu');
    await tap(host.querySelector('#quote-to'));
    await tap(withText(host, '[role="option"]', t('home.town.within', { town: 'Nairobi' })));
    expect(withText(host, 'a', t('front.quote.send'))!.getAttribute('href')).toBe('/send/?from=nairobi&to=nairobi');
    expect(withText(host, 'a', `${t('front.quote.all', { town: 'Nairobi' })} →`)!.getAttribute('href')).toBe('/towns/nairobi/');
  });
});

describe('on the page as built', () => {
  const src = readFileSync('src/apps/home/screens/WelcomeScreen.tsx', 'utf8');

  it('is not in the built page: the network is not known when the page is built', () => {
    const html = renderToString(
      <PublicShell readAloud={() => ''}>
        <WelcomeScreen actions={{} as HomeActions} />
      </PublicShell>,
    );
    expect(html).not.toContain('fr__quote');
    expect(html).not.toContain(t('front.quote.title'));
  });

  it('is fetched only once the network has a trading shop, and right after the hero, before the figures', () => {
    // Lazily, never in the first download (english.test.ts follows the static imports; this the one dynamic one).
    expect(src).toMatch(/const PriceQuote = lazy\(\(\) => import\('\.\/PriceQuote'\)/);
    expect(src).not.toMatch(/import\s*\{[^}]*PriceQuote[^}]*\}\s*from/);
    expect(src).toMatch(/\{pulse && pulse\.shops > 0 \? \(\s*<Suspense fallback=\{null\}>\s*<PriceQuote townList=\{pulse\.townList\} \/>/);
    const hero = src.indexOf('</section>');
    const quote = src.indexOf('<PriceQuote ');
    expect(hero).toBeGreaterThan(0);
    expect(quote).toBeGreaterThan(hero);
    expect(quote).toBeLessThan(src.indexOf('<Proof pulse'));
  });

  it('carries its own words and look with it', () => {
    const own = readFileSync('src/apps/home/screens/PriceQuote.tsx', 'utf8');
    expect(own).toMatch(/\naddEnglish\(enQuote\);/);
    expect(own).toContain("import '../quote.css';");
  });
});
