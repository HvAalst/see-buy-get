import { useEffect, useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Icon, Listing, Note, OpenInMaps, Pill, Sheet, Stepper } from '../../../shared/ui';
import { PlacePicker, type PlaceNote } from '../../../shared/ui/PlacePicker';
import type { SbgError } from '../../../lib/sbg';
import { useT, type Translate } from '../../../shared/i18n';
import { pinAfterRename, type GeoPoint, type PinSource } from '../../../shared/geo';
import { canLocate, herePosition } from '../../../shared/position';
import { cash } from '../../../shared/money';
import { mapsFindUrl } from '../../../shared/maps';
import { MAX_WORK_RADIUS_KM, minEarnFilter } from '../logic';
import { draftOf, hasWayBack, nextWords, phoneZone, routeBody, routeTitle, tripDaysWords, wayBackOf, type SavedTrip } from '../trips';
import type { DriverActions, DriverState } from '../useDriverApp';

/*
 * 2026-12-03 — MY ROUTES: ONE LIST, LIKE CONTACTS (the owner, after signing in as a driver: "Starting from gives a dropdown
 * with an option; Somewhere else (? but where) and Choose a place, but that doesn't trigger anything. In my opinion it should
 * (like a contact page) open a list with routes and a clear + Add new route. That opens a new slide up with a route name,
 * starting point input field which is by default the actual current location (Use my location). Heading to 'Choose a place'
 * again triggers nothing and can be omitted. Just the 'Find it on the map' btn is enough. And a CTA Save this route. Next
 * time they can just choose that route from their current location to a saved destination").
 *
 * So: the two drop-down lists are gone. A route is saved once — what it is called, found on the map, starting where the phone
 * is unless the driver says otherwise — and on a shift one tap on it sets the road. It is the same list as the saved trips:
 * a route with days and a time is a trip, rung like an alarm; one without is only there to be chosen. What can be done to a
 * route sits behind one button on its row, in a sheet of its own, where it was seven links under every row.
 *
 * 2026-12-03, later — "LOADS NEAR ME" IS THE FIRST ROW (the owner: "Nr 2 check also the radius of near me. It doesn't look
 * like an actionable km in/decreaser"). The screen had a switch, "On my route" / "Near me", that changed everything under
 * it; near me is now one more way to go, first in the list, and how far it looks sits in its own sheet with two large
 * buttons — the old ones were styled only in another app's stylesheet, and in this one were bare "−" and "+" signs. The
 * least a load must pay is a route's own, as it is near me, where it was one box under the list for every route.
 */

