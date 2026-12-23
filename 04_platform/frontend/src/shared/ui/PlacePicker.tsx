import { useState } from 'preact/hooks';
import type { GeoPoint, PinSource } from '../geo';
import { useT } from '../i18n';
import { useMapOrWords } from '../mapOrWords';
import { canLocate, currentPosition } from '../position';
import { Button } from './Button';
import { Icon } from './Icon';
import { MapSearchSheet } from './MapSearchSheet';
import { Note } from './ErrorNote';
import { StaticMap } from './StaticMap';

/** What the geocoder came back with, or nothing at all — the caller turns this into its own words. */
export type PlaceNote =
  | { kind: 'idle' }
  | { kind: 'pinned' }
  | { kind: 'notFound' }
  | { kind: 'found'; confidence: 'exact' | 'approx' | 'fallback'; where: string };

export interface PlacePickerProps {
  id: string;
  fieldLabel: string;
  placeholder: string;
  /** AT description of the map surface. */
  mapLabel: string;
  /** The button that asks the geocoder to place the typed name. */
  findLabel: string;
  /** 2026-12-23 — what the same button says once there is a place ("Change this destination"); unset, "Change this place". */
  changeLabel?: string;
  label: string;
  pin: GeoPoint | null;
  onLabel: (value: string) => void;
  onPin: (point: GeoPoint, from: 'name' | 'map') => void;
  /** The orange locator — somewhere the user recognises, so the map opens in the right part of the world. */
  reference?: GeoPoint | null;
  /** Resolve a typed place. Null = we could not place it at all. */
  geocode: (query: string) => Promise<{ location: GeoPoint; confidence: 'exact' | 'approx' | 'fallback'; matched?: string } | null>;
  /** The one line under the map, in the caller's language — what a match MEANS differs per screen. */
  noteText: (note: PlaceNote) => string;
  /**
   * 2026-12-23 — what a place found exactly means here, said in its box on the form (the shop's load: the truck is paid for the
   * distance to it). Unset, nothing: the box already says the name, and "Found X." would only say it again.
   */
  chosenText?: string;
  /**
   * 2026-12-23 — the name was changed after the search had placed it, so the pin points at a place nobody asked for any more: the
   * screen lets it go. A screen that keeps to `pinAfterRename` itself leaves this out. A pin put by hand is never let go.
   */
  onUnpin?: () => void;
  /**
   * 2026-11-12 — where the phone is, as the place itself (a road's start): opened with no pin, the map drops it there. Unset,
   * the map only opens there, for the person to tap the place (a road's end).
   */
  startHere?: boolean;
  /**
   * 2026-12-03 — false: no field of its own; the place is looked for by the `label` given, typed elsewhere on the screen (a
   * driver's route: its name is where it goes — the owner: "Heading to … Just the 'Find it on the map' btn is enough").
   * `fieldLabel` then heads the button.
   */
  field?: boolean;
}

/**
 * Somewhere with a name AND a point.
 *
 * The places this network runs between mostly have names but no addresses: a co-op shed, a market, a
 * junction where a road leaves town. A name alone is a silent trap — a typo geocodes to somewhere else, or
 * to nothing — and a bare pin is unsayable to another human. So both, always: the name names it for people,
 * the pin is what routes and prices are computed against. Tap "find it" to have the name looked up, or tap
 * the map to place it by hand, which for a farm gate is the normal case.
 *
 * The component owns the mechanics only. What a match MEANS — money on a haul, a road on a shift — is the
 * caller's to say, through `noteText`.
 */
/**
 * An address as an envelope has it: the street and the number first, the town and the country under them (2026-12-23). A map that
 * writes the house number apart ("12, Moi Avenue, Nairobi") keeps it with its street.
 */
export function addressLines(where: string): { first: string; rest: string } {
  const parts = where.split(',').map((p) => p.trim()).filter(Boolean);
  const head = parts.length > 1 && /^\d+\s?[a-z]?$/i.test(parts[0]) ? 2 : 1;
  return { first: parts.slice(0, head).join(', '), rest: parts.slice(head).join(', ') };
}

const samePoint = (a: GeoPoint, b: GeoPoint) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lng - b.lng) < 1e-7;

