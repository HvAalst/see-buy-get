import type { ComponentChildren } from 'preact';
import type { GeoPoint } from '../geo';
import { useT } from '../i18n';
import { Icon } from './Icon';
import { PlaceMap, type MapView, type PlaceMapPin } from './PlaceMap';
import { Sheet } from './Sheet';
import './mapsheet.css';

/**
 * 2026-12-21 — THE MAP FROM EDGE TO EDGE, WITH ITS SEARCH ON IT, as Google Maps has it (the owner: "make the map full filling
 * the header space with the text search bar in the map like G maps"; for the Shop app: "we can apply similar search as driver
 * app so we can increase the map size. Also the map and simple can be hidden"). One sheet for every app that has a place put
 * on a map: the map takes the whole screen, with no Map/Simple switch; a search bar floats on its top — the way back, what is
 * being placed, the words typed and the search; the caller's answer (the place chosen, its buttons) sits in a panel under it.
 */
export interface MapSearchSheetProps {
  open: boolean;
  onClose: () => void;
  /** What is being placed ("Heading to", "Where your shop is"): the dialog's name, and the line over the search. */
  title: string;
  /** The search box's own id, for a label or a test. */
  searchId: string;
  query: string;
  onQuery: (q: string) => void;
  onSearch: () => void;
  searching: boolean;
  placeholder: string;
  /** What the map shows, for a screen reader. */
  mapLabel: string;
  pin: GeoPoint | null;
  onDrop: (p: GeoPoint) => void;
  reference?: GeoPoint | null;
  /** Other places, marked for context (the shops near a store). */
  pins?: PlaceMapPin[];
  /** 2026-12-28 — a pin may be picked: the one picked, and what a tap on one says. */
  selectedId?: string | null;
  onPick?: (id: string) => void;
  /** What the map shows, told as it moves: whoever draws the pins gives those in view (PlaceMap's own `onView`). */
  onView?: (view: MapView) => void;
  start?: { point: GeoPoint; zoom: number };
  /** The map asks where the phone is as it opens with nothing on it (a shop placing itself for the first time). */
  findHere?: boolean;
  /** The panel under the map: the place chosen, notes, buttons. */
  children: ComponentChildren;
}

export function MapSearchSheet(p: MapSearchSheetProps) {
  const t = useT();
  return (
    <Sheet open={p.open} onClose={p.onClose} title={p.title} full map>
      <div class="placefull">
        <div class="placefull__map">
          <form
            class="placesearch"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (p.query.trim()) p.onSearch();
            }}
          >
            <button type="button" class="placesearch__icon" aria-label={t('common.back')} onClick={p.onClose}>
              <Icon name="arrowLeft" size={22} />
            </button>
            <label class="placesearch__field" for={p.searchId}>
              <span class="placesearch__label">{p.title}</span>
              <input
                id={p.searchId}
                class="placesearch__input"
                type="search"
                enterkeyhint="search"
                value={p.query}
                placeholder={p.placeholder}
                autocapitalize="words"
                autocomplete="off"
                onInput={(e) => p.onQuery(e.currentTarget.value)}
              />
            </label>
            <button type="submit" class="placesearch__icon" aria-label={t('place.sheet.search')} disabled={p.searching || !p.query.trim()} aria-busy={p.searching}>
              <Icon name="search" size={22} />
            </button>
          </form>
          <PlaceMap fill mapOnly label={p.mapLabel} pins={p.pins ?? []} reference={p.reference ?? null} onDrop={p.onDrop} dropped={p.pin} start={p.start} findHere={p.findHere ?? false} selectedId={p.selectedId ?? null} onPick={p.onPick} onView={p.onView} />
        </div>
        <div class="placefull__panel">{p.children}</div>
      </div>
    </Sheet>
  );
}
