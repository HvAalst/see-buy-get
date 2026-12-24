import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { GeoPoint } from '../geo';
import { useT } from '../i18n';
import { fromPlaceWords } from '../placewords';
import { canLocate, currentPosition } from '../position';
import { makeConfig } from '../../lib/sbg/config';
import { publicRequest } from '../../lib/sbg/appclient';
import { Button } from './Button';
import { Note } from './ErrorNote';
import { Icon } from './Icon';
import { MapSearchSheet } from './MapSearchSheet';
import type { PlaceMapPin } from './PlaceMap';
import { StaticMap } from './StaticMap';

/** What a search finds: a point and, where it says one, the name of what it matched. Null: nothing. */
export type PlaceLookUp = (q: string) => Promise<{ location: GeoPoint; matched?: string } | null>;

/**
 * The address search every app may ask without a sign-in (`GET /v1/sbg/geocode`, public and rate-limited): a guess graded
 * `fallback` is not a place (the server says NOT_FOUND for a name nobody found since 2026-10-25).
 */
export function lookUpPlace(countries: string[] = []): PlaceLookUp {
  return async (q) => {
    const query = q.trim();
    if (!query) return null;
    const where = countries.filter(Boolean).join(',');
    const r = await publicRequest<{ location: GeoPoint; confidence?: string; matched?: string }>(
      makeConfig('map', '1'),
      `/v1/sbg/geocode?q=${encodeURIComponent(query)}${where ? `&country=${encodeURIComponent(where)}` : ''}`,
      { method: 'GET' },
    );
    if (r.error || !r.data || r.data.confidence === 'fallback') return null;
    return { location: r.data.location, matched: r.data.matched };
  };
}

export interface PinOnMapProps {
  /** What is being placed — the map's name, and the line over its search ("Where the hub is"). */
  title: string;
  /** What the map shows, for a screen reader. */
  mapLabel: string;
  pin: GeoPoint | null;
  onPin: (p: GeoPoint) => void;
  /** Where to look a typed street or place up; unset, the public address search, in `countries` where given. */
  lookUp?: PlaceLookUp;
  countries?: string[];
  /** Somewhere the person recognises, marked, so the map opens in the right part of the world (a storefront for its dock). */
  reference?: GeoPoint | null;
  /** Other places, marked for context only (the shops near a store). */
  pins?: PlaceMapPin[];
  /** The id of the search box, for a label or a test. */
  id: string;
  /** 2026-12-24 — how the place now chosen is said, above its small map: what was found stands over the button that changes it. */
  chosen?: ComponentChildren;
  /** 2026-12-24 — a screen with no form around it keeps the pin here and then: told when "Use this place" is tapped… */
  onUse?: () => void;
  /** …and when the map is closed without it: the pin tapped on it was not chosen. */
  onLeave?: () => void;
}

/**
 * 2026-12-21 — A PLACE PUT ON THE MAP, the same in every app (the owner, on the Business app's "Save a new place": "needs
 * optimization as well. Check for all places that need similar update"). On the form: a small map of the pin, or that there is
 * none yet, and one button. The button opens the map from edge to edge (MapSearchSheet), with no Map/Simple switch: a search on
 * it takes a street, a place or three words, a tap puts the pin, and "Use this place" brings it back to the form.
 */
export function PinOnMap({ title, mapLabel, pin, onPin, lookUp, countries, reference, pins, id, chosen, onUse, onLeave }: PinOnMapProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<{ kind: 'notFound' } | { kind: 'near'; where: string } | null>(null);
  const [here, setHere] = useState<'idle' | 'asking' | 'off'>('idle');

  const search = async () => {
    const q = query.trim();
    if (!q) return;
    const byWords = fromPlaceWords(q);
    if (byWords) {
      onPin(byWords);
      setFound(null);
      return;
    }
    setBusy(true);
    const g = await (lookUp ?? lookUpPlace(countries))(q);
    setBusy(false);
    if (!g) return setFound({ kind: 'notFound' });
    onPin(g.location);
    setFound({ kind: 'near', where: g.matched ?? q });
  };
  const hereNow = async () => {
    if (!canLocate()) return setHere('off');
    setHere('asking');
    const point = await currentPosition(10_000);
    if (!point) return setHere('off');
    setHere('idle');
    onPin(point);
    setFound(null);
  };
  const show = () => {
    setFound(null);
    setHere('idle');
    setOpen(true);
  };

  return (
    <div class="pinonmap" data-pin-on-map={pin ? 'pinned' : 'none'}>
      {chosen}
      {pin ? (
        <button type="button" class="pinonmap__preview" aria-label={t('place.pin.move')} onClick={show}>
          <StaticMap point={pin} label={mapLabel} />
        </button>
      ) : (
        <p class="hint">{t('place.pin.none')}</p>
      )}
      <Button variant="outline" chevron={false} onClick={show}>
        <span class="btn__row">
          <Icon name="pin" size={20} /> {t(pin ? 'place.pin.move' : 'place.pin.put')}
        </span>
      </Button>

      <MapSearchSheet
        open={open}
        onClose={() => {
          setOpen(false);
          onLeave?.();
        }}
        title={title}
        searchId={id}
        query={query}
        onQuery={(q) => {
          setQuery(q);
          setFound(null);
        }}
        onSearch={() => void search()}
        searching={busy}
        placeholder={t('place.pin.searchPh')}
        mapLabel={mapLabel}
        pin={pin}
        onDrop={(p) => {
          onPin(p);
          setFound(null);
        }}
        reference={reference}
        pins={pins}
        findHere={!reference}
      >
        {found?.kind === 'notFound' ? <p class="card__note" data-pin-found="none">{t('place.pin.notFound')}</p> : null}
        {pin ? (
          <div class="placechosen" data-place-chosen>
            <Icon name="pin" size={22} />
            <div class="placechosen__words">
              <span class="placechosen__label">{t('place.sheet.chosen')}</span>
              <strong class="placechosen__name">
                <bdi>{found?.kind === 'near' ? found.where : t('place.sheet.pinnedName')}</bdi>
              </strong>
              {found?.kind === 'near' ? <span class="hint" data-pin-found="near">{t('place.pin.near', { where: found.where })}</span> : null}
            </div>
          </div>
        ) : found ? null : (
          <p class="card__note">{t('place.sheet.idle')}</p>
        )}
        {here === 'asking' ? <Note tone="info" icon="pin" title={t('place.sheet.locating')} /> : null}
        {here === 'off' ? <Note tone="info" icon="pin" title={t('place.sheet.locOff')} /> : null}
        {pin ? (
          <>
            <Button
              chevron={false}
              onClick={() => {
                setOpen(false);
                onUse?.();
              }}
            >
              {t('place.sheet.use')}
            </Button>
            <Button variant="link" icon="pin" busy={here === 'asking'} onClick={() => void hereNow()}>
              {t('place.sheet.here')}
            </Button>
          </>
        ) : (
          <Button variant="outline" chevron={false} busy={here === 'asking'} onClick={() => void hereNow()}>
            {t('place.sheet.here')}
          </Button>
        )}
      </MapSearchSheet>
    </div>
  );
}
