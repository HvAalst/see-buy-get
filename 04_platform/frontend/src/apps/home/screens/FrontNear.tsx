import { useEffect, useMemo, useState } from 'preact/hooks';
import { addEnglish, readerLocale, useT, type Translate } from '../../../shared/i18n';
import { enNear } from '../../../shared/i18n/catalogs/en.near';
import { Choice, Icon } from '../../../shared/ui';
import { mapsNavUrl } from '../../../shared/maps';
import type { GeoPoint } from '../../../shared/geo';
import type { TownPage } from '../api';
import { countryNamer } from '../countryChoices';
import { guessCountry } from '../quote';
import { NEAR_KM, NEAR_SHOWN, TOWN_WEEK_MIN, busiestWeeks, fetchNear, placesByCountry, placesFromPages, rankedFrom, startTown, type NearShop, type PlaceCountry, type PlaceTown } from '../near';
import { keepLanguage } from '../sitePaths';
import { townCalled } from '../../../shared/townSlug';
import { clockTime, daySaid, weekDayName } from '../../../shared/shopWeek';
import { ShopWeek } from '../../../shared/ui/ShopWeek';
import '../near.css';

// The block's own words, added as its file loads and before it draws one (en.near.ts): never in the first download.
addEnglish(enNear);

export interface FrontNearProps {
  /** The town pages the build read (prerender-data): what the finished page lists, so the browser's first frame matches it. */
  towns: readonly TownPage[];
  /** The live pulse's towns, with each one's country and its week (from twenty parcels up): taken once the page is the browser's. */
  townList?: readonly PlaceTown[];
  /** The shops near a position or in a town (near.ts); a test hands its own. */
  near?: typeof fetchNear;
  /** The visitor's country, guessed as every phone box on the site guesses it (dial.ts, through quote.ts); a test hands its own. */
  guess?: () => Promise<string | undefined>;
  /** The phone's position, asked only when the visitor taps for it; a test hands its own. Never a pretend one. */
  locate?: () => Promise<GeoPoint | null>;
}

/**
 * 2026-12-17 — SHOPS NEAR YOU, WHERE WE ARE, AND A LINE OF ACTIVITY (the owner: "Build 1 to 5 now"; proposals 2, 4 and 5).
 * After the network's own figures, before one parcel's journey. Drawn only where a shop trades: on an empty network the page
 * shows nothing new.
 *
 *  - "Where we are": every town with a trading shop, grouped by country, each with its count of shops and a link to its page.
 *    Built into the page from the town pages the build read (so search engines and AI assistants read it, and the nightly
 *    rebuild keeps it fresh), then the live list once the page is the browser's.
 *  - "Shops near you": once the page is the browser's, the three trading shops of the busiest town in the visitor's guessed
 *    country, as a store locator opens on a default place; "Use my location" asks the phone, only when tapped, and shows the
 *    three nearest. Each says open now or when it opens, today's hours on the shop's own clock, and the way there in the
 *    phone's maps. The position leaves the phone rounded to about a kilometre; the exact one only ranks the answer here.
 *  - A town's week, "142 parcels collected in Nairobi this week": only from twenty parcels in a town (small-count suppression,
 *    as statistics offices publish a cell), so no shop or parcel can be picked out; no shop's name, nothing finer than a week.
 */
