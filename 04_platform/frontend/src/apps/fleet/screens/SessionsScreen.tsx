import { ManifestSheet } from '../../../shared/ui/ManifestSheet';
import { useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Listing, Note, Pill, ReadAloud } from '../../../shared/ui';
import { formatDate, useT } from '../../../shared/i18n';
import { doingNow, doingWords, untilWords } from '../driverNow';
import { corridorState, freeDrivers, freeVehicles, hoursLabel, roadOf, shiftHours, shortDid, usableCorridors } from '../logic';
import type { AssignmentRow, CorridorRow, DriverNow, DriverRow } from '../types';
import { vehicleWord } from '../../driver/vehicle-words';
import type { FleetActions, FleetState } from '../useFleetApp';
import type { SbgClient } from '../../../lib/sbg';
import { CallDriver } from './CallDriver';
import { AboardButton, Carries, DoingPill, DriverPill, useClock } from './DriverNow';

export interface SessionsScreenProps {
  state: FleetState;
  actions: FleetActions;
  sbg?: SbgClient | null;
}

/**
 * Who is on shift, and which vehicle each driver takes. A DRIVER STARTS THEIR OWN SHIFT — with their PIN — because
 * the driver is responsible for the load: this screen used to couple on their behalf, which put a shift, and
 * whatever was loaded next, on the name of somebody who might not be there. The office still decides the vehicle
 * (it heads the driver's list and they are told), puts a running shift on a corridor, and ends a shift.
 *
 * THE CORRIDOR IS THE FIELD THAT MISLED PEOPLE. It was labelled "(optional)", which is true when the
 * shift starts and false by the time that driver pulls up at a shop counter: the handover refuses
 * outright without a corridor, and it refuses on the SHOPKEEPER's screen, about something only a manager
 * can fix. So the field now says what leaving it empty COSTS, a shift already running can be put on a
 * corridor without ending it, and when the network has published none the screen says that rather than
 * offering an empty list a manager has no way to fill.
 */
