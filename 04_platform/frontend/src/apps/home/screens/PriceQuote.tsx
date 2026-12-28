import { useEffect, useMemo, useState } from 'preact/hooks';
import { addEnglish, readerLocale, useT } from '../../../shared/i18n';
import { enQuote } from '../../../shared/i18n/catalogs/en.quote';
import { Choice, Icon } from '../../../shared/ui';
import type { TownPrices, TownPriceSize } from '../api';
import { countryNamer } from '../countryChoices';
import { firstTo, loadQuote, quoteCountries, sizesOf, startCountry } from '../quote';
import { keepLanguage } from '../sitePaths';
import { townCalled } from '../../../shared/townSlug';
import { Marked } from './PublicShell';
import { townPrice } from '../townPrice';
import '../quote.css';

// The block's own words, added as its file loads and before it draws one (en.quote.ts): never in the first download.
addEnglish(enQuote);

const SIZE_WORD = { S: 'home.town.small', M: 'home.town.medium', L: 'home.town.large' } as const;

export interface PriceQuoteProps {
  /** The public pulse's towns with their trading shops: which country is the busiest. */
  townList?: ReadonlyArray<{ slug: string; shops: number }>;
  /** The prices and the visitor's country guessed (quote.ts); a test hands its own. */
  load?: () => Promise<{ prices: TownPrices[]; guess?: string }>;
}

/**
 * 2026-12-17 — WHAT DOES IT COST? (the owner: "Build 1 to 5 now"; proposals 1 and 3). The first block after the hero, so
 * the six tiles stay in a phone's first screen. Two towns and a size, and the real price from the same numbers as the town
 * pages (`GET network/prices`), in that country's money, as paid at the counter — with no sign-in, as a parcel site leads
 * with an instant quote. Everything is chosen, nothing typed: a sheet for each town, one tap for a size or a country.
 *
 *  - The country first is the visitor's own, guessed as every phone box on the site guesses it (dial.ts), where it has
 *    priced towns; else the busiest. Another country with priced towns is one tap away. Prices stay national: a town is
 *    priced only to its own country's towns, each country in its own money.
 *  - From: a town with trading shops; to: the towns that town's price table holds. A price is shown at once — the busiest
 *    town to the next — and each change shows the new one where it stands.
 *  - The button opens the Send app on the two towns' shops (`/send/?from=&to=`), where the sender picks each shop and sees
 *    the exact price before anything is paid. The size is not carried: the Send app derives it from what the sender measures.
 *
 * Nothing is drawn until a price is: on an empty network, or where no company of ours sells, the page shows nothing new.
 */
export function PriceQuote({ townList, load = loadQuote }: PriceQuoteProps) {
  const t = useT();
  const [loaded, setLoaded] = useState<{ prices: TownPrices[]; guess?: string } | null>(null);
  const [country, setCountry] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [size, setSize] = useState<TownPriceSize>('S');

  useEffect(() => {
    let live = true;
    void load().then((r) => {
      if (live) setLoaded(r);
    });
    return () => {
      live = false;
    };
  }, []);

  const countries = useMemo(() => quoteCountries(loaded?.prices ?? [], townList), [loaded, townList]);
  const here = countries.find((c) => c.code === country) ?? startCountry(countries, loaded?.guess);
  const origin = here?.towns.find((p) => p.slug === from) ?? here?.towns[0];
  const dest = origin?.to.find((r) => r.slug === to) ?? (origin ? firstTo(origin) : undefined);
  const sizes = sizesOf(dest);
  const shownSize = sizes.includes(size) ? size : sizes[0];
  const amount = shownSize && dest ? dest.from[shownSize] : undefined;
  if (!here || !origin || !dest || amount === undefined) return null;

  const locale = readerLocale();
  const name = countryNamer(locale);
  const pickCountry = (code: string) => {
    setCountry(code);
    setFrom('');
    setTo('');
  };
  const pickFrom = (slug: string) => {
    setFrom(slug);
    setTo('');
  };
  // 2026-12-17 — "Busia, Kenya" where a town's address carries its country's code (townCalled); a row is in the origin's country.
  const called = (row: { slug: string; town: string }) => townCalled({ ...row, country: here.code }, locale);
  const townWord = (row: { slug: string; town: string }) => (row.slug === origin.slug ? t('home.town.within', { town: called(origin) }) : called(row));

  return (
    <section class="fr__sec fr__quote" id="price" data-tap="price" aria-labelledby="fr-quote">
      <div class="pub__in">
        <h2 class="fr__h2" id="fr-quote">
          {t('front.quote.title')}
        </h2>
        <p class="fr__p">{t('front.quote.lede')}</p>
        <div class="fr__quotebox">
          {countries.length > 1 ? (
            <div class="field">
              <Choice id="quote-country" as="chips" label={t('front.quote.country')} options={countries.map((c) => ({ value: c.code, label: name(c.code) }))} value={here.code} onChange={pickCountry} />
            </div>
          ) : null}
          <div class="fr__quotetowns">
            <div class="field">
              <Choice id="quote-from" as="sheet" label={t('front.quote.from')} options={here.towns.map((p) => ({ value: p.slug, label: called(p) }))} value={origin.slug} onChange={pickFrom} />
            </div>
            <div class="field">
              <Choice id="quote-to" as="sheet" label={t('front.quote.to')} options={origin.to.map((r) => ({ value: r.slug, label: townWord(r) }))} value={dest.slug} onChange={setTo} />
            </div>
          </div>
          <div class="field">
            <Choice id="quote-size" as="chips" label={t('front.quote.size')} options={sizes.map((s) => ({ value: s, label: t(SIZE_WORD[s]) }))} value={shownSize} onChange={(s) => setSize(s as TownPriceSize)} />
            <p class="fr__fine fr__quotesizes">{t('front.quote.sizes')}</p>
          </div>
          {/* Said again to a screen reader each time a choice changes it. */}
          <p class="fr__quoteprice" aria-live="polite">
            <Marked text={t('front.quote.price', { price: townPrice(amount, origin.currency) })} />
          </p>
          <p class="fr__fine fr__quotenote">{t('front.quote.counter', { currency: currencyName(origin.currency, locale) })}</p>
          <div class="fr__quoteways">
            <a class="pbtn pbtn--primary" href={sendLink(origin.slug, dest.slug)}>
              {t('front.quote.send')}
              <Icon name="chevronRight" size={20} />
            </a>
            <a class="fr__more" href={keepLanguage(`/towns/${origin.slug}/`)}>
              {t('front.quote.all', { town: called(origin) })} →
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * The Send app, opened on the two towns' shops (genesis logic.ts, carriedTowns): a quote's context goes on into the booking, so
 * nothing is asked twice. The sender still picks each shop; the size is measured there, not carried.
 */
export function sendLink(from: string, to: string): string {
  return `/send/?${new URLSearchParams({ from, to }).toString()}`;
}

/** "Kenyan Shilling, KES", in the reader's language where the browser knows it; the code alone where it does not. */
export function currencyName(code: string, locale: string | undefined): string {
  try {
    const said = new Intl.DisplayNames(locale ? [locale, 'en'] : ['en'], { type: 'currency' }).of(code);
    return said && said !== code ? `${said}, ${code}` : code;
  } catch {
    return code;
  }
}
