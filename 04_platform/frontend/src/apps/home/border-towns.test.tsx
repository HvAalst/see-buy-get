// @vitest-environment happy-dom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { sharesItsName, townCalled } from '../../shared/townSlug';
import type { TownPrices } from './api';
import { PriceQuote } from './screens/PriceQuote';

/*
 * 2026-12-17 — BORDER TOWNS NAMED WITH THEIR COUNTRY (the coordinator). Busia is in Kenya and in Uganda: since their addresses
 * became `busia-ke` and `busia-ug`, their pages' titles, headings, og:title, their lines in "Where we are" and the price block's
 * town names say "Busia, Kenya" and "Busia, Uganda", the country in the reader's language, so people and search engines can tell
 * them apart. A town in one country keeps its name alone. The built pages are checked in town-script.test.ts.
 */
const BUSIA_KE = { town: 'Busia', slug: 'busia-ke', country: 'KE' };
const BUSIA_UG = { town: 'Busia', slug: 'busia-ug', country: 'UG' };
const KISUMU = { town: 'Kisumu', slug: 'kisumu', country: 'KE' };

describe('a town as a page names it', () => {
  it('with its country where its address carries the code, in the reader’s language; alone elsewhere', () => {
    expect(townCalled(BUSIA_KE, undefined)).toBe('Busia, Kenya');
    expect(townCalled(BUSIA_UG, 'en')).toBe('Busia, Uganda');
    expect(townCalled(BUSIA_KE, 'nl')).toBe('Busia, Kenia');
    expect(townCalled(KISUMU, undefined)).toBe('Kisumu');
    // A town that merely ends like a code is no border town: its address is its own plain one.
    expect(townCalled({ town: 'Busia KE', slug: 'busia-ke', country: 'KE' }, undefined)).toBe('Busia KE');
    expect(sharesItsName(BUSIA_UG)).toBe(true);
    expect(sharesItsName({ ...BUSIA_UG, country: undefined })).toBe(false);
    expect(sharesItsName(KISUMU)).toBe(false);
  });
});

describe('the price block', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('names a border town with its country, as its page does', async () => {
    const prices: TownPrices[] = [{ ...BUSIA_KE, currency: 'KES', to: [{ slug: 'kisumu', town: 'Kisumu', from: { S: 300 } }, { slug: 'busia-ke', town: 'Busia', from: { S: 200 } }] }];
    await act(async () => render(<PriceQuote townList={[{ slug: 'busia-ke', shops: 2 }]} load={async () => ({ prices, guess: 'KE' })} />, host));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    expect(host.textContent).toContain('Busia, Kenya');
    expect(host.querySelector('.fr__more')?.textContent).toContain(t('front.quote.all', { town: 'Busia, Kenya' }));
    expect(host.textContent).not.toContain('Kisumu, Kenya');
  });
});
