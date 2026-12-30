import type { FleetService } from './fleet.service';
import type { Assignment } from './fleet.types';
import { breakNow, dayStartOf } from './shift-breaks';
import type { VehicleManifestService } from './vehicle-manifest.service';
import type { ManifestRoom } from './vehicle-manifest.types';

/**
 * 2026-12-30 — WHAT EACH OF A FLEET'S DRIVERS IS DOING NOW, for its office (the owner: "make sure loads/onduty/ resting/ etc are displayed
 * properly in the fleet app since some of this data comes from the driver app").
 *
 * Every driver read "active", on a shift or asleep: that word is their standing with us. What they do comes from their own app — a shift
 * begun, a break, "no new offers", the shift ended and the rest it owes — and was said on one screen, or none. It is worked out here once:
 *   working      on a shift
 *   break        on a break within it, until `until`: nothing rings on their phone
 *   nothing_new  on a shift, and they said they take nothing new, until `until`
 *   resting      off shift after a working day: no shift can start before `until`
 *   off          off shift, free to start
 * It is a fact for whoever plans the day, never a score. What keeps a driver off the road (papers, a staff stop) is said by its own line.
 */
export type DriverNowState = 'working' | 'break' | 'nothing_new' | 'resting' | 'off';

export interface DriverNow {
  state: DriverNowState;
  /** When the break, the rest or the time without new work ends. */
  until?: string;
  /** The vehicle of the shift running. */
  vehicleId?: string;
  startedAt?: string;
  /** When this working day began: the shift's start, or the end of the last rest taken on it. The hours are counted from here. */
  dayFrom?: string;
  /** The most hours in one shift, where they work. */
  limit?: number;
  /** Past the shift's hours, or the week's: what is aboard is delivered, nothing new is taken on. */
  over?: boolean;
  /** How many things are aboard and still to collect, and the room left. */
  carrying?: { aboard: number; toCollect: number; room: ManifestRoom };
}

/** How far back an ended shift may still owe a rest: longer than any weekly rest a country can ask. */
const LOOKS_BACK_MS = 7 * 24 * 3_600_000;

type Shifts = Pick<FleetService, 'list' | 'takesNew' | 'acceptingWork' | 'hoursRuleOf' | 'overHours' | 'restUntil'>;

/** What each of these drivers is doing at `now`. One pass over the shifts, however many drivers are asked for. */
export function driversNow(fleet: Shifts, manifests: Pick<VehicleManifestService, 'carrying'> | undefined, dids: readonly string[], now: number = Date.now()): Map<string, DriverNow> {
  const asked = new Set(dids);
  const running = new Map<string, Assignment>();
  const lately = new Set<string>();
  for (const a of fleet.list()) {
    if (!asked.has(a.driverDid)) continue;
    if (a.status === 'active') running.set(a.driverDid, a);
    else if (a.endedAt && now - Date.parse(a.endedAt) < LOOKS_BACK_MS) lately.add(a.driverDid);
  }
  return new Map(
    dids.map((did): [string, DriverNow] => {
      const shift = running.get(did);
      if (!shift) {
        const until = lately.has(did) ? fleet.restUntil(did, now) : undefined;
        return [did, until ? { state: 'resting', until } : { state: 'off' }];
      }
      const pause = breakNow(shift.breaks, now);
      // Their own word only: kept from new work by a paper or a stop is said by its own line, with why.
      const silent = !pause && fleet.takesNew(did, now) && !fleet.acceptingWork(did, now);
      const carrying = manifests?.carrying(did);
      return [
        did,
        {
          state: pause ? 'break' : silent ? 'nothing_new' : 'working',
          ...(pause ? { until: pause.until } : silent && shift.snoozedUntil ? { until: shift.snoozedUntil } : {}),
          vehicleId: shift.vehicleId,
          startedAt: shift.startedAt,
          dayFrom: dayStartOf(shift),
          limit: fleet.hoursRuleOf(did).shiftHours,
          ...(fleet.overHours(did, now) ? { over: true } : {}),
          ...(carrying ? { carrying } : {}),
        },
      ];
    }),
  );
}
