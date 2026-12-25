import type { GeoPoint } from '../../../shared/geo';
import { useT } from '../../../shared/i18n';
import { staticTiles, worldPixel, STATIC_ZOOM } from '../../../shared/ui/StaticMap';

/**
 * 2026-12-09 (w6-hub round 2) — A PLACE'S OWN PIN AND WHERE ITS ADDRESS PLACES IT, ON ONE SMALL MAP, for staff vetting it: the pin
 * a shop or a hub dropped, beside the place its typed address was found at, so staff see which is right before letting it in.
 *
 * The two are told apart by SHAPE AND WORDS, never by colour alone (the owner is colour blind): the pin is a round mark labelled
 * "Its pin", the address a square labelled "Its address" (or "Its town", where the address was found to the town only). The same
 * six OpenStreetMap tiles as the shared StaticMap, at the closest zoom both fit in; the grid underneath while they come, or if they
 * never do — the labels stand on it alike. Nothing to pan, zoom or drop: it is looked at, not used.
 */

/** How far from the middle a mark may stand and still be seen with its label, in pixels: the box is 160 high, and a card ~300 wide. */
export const TWO_PLACES_HALF = { x: 100, y: 50 } as const;

export interface TwoPlacesFit {
  zoom: number;
  /** The middle the map is drawn around. */
  middle: GeoPoint;
  /** Where each mark stands from the middle, in pixels. */
  pin: { x: number; y: number };
  address: { x: number; y: number };
}

/** The closest zoom the two fit at, around their middle. Pure, for the test. */
export function twoPlacesFit(pin: GeoPoint, address: GeoPoint, half: { x: number; y: number } = TWO_PLACES_HALF): TwoPlacesFit {
  const middle = { lat: (pin.lat + address.lat) / 2, lng: (pin.lng + address.lng) / 2 };
  let fit: TwoPlacesFit | null = null;
  for (let zoom = STATIC_ZOOM; zoom >= 1; zoom -= 1) {
    const m = worldPixel(middle, zoom);
    const p = worldPixel(pin, zoom);
    const a = worldPixel(address, zoom);
    fit = { zoom, middle, pin: { x: p.x - m.x, y: p.y - m.y }, address: { x: a.x - m.x, y: a.y - m.y } };
    if (Math.max(Math.abs(fit.pin.x), Math.abs(fit.address.x)) <= half.x && Math.max(Math.abs(fit.pin.y), Math.abs(fit.address.y)) <= half.y) return fit;
  }
  return fit!;
}

export function TwoPlacesMap({ pin, address, townOnly }: { pin: GeoPoint; address: GeoPoint; townOnly?: boolean }) {
  const t = useT();
  const fit = twoPlacesFit(pin, address);
  const s = staticTiles(fit.middle, fit.zoom);
  const addressWord = t(townOnly ? 'tower.places.itsTown' : 'tower.places.itsAddress');
  const at = (d: { x: number; y: number }) => `left:calc(50% + ${Math.round(d.x)}px);top:calc(50% + ${Math.round(d.y)}px)`;
  return (
    <div class="twr-places keeps-light">
      <div class="twr-places__view" role="img" aria-label={t('tower.places.mapLabel', { address: addressWord })}>
        <div class="twr-places__tiles" style={`left:calc(50% - ${Math.round(s.at.x)}px);top:calc(50% - ${Math.round(s.at.y)}px)`}>
          {s.tiles.map((tile) => (
            <img key={`${tile.x}/${tile.y}`} class="twr-places__tile" src={tile.src} alt="" width={256} height={256} loading="lazy" decoding="async" draggable={false} style={`left:${tile.left}px;top:${tile.top}px`} />
          ))}
        </div>
        <span class="twr-places__mark twr-places__mark--address" style={at(fit.address)}>
          <span class="twr-places__label">{addressWord}</span>
        </span>
        <span class="twr-places__mark twr-places__mark--pin" style={at(fit.pin)}>
          <span class="twr-places__label">{t('tower.places.itsPin')}</span>
        </span>
      </div>
      <a class="twr-places__credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
        © OpenStreetMap contributors
      </a>
    </div>
  );
}