/** The phone's own date (YYYY-MM-DD). */
function todayHere(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Where you are → Nakuru market": a route in a line. One that starts where the phone is says so, never where it was saved. */
export function routeLine(trip: Pick<SavedTrip, 'from' | 'to' | 'fromHere'>, t: Translate): string {
  return t('driver.home.legLine', { from: trip.fromHere ? t('driver.routes.here') : trip.from.label, to: trip.to.label });
}

/** "05:30 · Mon–Sat · next tomorrow at 05:30" — nothing for a route with no days. */
export function timesLine(trip: SavedTrip, today: string, t: Translate): string | null {
  if (!trip.days.length || !trip.startTime) return null;
  const next = nextWords(trip.next, today, t, 'driver.trips');
  const line = t('driver.trips.line', { time: trip.startTime, days: tripDaysWords(trip.days, t, 'driver.trips') });
  return trip.paused ? `${line} · ${t('driver.trips.paused')}` : next ? `${line} · ${t('driver.trips.next', { when: next })}` : line;
}

/** What a placed (or unplaced) end means here: whether loads can be matched to it at all. */
function roadNote(t: Translate, note: PlaceNote): string {
  switch (note.kind) {
    case 'notFound':
      return t('driver.route.geoNotFound');
    case 'pinned':
      return t('driver.route.pinned');
    case 'found':
      return note.confidence === 'exact' ? t('driver.route.geoExact', { where: note.where }) : note.confidence === 'approx' ? t('driver.route.geoApprox', { where: note.where }) : t('driver.route.geoGuess');
    default:
      return t('driver.route.noPin');
  }
}

/** "Only loads paying at least KES 2,000": the least a load must pay, where one was set. */
export function earnLine(amount: number | undefined, currency: string | undefined, t: Translate): string | null {
  return amount && amount > 0 ? t('driver.routes.earnLine', { amount: cash(amount, currency) }) : null;
}

type Open = null | { kind: 'add' | 'near' } | { kind: 'card' | 'change' | 'times' | 'back' | 'earn'; tripId: string };

/** What "going" is held as while "Loads near me" asks the phone and the server. */
const NEAR = 'near';

/**
 * The list, on the start screen and under "Find work". On a shift a tap on a route goes on it; off shift there is no shift
 * to put a road on, so the tap opens the route to read and change. Sheets are held here, above the rows, by the route's id:
 * a sheet is drawn outside its row, and it shows the route as the list now has it.
 */
export function RoutesList({ state, actions, onShift }: { state: DriverState; actions: DriverActions; onShift: boolean }) {
  const t = useT();
  useEffect(() => {
    void actions.loadTrips();
  }, []);
  const trips = state.trips ?? [];
  const [open, setOpen] = useState<Open>(null);
  const [going, setGoing] = useState<string | null>(null);
  const today = todayHere();
  const busy = state.busy !== null || going !== null;
  const shown = open && 'tripId' in open ? (trips.find((x) => x.tripId === open.tripId) ?? null) : null;
  const close = () => setOpen(null);
  const go = async (trip: SavedTrip) => {
    setOpen(null);
    setGoing(trip.tripId);
    await actions.goTrip(trip);
    setGoing(null);
  };
  const goNear = async () => {
    setOpen(null);
    setGoing(NEAR);
    await actions.findNearby();
    setGoing(null);
  };
  /** The way back of a route with days asks its time; of one without, it is saved as it stands. */
  const back = async (trip: SavedTrip) => {
    if (trip.days.length) return setOpen({ kind: 'back', tripId: trip.tripId });
    const body = routeBody(wayBackOf(trip));
    setOpen(null);
    if (body) await actions.saveTrip(body);
  };
  return (
    <Card title={t('driver.routes.title')}>
      <div class="parts" data-routes>
        <p class="card__note">{t(onShift ? 'driver.routes.lede' : 'driver.routes.ledeOff')}</p>
        {state.tripsError ? <ErrorNote error={state.tripsError} onRetry={() => void actions.loadTrips()} /> : null}
        <Button variant="outline" chevron={false} onClick={() => setOpen({ kind: 'add' })}>
          <span class="routes__add">
            <Icon name="plus" size={20} /> {t('driver.routes.add')}
          </span>
        </Button>
        {/* Always first, and never searched for: a rider's whole day, and a driver's wait in town. */}
        <div class="rows routes__rows" role="list">
          <NearRow state={state} onShift={onShift} busy={busy} going={going === NEAR} onGo={() => void goNear()} onOpen={() => setOpen({ kind: 'near' })} />
        </div>
        {state.trips === null && !state.tripsError ? (
          <p class="hint" role="status">
            {t('common.loading')}
          </p>
        ) : null}
        {state.trips !== null && trips.length === 0 ? <p class="card__note">{t('driver.routes.none')}</p> : null}
        {/* No list drawn with nothing in it: an empty one is a pair of lines on the screen. */}
        {trips.length ? (
          <Listing rows={trips} words={(trip) => [trip.name, trip.from.label, trip.to.label, trip.startTime]}>
            {(rows) => (
              <div class="rows routes__rows" role="list">
                {rows.map((trip) => (
                  <RouteRow key={trip.tripId} trip={trip} currency={state.session.currency} onShift={onShift} today={today} busy={busy} going={going === trip.tripId} onGo={() => void go(trip)} onOpen={() => setOpen({ kind: 'card', tripId: trip.tripId })} />
                ))}
              </div>
            )}
          </Listing>
        ) : null}
      </div>
      {open?.kind === 'near' ? <NearSheet state={state} actions={actions} onShift={onShift} onClose={close} onGo={() => void goNear()} /> : null}
      {open?.kind === 'add' ? <RouteSheet onClose={close} actions={actions} goes={onShift} onSaved={(trip) => (onShift ? void go(trip) : undefined)} /> : null}
      {shown && open?.kind === 'card' ? (
        <RouteCard
          trip={shown}
          all={trips}
          state={state}
          actions={actions}
          onShift={onShift}
          today={today}
          busy={busy}
          onClose={close}
          onGo={() => void go(shown)}
          onChange={() => setOpen({ kind: 'change', tripId: shown.tripId })}
          onTimes={() => setOpen({ kind: 'times', tripId: shown.tripId })}
          onEarn={() => setOpen({ kind: 'earn', tripId: shown.tripId })}
          onBack={() => void back(shown)}
        />
      ) : null}
      {shown && open?.kind === 'earn' ? (
        <EarnSheet
          trip={shown}
          onClose={close}
          onSave={(minEarn) => {
            const body = routeBody({ ...draftOf(shown), minEarn });
            return body ? actions.changeTrip(shown, body) : Promise.resolve(null);
          }}
        />
      ) : null}
      {shown && open?.kind === 'change' ? <RouteSheet onClose={close} actions={actions} trip={shown} goes={false} /> : null}
      {shown && open?.kind === 'times' ? (
        <TimesSheet
          title={t('driver.routes.timesTitle')}
          line={routeLine(shown, t)}
          days={shown.days}
          time={shown.startTime ?? '05:30'}
          mayBeNone
          onClose={close}
          onSave={(days, time) => {
            const body = routeBody({ ...draftOf(shown), days, startTime: time, zone: shown.zone ?? phoneZone() });
            return body ? actions.changeTrip(shown, body) : Promise.resolve(null);
          }}
        />
      ) : null}
      {shown && open?.kind === 'back' ? (
        <TimesSheet
          title={t('driver.trips.addBack')}
          line={t('driver.home.legLine', { from: shown.to.label, to: shown.from.label })}
          days={shown.days}
          time="16:00"
          onClose={close}
          onSave={async (days, time) => {
            const body = routeBody({ ...wayBackOf(shown, time), days });
            return body ? ((await actions.saveTrip(body)).failed ?? null) : null;
          }}
        />
      ) : null}
    </Card>
  );
}

/**
 * "Loads near me": no place to name — here, and how far. On a shift one tap looks; the pencil opens how far it looks and
 * the least a load must pay. Off a shift the row opens them, to be set before the shift.
 */
function NearRow({ state, onShift, busy, going, onGo, onOpen }: { state: DriverState; onShift: boolean; busy: boolean; going: boolean; onGo: () => void; onOpen: () => void }) {
  const t = useT();
  const earn = earnLine(minEarnFilter(state.form.minEarn), state.session.currency, t);
  return (
    <div class="routerow" role="listitem" data-near>
      <button type="button" class="row routerow__main" data-near-main disabled={busy} aria-busy={going ? 'true' : undefined} onClick={onShift ? onGo : onOpen}>
        <span class="row__ic">
          <Icon name="pin" size={24} />
        </span>
        <span class="row__body">
          <span class="row__t">{t('driver.routes.nearTitle')}</span>
          <span class="row__s">{going ? t('driver.route.locating') : t('driver.routes.nearLine', { km: state.form.radiusKm })}</span>
          {earn ? <span class="row__meta">{earn}</span> : null}
        </span>
        <span class="row__end">
          <Icon name={onShift ? 'chevronRight' : 'edit'} size={20} />
        </span>
      </button>
      {onShift ? (
        <button type="button" class="routerow__more" data-near-more disabled={busy} aria-label={t('driver.routes.nearMoreAria')} onClick={onOpen}>
          <Icon name="edit" size={22} />
        </button>
      ) : null}
    </div>
  );
}

/**
 * How far: the shared two-button control (shared/ui/Stepper), the distance said as it changes. Kept the moment it
 * changes — there is nothing to save, and nothing lost by closing the sheet.
 */
export function KmStepper({ km, onChange }: { km: number; onChange: (km: number) => void }) {
  const t = useT();
  return (
    <Stepper
      id="near-km"
      label={t('driver.route.radiusLabel')}
      value={km}
      min={1}
      max={MAX_WORK_RADIUS_KM}
      onChange={onChange}
      lessLabel={t('driver.route.radiusLess')}
      moreLabel={t('driver.route.radiusMore')}
      said={(n) => t('driver.route.radiusValue', { km: n })}
      hint={t('driver.routes.kmRange', { max: MAX_WORK_RADIUS_KM })}
    />
  );
}

/** "Only freight paying at least": one box, near me and on a route alike. Blank: every load. */
function EarnField({ id, value, hint, onInput }: { id: string; value: string; hint: string; onInput: (raw: string) => void }) {
  const t = useT();
  return (
    <div class="field">
      <label class="field__label" for={id}>
        {t('driver.route.minEarnLabel')}
      </label>
      <input id={id} class="input" type="number" inputMode="decimal" min="0" step="1" placeholder={t('driver.route.minEarnPlaceholder')} value={value} onInput={(e) => onInput(e.currentTarget.value)} />
      <span class="hint">{hint}</span>
    </div>
  );
}

/** "Loads near me", opened: how far it looks and the least a load must pay — both kept as they change. */
function NearSheet({ state, actions, onShift, onClose, onGo }: { state: DriverState; actions: DriverActions; onShift: boolean; onClose: () => void; onGo: () => void }) {
  const t = useT();
  return (
    <Sheet open onClose={onClose} title={t('driver.routes.nearTitle')}>
      <div class="parts" data-near-sheet>
        <KmStepper km={state.form.radiusKm} onChange={actions.setRadius} />
        <p class="card__note">{t('driver.route.radiusNote')}</p>
        <EarnField id="near-earn" value={state.form.minEarn} hint={t('driver.routes.nearEarnHint')} onInput={actions.setNearEarn} />
        {onShift ? (
          <Button chevron={false} busy={state.busy === 'suggest'} onClick={onGo}>
            {t('driver.route.findNear')}
          </Button>
        ) : (
          <p class="card__note">{t('driver.routes.nearOffShift')}</p>
        )}
        <Button variant="link" onClick={onClose}>
          {t('common.done')}
        </Button>
      </div>
    </Sheet>
  );
}

/** The least a load must pay on one route: saved on the route, so the market run and the long haul each keep their own. */
function EarnSheet({ trip, onClose, onSave }: { trip: SavedTrip; onClose: () => void; onSave: (minEarn: number | undefined) => Promise<SbgError | null> }) {
  const t = useT();
  const [raw, setRaw] = useState(trip.minEarn ? String(trip.minEarn) : '');
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const amount = minEarnFilter(raw);
  const save = async () => {
    setBusy(true);
    const failed = await onSave(amount);
    setBusy(false);
    if (failed) return setError(failed);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={t('driver.routes.earnTitle')}>
      <div class="parts" data-route-earn>
        <p class="t-body">{routeLine(trip, t)}</p>
        {error ? <ErrorNote error={error} /> : null}
        <EarnField id="route-earn" value={raw} hint={t('driver.routes.earnHint')} onInput={setRaw} />
        <Button chevron={false} busy={busy} onClick={() => void save()}>
          {amount ? t('driver.trips.saveGo') : t('driver.routes.earnAny')}
        </Button>
        <Button variant="link" onClick={onClose}>
          {t('driver.trips.keep')}
        </Button>
      </div>
    </Sheet>
  );
}

function RouteRow({ trip, currency, onShift, today, busy, going, onGo, onOpen }: { trip: SavedTrip; currency?: string; onShift: boolean; today: string; busy: boolean; going: boolean; onGo: () => void; onOpen: () => void }) {
  const t = useT();
  const title = routeTitle(trip);
  const times = timesLine(trip, today, t);
  const earn = earnLine(trip.minEarn, currency, t);
  return (
    <div class="routerow" role="listitem" data-route={trip.tripId}>
      <button type="button" class="row routerow__main" data-route-main disabled={busy} aria-busy={going ? 'true' : undefined} onClick={onShift ? onGo : onOpen}>
        <span class="row__ic">
          <Icon name="route" size={24} />
        </span>
        <span class="row__body">
          <span class="row__t">{title}</span>
          {/* While the phone is asked where it is, the row says so: the tap was taken, and the wait is the phone's. */}
          <span class="row__s">{going && trip.fromHere ? t('driver.route.locating') : routeLine(trip, t)}</span>
          {times ? <span class="row__meta">{times}</span> : null}
          {earn ? <span class="row__meta">{earn}</span> : null}
          {trip.mine ? null : <span class="row__meta">{t('driver.trips.byFleet')}</span>}
        </span>
        <span class="row__end">
          <Icon name={onShift ? 'chevronRight' : 'edit'} size={20} />
        </span>
      </button>
      {onShift ? (
        <button type="button" class="routerow__more" data-route-more disabled={busy} aria-label={t('driver.routes.moreAria', { name: title })} onClick={onOpen}>
          <Icon name="edit" size={22} />
        </button>
      ) : null}
    </div>
  );
}

/** One route, opened: what it is, the way there, and everything that can be done to it — in a sheet, not under its row. */
function RouteCard({
  trip,
  all,
  state,
  actions,
  onShift,
  today,
  busy,
  onClose,
  onGo,
  onChange,
  onTimes,
  onEarn,
  onBack,
}: {
  trip: SavedTrip;
  all: readonly SavedTrip[];
  state: DriverState;
  actions: DriverActions;
  onShift: boolean;
  today: string;
  busy: boolean;
  onClose: () => void;
  onGo: () => void;
  onChange: () => void;
  onTimes: () => void;
  onEarn: () => void;
  onBack: () => void;
}) {
  const t = useT();
  // The days and times of a fleet's driver are their fleet's to set: a route of their own has none to give.
  const fleetDriver = Boolean(state.driver?.managerDid);
  const times = timesLine(trip, today, t);
  const earn = earnLine(trip.minEarn, state.session.currency, t);
  return (
    <Sheet open onClose={onClose} title={routeTitle(trip)}>
      <div class="parts" data-route-card={trip.tripId}>
        <p class="t-body">{routeLine(trip, t)}</p>
        {times ? <p class="card__note">{times}</p> : null}
        {earn ? <p class="card__note">{earn}</p> : null}
        {trip.skips.length ? <p class="card__note">{t('driver.trips.skipped', { days: trip.skips.map((d) => String(Number(d.slice(8, 10)))).join(', ') })}</p> : null}
        {trip.mine ? null : <Pill tone="idle">{t('driver.trips.byFleet')}</Pill>}
        {/* 2026-12-21 — the owner: "Fix the spacing and add an icon to the delete link etc.": the two ways to go stand apart
            with room between them; the route's own actions follow under a line, each with its sign, and Delete last, apart. */}
        <div class="routecard__go">
          {onShift ? (
            <Button disabled={busy} onClick={onGo}>
              {t('driver.trips.go')}
            </Button>
          ) : (
            <p class="card__note">{t('driver.routes.offShift')}</p>
          )}
          {/* The way there needs no shift and no signal: the phone's own maps, with the place in it. */}
          <OpenInMaps point={trip.to} label={t('driver.navigateTo', { label: trip.to.label })} />
        </div>
        {trip.mine ? (
          <div class="linkcol routecard__acts">
            <Button variant="link" full={false} disabled={busy} onClick={onChange}>
              <span class="btn__row">
                <Icon name="edit" size={20} /> {t('driver.routes.change')}
              </span>
            </Button>
            {fleetDriver ? null : (
              <Button variant="link" full={false} disabled={busy} onClick={onTimes}>
                <span class="btn__row">
                <Icon name="clock" size={20} /> {t(trip.days.length ? 'driver.routes.times' : 'driver.routes.timesAdd')}
              </span>
              </Button>
            )}
            <Button variant="link" full={false} disabled={busy} onClick={onEarn}>
              <span class="btn__row">
                <Icon name="wallet" size={20} /> {t(trip.minEarn ? 'driver.routes.earnChange' : 'driver.routes.earnSet')}
              </span>
            </Button>
            {!trip.fromHere && !hasWayBack(trip, all) ? (
              <Button variant="link" full={false} disabled={busy} onClick={onBack}>
                <span class="btn__row">
                <Icon name="repeat" size={20} /> {t('driver.trips.addBack')}
              </span>
              </Button>
            ) : null}
            {trip.next && !trip.paused ? (
              <Button variant="link" full={false} disabled={busy} onClick={() => void actions.skipTrip(trip, trip.next!.day, true)}>
                <span class="btn__row">
                <Icon name="block" size={20} /> {t('driver.trips.skipNext')}
              </span>
              </Button>
            ) : null}
            {trip.skips.length ? (
              <Button variant="link" full={false} disabled={busy} onClick={() => void actions.skipTrip(trip, trip.skips[0], false)}>
                <span class="btn__row">
                <Icon name="refresh" size={20} /> {t('driver.trips.unskip')}
              </span>
              </Button>
            ) : null}
            {trip.days.length ? (
              <Button variant="link" full={false} disabled={busy} onClick={() => void actions.pauseTrip(trip, !trip.paused)}>
                <span class="btn__row">
                <Icon name={trip.paused ? 'play' : 'pause'} size={20} /> {t(trip.paused ? 'driver.trips.resume' : 'driver.trips.pause')}
              </span>
              </Button>
            ) : null}
            <Button
              class="routecard__delete"
              variant="link"
              full={false}
              danger
              disabled={busy}
              onClick={() => {
                onClose();
                void actions.removeTrip(trip);
              }}
            >
              <span class="btn__row">
                <Icon name="trash" size={20} /> {t('driver.trips.delete')}
              </span>
            </Button>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}

interface Place {
  label: string;
  pin: GeoPoint | null;
  from: PinSource;
}
const NO_PLACE: Place = { label: '', pin: null, from: null };

/** 2026-12-21 — a place handed to the road form from outside it: a Google Maps place shared to the app. */
export interface GivenPlace {
  as: 'to' | 'from';
  label: string;
  lat: number;
  lng: number;
}
const placed = (end: { label: string; lat: number; lng: number }): Place => ({ label: end.label, pin: { lat: end.lat, lng: end.lng }, from: 'map' });

/**
 * "Add new route", and the same sheet to change one, in the owner's order: the route's name; where it starts — where the
 * phone is, asked as the sheet opens ("Use my location"), or a place named and pinned with "Start somewhere else"; and where
 * it goes, by "Find it on the map" alone. The name is the place it goes, so it is what the map looks for and what the list
 * shows; nothing is typed twice.
 *
 * A phone that cannot say where it is does not stop a route being saved: it is saved to start where the phone is the next
 * time it is gone on. A route changed keeps the start it was saved with — renaming one never needs the phone's position.
 */
export function RouteSheet({ onClose, actions, trip, goes, onSaved, given }: { onClose: () => void; actions: DriverActions; trip?: SavedTrip; goes: boolean; onSaved?: (trip: SavedTrip) => void; given?: GivenPlace }) {
  const t = useT();
  // 2026-12-21 — a place shared from Google Maps arrives as where to, or as where from (PlaceFromLink.tsx).
  const gave: Place | null = given ? { label: given.label, pin: { lat: given.lat, lng: given.lng }, from: 'map' } : null;
  const [to, setTo] = useState<Place>(trip ? { ...placed(trip.to), label: routeTitle(trip) } : gave && given?.as === 'to' ? gave : NO_PLACE);
  const [fromHere, setFromHere] = useState(trip ? Boolean(trip.fromHere) : given?.as !== 'from');
  const [from, setFrom] = useState<Place>(trip && !trip.fromHere ? placed(trip.from) : gave && given?.as === 'from' ? gave : NO_PLACE);
  const [here, setHere] = useState<{ state: 'idle' | 'asking' | 'off'; point: GeoPoint | null }>({ state: 'idle', point: trip?.fromHere ? { lat: trip.from.lat, lng: trip.from.lng } : null });
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = () => {
    if (!canLocate()) return setHere({ state: 'off', point: null });
    setHere((h) => ({ ...h, state: 'asking' }));
    void herePosition(10_000).then((point) => setHere((h) => (point ? { state: 'idle', point } : { state: 'off', point: h.point })));
  };
  // A reading from the last two minutes is where the phone is: the phone is asked only where there is none (2026-12-03).
  useEffect(() => {
    if (!trip) ask();
  }, []);
  const rename = (set: (next: (cur: Place) => Place) => void) => (label: string) => set((cur) => ({ ...cur, label, pin: pinAfterRename(cur.pin, cur.from) }));
  const pin = (set: (next: (cur: Place) => Place) => void) => (point: GeoPoint, source: 'name' | 'map') => set((cur) => ({ ...cur, pin: point, from: source }));

  const end = to.pin && to.label.trim() ? { label: to.label.trim(), lat: to.pin.lat, lng: to.pin.lng } : null;
  // Where the phone is; not known, where the route goes — it starts where the phone is when it is gone on, either way.
  const hereAt = here.point ?? (end ? { lat: end.lat, lng: end.lng } : null);
  const start = fromHere ? (hereAt ? { label: t('driver.routes.savedStart'), lat: hereAt.lat, lng: hereAt.lng } : null) : from.pin && from.label.trim() ? { label: from.label.trim(), lat: from.pin.lat, lng: from.pin.lng } : null;
  // A trip saved with a name of its own (before 2026-12-03) keeps it, and the place it goes keeps its own, while the name is not changed.
  const keepsName = Boolean(trip?.name && end && end.label === trip.name.trim());
  const body = start && end ? routeBody({ ...(trip ? draftOf(trip) : { days: [], zone: phoneZone() }), name: keepsName ? trip!.name : '', from: start, fromHere, to: keepsName ? { ...end, label: trip!.to.label } : end }) : null;
  const save = async () => {
    if (!body) return;
    setBusy(true);
    if (trip) {
      const failed = await actions.changeTrip(trip, body);
      setBusy(false);
      if (failed) return setError(failed);
      return onClose();
    }
    const r = await actions.saveTrip(body);
    setBusy(false);
    if (r.failed) return setError(r.failed);
    onClose();
    if (r.trip) onSaved?.(r.trip);
  };
  return (
    <Sheet open onClose={onClose} title={t(trip ? 'driver.routes.changeTitle' : 'driver.routes.addTitle')}>
      <div class="parts" data-route-form={trip ? 'change' : 'new'}>
        {error ? <ErrorNote error={error} /> : null}
        <div class="field">
          <label class="field__label" for="route-name">
            {t('driver.routes.name')}
          </label>
          <input id="route-name" class="input" maxLength={120} value={to.label} placeholder={t('driver.routes.namePh')} autocapitalize="words" onInput={(e) => rename(setTo)(e.currentTarget.value)} />
          <span class="hint">{t('driver.routes.nameHint')}</span>
        </div>
        <div class="routes__start" data-route-start={fromHere ? 'here' : 'named'}>
          {fromHere ? (
            <>
              <p class="field__label">{t('driver.route.fromLabel')}</p>
              <p class="t-body routes__here">
                <Icon name="pin" size={20} /> {t('driver.route.hereLabel')}
              </p>
              {here.state === 'asking' ? (
                <p class="hint" role="status">
                  {t('driver.route.locating')}
                </p>
              ) : null}
              {here.state === 'off' ? (
                <>
                  <Note tone="info" icon="pin" title={t('driver.routes.locOff')} />
                  <Button variant="outline" chevron={false} onClick={ask}>
                    {t('driver.route.locUse')}
                  </Button>
                </>
              ) : null}
              <Button variant="link" full={false} onClick={() => setFromHere(false)}>
                {t('driver.routes.elsewhere')}
              </Button>
            </>
          ) : (
            <>
              <PlacePicker
                id="route-from"
                fieldLabel={t('driver.route.fromLabel')}
                placeholder={t('driver.routes.fromPh')}
                mapLabel={t('driver.routes.fromMapLabel')}
                findLabel={t('driver.route.findOnMap')}
                label={from.label}
                pin={from.pin}
                reference={here.point}
                onLabel={rename(setFrom)}
                onPin={pin(setFrom)}
                geocode={actions.geocodePlace}
                noteText={(n) => roadNote(t, n)}
                startHere
              />
              <Button
                variant="link"
                full={false}
                onClick={() => {
                  setFromHere(true);
                  if (!here.point) ask();
                }}
              >
                {t('driver.route.locUse')}
              </Button>
            </>
          )}
        </div>
        <PlacePicker
          id="route-to"
          field={false}
          fieldLabel={t('driver.route.toLabel')}
          placeholder=""
          mapLabel={t('driver.route.customMapLabel')}
          findLabel={t('driver.route.findOnMap')}
          changeLabel={t('driver.route.changeTo')}
          label={to.label}
          pin={to.pin}
          reference={here.point}
          onLabel={rename(setTo)}
          onPin={pin(setTo)}
          geocode={actions.geocodePlace}
          noteText={(n) => roadNote(t, n)}
        />
        {/* 2026-12-21 — the owner: "On the form I miss the link to g maps. And a short instruction on how to share back to the
            app". Google Maps opens on the name typed; the place shared from there opens this form again, filled in. 2026-12-23 —
            gone once there is a place: a second way to look for what is found only stood between it and "Save this route". */}
        {to.pin ? null : (
          <div class="routes__gmaps" data-route-gmaps>
            <a class="openmaps" href={mapsFindUrl(to.label)} target="_blank" rel="noopener noreferrer">
              <Icon name="pin" size={20} />
              <span>{t('driver.routes.gmaps')}</span>
            </a>
            <p class="hint">{t('driver.routes.gmapsHow')}</p>
          </div>
        )}
        {goes ? <p class="hint">{t('driver.routes.saveGoHint')}</p> : null}
        <Button chevron={false} busy={busy} disabled={!body} onClick={() => void save()}>
          {t('driver.routes.save')}
        </Button>
        <Button variant="link" onClick={onClose}>
          {t('driver.trips.keep')}
        </Button>
      </div>
    </Sheet>
  );
}

/**
 * The days and the time of a route — what makes it a trip, rung like an alarm. With `mayBeNone`, no day at all is an
 * answer: the reminder is taken off and the route stays. The way back of a trip is asked the same thing, and must have days.
 */
export function TimesSheet({ title, line, days: first, time: firstTime, mayBeNone, onClose, onSave }: { title: string; line: string; days: readonly number[]; time: string; mayBeNone?: boolean; onClose: () => void; onSave: (days: number[], time: string) => Promise<SbgError | null> }) {
  const t = useT();
  const [days, setDays] = useState<number[]>([...first]);
  const [time, setTime] = useState(firstTime);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);
  const ready = days.length ? /^([01]\d|2[0-3]):[0-5]\d$/.test(time) : Boolean(mayBeNone);
  const save = async () => {
    if (!ready) return;
    setBusy(true);
    const failed = await onSave(
      [...days].sort((a, b) => a - b),
      time,
    );
    setBusy(false);
    if (failed) return setError(failed);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={title}>
      <div class="parts" data-route-times>
        <p class="t-body">{line}</p>
        <p class="card__note">{t('driver.routes.timesBody')}</p>
        {error ? <ErrorNote error={error} /> : null}
        <div class="field">
          <span class="field__label">{t('driver.trips.days')}</span>
          <div class="routes__days">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <Button key={d} variant={days.includes(d) ? 'primary' : 'outline'} full={false} chevron={false} onClick={() => toggle(d)}>
                {t(`driver.trips.day.${d}` as never)}
              </Button>
            ))}
          </div>
          {mayBeNone && !days.length ? <span class="hint">{t('driver.routes.timesNone')}</span> : null}
        </div>
        {days.length ? (
          <div class="field">
            <label class="field__label" for="trip-time">
              {t('driver.trips.time')}
            </label>
            <input id="trip-time" class="input" type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} />
          </div>
        ) : null}
        <Button chevron={false} busy={busy} disabled={!ready} onClick={() => void save()}>
          {t('driver.trips.saveGo')}
        </Button>
        <Button variant="link" onClick={onClose}>
          {t('driver.trips.keep')}
        </Button>
      </div>
    </Sheet>
  );
}