/** What the last search said, and what it was about: the words it looked for, and the point it found. */
interface Said {
  note: PlaceNote;
  of: string;
  at?: GeoPoint;
}

/**
 * THE PLACE CHOSEN, the same box on the full-screen map and on the form it was opened from (the owner, 2026-12-23: "The found
 * location should appear more prominent as how it appears in the map once it is found"): the pin, its name in bold — the address
 * the search found, else the name typed, else that the pin was put by hand — and what it means, where that adds something.
 */
function ChosenPlace({ note, label, hint }: { note: PlaceNote | null; label: string; hint: string | null }) {
  const t = useT();
  const said = note?.kind === 'found' ? addressLines(note.where) : { first: label.trim(), rest: '' };
  return (
    <div class="placechosen" data-place-chosen>
      <Icon name="pin" size={22} />
      <div class="placechosen__words">
        <span class="placechosen__label">{t('place.sheet.chosen')}</span>
        <strong class="placechosen__name">{said.first || t('place.sheet.pinnedName')}</strong>
        {said.rest ? <span class="placechosen__rest">{said.rest}</span> : null}
        {hint ? <span class="hint">{hint}</span> : null}
      </div>
    </div>
  );
}

export function PlacePicker({
  id,
  fieldLabel,
  placeholder,
  mapLabel,
  findLabel,
  changeLabel,
  label,
  pin,
  onLabel,
  onPin,
  reference,
  geocode,
  noteText,
  chosenText,
  onUnpin,
  startHere,
  field = true,
}: PlacePickerProps) {
  const t = useT();
  const mapFirst = useMapOrWords() === 'map';
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  // Where the pin came from, as far as this picker put it: one the search found by the name goes when the name does.
  const [by, setBy] = useState<PinSource>(null);
  // 2026-12-23 — words searched for on the map of a place that is NAMED elsewhere on the form (a route called "Home"): they are
  // looked for and the name stays as it is. Null: the name is what is looked for.
  const [asked, setAsked] = useState<string | null>(null);
  // 2026-11-12 — THE MAP, FULL SCREEN (the owner: "the 'Find it on the map' button should open a full screen slide up
  // sheet"), opened where the phone is when nothing else says where (the owner: "geo aware").
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState<{ state: 'idle' | 'asking' | 'off'; point?: GeoPoint }>({ state: 'idle' });

  const query = asked ?? label;
  // What was said counts only while it is about what is on the screen: a place found, while the pin stands where it was found;
  // a place not found, while those words are the ones asked for. ("Found X." stood under a form whose pin was gone.)
  const note: PlaceNote | null = !said ? null : said.note.kind === 'found' ? (pin && said.at && samePoint(pin, said.at) ? said.note : null) : said.of === query ? said.note : null;
  const exact = note?.kind === 'found' && note.confidence === 'exact';
  /** Put by hand, or where the phone is: a place of its own, whatever it is called. */
  const drop = (point: GeoPoint) => {
    setBy('map');
    setSaid(null);
    onPin(point, 'map');
  };
  const rename = (value: string) => {
    onLabel(value);
    setSaid(null);
    if (by !== 'name') return;
    setBy(null);
    onUnpin?.();
  };

  const locate = async (asThePlace: boolean) => {
    if (!canLocate()) return setHere({ state: 'off' });
    setHere({ state: 'asking' });
    const point = await currentPosition(10_000);
    if (!point) return setHere({ state: 'off' });
    setHere({ state: 'idle', point });
    if (asThePlace) drop(point);
  };

  /** The words asked for, looked for: the pin put where they are found. Whether they were. */
  const lookUp = async (): Promise<boolean> => {
    const words = query.trim();
    if (!words) return false;
    setBusy(true);
    const found = await geocode(query);
    setBusy(false);
    if (!found) {
      setSaid({ note: { kind: 'notFound' }, of: query });
      return false;
    }
    // A place with no name yet is called by the words that found it; one that has a name keeps it, and keeps this pin with it.
    const named = asked !== null && Boolean(label.trim()) && words !== label.trim();
    if (asked !== null && !label.trim()) onLabel(words);
    setSaid({ note: { kind: 'found', confidence: found.confidence, where: found.matched ?? words }, of: query, at: found.location });
    setBy(named ? 'map' : 'name');
    onPin(found.location, named ? 'map' : 'name');
    return true;
  };

  const show = () => {
    setAsked(null);
    setHere({ state: 'idle' });
    setOpen(true);
  };
  const close = () => {
    setAsked(null);
    setOpen(false);
  };
  const find = async () => {
    // A place already chosen is only opened, to be changed: looking its name up again would move a pin put by hand.
    if (pin) return show();
    const placed = await lookUp();
    show();
    // Nothing places it yet: where the phone is — the place itself for a road's start, the map's middle otherwise.
    if (!placed) void locate(Boolean(startHere));
  };

  return (
    <>
      <div class="field" style="margin-top:12px">
        {field ? (
          <>
            <label class="field__label" for={id}>
              {fieldLabel}
            </label>
            <input
              id={id}
              class="input"
              value={label}
              onInput={(e) => rename(e.currentTarget.value)}
              placeholder={placeholder}
              autocapitalize="words"
            />
          </>
        ) : (
          <span class="field__label" id={id}>
            {fieldLabel}
          </span>
        )}
        {/* 2026-12-23 — ONCE FOUND, THE PLACE TAKES THE SEARCH'S PLACE (the owner: "it should be above the button … the button
            should now read; Change this destination"), as Google Maps, Uber and the parcel apps have it: the place in its box, a
            small map of it where the connection can spare one, and one button to change it. */}
        {pin ? (
          <div class="placeset" data-place-set>
            <ChosenPlace note={note} label={label} hint={exact ? (chosenText ?? null) : noteText(note ?? { kind: 'pinned' })} />
            {mapFirst ? (
              <button type="button" class="pinonmap__preview" aria-label={changeLabel ?? t('place.sheet.change')} onClick={show}>
                <StaticMap point={pin} label={mapLabel} />
              </button>
            ) : null}
          </div>
        ) : null}
        <Button variant="outline" chevron={false} busy={busy} onClick={() => void find()}>
          {pin ? (changeLabel ?? t('place.sheet.change')) : findLabel}
        </Button>
      </div>
      {pin ? null : <p class="card__note">{noteText(note ?? { kind: 'idle' })}</p>}

      {/* 2026-12-21 — titled by what is being placed ("Heading to", "Starting from"), not by the button that opened it. */}
      <MapSearchSheet
        open={open}
        onClose={close}
        title={fieldLabel || findLabel}
        searchId={`${id}-search`}
        query={query}
        onQuery={field ? rename : setAsked}
        onSearch={() => void lookUp()}
        searching={busy}
        placeholder={t('place.sheet.searchPh')}
        mapLabel={mapLabel}
        pin={pin}
        onDrop={drop}
        reference={reference}
        start={here.point ? { point: here.point, zoom: 14 } : undefined}
        findHere={false}
      >
        {/* 2026-12-21 — the owner: "once the place is selected, then there is no distinction with the rest of the text … the
            button is still as prominent as if the location is not yet surely loaded in". The place chosen stands apart, in a
            box with the pin and its name in bold (never colour alone); then "Use this place" comes first and is the one to tap,
            and "Where I am now" steps back to a link. Before a pin, the words say what to do and "Where I am now" leads. */}
        {pin ? (
          // "Found X." would only say the name again: its words show where they add something (roughly, a guess).
          <ChosenPlace note={note} label={label} hint={exact ? null : noteText(note ?? { kind: 'pinned' })} />
        ) : (
          <p class="card__note">{note ? noteText(note) : t('place.sheet.idle')}</p>
        )}
        {here.state === 'asking' ? <Note tone="info" icon="pin" title={t('place.sheet.locating')} /> : null}
        {here.state === 'off' ? <Note tone="info" icon="pin" title={t('place.sheet.locOff')} /> : null}
        {pin ? (
          <>
            <Button chevron={false} onClick={close}>
              {t('place.sheet.use')}
            </Button>
            <Button variant="link" icon="pin" busy={here.state === 'asking'} onClick={() => void locate(true)}>
              {t('place.sheet.here')}
            </Button>
          </>
        ) : (
          <Button variant="outline" chevron={false} busy={here.state === 'asking'} onClick={() => void locate(true)}>
            {t('place.sheet.here')}
          </Button>
        )}
      </MapSearchSheet>
    </>
  );
}
