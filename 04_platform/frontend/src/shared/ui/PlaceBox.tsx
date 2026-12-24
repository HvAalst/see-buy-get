import type { ComponentChildren } from 'preact';
import { addressLines } from '../addressLines';
import type { GeoPoint } from '../geo';
import { Icon } from './Icon';
import { PlaceWords } from './PlaceView';
import './mapsheet.css';

export interface PlaceBoxProps {
  point: GeoPoint;
  /** The address of this place, where one is known: the first thing said. Without one, the three words are. */
  address?: string | null;
  /** What that address is ("Your store’s address"). */
  label: string;
  /** What the three words are ("Your three words"). */
  wordsLabel: string;
  /** The sentence said aloud, given the three words with commas between them. An address is said before it. */
  aloud: (words: string) => string;
  aloudLabel: string;
  /** What else belongs to this place: that it is near somewhere, that it is not saved yet. */
  children?: ComponentChildren;
}

/**
 * 2026-12-24 — A PLACE OF ONE'S OWN, SAID BOTH WAYS (the owner, of the Store app: "besides the three words, the address if available is
 * preferred"). The same box as a place chosen on the map: the pin, then the address as an envelope has it — the street in bold, the town
 * under it — and the three words a step smaller below a line, with their speaker. Where no address is known the words are the main thing,
 * as they always were: an address is never made up to fill it.
 */
export function PlaceBox({ point, address, label, wordsLabel, aloud, aloudLabel, children }: PlaceBoxProps) {
  const said = address?.trim() ? addressLines(address) : null;
  const words = <PlaceWords compact point={point} aloud={(w) => (said ? `${address!.trim()}. ${aloud(w)}` : aloud(w))} aloudLabel={aloudLabel} />;
  return (
    <div class="placechosen" data-place-chosen data-place-said={said ? 'address' : 'words'}>
      <Icon name="pin" size={22} />
      <div class="placechosen__words">
        <span class="placechosen__label">{said ? label : wordsLabel}</span>
        {said ? (
          <>
            {/* Isolated: in an Arabic page "3512 AB Utrecht" would otherwise read "AB Utrecht 3512". */}
            <strong class="placechosen__name">
              <bdi>{said.first}</bdi>
            </strong>
            {said.rest ? (
              <span class="placechosen__rest">
                <bdi>{said.rest}</bdi>
              </span>
            ) : null}
            <div class="placechosen__also">
              <span class="placechosen__label">{wordsLabel}</span>
              {words}
            </div>
          </>
        ) : (
          words
        )}
        {children}
      </div>
    </div>
  );
}
