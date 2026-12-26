import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { components } from '../../lib/sbg/schema';
import type { Result, SbgClient, SbgError } from '../../lib/sbg';
import type { LiveState } from '../../shared/live';
import { useLiveTick } from '../../shared/useLiveTick';
import type { PlaceMapPin } from '../../shared/ui/PlaceMap';
import { formatDate, type Translate } from '../../shared/i18n';
import { ageWords, fleetMap, type BrokenDownPin } from './logic';
import type { CargoRow, HazardRow, SessionRow } from './types';

/*
 * 2026-12-26 — WHERE EVERY VEHICLE IS, NOW (the owner: "I want to make sure that we have a screen where the vehicle/driver is at realtime when
 * they have connections. Is that possible?"). Each vehicle whose driver is on a shift, at the newest place its phone or its own tracker
 * gave, and in words how it is known: heard seconds ago; the app put away; location switched off; no signal since. A map that draws
 * every one of those as the same dot would say a vehicle is somewhere it left an hour ago.
 *
 * Counted against the server's clock, sent with the map: an office computer an hour off still says how long ago.
 */
export type LiveVehicle = components['schemas']['LiveVehicle'];
export type FleetLiveMap = components['schemas']['FleetLiveMap'];

/** Heard within this long is "now": a phone standing still says it is there every minute, and one may go astray. */
export const LIVE_S = 150;
/** An app put away sends nothing more: said from here on, and not for a glance at something else. */
export const AWAY_S = 30;
/** Read again this often with the live connection open, which says at once when something moved; and without it. Never longer than a minute: the server tells the phones somebody is looking. */
export const READ_LIVE_MS = 40_000;
export const READ_ALONE_MS = 15_000;

/** `live`: heard now. `break`: on a break. `away`: the app is not in front. `no_location`: refused on the phone. `lost`: no signal. `never`: no place yet. */
export type LiveKind = 'live' | 'break' | 'away' | 'no_location' | 'lost' | 'never';
export interface LiveNow {
  kind: LiveKind;
  /** How old the place shown is, in seconds; none where there is none. */
  placeS?: number;
  /** Since when, or until when for a break. */
  time?: string;
}

const secondsSince = (iso: string | undefined, clock: number): number | undefined => {
  const at = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(at) ? undefined : Math.max(0, Math.round((clock - at) / 1000));
};

/** How a vehicle's place is known. `clock`: the server's, now. */
export function liveNow(v: LiveVehicle, clock: number): LiveNow {
  const placeS = v.location ? secondsSince(v.at, clock) : undefined;
  const place = placeS === undefined ? {} : { placeS };
  if (v.onBreakUntil && Date.parse(v.onBreakUntil) > clock) return { kind: 'break', time: v.onBreakUntil, ...place };
  // It said so itself, after its last place: the next one does not come. The vehicle's own tracker goes on without the phone.
  const shut = v.app !== undefined && v.app.state !== 'open' && v.from !== 'tracker' && (secondsSince(v.app.at, clock) ?? 0) >= AWAY_S && (!v.at || v.app.at >= v.at);
  if (placeS !== undefined && placeS <= LIVE_S && !shut) return { kind: 'live', placeS };
  if (v.app && v.app.state !== 'open') return { kind: v.app.state, time: v.app.at, ...place };
  const appS = secondsSince(v.app?.at, clock);
  if (placeS === undefined) return { kind: 'never' };
  // The app says it is here and has nothing newer to say of where: standing where it stood.
  if (appS !== undefined && appS <= LIVE_S) return { kind: 'live', placeS };
  return { kind: 'lost', time: [v.at, v.app?.at].filter(Boolean).sort().pop(), placeS };
}

/** "12 s", "4 min", "3 h". */
export function ageOf(seconds: number, t: Translate): string {
  return seconds < 90 ? t('fleet.age.seconds', { n: seconds }) : ageWords(Math.round(seconds / 60), t);
}

const clockTime = (iso: string | undefined) => (iso ? formatDate(iso, { hour: '2-digit', minute: '2-digit' }) : '');

/** Said under the vehicle's name: how it is known where it is. */
export function liveWords(n: LiveNow, t: Translate): string {
  switch (n.kind) {
    case 'live':
      if (n.placeS === undefined || n.placeS > LIVE_S) return t('fleet.live.connected', { age: ageOf(n.placeS ?? 0, t) });
      return n.placeS <= 10 ? t('fleet.live.now') : t('fleet.dash.seenAgo', { age: ageOf(n.placeS, t) });
    case 'break':
      return t('fleet.live.break', { time: clockTime(n.time) });
    case 'away':
      return t('fleet.live.away', { time: clockTime(n.time) });
    case 'no_location':
      return t('fleet.live.noLocation', { time: clockTime(n.time) });
    case 'lost':
      return t('fleet.live.lost', { time: clockTime(n.time) });
    default:
      return t('fleet.live.never');
  }
}

/** How fast: only what is heard now, and only what was said. */
export function speedWords(v: LiveVehicle, n: LiveNow, t: Translate): string | null {
  if (n.kind !== 'live' || n.placeS === undefined || n.placeS > LIVE_S || v.speedKmh === undefined) return null;
  return v.speedKmh < 3 ? t('fleet.live.still') : t('fleet.live.speed', { kmh: v.speedKmh });
}

