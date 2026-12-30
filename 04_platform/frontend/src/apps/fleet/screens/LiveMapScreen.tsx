import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Icon, Listing, Note, PlaceMap, Pill, Sheet } from '../../../shared/ui';
import { formatDate, readerLocale, useT } from '../../../shared/i18n';
import type { SbgClient } from '../../../lib/sbg';
import { CallDriver } from './CallDriver';
import type { LiveState } from '../../../shared/live';
import { CAUSE_WORD, careApi, whereWords, type VehicleBreakdown } from '../../../shared/upkeep/care';
import { vehicleWord } from '../../driver/vehicle-words';
import { hazardWords, hoursLabel, stopDetail, vehicleDetail } from '../logic';
import { LIVE_ICON, LIVE_TONE, livePins, liveRows, liveWords, shiftsNow, speedWords, useLiveMap, type LiveRow } from '../liveMap';
import { cargoKey, cargoWords, doingNow } from '../driverNow';
import { AboardButton, Carries, DoingPill } from './DriverNow';
import { ManifestSheet } from '../../../shared/ui/ManifestSheet';
import type { AssignmentRow, DashboardView, DriverNow, DriverRow, HazardRow } from '../types';
import type { FleetActions } from '../useFleetApp';

/*
 * 2026-12-26 — THE LIVE MAP (liveMap.ts): every vehicle on a shift where it is now, on a screen of its own. It was a card at the foot of the
 * Fleet screen, read every 45 seconds. Tapped, a vehicle is followed: the map keeps it in the middle, and what an office asks next — how
 * it is known, the next stop, the hours left, the loads — stands under the map, never over it. At a desk the list is beside the map.
 */
