import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findPlaces, loadActivity, loadPlaces, lookAt, nearestPlaces, PLACE_ICON, placesShown, type ClearancePlace, type PlaceActivity } from '../clearancePlaces';
import type { GeoPoint } from '../geo';
import { readerLocale, useT } from '../i18n';
import { Button } from './Button';
import { Icon } from './Icon';
import { MapSearchSheet } from './MapSearchSheet';
import { lookUpPlace } from './PinOnMap';
import { whereYouAre, type MapView } from './PlaceMap';

export interface ClearancePlaceSheetProps {
  open: boolean;
  onClose: () => void;
  /** The question: the sheet's name, and the line over its search. */
  title: string;
  searchId: string;
  /** The places chosen already, by their number. */
  chosen: string[];
  /** A place is chosen — or, with `many`, chosen or taken off again. */
  onChoose: (place: ClearancePlace) => void;
  /** Words for a place that is not on the map. */
  onWords: (words: string) => void;
  /** Several may be chosen: the sheet stays open until "Done". */
  many?: boolean;
  /** Something was chosen and may be let go: "Any place". */
  onAny?: () => void;
  /** The countries to look at first (the one chosen beside it, the agent's own). Unset, the map opens where the phone is. */
  countries?: string[];
}

/** How many rows a search or a tap answers with: what stands under the map without hiding it. */
const ROWS = 5;

/**
 * 2026-12-28 — WHERE GOODS ARE CLEARED, PICKED ON A MAP (the owner: "it should in my opinion actually open a map with a search and a
 * picker"). One sheet for whoever looks for a clearing agent and for the agent that says where it works, so that both mean the same
 * place. The map takes the screen with a search on it (MapSearchSheet); the ports, airports, border posts and inland customs stations
 * in view stand on it, each with its own sign, and more of them closer in.
 *
 * Three ways to one: a few letters give a list, and a tap on a line is the choice; a tap on a sign shows its name to be confirmed; a
 * tap beside them lists the nearest. A town that is no port is looked up as a place, and the nearest to it are listed. What is not on
 * the map is still said in words.
 */
