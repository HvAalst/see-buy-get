import { Corridor, GeoPoint } from './pudo.types';

/**
 * 2026-12-30 — WHERE A LINE STARTS AND ENDS, PINNED RATHER THAN TYPED (the owner, of the Fleet app's "Your lines": "From zone - To
 * zone should rather be pinned in place of written").
 *
 * A zone is a word: a parcel finds a line only where the line's two words are, letter for letter, the words the shops at both ends
 * wrote when they signed up. Typed by somebody else, "nakuru" beside "Nakuru Town" makes a line that is published and that no parcel
 * ever goes on, and nothing said so. So the zone is taken from the place: a pin says where, and the word is the one the shops there use.
 */

/** A zone with a shop or a hub of ours in it. */
export class LineZoneView {
  /** The zone's name, exactly as its shops wrote it: what a parcel's zone is compared with. */
  zone: string;
  country?: string;
  /** The nearest town we know, where the zone's own name does not say it ("1012" is in Amsterdam). */
  near?: string;
  /** The middle of its shops and hubs. */
  centre: GeoPoint;
  shops: number;
  hubs: number;
}

/** One shop or hub on the map a zone is picked from. */
export class LinePlaceView {
  kind: 'shop' | 'hub';
  name: string;
  zone: string;
  location: GeoPoint;
}

export class LineZonesView {
  zones: LineZoneView[];
  places: LinePlaceView[];
}

/** Another zone near a pin, with how far its nearest shop or hub is. */
export class NearLineZoneView extends LineZoneView {
  km: number;
}

/** What a pin is: the zone it falls in, or — where nobody of ours is near — the name the place has on the map. */
export class LineZoneAtView {
  /** Absent where no name was found for the place: the one case in which somebody types it. */
  zone?: string;
  country?: string;
  near?: string;
  /** Shops and hubs of ours in that zone now. None: the line can be drawn, and no parcel goes on it until there is one. */
  shops: number;
  hubs: number;
  /** How far the pin is from the nearest of them. */
  km?: number;
  /** The nearest other zones we have, nearest first. */
  others: NearLineZoneView[];
}

/** One end of a line, as it is now. */
export class LineEndView {
  shops: number;
  hubs: number;
  /** Where it is: its own pin, or — for a line drawn before there were pins — the middle of the zone. */
  point?: GeoPoint;
  near?: string;
  /** Whether whoever reads this may put this end somewhere else now. */
  mayChange: boolean;
}

/** What a line reaches at each end, for the fleet whose line it is and for staff. */
export class LineReachView {
  origin: LineEndView;
  dest: LineEndView;
  /** From one end to the other as the crow flies, in whole kilometres: never the road. */
  km?: number;
}

/** A line as its own fleet and staff read it; anybody else reads it without `reach`. */
export class CorridorView extends Corridor {
  reach?: LineReachView;
}
