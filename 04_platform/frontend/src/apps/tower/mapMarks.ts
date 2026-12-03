import { PALETTE } from '../../shared/palette';

/**
 * HOW A HUB AND A ROAD ARE DRAWN ON THE CONSOLE'S MAPS — once, for the map (ZoneAreaMapLeaflet) and for its key (MapKey),
 * so the key shows exactly what the map draws (2026-12-03).
 *
 * Each kind differs by its SHAPE, not by its colour alone (the owner is colour blind): a stop is a solid dot, a hub that is
 * local only a hollow dot with a broken edge, a place a hub is suggested a large broken ring, and a hub that is down a
 * cross — it was a dot like a stop's, told apart only by being red.
 */
export type PinKind = 'stop' | 'local' | 'down' | 'suggested';

export interface CircleLook {
  radius: number;
  color: string;
  weight: number;
  fillColor: string;
  fillOpacity: number;
  dashArray?: string;
}

export const PIN_LOOK: Record<Exclude<PinKind, 'down'>, CircleLook> = {
  stop: { radius: 7, color: '#ffffff', weight: 2, fillColor: PALETTE.navy, fillOpacity: 1 },
  local: { radius: 5, color: PALETTE.navy, weight: 2, fillColor: '#ffffff', fillOpacity: 1, dashArray: '2 2' },
  suggested: { radius: 12, color: PALETTE.org, weight: 2.5, fillColor: PALETTE.org, fillOpacity: 0.12, dashArray: '5 4' },
};

/** A hub that is down: a cross, in the system's red, on a white edge so it stands out on any map. */
export const CROSS = { size: 18, path: 'M4 4 L14 14 M14 4 L4 14', edge: '#ffffff', ink: PALETTE.dang } as const;

/** The cross as the map takes it: a picture written out. */
export function crossPicture(): string {
  const { size, path, edge, ink } = CROSS;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><path d="${path}" stroke="${edge}" stroke-width="7" stroke-linecap="round"/><path d="${path}" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/></svg>`;
}

/** A road between two stops is a solid line; a local hub's line to the stop that carries it is broken. */
export const LINE_LOOK = {
  road: { color: PALETTE.navy, weight: 3, opacity: 0.8 },
  via: { color: PALETTE.tx3, weight: 1.5, dashArray: '4 4', opacity: 0.9 },
} as const;
