import { useState } from 'preact/hooks';
import type { GeoPoint } from '../geo';
import { useT } from '../i18n';
import { canLocate, currentPosition } from '../position';
import { Button } from './Button';
import { Icon } from './Icon';
import { PlaceMap } from './PlaceMap';
import { Sheet } from './Sheet';
import { Note } from './ErrorNote';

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
/** The name of the place chosen: where the search found it, else the name typed; a pin put by hand has none. */
function chosenName(note: PlaceNote | null, label: string): string {
  if (note && note.kind === 'found') return note.where;
  return label.trim();
}

export function PlacePicker({
  id,
  fieldLabel,
  placeholder,
  mapLabel,
  findLabel,
  label,
  pin,
  onLabel,
  onPin,
  reference,
  geocode,
  noteText,
  startHere,
  field = true,
}: PlacePickerProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<PlaceNote | null>(null);
  // 2026-11-12 — THE MAP, FULL SCREEN (the owner: "the 'Find it on the map' button should open a full screen slide up
  // sheet"), opened where the phone is when nothing else says where (the owner: "geo aware").
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState<{ state: 'idle' | 'asking' | 'off'; point?: GeoPoint }>({ state: 'idle' });

  const locate = async (drop: boolean) => {
    if (!canLocate()) return setHere({ state: 'off' });
    setHere({ state: 'asking' });
    const point = await currentPosition(10_000);
    if (!point) return setHere({ state: 'off' });
    setHere({ state: 'idle', point });
    if (drop) {
      onPin(point, 'map');
      setNote(null);
    }
  };

  /** The name typed, looked for: the pin put where it is found. Whether it was. */
  const lookUp = async (): Promise<boolean> => {
    if (!label.trim()) return false;
    setBusy(true);
    const found = await geocode(label);
    setBusy(false);
    if (!found) {
      setNote({ kind: 'notFound' });
      return false;
    }
    setNote({ kind: 'found', confidence: found.confidence, where: found.matched ?? label.trim() });
    onPin(found.location, 'name');
    return true;
  };

  const find = async () => {
    const placed = (await lookUp()) || Boolean(pin);
    setOpen(true);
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
              onInput={(e) => {
                onLabel(e.currentTarget.value);
                setNote(null);
              }}
              placeholder={placeholder}
              autocapitalize="words"
            />
          </>
        ) : (
          <span class="field__label" id={id}>
            {fieldLabel}
          </span>
        )}
        <Button variant="outline" chevron={false} busy={busy} onClick={() => void find()}>
          {findLabel}
        </Button>
      </div>
      <p class="card__note">{noteText(note ?? (pin ? { kind: 'pinned' } : { kind: 'idle' }))}</p>

      {/* 2026-12-21 — titled by what is being placed ("Heading to", "Starting from"), not by the button that opened it. */}
      <Sheet open={open} onClose={() => setOpen(false)} title={fieldLabel || findLabel} full map>
        {/* 2026-12-21 — the owner: "make the map full filling the header space with the text search bar in the map like G
            maps". The map from edge to edge; on it, floating, the way back, what is being placed ("Heading to") and the search
            (the owner: "It reads; type the name, but nowhere to type"); under it, the place chosen and the buttons. */}
        <div class="placefull">
          <div class="placefull__map">
            <form
              class="placesearch"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                void lookUp();
              }}
            >
              <button type="button" class="placesearch__icon" aria-label={t('common.back')} onClick={() => setOpen(false)}>
                <Icon name="arrowLeft" size={22} />
              </button>
              <label class="placesearch__field" for={`${id}-search`}>
                <span class="placesearch__label">{fieldLabel || findLabel}</span>
                <input
                  id={`${id}-search`}
                  class="placesearch__input"
                  type="search"
                  enterkeyhint="search"
                  value={label}
                  placeholder={t('place.sheet.searchPh')}
                  autocapitalize="words"
                  onInput={(e) => {
                    onLabel(e.currentTarget.value);
                    setNote(null);
                  }}
                />
              </label>
              <button type="submit" class="placesearch__icon" aria-label={t('place.sheet.search')} disabled={busy || !label.trim()} aria-busy={busy}>
                <Icon name="search" size={22} />
              </button>
            </form>
            <PlaceMap
              fill
              mapOnly
              label={mapLabel}
          pins={[]}
          reference={reference ?? null}
          onDrop={(p) => {
            onPin(p, 'map');
            setNote(null);
          }}
          dropped={pin}
          start={here.point ? { point: here.point, zoom: 14 } : undefined}
          findHere={false}
        />
          </div>
          <div class="placefull__panel">
        {/* 2026-12-21 — the owner: "once the place is selected, then there is no distinction with the rest of the text … the
            button is still as prominent as if the location is not yet surely loaded in". The place chosen stands apart, in a
            box with the pin and its name in bold (never colour alone); then "Use this place" comes first and is the one to tap,
            and "Where I am now" steps back to a link. Before a pin, the words say what to do and "Where I am now" leads. */}
        {pin ? (
          <div class="placechosen" data-place-chosen>
            <Icon name="pin" size={22} />
            <div class="placechosen__words">
              <span class="placechosen__label">{t('place.sheet.chosen')}</span>
              <strong class="placechosen__name">{chosenName(note, label) || t('place.sheet.pinnedName')}</strong>
              {/* "Found X." would only say the name again: its words show where they add something (roughly, a guess). */}
              {note?.kind === 'found' && note.confidence === 'exact' ? null : <span class="hint">{noteText(note ?? { kind: 'pinned' })}</span>}
            </div>
          </div>
        ) : (
          <p class="card__note">{note ? noteText(note) : t('place.sheet.idle')}</p>
        )}
        {here.state === 'asking' ? <Note tone="info" icon="pin" title={t('place.sheet.locating')} /> : null}
        {here.state === 'off' ? <Note tone="info" icon="pin" title={t('place.sheet.locOff')} /> : null}
        {pin ? (
          <>
            <Button chevron={false} onClick={() => setOpen(false)}>
              {t('place.sheet.use')}
            </Button>
            <Button variant="link" busy={here.state === 'asking'} onClick={() => void locate(true)}>
              {t('place.sheet.here')}
            </Button>
          </>
        ) : (
          <Button variant="outline" chevron={false} busy={here.state === 'asking'} onClick={() => void locate(true)}>
            {t('place.sheet.here')}
          </Button>
        )}
          </div>
        </div>
      </Sheet>
    </>
  );
}
