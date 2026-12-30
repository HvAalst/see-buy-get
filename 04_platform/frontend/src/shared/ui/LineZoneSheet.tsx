import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GeoPoint } from '../geo';
import { readerLocale, useT } from '../i18n';
import { countryNamer, findZones, heldSaid, isEmpty, lookFirst, markMeans, zoneMarks, zoneSaid, type LineEnd, type LineZone, type LineZoneAt, type LineZoneReads, type LineZones } from '../lineZones';
import { Button } from './Button';
import { Icon } from './Icon';
import { MapSearchSheet } from './MapSearchSheet';
import { lookUpPlace } from './PinOnMap';
import { whereYouAre, type MapView } from './PlaceMap';

export interface LineZoneSheetProps {
  open: boolean;
  onClose: () => void;
  /** Which end this is ("Where the line starts"): the sheet's name, and the line over its search. */
  title: string;
  searchId: string;
  /** Our shops and hubs, and their zones: read once by the screen, for both ends. */
  list: LineZones | null | 'failed';
  onReload: () => void;
  at: LineZoneReads['at'];
  chosen: LineEnd | null;
  onChoose: (end: LineEnd, zone: { shops: number; hubs: number; near?: string }) => void;
  /** One's own countries, looked at first. */
  countries: string[];
}

/** A place on the map, and what we know of it. */
interface Spot {
  point: GeoPoint;
  /** The mark it was picked by, where it was one. */
  mark?: string;
  answer: LineZoneAt | 'asking' | 'failed';
}

/** How many rows a search answers with: what stands under the map without hiding it. */
const ROWS = 5;
/** The search bar on the map's top, with the space around it. */
const SEARCH_BAR = 84;

/**
 * 2026-12-30 — ONE END OF A LINE, PICKED ON THE MAP (shared/lineZones.ts says why). One sheet for a fleet that proposes a line and for our
 * staff that draw one. Our shops and hubs stand on the map, one mark a zone and closer in each by itself; a tap on a mark, a tap beside
 * them, a town searched for or a line of the list all say the same thing: which zone that is, and how many of ours are in it.
 *
 * A place nobody of ours is near can still be an end: the first line into a town is drawn before its first shop opens. It is said, and
 * the zone takes the name the place has on the map — the name a shop there would sign up with. Only where the map has no name is it typed.
 */