/** A shape for each state, so none of them is told by its colour. */
export const LIVE_ICON = { live: 'pin', break: 'pause', away: 'phone', no_location: 'lock', lost: 'offline', never: 'clock' } as const;
export const LIVE_TONE = { live: 'ok', break: 'idle', away: 'warn', no_location: 'warn', lost: 'warn', never: 'idle' } as const;

/** Those to look at first are those not heard: then by plate. */
const ORDER: Record<LiveKind, number> = { no_location: 0, lost: 1, away: 2, never: 3, live: 4, break: 5 };
export interface LiveRow {
  v: LiveVehicle;
  now: LiveNow;
}
export function liveRows(vehicles: LiveVehicle[], clock: number): LiveRow[] {
  return vehicles
    .map((v) => ({ v, now: liveNow(v, clock) }))
    .sort((a, b) => ORDER[a.now.kind] - ORDER[b.now.kind] || a.v.plate.localeCompare(b.v.plate));
}

/** The shifts as the dashboard has them, each at the place the live map has: its loads and hours beside where it is now. */
export function shiftsNow(vehicles: LiveVehicle[], sessions: SessionRow[], clock: number): Array<SessionRow & { driverDid: string }> {
  const known = new Map(sessions.map((s) => [s.driverDid, s]));
  return vehicles.map((v) => ({
    hoursOnDuty: Math.max(0, (clock - Date.parse(v.startedAt)) / 3_600_000),
    ...known.get(v.driverDid),
    driverDid: v.driverDid,
    driverName: v.driverName,
    vehicleId: v.vehicleId,
    plate: v.plate,
    vehicleClass: v.vehicleClass,
    location: v.location,
    lastLocatedAt: v.at,
  }));
}

/** The office's map (logic.ts, fleetMap) as it is now: which way each drives, and an open ring for one not heard. */
export function livePins(rows: LiveRow[], sessions: SessionRow[], cargo: CargoRow[], hazards: HazardRow[], t: Translate, clock: number, broken: BrokenDownPin[]) {
  const at = new Map(rows.map((r) => [`v:${r.v.driverDid}`, r]));
  const map = fleetMap(shiftsNow(rows.map((r) => r.v), sessions, clock), cargo, hazards, t, clock, broken);
  const pins = map.pins.map((pin): PlaceMapPin => {
    const row = at.get(pin.id);
    if (!row || pin.tone) return pin;
    const { kind } = row.now;
    if (kind === 'live' || kind === 'break') {
      const drives = kind === 'live' && (row.v.speedKmh ?? 0) >= 5 && row.v.heading !== undefined && (row.now.placeS ?? 0) <= LIVE_S;
      const name = `${row.v.plate} · ${row.v.driverName}`;
      return { ...pin, label: kind === 'break' ? `${name} · ${t('fleet.live.pinBreak')}` : name, ...(drives ? { heading: row.v.heading } : {}) };
    }
    const why = kind === 'away' ? t('fleet.live.pinAway') : kind === 'no_location' ? t('fleet.live.pinNoLocation') : null;
    return { ...pin, tone: 'quiet', ...(why ? { label: `${row.v.plate} · ${row.v.driverName} · ${why}` } : {}) };
  });
  return { pins, lines: map.lines };
}

export const liveMapApi = (sbg: SbgClient) => ({
  read: (did: string): Promise<Result<FleetLiveMap>> => sbg.request((c) => c.GET('/v1/sbg/fleet/managers/{did}/live-map', { params: { path: { did } } })),
});

export interface LiveMapRead {
  map: FleetLiveMap | null;
  error: SbgError | null;
  /** The server's clock now, by how long ago it said what it was. */
  clock: number;
  /** This computer has read nothing for a while: the map is how it was then, and no vehicle is called lost for it. */
  old: boolean;
  again: () => void;
}

/**
 * The live map, read while this screen is open and in front: at once when the live connection says a vehicle moved, and by itself in
 * between. A map in a tab nobody looks at is not read, and the drivers' phones slow down again.
 */
export function useLiveMap(sbg: SbgClient | null, did: string | undefined, stream: LiveState): LiveMapRead {
  const [read, setRead] = useState<{ map: FleetLiveMap; at: number } | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const moved = useLiveTick(MOVED);
  const running = useRef(false);

  const again = useCallback(() => {
    if (!sbg || !did || running.current) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    running.current = true;
    void liveMapApi(sbg)
      .read(did)
      .then((r) => {
        running.current = false;
        setError(r.error ?? null);
        if (!r.data) return;
        const at = Date.now();
        setRead({ map: r.data, at });
        setNow(at);
      });
  }, [sbg, did]);

  useEffect(again, [again, moved]);
  useEffect(() => {
    const every = setInterval(again, stream === 'live' ? READ_LIVE_MS : READ_ALONE_MS);
    const back = () => {
      if (document.visibilityState !== 'hidden') again();
    };
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(every);
      document.removeEventListener('visibilitychange', back);
    };
  }, [again, stream]);
  // "12 s ago" counts on between two reads.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const since = read ? Math.max(0, now - read.at) : 0;
  const old = since > OLD_MS;
  return { map: read?.map ?? null, error, clock: read ? Date.parse(read.map.now) + (old ? 0 : since) : now, old, again };
}
const MOVED = ['map', 'changed'] as const;
/** Two turns missed. */
const OLD_MS = 2 * READ_LIVE_MS + 10_000;