export function SessionsScreen({ state, actions, sbg = null }: SessionsScreenProps) {
  // 2026-11-24 — the vehicle whose manifest is open (corridor compliance, slice 2).
  const [aboardOf, setAboardOf] = useState<string | null>(null);
  const t = useT();
  const clock = useClock();
  const f = state.cForm;
  const limit = state.dashboard?.hours?.limit;
  const drivers = freeDrivers(state.drivers, state.assignments);
  // 2026-12-30 — whoever is not on a shift, and what they are doing: resting until a time, or free to start. Chosen while resting: said, not refused.
  const working = new Set(state.assignments.map((a) => a.driverDid));
  const others = state.drivers.filter((d) => !working.has(d.did));
  const resting = (d: DriverRow | undefined): DriverNow | null => {
    const doing = d ? doingNow(d, undefined, clock) : null;
    return doing?.state === 'resting' ? doing : null;
  };
  const chosen = drivers.find((d) => d.did === f.driverDid);
  const chosenRests = resting(chosen);
  const classesOf = (d: DriverRow) => (d.licence?.classes ?? []).map((c) => vehicleWord(c, t)).join(', ');
  const vehicles = freeVehicles(state.vehicles, state.assignments);
  // Only live corridors this fleet may run are offered: the network's, and our own published lines. A blocked
  // one is still shown on a shift already on it — that is a warning — but never something to newly choose,
  // and neither is another fleet's line or our own proposal still waiting for the network.
  const live = usableCorridors(state.corridors, state.manager?.did);

  return (
    <div class="scr">
      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} showDetail={state.error.code === 'CANNOT_COUPLE' || state.error.code === 'HOURS_EXCEEDED'} /> : null}

      <Card title={t('fleet.sessions.coupleTitle')}>
        <p class="card__note">{t('fleet.sessions.coupleNote')}</p>
        <div class="field">
          <label class="field__label" for="c-driver">
            {t('fleet.sessions.driver')}
          </label>
          <select id="c-driver" class="select" value={f.driverDid} onChange={(e) => actions.setCForm({ driverDid: e.currentTarget.value })}>
            <option value="">{t('fleet.sessions.pickDriver')}</option>
            {drivers.map((d) => (
              <option key={d.did} value={d.did}>
                {[`${d.displayName} (${classesOf(d) || t('fleet.sessions.anyClass')})`, ...(resting(d) ? [doingWords(resting(d)!, t, clock)] : [])].join(' — ')}
              </option>
            ))}
          </select>
          {chosen && chosenRests?.until ? <Note tone="info" icon="clock" title={doingWords(chosenRests, t, clock)} detail={t('fleet.now.restHint', { name: chosen.displayName, time: untilWords(chosenRests.until, clock) })} /> : null}
        </div>
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="c-vehicle">
            {t('fleet.sessions.vehicle')}
          </label>
          <select id="c-vehicle" class="select" value={f.vehicleId} onChange={(e) => actions.setCForm({ vehicleId: e.currentTarget.value })}>
            <option value="">{t('fleet.sessions.pickVehicle')}</option>
            {vehicles.map((v) => (
              <option key={v.vehicleId} value={v.vehicleId}>
                {`${v.plate} · ${vehicleWord(v.vehicleClass, t)} · ${v.capacityKg} kg`}
              </option>
            ))}
          </select>
        </div>
        <div style="margin-top:14px">
          <Button chevron={false} onClick={() => void actions.couple()} disabled={!f.driverDid || !f.vehicleId} busy={state.busy === 'couple'}>
            {t('fleet.sessions.coupleCta')}
          </Button>
        </div>
      </Card>

      <Card title={t('fleet.sessions.onDutyTitle', { count: state.assignments.length })}>
        {state.assignments.length === 0 ? (
          <p class="hint">{t('fleet.sessions.noDrivers')}</p>
        ) : (
          <Listing
            rows={state.assignments}
            words={(a) => {
              const d = state.drivers.find((x) => x.did === a.driverDid);
              const v = state.vehicles.find((x) => x.vehicleId === a.vehicleId);
              const doing = doingNow(d, a, clock, limit);
              return [d?.displayName, v?.plate, v ? vehicleWord(v.vehicleClass, t) : null, doing ? doingWords(doing, t, clock) : null];
            }}
          >
            {(shown) => (
          <div class="rows" role="list">
            {shown.map((a) => {
              const d = state.drivers.find((x) => x.did === a.driverDid);
              const v = state.vehicles.find((x) => x.vehicleId === a.vehicleId);
              // 2026-12-30 — one answer on every screen (driverNow.ts): the hours are counted since the last rest taken on the shift, as the server does.
              const doing = doingNow(d, a, clock, limit);
              return (
                <div key={a.assignmentId} class="sess" role="listitem">
                  <div class="row row--static">
                    <span class="row__body">
                      <span class="row__t">{d?.displayName ?? shortDid(a.driverDid)}</span>
                      <span class="row__s">{v ? `${v.plate} · ${vehicleWord(v.vehicleClass, t)}` : shortDid(a.vehicleId)}</span>
                      <span class="row__s">{t('fleet.now.since', { time: untilWords(a.startedAt, clock), hours: hoursLabel(shiftHours(doing?.dayFrom ?? a.startedAt, clock)) })}</span>
                      <Carries doing={doing} />
                      <span class="row__pills">
                        {/* On shift, on a break and until when (nothing rings on their phone until it ends), or nothing new for now. */}
                        {doing ? <DoingPill doing={doing} clock={clock} /> : null}
                        {/* FP8 — the office's own clock on the shift, against the server's limit. */}
                        {doing?.over ? <Pill tone="danger">{t('fleet.sessions.overLimit')}</Pill> : null}
                        <CorridorTag assignment={a} corridors={state.corridors} />
                        {/* 2026-12-22 — the road they said, or where they arrived and when (the Driver app's arrival card). */}
                        <RoadPill road={roadOf(a)} />
                      </span>
                    </span>
                    <span class="row__end">
                      <CallDriver sbg={sbg} did={a.driverDid} name={d?.displayName} />
                      {/* FP5 — from the shift to the market: this driver, this vehicle, what they could take. */}
                      <Button variant="link" icon="search" full={false} onClick={() => actions.openDispatch(a.driverDid)}>
                        {t('fleet.dispatch.findLoad')}
                      </Button>
                      <AboardButton onOpen={() => setAboardOf(a.vehicleId)} />
                      <Button variant="link" icon="power" full={false} danger busy={state.busy === `uncouple:${a.driverDid}`} onClick={() => void actions.uncouple(a.driverDid)}>
                        {t('fleet.sessions.endSession')}
                      </Button>
                    </span>
                  </div>
                  <CorridorPicker assignment={a} corridors={live} state={state} actions={actions} />
                </div>
              );
            })}
          </div>
            )}
          </Listing>
        )}
        {aboardOf ? <ManifestSheet open onClose={() => setAboardOf(null)} fetchManifest={() => actions.vehicleManifest(aboardOf)} fetchCsv={() => actions.vehicleManifestCsv(aboardOf)} /> : null}
      </Card>

      {/* 2026-12-30 — whoever is not on a shift: a rest ends by itself, and an office planning tomorrow asks this first. */}
      {others.length ? (
        <Card title={t('fleet.now.offTitle', { count: others.length })}>
          <Listing rows={others} words={(d) => [d.displayName, classesOf(d)]}>
            {(shown) => (
              <div class="rows" role="list">
                {shown.map((d) => (
                  <div key={d.did} class="row row--static" role="listitem">
                    <span class="row__body">
                      <span class="row__t">{d.displayName}</span>
                      {classesOf(d) ? <span class="row__s">{classesOf(d)}</span> : null}
                    </span>
                    <span class="row__end">
                      <DriverPill d={d} doing={doingNow(d, undefined, clock)} clock={clock} />
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Listing>
        </Card>
      ) : null}

      <div class="scr__foot">
        <ReadAloud
          text={() => t('fleet.sessions.aloud', { sessions: state.assignments.length, drivers: drivers.length, vehicles: vehicles.length })}
          label={t('fleet.readAloud')}
        />
      </div>
    </div>
  );
}

/** The corridor a running shift is on — as a state, never as a blank. */
function CorridorTag({ assignment, corridors }: { assignment: AssignmentRow; corridors: CorridorRow[] }) {
  const t = useT();
  const st = corridorState(assignment, corridors);
  // Not "no corridor" — what having none MEANS for this driver's day.
  if (st.kind === 'none') return <Pill tone="warn">{t('fleet.sessions.noCorridorWarn')}</Pill>;
  if (st.kind === 'blocked') return <Pill tone="warn">{t('fleet.sessions.corridorBlocked', { name: st.name })}</Pill>;
  if (st.kind === 'gone') return <Pill tone="warn">{t('fleet.sessions.corridorGone', { name: st.name })}</Pill>;
  return <Pill tone="ok">{st.name}</Pill>;
}

/**
 * Put this shift on a corridor, or move it to another one — without ending the shift.
 *
 * Two steps on purpose, pick then press: a select that acted on change would let one mis-tap move a
 * driver onto a different bus route in the middle of their day. Ending and re-coupling was the only
 * repair before this, and it costs the driver everything that lives on the coupling — their snooze,
 * their declared road, the work they have already claimed.
 */
function CorridorPicker({
  assignment,
  corridors,
  state,
  actions,
}: {
  assignment: AssignmentRow;
  corridors: CorridorRow[];
  state: FleetState;
  actions: FleetActions;
}) {
  const t = useT();
  const [pick, setPick] = useState('');
  // Nothing to choose from is not a control, it is a dead select. The couple form above says why.
  if (corridors.length === 0) return null;

  const chosen = pick || assignment.corridorId || '';
  const unchanged = chosen === (assignment.corridorId ?? '');
  const id = `sess-cor-${assignment.assignmentId}`;

  return (
    <div class="sess__cor">
      <label class="sr-only" for={id}>
        {t('fleet.sessions.putOnCorridor')}
      </label>
      <select id={id} class="select" value={chosen} onChange={(e) => setPick(e.currentTarget.value)}>
        <option value="">{t('fleet.sessions.putOnCorridor')}</option>
        {corridors.map((c) => (
          <option key={c.corridorId} value={c.corridorId}>
            {`${c.name} (${c.originZone} → ${c.destZone})`}
          </option>
        ))}
      </select>
      <Button
        chevron={false}
        full={false}
        variant="outline"
        disabled={unchanged || !chosen}
        busy={state.busy === `corridor:${assignment.driverDid}`}
        onClick={() => void actions.assignCorridor(assignment.driverDid, chosen)}
      >
        {t('fleet.sessions.setCorridor')}
      </Button>
    </div>
  );
}

function RoadPill({ road }: { road: ReturnType<typeof roadOf> }) {
  const t = useT();
  if (!road) return null;
  if ('heading' in road) return <Pill tone="idle">{t('fleet.sessions.heading', { place: road.heading })}</Pill>;
  return (
    <Pill tone="ok" dot>
      {t('fleet.sessions.arrived', { place: road.arrived, time: formatDate(road.at, { timeStyle: 'short' }) })}
    </Pill>
  );
}
