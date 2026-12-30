import { useStep } from '../../../shared/steps';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, CodeBoxes, Icon, Pill, RefusalNote, ErrorNote, Sheet } from '../../../shared/ui';
import { StepList } from '../../../shared/ui/StepList';
import { StickerField } from '../../../shared/ui/StickerField';
import type { SbgClient, SbgError } from '../../../lib/sbg';
import { PIN_LENGTH } from '../../../shared/account/pin';
import { useT } from '../../../shared/i18n';
import { stickerProof, stickerScanned } from '../../../shared/sticker';
import { equipmentWords } from '../../../shared/equipment';
import { InvoiceDetailsFirst, useDetailsFirst } from '../../../shared/InvoiceDetailsFirst';
import { outOfServiceSince } from '../../../shared/upkeep/OutOfServiceNote';
import { isRidden, namedVehicleClass, stickerPlace, vehicleWord } from '../vehicle-words';
import { odometerOf } from '../logic';
import { VehicleCheckSheet } from './VehicleCheck';
import { RouteSheet } from './Routes';
import type { SavedTrip } from '../trips';
import type { DriverActions, DriverState } from '../useDriverApp';

/**
 * 2026-12-21 — STARTING A SHIFT, ONE STEP AT A TIME (the owner: "the action button is off the fold and the steps of what
 * exactly to do to open the shift is not clear … a 'start shift' button on top … a slide up sheet … step by step, like
 * what we do with posting a load"). The home's one button opens this; the vehicle, where today, the daily check and the
 * PIN that used to lie down the home screen are its steps, each one question, the step bar saying what comes next.
 * Where today is a step only for a driver with usual roads. Nothing is sent before the last step's button.
 */
type ShiftStep = 'vehicle' | 'where' | 'check' | 'start';

const STEP_NAME = {
  vehicle: 'driver.shiftSheet.step.vehicle',
  where: 'driver.shiftSheet.step.where',
  check: 'driver.shiftSheet.step.check',
  start: 'driver.shiftSheet.step.start',
} as const;

/** `hasRoads`: roads run before, or routes saved. */
export function shiftSteps(hasRoads: boolean): ShiftStep[] {
  return hasRoads ? ['vehicle', 'where', 'check', 'start'] : ['vehicle', 'check', 'start'];
}

export interface StartShiftSheetProps {
  open: boolean;
  onClose: () => void;
  state: DriverState;
  actions: DriverActions;
  /** 2026-12-23 — to ask what their invoices must carry first, where we pay them themselves (InvoiceDetailsFirst.tsx). */
  sbg?: SbgClient | null;
}