export function LiveMapScreen({ sbg, did, dashboard, hazards, stream, onVehicles, drivers = [], assignments = [], manifest }: {
  sbg: SbgClient | null;
  did?: string;
  /** Its shifts, hours and loads, as the app read them. */
  dashboard: DashboardView | null;
  hazards: HazardRow[];
  /** Whether the live connection is open. */
  stream: LiveState;
  onVehicles: () => void;
  /** 2026-12-30 — what each driver is doing and carries, and what is aboard: as on Shifts and Drivers. */
  drivers?: DriverRow[];
  assignments?: AssignmentRow[];
  manifest?: Pick<FleetActions, 'vehicleManifest' | 'vehicleManifestCsv'>;
}) {
  const t = useT();
  const [aboardOf, setAboardOf] = useState<string | null>(null);
  const live = useLiveMap(sbg, did, stream);
  const [picked, setPicked] = useState<string | null>(null);
  const [follow, setFollow] = useState(false);
  const [frame, setFrame] = useState(0);
  const sessions = dashboard?.sessions.list ?? [];
  const cargo = dashboard?.cargo.items ?? [];
  // What is broken down now: read as the map is, so the map an office watches all day says it.
  const care = useMemo(() => (sbg ? careApi(sbg) : null), [sbg]);
  const [broken, setBroken] = useState<VehicleBreakdown[]>([]);
  useEffect(() => {
    if (!care || !did) return;
    void care.fleetBreakdowns(did).then((r) => {
      if (!r.error && r.data) setBroken(r.data);
    });
  }, [care, did, dashboard]);

  const vehicles = live.map?.vehicles ?? [];
  const rows = liveRows(vehicles, live.clock);
  // Drawn as a vehicle moves, and every ten seconds for what only grows older; the list under it counts by the second.
  const map = useMemo(() => livePins(rows, sessions, cargo, hazards, t, live.clock, broken), [live.map, dashboard, hazards, broken, Math.floor(live.clock / 10_000), t]);
  const now = shiftsNow(vehicles, sessions, live.clock);

  const chosen = picked?.startsWith('v:') ? (rows.find((r) => `v:${r.v.driverDid}` === picked) ?? null) : null;
  const hazard = picked?.startsWith('h:') ? (hazards.find((h) => `h:${h.constraintId}` === picked) ?? null) : null;
  const stop = picked?.startsWith('s:') ? stopDetail(picked.slice(2), now, cargo) : null;
  const downed = picked?.startsWith('b:') ? (broken.find((b) => b.vehicleId === picked.slice(2)) ?? null) : null;

  // A line belongs to its vehicle. A vehicle is followed; anything else only opens.
  const pick = (id: string) => {
    const want = id.startsWith('n:') ? `v:${id.slice(2)}` : id;
    setPicked(want);
    if (want.startsWith('v:')) setFollow(true);
  };
  const everyone = () => {
    setPicked(null);
    setFollow(false);
    setFrame((n) => n + 1);
  };

  if (live.map?.off) {
    return (
      <div class="scr">
        <Note tone="info" icon="block" title={t('fleet.live.off')} detail={t('fleet.live.offDetail')} />
      </div>
    );
  }
  const heard = rows.filter((r) => r.now.kind === 'live').length;
  const quiet = map.pins.some((p) => p.tone === 'quiet');
  const down = map.pins.filter((p) => p.tone === 'down').length;

  return (
    <div class="scr">
      {live.error && !live.old ? <ErrorNote error={live.error} onRetry={live.again} /> : null}
      {live.old ? <Note tone="warn" icon="offline" title={t('fleet.live.old', { time: live.map ? formatDate(live.map.now, { hour: '2-digit', minute: '2-digit' }) : '' })} detail={t('fleet.live.oldDetail')} /> : null}
      <div class="live">
        <div class="live__map">
          {/* Nobody on a shift and nothing broken down: no map of the whole world in its place. */}
          {live.map && !map.pins.length ? null : (
            <PlaceMap
              tall
              pins={map.pins}
              lines={map.lines}
              selectedId={picked}
              onPick={pick}
              frame={frame}
              follow={follow ? picked : null}
              onFollowEnd={() => setFollow(false)}
              label={t('fleet.live.aria', { count: vehicles.length, heard })}
            />
          )}
          {vehicles.length > 1 || picked ? (
            <div class="live__acts">
              {follow && chosen ? <Pill tone="ok" dot>{t('fleet.live.following', { plate: chosen.v.plate })}</Pill> : null}
              <Button variant="link" icon="grid" full={false} onClick={everyone}>
                {t('fleet.live.all')}
              </Button>
            </div>
          ) : null}
          {chosen ? (
            <Chosen
              row={chosen}
              doing={doingNow(drivers.find((x) => x.did === chosen.v.driverDid), assignments.find((a) => a.driverDid === chosen.v.driverDid), live.clock, dashboard?.hours?.limit)}
              clock={live.clock}
              onAboard={manifest ? () => setAboardOf(chosen.v.vehicleId) : undefined}
              sbg={sbg} dashboard={dashboard} sessions={now} broken={broken} followed={follow} onFollow={() => setFollow(true)} onClose={() => { setPicked(null); setFollow(false); }} />
          ) : null}
        </div>

        <div class="live__list">
          <Card title={t('fleet.live.listTitle')} aside={stream === 'connecting' ? <Pill tone="warn" dot>{t('fleet.live.connecting')}</Pill> : undefined}>
            {!live.map ? (
              <p class="hint">{t('fleet.live.reading')}</p>
            ) : rows.length === 0 ? (
              <p class="hint">{t('fleet.live.none')}</p>
            ) : (
              <Listing rows={rows} words={(r) => [r.v.plate, r.v.driverName, liveWords(r.now, t)]}>
                {(shown) => (
                  <div class="rows" role="list">
                    {shown.map((r) => (
                      <Row key={r.v.driverDid} row={r} on={chosen?.v.driverDid === r.v.driverDid} onPick={() => pick(`v:${r.v.driverDid}`)} />
                    ))}
                  </div>
                )}
              </Listing>
            )}
            <p class="hint">{t('fleet.live.only')}</p>
            <p class="hint">
              {[
                down ? t('fleet.map.keyBrokenDown', { count: down }) : '',
                quiet ? t('fleet.live.keyQuiet') : '',
                map.lines.length ? t('fleet.map.keyLines') : '',
                hazards.length ? t('fleet.map.keyHazards', { count: hazards.length }) : t('fleet.map.keyNoHazards'),
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          </Card>
        </div>
      </div>

      {aboardOf && manifest ? <ManifestSheet open onClose={() => setAboardOf(null)} fetchManifest={() => manifest.vehicleManifest(aboardOf)} fetchCsv={() => manifest.vehicleManifestCsv(aboardOf)} /> : null}

      {/* A stop: who is heading there and what each does there. A hazard: what was reported and how many agree. */}
      <Sheet open={Boolean(stop)} onClose={() => setPicked(null)} title={stop?.label ?? ''}>
        {stop ? (
          <>
            <p class="hint">{t('fleet.map.stopNote', { count: stop.vehicles.length })}</p>
            <div class="rows" role="list">
              {stop.vehicles.map((v) => (
                <button key={v.session.driverDid} type="button" class="row" role="listitem" onClick={() => pick(`v:${v.session.driverDid}`)}>
                  <span class="row__body">
                    <span class="row__t">
                      {v.session.plate} · {v.session.driverName}
                    </span>
                    <span class="row__s">{v.loads.map((l) => t(l.nextStop?.what === 'pickup' ? 'fleet.map.stopCollects' : 'fleet.map.stopDelivers', { ref: l.ref, kg: l.weightKg })).join(', ')}</span>
                  </span>
                </button>
              ))}
            </div>
            <Button variant="link" icon="close" onClick={() => setPicked(null)}>
              {t('common.close')}
            </Button>
          </>
        ) : null}
      </Sheet>
      <Sheet open={Boolean(hazard)} onClose={() => setPicked(null)} title={hazard ? hazardWords(hazard, t) : ''}>
        {hazard ? (
          <>
            <p class="t-body">{t('fleet.map.hazardReported', { day: formatDate(hazard.reportedAt), agree: hazard.confirmations })}</p>
            {hazard.status === 'disputed' ? <p class="hint">{t('fleet.map.hazardDisputedDetail', { count: hazard.refutations })}</p> : null}
            <p class="hint">{t('fleet.map.hazardBasis')}</p>
            <Button variant="link" icon="close" onClick={() => setPicked(null)}>
              {t('common.close')}
            </Button>
          </>
        ) : null}
      </Sheet>
      {/* A broken-down vehicle with nobody on shift in it: what happened, where, and the way to its upkeep. */}
      <Sheet open={Boolean(downed)} onClose={() => setPicked(null)} title={downed ? `${downed.plate} · ${t('fleet.map.brokenDown')}` : ''}>
        {downed ? (
          <>
            <p class="t-body">
              {t(CAUSE_WORD[downed.cause])}: “{downed.note}”
            </p>
            <p class="hint">{t('fleet.brk.reported', { who: downed.driverName ?? downed.reportedBy, when: formatDate(downed.reportedAt, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>
            <p class="hint">{whereWords(downed, t)}</p>
            <Button variant="outline" chevron={false} onClick={() => { setPicked(null); onVehicles(); }}>
              {t('fleet.map.downSheetOpen')}
            </Button>
            <Button variant="link" icon="close" onClick={() => setPicked(null)}>
              {t('common.close')}
            </Button>
          </>
        ) : null}
      </Sheet>
    </div>
  );
}

function Row({ row: { v, now }, on, onPick }: { row: LiveRow; on: boolean; onPick: () => void }) {
  const t = useT();
  const speed = speedWords(v, now, t);
  return (
    <div role="listitem">
      <button type="button" class={`row${on ? ' live__row--on' : ''}`} aria-pressed={on} onClick={onPick} data-live={now.kind}>
        <span class={`row__ic live__ic--${LIVE_TONE[now.kind]}`}>
          <Icon name={LIVE_ICON[now.kind]} size={24} />
        </span>
        <span class="row__body">
          <span class="row__t">
            {v.plate} · {v.driverName}
          </span>
          <span class="row__s">{liveWords(now, t)}</span>
        </span>
        {speed ? <span class="row__end">{speed}</span> : null}
      </button>
    </div>
  );
}

/** The vehicle chosen, under the map: how it is known where it is, then what an office asks next. */
function Chosen({ row: { v, now }, doing, clock, onAboard, sbg, dashboard, sessions, broken, followed, onFollow, onClose }: {
  row: LiveRow;
  doing: DriverNow | null;
  clock: number;
  onAboard?: () => void;
  sbg: SbgClient | null;
  dashboard: DashboardView | null;
  sessions: ReturnType<typeof shiftsNow>;
  broken: VehicleBreakdown[];
  followed: boolean;
  onFollow: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const d = vehicleDetail(v.driverDid, sessions, dashboard?.cargo.items ?? [], dashboard?.hours?.limit);
  const down = broken.find((b) => b.vehicleId === v.vehicleId && b.status === 'open');
  const speed = speedWords(v, now, t);
  const time = (iso: string) => formatDate(iso, { hour: '2-digit', minute: '2-digit' });
  return (
    <Card title={`${v.plate} · ${v.driverName}`}>
      <p class="t-body">
        {vehicleWord(v.vehicleClass, t)} · {liveWords(now, t)}
        {speed ? ` · ${speed}` : ''}
      </p>
      {/* A break is said with where they are, above; nothing new for now is said here. */}
      {doing?.state === 'nothing_new' ? <p><DoingPill doing={doing} clock={clock} /></p> : null}
      {v.from === 'tracker' ? <p class="hint">{t('fleet.live.tracker')}</p> : null}
      {(v.accuracyM ?? 0) > ROUGH_M ? <p class="hint">{t('fleet.live.rough', { m: v.accuracyM! })}</p> : null}
      {now.kind === 'away' ? <p class="hint">{t('fleet.live.awayWhy')}</p> : null}
      {now.kind === 'no_location' ? <p class="hint">{t('fleet.live.noLocationWhy')}</p> : null}
      {/* Broken down: what happened, first — the next stop below is where its loads were going, not where it is. */}
      {down ? (
        <p class="t-body row__s--danger">
          {t('fleet.map.brokenDown')} — {t(CAUSE_WORD[down.cause])}: “{down.note}”
        </p>
      ) : null}
      {d?.next ? <p class="t-body">{t(d.next.what === 'pickup' ? 'fleet.map.nextPickup' : 'fleet.map.nextDrop', { place: d.next.label })}</p> : null}
      {d ? (
        <p class="hint">
          {t('fleet.map.onDuty', { hours: hoursLabel(d.session.hoursOnDuty) })}
          {d.hoursLeft != null ? ` · ${t('fleet.map.hoursLeft', { hours: hoursLabel(d.hoursLeft) })}` : ''}
        </p>
      ) : null}
      {doing?.over ? <p class="hint hint--danger">{t('fleet.dash.overLimit', { limit: doing.limit ?? dashboard?.hours?.limit ?? 13 })}</p> : null}
      <Carries doing={doing} />
      {!d?.loads.length ? (
        <p class="hint">{t('fleet.map.noLoad')}</p>
      ) : (
        <ul class="rows">
          {d.loads.map((l, i) => (
            <li key={cargoKey(l, i)} class="row row--static">
              <span class="row__body">
                <span class="row__t">
                  {cargoWords(l, t).what} · {l.weightKg.toLocaleString(readerLocale())} kg
                </span>
                <span class="row__s">{cargoWords(l, t).where}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div class="linkcol">
        <CallDriver sbg={sbg} did={v.driverDid} name={v.driverName} />
        {onAboard ? <AboardButton onOpen={onAboard} /> : null}
        {v.trip ? (
          <a class="openmaps" href={v.trip.url} target="_blank" rel="noopener noreferrer">
            <Icon name="expand" size={20} />
            <span>{t('fleet.live.trip', { time: time(v.trip.at) })}</span>
          </a>
        ) : null}
        {!followed && v.location ? (
          <Button variant="link" icon="pin" onClick={onFollow}>
            {t('fleet.live.follow')}
          </Button>
        ) : null}
        <Button variant="link" icon="close" onClick={onClose}>
          {t('common.close')}
        </Button>
      </div>
    </Card>
  );
}
/** A phone less sure of its place than this: said beside it. */
const ROUGH_M = 200;