export function FrontNear({ towns, townList, near = fetchNear, guess = guessCountry, locate = askPhone }: FrontNearProps) {
  const t = useT();
  // The first frame is the build's (the browser takes over its markup); the live list once the page is the browser's.
  const [mine, setMine] = useState(false);
  useEffect(() => setMine(true), []);
  const live = mine && townList?.length && townList.every((p) => p.country) ? townList : null;
  const places = useMemo(() => (live ? [...live] : placesFromPages(towns)), [live, towns]);
  const countries = useMemo(() => placesByCountry(places), [places]);
  if (!countries.length) return null;

  const name = countryNamer(readerLocale());
  const weeks = busiestWeeks(places);
  return (
    <div>
      {mine ? <NearYou countries={countries} near={near} guess={guess} locate={locate} /> : null}
      <section class="fr__sec" id="where" data-tap="near" aria-labelledby="fr-where">
        <div class="pub__in">
          <h2 class="fr__h2" id="fr-where">
            {t('front.where.title')}
          </h2>
          <p class="fr__p">{t('front.where.lede')}</p>
          {weeks.length ? (
            <ul class="fr__activity" aria-label={t('front.where.activity')}>
              {weeks.map((w) => (
                <li key={w.slug}>
                  <Icon name="parcel" size={20} />
                  <span>{t('front.where.activityLine', { n: w.collected7d, town: townCalled(w, readerLocale()) })}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <div class="fr__places">
            {countries.map((c) => (
              <div key={c.country} class="fr__placec">
                <h3 class="fr__h3">{name(c.country)}</h3>
                <ul class="fr__placelist">
                  {c.towns.map((p) => (
                    <li key={p.slug}>
                      {/* 2026-12-17 — "Busia, Kenya" where its address carries its country's code (townCalled). */}
                      <a href={keepLanguage(`/towns/${p.slug}/`)}>{townCalled(p, readerLocale())}</a>
                      <span>{t('front.where.shops', { n: p.shops })}</span>
                      {p.collected7d ? <span>{t('front.where.week', { n: p.collected7d })}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {weeks.length ? <p class="fr__fine">{t('front.where.weekNote', { min: TOWN_WEEK_MIN })}</p> : null}
        </div>
      </section>
    </div>
  );
}

type Asked = { by: 'town'; slug: string } | { by: 'here'; at: GeoPoint };

/** "Shops near you": a town's three (the guessed country's busiest first), or the three nearest the phone once it is asked. */
function NearYou({ countries, near, guess, locate }: { countries: PlaceCountry[]; near: typeof fetchNear; guess: () => Promise<string | undefined>; locate: () => Promise<GeoPoint | null> }) {
  const t = useT();
  const [guessed, setGuessed] = useState<string | undefined>(undefined);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [shops, setShops] = useState<Array<NearShop & { km?: number }> | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let on = true;
    void guess().then((c) => {
      if (on) setGuessed(c ?? '');
    });
    return () => {
      on = false;
    };
  }, []);

  // The guessed country's towns first, then the others: one list, each town saying its country.
  const allTowns = useMemo(() => {
    const first = countries.find((c) => c.country === guessed);
    return [...(first ? [first] : []), ...countries.filter((c) => c !== first)].flatMap((c) => c.towns);
  }, [countries, guessed]);
  const start = guessed === undefined ? undefined : startTown(countries, guessed);
  const want: Asked | null = asked ?? (start ? { by: 'town', slug: start.slug } : null);
  const wantKey = want ? (want.by === 'town' ? `t:${want.slug}` : `h:${want.at.lat},${want.at.lng}`) : '';

  useEffect(() => {
    if (!want) return;
    let on = true;
    void near(want.by === 'town' ? { town: want.slug } : want.at).then((r) => {
      if (!on) return;
      if (r.error || !r.data) {
        setShops(null);
        setSaid(t('front.near.unreachable'));
        return;
      }
      const items = want.by === 'here' ? rankedFrom(want.at, r.data.items) : r.data.items;
      setShops(items);
      setSaid(want.by === 'here' && !items.length ? t('front.near.noneNear', { km: NEAR_KM }) : null);
    });
    return () => {
      on = false;
    };
  }, [wantKey]);

  const here = async () => {
    setBusy(true);
    setSaid(t('front.near.asking'));
    const at = await locate();
    setBusy(false);
    if (!at) {
      setSaid(t('front.near.hereNone'));
      return;
    }
    setSaid(null);
    setAsked({ by: 'here', at });
  };

  const name = countryNamer(readerLocale());
  const townNow = want?.by === 'town' ? allTowns.find((p) => p.slug === want.slug) : undefined;
  const shown = (shops ?? []).slice(0, NEAR_SHOWN);
  if (!want && !said) return null;
  return (
    <section class="fr__sec" id="near" data-tap="near" aria-labelledby="fr-near">
      <div class="pub__in">
        <h2 class="fr__h2" id="fr-near">
          {t('front.near.title')}
        </h2>
        <p class="fr__p">{t('front.near.lede')}</p>
        <div class="fr__nearask">
          <button type="button" class="pbtn" onClick={() => void here()} disabled={busy} aria-busy={busy}>
            <Icon name="pin" size={20} />
            {t('front.near.here')}
          </button>
          <div class="field">
            <Choice
              id="near-town"
              as="sheet"
              label={t('front.near.town')}
              options={allTowns.map((p) => ({ value: p.slug, label: p.town, detail: `${name(p.country)} · ${t('front.where.shops', { n: p.shops })}` }))}
              value={townNow?.slug ?? ''}
              placeholder={want?.by === 'here' ? t('front.near.fromHere') : undefined}
              onChange={(slug) => {
                setSaid(null);
                setAsked({ by: 'town', slug });
              }}
            />
          </div>
        </div>
        {said ? (
          <p class="fr__fine" role="status">
            {said}
          </p>
        ) : null}
        {shown.length ? (
          <ul class="fr__nearlist" aria-live="polite">
            {shown.map((s) => (
              <NearRow key={`${s.slug}:${s.shopName}:${s.landmark}`} shop={s} />
            ))}
          </ul>
        ) : null}
        <div class="fr__nearways">
          <a class="pbtn pbtn--primary" href="/send/">
            {t('front.near.send')}
            <Icon name="chevronRight" size={20} />
          </a>
          {townNow ? (
            <a class="fr__more" href={keepLanguage(`/towns/${townNow.slug}/`)}>
              {t('front.near.all', { n: townNow.shops, town: townNow.town })} →
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/**
 * 2026-12-17 — today's hours in one line: "Today 08:00 to 18:00"; several periods (a lunch break) or one past midnight listed as the
 * shop's week says them ("Today 08:00–12:00, 13:00–17:00"); "Not open today".
 */
export function todayLine(today: ReadonlyArray<readonly [string, string]> | null, locale: string | undefined, t: Translate): string {
  if (!today?.length) return t('front.near.notToday');
  const [first] = today;
  if (today.length === 1 && first[1] > first[0]) return t('front.near.today', { from: clockTime(first[0], locale), to: clockTime(first[1], locale) });
  return t('front.near.todayHours', { hours: daySaid(today, locale, (from, to) => t('shopWeek.nextDay', { from, to })) ?? '' });
}

/**
 * One shop: its name (its page where it has one), where it stands, open now or when, today's hours, how far, the way there.
 * 2026-12-17 — and its whole week, folded under "Opening hours" so the three rows stay short (shared/ui/ShopWeek.tsx); every time as
 * the reader's locale writes one ("08:00", "8:00 AM").
 */
function NearRow({ shop: s }: { shop: NearShop & { km?: number } }) {
  const t = useT();
  const locale = readerLocale();
  const at = (hm: string) => clockTime(hm, locale);
  // 2026-12-17 — until the close of the period it is in (after a lunch break, the afternoon's; past midnight, as its clock shows it).
  const state = s.open
    ? s.until
      ? t('front.near.openUntil', { time: at(s.until) })
      : t('front.near.open')
    : s.opens
      ? s.opens.today
        ? t('front.near.opensToday', { time: at(s.opens.at) })
        : t('front.near.opensOn', { day: weekDayName(s.opens.day, locale), time: at(s.opens.at) })
      : t('front.near.closed');
  const way = mapsNavUrl(s.location);
  return (
    <li class="fr__nearrow">
      <div class="fr__nearname">
        {s.handle ? <a href={`/@${s.handle}`}>{s.shopName}</a> : <b>{s.shopName}</b>}
        <span>{s.landmark}</span>
      </div>
      {/* Open or closed in words, with a mark beside it: never a colour alone. */}
      <p class={`fr__nearstate${s.open ? ' fr__nearstate--open' : ''}`}>
        <Icon name={s.open ? 'check' : 'clock'} size={18} />
        <span>{state}</span>
      </p>
      {s.today !== undefined ? <p class="fr__nearhours">{todayLine(s.today, locale, t)}</p> : null}
      <ShopWeek card={{ week: s.week, clock: s.clock, closedDays: s.closedDays }} fold />
      <div class="fr__nearend">
        {s.km !== undefined ? <span>{t('front.near.away', { km: s.km < 10 ? s.km.toLocaleString(locale, { maximumFractionDigits: 1 }) : Math.round(s.km).toLocaleString(locale) })}</span> : null}
        {way ? (
          <a class="fr__more" href={way} target="_blank" rel="noopener noreferrer">
            <Icon name="route" size={18} />
            {t('front.near.directions')}
          </a>
        ) : null}
      </div>
    </li>
  );
}

/** The phone's position, asked once, when the visitor taps for it: none where it cannot or will not say. Never a stand-in. */
function askPhone(): Promise<GeoPoint | null> {
  const geo = globalThis.navigator?.geolocation;
  if (!geo) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      geo.getCurrentPosition(
        (pos) => resolve(Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude) ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : null),
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
      );
    } catch {
      resolve(null);
    }
  });
}