export function StartShiftSheet({ open, onClose, state, actions, sbg }: StartShiftSheetProps) {
  const t = useT();
  // Read as the sheet opens, and again where the start was refused for it (a phone that could not read it before).
  const [detailsAgain, setDetailsAgain] = useState(0);
  const detailsFirst = useDetailsFirst(sbg, 'courier', state.driver?.managerDid ? undefined : state.driver?.did, open, detailsAgain);
  const steps = shiftSteps(state.legs.length > 0 || Boolean(state.trips?.length));
  const [at, setAt] = useState<ShiftStep>('vehicle');
  useStep('shift', open && at);
  // Which vehicle, before walking to it: the one they drove yesterday is one tap, the sticker the way a new one joins.
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  // Which road today. Optional: "Decide later" is chosen until another is (2026-12-21, the owner: a road they did not want
  // stood there with no way past it but leaving it unpicked, and no way to say another). The roads run before, the routes saved,
  // and "Another road": the routes' own sheet, its two places named here and chosen.
  const [legIndex, setLegIndex] = useState<number | null>(null);
  const [tripId, setTripId] = useState<string | null>(null);
  const [made, setMade] = useState<SavedTrip[]>([]);
  const [adding, setAdding] = useState(false);
  const trips = [...made, ...(state.trips ?? []).filter((r) => !made.some((m) => m.tripId === r.tripId))];
  const trip = tripId ? trips.find((r) => r.tripId === tripId) : undefined;
  const pastLeg = legIndex != null ? state.legs[legIndex] : undefined;
  const leg = trip ? { fromLabel: trip.from.label, from: { lat: trip.from.lat, lng: trip.from.lng }, toLabel: trip.to.label, to: { lat: trip.to.lat, lng: trip.to.lng } } : pastLeg;
  const later = legIndex == null && tripId == null;
  const pickLeg = (n: number | null) => {
    setLegIndex(n);
    setTripId(null);
  };
  const pickTrip = (id: string | null) => {
    setTripId(id);
    setLegIndex(null);
  };
  // THE PIN, asked at the start of a shift: an app left signed in is not proof of who is holding the phone.
  const [pin, setPin] = useState('');
  const [odo, setOdo] = useState('');
  const [checkOpen, setCheckOpen] = useState(false);
  const [refused, setRefused] = useState<SbgError | null>(null);
  const free = state.vehicles.filter((v) => !v.busy && !v.offRoad?.length);
  const namedClass = namedVehicleClass(state.vehicle, state.vehicles);
  const vehicleShown = stickerScanned(state.form.vehicleQr);
  const vehicleProof = stickerProof(vehicleShown, state.form.vehicleCheck);
  const chosen = Boolean(vehicleId) || Boolean(vehicleProof);

  // Opened again: from the first step, nothing typed left over.
  useEffect(() => {
    if (!open) return;
    setAt('vehicle');
    setPin('');
    setRefused(null);
  }, [open]);

  const i = steps.indexOf(at);
  const back = i > 0 ? steps[i - 1] : null;
  const next = i < steps.length - 1 ? steps[i + 1] : null;

  const start = async () => {
    const failed = await actions.startShift(pin, vehicleId ?? undefined, leg && { fromLabel: leg.fromLabel, from: leg.from, toLabel: leg.toLabel, to: leg.to }, odometerOf(odo));
    setPin('');
    // The fleet asks for a check first: the check opens over this sheet, instead of a refusal to read.
    if ((failed as SbgError | null)?.code === 'VEHICLE_CHECK_NEEDED') {
      setCheckOpen(true);
      return;
    }
    // What their invoices must carry comes first: asked in this sheet, the shift's own steps kept as they were.
    if ((failed as SbgError | null)?.code === 'INVOICE_DETAILS_NEEDED') setDetailsAgain((n) => n + 1);
    setRefused(failed);
    if (!failed) {
      setOdo('');
      setVehicleId(null);
      pickLeg(null);
      onClose();
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('driver.home.startTitle')}>
      {/* Saved, the refusal that asked for them is answered: it is not said again over the last step. */}
      <InvoiceDetailsFirst first={{ ...detailsFirst, setDetails: (d) => (setRefused(null), detailsFirst.setDetails(d)) }}>
      <div class="parts" data-start-steps>
        <StepList title={t('driver.home.startTitle')} steps={steps.map((s) => t(STEP_NAME[s]))} at={i} />

        {at === 'vehicle' ? (
          <div class="parts" data-step="vehicle">
            {state.vehicles.length ? (
              <Card title={t('driver.home.whichVehicle')}>
                <div class="rows" role="list">
                  {state.vehicles.map((v) => (
                    <button
                      key={v.vehicleId}
                      type="button"
                      class="row"
                      role="listitem"
                      aria-pressed={vehicleId === v.vehicleId}
                      disabled={v.busy || Boolean(v.offRoad?.length)}
                      onClick={() => setVehicleId(vehicleId === v.vehicleId ? null : v.vehicleId)}
                    >
                      <span class="row__ic">
                        <Icon name={vehicleId === v.vehicleId ? 'check' : isRidden(v.vehicleClass) ? 'bike' : 'truck'} size={24} />
                      </span>
                      <span class="row__body">
                        <span class="row__t">{v.plate}</span>
                        <span class="row__s">
                          {vehicleWord(v.vehicleClass, t)}
                          {v.truckSubtype ? ` · ${v.truckSubtype.replace(/_/g, ' ')}` : ''}
                          {t('driver.home.carriesUpTo', { kg: v.capacityKg })}
                        </span>
                        {equipmentWords(v.equipment, t) ? <span class="row__s">{t('equipment.line', { list: equipmentWords(v.equipment, t) })}</span> : null}
                        {v.offRoad?.length ? <span class="row__s">{v.offRoad.join(' · ')}</span> : null}
                        {v.outOfService ? <span class="row__s">{outOfServiceSince(v.outOfService, t)}</span> : null}
                      </span>
                      {v.offRoad?.length ? (
                        <Pill tone="danger" dot>
                          {t('driver.home.vehicleOffRoad')}
                        </Pill>
                      ) : v.busy ? (
                        <Pill tone="warn" dot>
                          {t('driver.home.vehicleBusy')}
                        </Pill>
                      ) : null}
                    </button>
                  ))}
                </div>
                {free.length === 0 ? <p class="card__note">{t(state.vehicles.every((v) => v.busy) ? 'driver.home.allBusy' : 'driver.home.allOffRoad')}</p> : null}
              </Card>
            ) : null}
            <Card label={state.vehicles.length ? t('driver.home.orScan') : undefined}>
              {/* Scanned, or its number typed with the check code printed under its QR code: a plate alone starts nothing. */}
              <StickerField
                id="qr"
                label={t('driver.home.qrLabel')}
                expect="vehicle"
                shown={vehicleShown}
                onShown={(v) => {
                  // Another number: the check code typed for the last one goes with it, never sent against this one.
                  const another = v.code.trim().toUpperCase() !== vehicleShown.code.trim().toUpperCase();
                  actions.setForm(another ? { vehicleQr: v.qr ?? v.code, vehicleCheck: '' } : { vehicleQr: v.qr ?? v.code });
                  if (v.code) setVehicleId(null); // a scanned dashboard wins over a remembered plate
                }}
                check={state.form.vehicleCheck}
                onCheck={(c) => actions.setForm({ vehicleCheck: c })}
                placeholder={t('driver.home.qrPlaceholder', { place: stickerPlace(namedClass, t) })}
              />
              <p class="card__note">{t('driver.home.qrNote')}</p>
            </Card>
            {chosen ? null : <p class="hint" data-step-needs>{t('driver.shiftSheet.vehicleNeeded')}</p>}
          </div>
        ) : null}

        {at === 'where' ? (
          <div class="parts" data-step="where">
            <Card title={t('driver.home.whereToday')}>
              <div class="rows" role="list">
                <button type="button" class="row" role="listitem" aria-pressed={later} onClick={() => pickLeg(null)} data-road-later>
                  <span class="row__ic">
                    <Icon name={later ? 'check' : 'clock'} size={24} />
                  </span>
                  <span class="row__body">
                    <span class="row__t">{t('driver.shiftSheet.later')}</span>
                  </span>
                </button>
                {trips.map((r) => (
                  <button key={`trip-${r.tripId}`} type="button" class="row" role="listitem" aria-pressed={tripId === r.tripId} onClick={() => pickTrip(tripId === r.tripId ? null : r.tripId)}>
                    <span class="row__ic">
                      <Icon name={tripId === r.tripId ? 'check' : 'route'} size={24} />
                    </span>
                    <span class="row__body">
                      <span class="row__t">{t('driver.home.legLine', { from: r.from.label, to: r.to.label })}</span>
                    </span>
                  </button>
                ))}
                {state.legs.map((l, n) =>
                  trips.some((r) => r.from.label === l.fromLabel && r.to.label === l.toLabel) ? null : (
                    <button key={`${l.fromLabel}-${l.toLabel}`} type="button" class="row" role="listitem" aria-pressed={legIndex === n} onClick={() => pickLeg(legIndex === n ? null : n)}>
                      <span class="row__ic">
                        <Icon name={legIndex === n ? 'check' : 'route'} size={24} />
                      </span>
                      <span class="row__body">
                        <span class="row__t">{t('driver.home.legLine', { from: l.fromLabel, to: l.toLabel })}</span>
                      </span>
                    </button>
                  ),
                )}
              </div>
              <Button variant="link" icon="route" full={false} onClick={() => setAdding(true)}>
                {t('driver.shiftSheet.another')}
              </Button>
              <p class="card__note">{t('driver.home.whereTodayNote')}</p>
            </Card>
            {adding ? (
              <RouteSheet
                onClose={() => setAdding(false)}
                actions={actions}
                goes={false}
                onSaved={(r) => {
                  setMade((m) => [r, ...m.filter((x) => x.tripId !== r.tripId)]);
                  pickTrip(r.tripId);
                }}
              />
            ) : null}
          </div>
        ) : null}

        {at === 'check' ? (
          <div class="parts" data-step="check">
            <p class="t-body">{t('driver.shiftSheet.checkBody')}</p>
            <Button variant="outline" chevron={false} onClick={() => setCheckOpen(true)}>
              {t('driver.check.open')}
            </Button>
          </div>
        ) : null}

        {at === 'start' ? (
          <div class="parts" data-step="start">
            <p class="t-body">{t('driver.home.pinWhy')}</p>
            {/* The server's own sentence for a refused start; our own words for a wrong PIN, which say what the next costs. */}
            {refused ? refused.code === 'PIN_WRONG' || refused.code === 'PIN_LOCKED' ? <ErrorNote error={refused} /> : <RefusalNote error={refused} /> : null}
            {refused?.code === 'PIN_LOCKED' ? <p class="hint">{t('driver.home.pinLocked')}</p> : null}
            {/* THE ODOMETER, read as the day starts: optional, and how the office knows when a service is due. */}
            <div class="field">
              <label class="field__label" for="shift-odo">
                {t('driver.home.odoLabel')}
              </label>
              <input id="shift-odo" class="input input--mono" inputMode="numeric" autoComplete="off" value={odo} placeholder={t('driver.home.odoPh')} onInput={(e) => setOdo(e.currentTarget.value)} />
              <span class="hint">{t('driver.home.odoHint')}</span>
            </div>
            <div class="field">
              <span class="field__label">{t('driver.home.pinLabel')}</span>
              <CodeBoxes id="shift-pin" label={t('driver.home.pinLabel')} length={PIN_LENGTH} value={pin} onInput={setPin} disabled={state.busy === 'start'} mask />
            </div>
          </div>
        ) : null}

        <div class="scr__cta">
          {next ? (
            <Button chevron={false} disabled={at === 'vehicle' && !chosen} onClick={() => setAt(next)}>
              {t('common.next')}
            </Button>
          ) : (
            <Button chevron={false} disabled={pin.length !== PIN_LENGTH || !chosen} busy={state.busy === 'start'} onClick={() => void start()}>
              {t('driver.home.startShift')}
            </Button>
          )}
          <Button variant="link" icon={back ? 'chevronLeft' : 'close'} onClick={() => (back ? setAt(back) : onClose())}>
            {back ? t('common.back') : t('driver.close')}
          </Button>
        </div>
      </div>
      </InvoiceDetailsFirst>
      {/* Which vehicle, by its number alone: the sticker's secret proves the start of a shift in its own POST. */}
      <VehicleCheckSheet open={checkOpen} pick={vehicleId ? { vehicleId } : { vehicleQr: vehicleShown.code }} actions={actions} onClose={() => setCheckOpen(false)} />
    </Sheet>
  );
}