export function ClearancePlaceSheet({ open, onClose, title, searchId, chosen, onChoose, onWords, many = false, onAny, countries = [] }: ClearancePlaceSheetProps) {
  const t = useT();
  const [all, setAll] = useState<ClearancePlace[] | null | 'failed'>(null);
  const [activity, setActivity] = useState<Map<string, PlaceActivity>>(new Map());
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<MapView | null>(null);
  const [look, setLook] = useState<{ point: GeoPoint; zoom: number } | undefined>(undefined);
  /** The sign tapped, to be confirmed. */
  const [picked, setPicked] = useState<string | null>(null);
  /** Somewhere on the map with the nearest places listed: tapped, or a name found that is no place of this list. */
  const [spot, setSpot] = useState<{ point: GeoPoint; name?: string } | null>(null);
  const list = Array.isArray(all) ? all : null;
  const where = countries.join(',');

  const countryName = useMemo(() => {
    const names = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(readerLocale(), { type: 'region' }) : null;
    return (code: string) => {
      try {
        return names?.of(code) ?? code;
      } catch {
        return code;
      }
    };
  }, []);

  const load = () => {
    setAll(null);
    void loadPlaces().then((got) => setAll(got ?? 'failed'));
  };
  const opened = useRef(false);
  useEffect(() => {
    if (!open) return void (opened.current = false);
    setQuery('');
    setPicked(null);
    setSpot(null);
    load();
    void loadActivity().then(setActivity);
  }, [open]);

  // Where the map looks as it opens: at what is chosen, at the country asked about, or where the phone is — else the whole world.
  useEffect(() => {
    if (!open || !list || opened.current) return;
    opened.current = true;
    const mine = list.filter((p) => chosen.includes(p.placeId));
    const there = mine.length ? mine : where ? list.filter((p) => p.countries.some((c) => countries.includes(c))) : [];
    const at = lookAt(there);
    if (at) return setLook(mine.length === 1 ? { ...at, zoom: 8 } : at);
    setLook(undefined);
    let live = true;
    void whereYouAre().then((found) => {
      if (live && found.point) setLook((had) => had ?? { point: found.point!, zoom: 7 });
    });
    return () => {
      live = false;
    };
  }, [open, list]);

  const set = useMemo(() => new Set([...chosen, ...(picked ? [picked] : [])]), [chosen, picked]);
  const active = useMemo(() => new Set(activity.keys()), [activity]);
  const pins = useMemo(() => {
    if (!list) return [];
    // The simple view, without a map to look around on, has no edges: the places near where it would look.
    const drawn = view ? placesShown(list, view, { picked: set, active, rtl: document.documentElement.dir === 'rtl' }) : look ? nearestPlaces(list, look.point, 12).map((n) => n.place) : [];
    return drawn.map((p) => ({ id: p.placeId, label: p.name, point: p.point, icon: PLACE_ICON[p.kind] }));
  }, [list, view, look, set, active]);

  const found = useMemo(() => (list && query.trim() ? findPlaces(list, query, { limit: ROWS, countryName, near: look?.point }) : []), [list, query, countryName, look]);
  const near = useMemo(() => (list && spot ? nearestPlaces(list, spot.point, ROWS) : []), [list, spot]);
  const pickedPlace = picked && list ? list.find((p) => p.placeId === picked) : undefined;

  const show = (p: ClearancePlace) => {
    setPicked(p.placeId);
    setSpot(null);
    setLook({ point: p.point, zoom: Math.max(8, look?.zoom ?? 0) });
  };
  const choose = (p: ClearancePlace) => {
    onChoose(p);
    if (!many) return onClose();
    setQuery('');
    show(p);
  };
  const useWords = () => {
    onWords(query.trim());
    if (!many) return onClose();
    setQuery('');
  };
  const search = async () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (found.length) {
      setQuery('');
      return show(found[0]);
    }
    setBusy(true);
    const place = await lookUpPlace(countries)(query);
    setBusy(false);
    if (!place) return;
    setSpot({ point: place.location, name: place.matched ?? query.trim() });
    setLook({ point: place.location, zoom: 8 });
  };

  const about = (p: ClearancePlace) => `${t(`clearplace.kind.${p.kind}` as never)} · ${p.countries.map(countryName).join(' / ')}`;
  const agentsAt = (p: ClearancePlace) => activity.get(p.placeId)?.agents ?? 0;
  const jobsAt = (p: ClearancePlace) => activity.get(p.placeId)?.jobs ?? 0;
  const row = (p: ClearancePlace, km?: number) => {
    const on = chosen.includes(p.placeId);
    const n = agentsAt(p);
    return (
      <button key={p.placeId} type="button" class={`optpick__row${on ? ' optpick__row--on' : ''}`} aria-pressed={many ? on : undefined} onClick={() => choose(p)}>
        <Icon name={PLACE_ICON[p.kind]} size={22} />
        <span class="opthelp__text">
          <span class="opthelp__label">
            <bdi>{p.name}</bdi>
          </span>
          <span class="choice__detail">
            {about(p)}
            {km === undefined ? '' : ` · ${t('clearplace.away', { km: Math.max(1, Math.round(km)) })}`}
            {n ? ` · ${t('clearplace.agents', { n })}` : ''}
            {jobsAt(p) ? ` · ${t('clearplace.jobs', { n: jobsAt(p) })}` : ''}
          </span>
        </span>
        {on ? <Icon name="check" size={20} class="optpick__tick" /> : null}
      </button>
    );
  };
  const asTyped = query.trim() ? (
    <Button variant="link" icon="edit" onClick={useWords}>
      {t('clearplace.words', { q: query.trim() })}
    </Button>
  ) : null;

  return (
    <MapSearchSheet
      open={open}
      onClose={onClose}
      title={title}
      searchId={searchId}
      query={query}
      onQuery={(q) => {
        setQuery(q);
        setPicked(null);
        setSpot(null);
      }}
      onSearch={() => void search()}
      searching={busy}
      placeholder={t('clearplace.searchPh')}
      mapLabel={t('clearplace.mapLabel')}
      pin={spot?.point ?? null}
      onDrop={(point) => {
        setQuery('');
        setPicked(null);
        setSpot({ point });
      }}
      pins={pins}
      selectedId={picked ?? (chosen.length === 1 ? chosen[0] : null)}
      onPick={(id) => {
        setQuery('');
        setSpot(null);
        setPicked(id);
      }}
      onView={setView}
      start={look}
    >
      {all === 'failed' ? (
        <>
          <p class="card__note" role="status">
            {t('clearplace.failed')}
          </p>
          {asTyped}
          <Button variant="link" icon="refresh" onClick={load}>
            {t('common.retry')}
          </Button>
        </>
      ) : !list ? (
        <p class="card__note" role="status">
          {t('clearplace.loading')}
        </p>
      ) : spot ? (
        <>
          <p class="card__note">{spot.name ? t('clearplace.nearName', { where: spot.name }) : t('clearplace.nearTap')}</p>
          <div class="optpick__list">{near.map((n) => row(n.place, n.km))}</div>
          {asTyped}
        </>
      ) : query.trim() ? (
        <>
          {found.length ? <div class="optpick__list">{found.map((p) => row(p))}</div> : <p class="card__note">{t('clearplace.none', { q: query.trim() })}</p>}
          {found.length ? null : (
            <Button variant="outline" chevron={false} busy={busy} onClick={() => void search()}>
              {t('place.sheet.search')}
            </Button>
          )}
          {asTyped}
        </>
      ) : pickedPlace ? (
        <>
          <div class="placechosen" data-place-chosen>
            <Icon name={PLACE_ICON[pickedPlace.kind]} size={22} />
            <div class="placechosen__words">
              <strong class="placechosen__name">
                <bdi>{pickedPlace.name}</bdi>
              </strong>
              <span class="hint">{about(pickedPlace)}</span>
              <span class="hint">{t('clearplace.agents', { n: agentsAt(pickedPlace) })}</span>
              {jobsAt(pickedPlace) ? <span class="hint">{t('clearplace.jobs', { n: jobsAt(pickedPlace) })}</span> : null}
            </div>
          </div>
          {many ? (
            <Button variant="outline" chevron={false} onClick={() => onChoose(pickedPlace)}>
              {t(chosen.includes(pickedPlace.placeId) ? 'clearplace.drop' : 'clearplace.add')}
            </Button>
          ) : (
            <Button chevron={false} onClick={() => choose(pickedPlace)}>
              {t('place.sheet.use')}
            </Button>
          )}
        </>
      ) : (
        <>
          <p class="card__note">{t('clearplace.idle')}</p>
          <ul class="placekinds">
            {(['port', 'airport', 'border', 'inland'] as const).map((k) => (
              <li key={k}>
                <Icon name={PLACE_ICON[k]} size={18} /> {t(`clearplace.kind.${k}`)}
              </li>
            ))}
          </ul>
        </>
      )}
      {many ? (
        <Button chevron={false} onClick={onClose}>
          {chosen.length ? `${t('common.done')} · ${t('clearplace.chosen', { n: chosen.length })}` : t('common.done')}
        </Button>
      ) : onAny && chosen.length && !query.trim() ? (
        <Button
          variant="link"
          icon="globe"
          onClick={() => {
            onAny();
            onClose();
          }}
        >
          {t('clearplace.any')}
        </Button>
      ) : null}
    </MapSearchSheet>
  );
}