export function LineZoneSheet({ open, onClose, title, searchId, list: all, onReload, at, chosen, onChoose, countries }: LineZoneSheetProps) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [view, setView] = useState<MapView | null>(null);
  const [look, setLook] = useState<{ point: GeoPoint; zoom: number } | undefined>(undefined);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [typed, setTyped] = useState('');
  const list = all && all !== 'failed' ? all : null;
  const countryName = useMemo(() => countryNamer(readerLocale()), []);
  /** The last place asked about: an answer to an earlier tap, come late on a thin line, says nothing. */
  const asked = useRef(0);

  const opened = useRef(false);
  useEffect(() => {
    if (!open) {
      opened.current = false;
      asked.current += 1;
      return;
    }
    setQuery('');
    setSpot(null);
    setTyped('');
    setNotFound(null);
    setBusy(false);
  }, [open]);

  // Where the map looks as it opens: at the end chosen, at one's own country, else where the phone is.
  useEffect(() => {
    if (!open || !list || opened.current) return;
    opened.current = true;
    // Close enough to read, and nothing behind the search that floats on the map's top or off its side, where a name needs room.
    const box = document.querySelector('.placefull__map');
    const [wide, high] = [box?.clientWidth || window.innerWidth, box?.clientHeight || window.innerHeight - 200];
    const first = lookFirst(list, chosen, countries, Math.max(96, Math.min(wide * 0.85, high - 2 * SEARCH_BAR)));
    setLook(first);
    if (first) return;
    let live = true;
    void whereYouAre().then((found) => {
      if (live && found.point) setLook((had) => had ?? { point: found.point!, zoom: 9 });
    });
    return () => {
      live = false;
    };
  }, [open, list]);

  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const picked = spot?.mark ?? (chosen && !spot ? `zone:${chosen.zone}` : null);
  const pins = useMemo(() => {
    if (!list) return [];
    // The simple view, without a map to look around on, has no edges: every zone, as far as it holds them.
    if (!view) return list.zones.slice(0, 12).map((z) => ({ id: `zone:${z.zone}`, label: zoneSaid(z), point: z.centre, icon: 'pin' as const }));
    return zoneMarks(list, view, picked, rtl);
  }, [list, view, picked, rtl]);

  const found = useMemo(() => (list && query.trim() ? findZones(list, query, { limit: ROWS, countryName, countries }) : []), [list, query, countryName, countries.join(',')]);

  const ask = async (point: GeoPoint) => {
    const mine = ++asked.current;
    setTyped('');
    setNotFound(null);
    setSpot({ point, answer: 'asking' });
    const answer = await at(point).catch(() => null);
    if (asked.current === mine) setSpot({ point, answer: answer ?? 'failed' });
  };
  const pick = (id: string) => {
    const m = list ? markMeans(list, id) : null;
    if (!m) return;
    asked.current += 1;
    setQuery('');
    setNotFound(null);
    setSpot({ point: m.pin, mark: id, answer: { ...m.zone, others: [] } });
  };
  const choose = (z: { zone: string; shops: number; hubs: number; near?: string }, pin: GeoPoint) => {
    onChoose({ zone: z.zone, pin }, z);
    onClose();
  };
  const search = async () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const q = query.trim();
    if (found.length) {
      const z = found[0].zone;
      pick(`zone:${z.zone}`);
      return setLook({ point: z.centre, zoom: Math.max(9, look?.zoom ?? 0) });
    }
    setBusy(true);
    const place = await lookUpPlace(countries)(q);
    setBusy(false);
    if (!place) return setNotFound(q);
    setQuery('');
    setLook({ point: place.location, zoom: 10 });
    await ask(place.location);
  };

  const about = (z: LineZone, extra?: string) => [extra, z.country ? countryName(z.country) : '', heldSaid(t, z)].filter(Boolean).join(' · ');
  const row = (z: LineZone, extra?: string) => {
    const on = chosen?.zone === z.zone;
    return (
      <button key={z.zone} type="button" class={`optpick__row${on ? ' optpick__row--on' : ''}`} onClick={() => choose(z, z.centre)}>
        <Icon name="pin" size={22} />
        <span class="opthelp__text">
          <span class="opthelp__label">
            <bdi>{zoneSaid(z)}</bdi>
          </span>
          <span class="choice__detail">{about(z, extra)}</span>
        </span>
        {on ? <Icon name="check" size={20} class="optpick__tick" /> : null}
      </button>
    );
  };

  const answer = spot && typeof spot.answer === 'object' ? spot.answer : null;
  const name = answer?.zone ?? typed.trim();

  return (
    <MapSearchSheet
      open={open}
      onClose={onClose}
      title={title}
      searchId={searchId}
      query={query}
      onQuery={(q) => {
        asked.current += 1;
        setQuery(q);
        setSpot(null);
        setNotFound(null);
      }}
      onSearch={() => void search()}
      searching={busy}
      placeholder={t('linezone.searchPh')}
      mapLabel={t('linezone.mapLabel')}
      pin={spot && !spot.mark ? spot.point : null}
      onDrop={(point) => {
        setQuery('');
        void ask(point);
      }}
      pins={pins}
      selectedId={picked}
      onPick={pick}
      onView={setView}
      start={look}
    >
      {spot ? (
        <>
          {spot.answer === 'asking' ? (
            <p class="card__note" role="status">
              {t('linezone.asking')}
            </p>
          ) : spot.answer === 'failed' ? (
            <>
              <p class="card__note" role="status">
                {t('linezone.askFailed')}
              </p>
              <Button variant="link" icon="refresh" onClick={() => void ask(spot.point)}>
                {t('common.retry')}
              </Button>
            </>
          ) : answer ? (
            <>
              {answer.zone ? (
                <div class="placechosen" data-place-chosen>
                  <Icon name={isEmpty(answer) ? 'info' : 'pin'} size={22} />
                  <div class="placechosen__words">
                    <strong class="placechosen__name">
                      <bdi>{zoneSaid({ zone: answer.zone, near: answer.near })}</bdi>
                    </strong>
                    {answer.country ? <span class="hint">{countryName(answer.country)}</span> : null}
                    <span class="hint">{isEmpty(answer) ? t('linezone.empty') : heldSaid(t, answer)}</span>
                  </div>
                </div>
              ) : (
                <div class="field">
                  <label class="field__label" for={`${searchId}-name`}>
                    {t('linezone.nameLabel')}
                  </label>
                  <input id={`${searchId}-name`} class="input" value={typed} maxLength={60} autocapitalize="words" onInput={(e) => setTyped(e.currentTarget.value)} />
                  <p class="hint">{t('linezone.noName')}</p>
                </div>
              )}
              {isEmpty(answer) ? <p class="card__note">{t('linezone.emptyWhy')}</p> : null}
              <Button chevron={false} disabled={!name} onClick={() => choose({ zone: name, shops: answer.shops, hubs: answer.hubs, ...(answer.near ? { near: answer.near } : {}) }, spot.point)}>
                {t('linezone.use')}
              </Button>
              {answer.others.length ? (
                <>
                  <p class="card__note">{t('linezone.others')}</p>
                  <div class="optpick__list">{answer.others.map((z) => row(z, t('linezone.away', { km: Math.max(1, Math.round(z.km)) })))}</div>
                </>
              ) : null}
            </>
          ) : null}
        </>
      ) : query.trim() ? (
        <>
          {found.length ? (
            <div class="optpick__list">{found.map((f) => row(f.zone, f.by))}</div>
          ) : (
            <>
              <p class="card__note" role="status">
                {notFound ? t('linezone.notFound', { q: notFound }) : t('linezone.none', { q: query.trim() })}
              </p>
              {notFound ? null : (
                <Button variant="outline" chevron={false} busy={busy} onClick={() => void search()}>
                  {t('place.sheet.search')}
                </Button>
              )}
            </>
          )}
        </>
      ) : all === 'failed' ? (
        <>
          <p class="card__note" role="status">
            {t('linezone.failed')}
          </p>
          <Button variant="link" icon="refresh" onClick={onReload}>
            {t('common.retry')}
          </Button>
        </>
      ) : !list ? (
        <p class="card__note" role="status">
          {t('linezone.loading')}
        </p>
      ) : (
        <>
          <p class="card__note">{t('linezone.idle')}</p>
          <ul class="placekinds">
            <li>
              <Icon name="home" size={18} /> {t('linezone.kind.shop')}
            </li>
            <li>
              <Icon name="box" size={18} /> {t('linezone.kind.hub')}
            </li>
          </ul>
        </>
      )}
    </MapSearchSheet>
  );
}
