import { AskToOpen } from '../../../shared/opening/AskToOpen';
import { driverConfig } from '../api';
import { EnergyChoice } from '../../../shared/ui/EnergyChoice';
import { energyFits } from '../../../shared/vehicleEnergy';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Listing, Note, PhotoField, RefusalNote, Sheet } from '../../../shared/ui';
import { formatDate, useT } from '../../../shared/i18n';
import type { SbgClient, SbgError } from '../../../lib/sbg';
import { PlateTakenAsk } from '../../../shared/plates/PlateClaims';
import type { Uploaded } from '../../../shared/upload';
import { removalWords, removedLine, rosterDayName, rideAloneCompany, rideAloneMissing, rideAloneStart, type RideAloneForm } from '../logic';
import type { RideAloneTerms } from '../types';
import { vehicleWord } from '../vehicle-words';
import type { DriverActions, DriverState, FleetOffer } from '../useDriverApp';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';

const regions = (() => {
  try {
    return new Intl.DisplayNames(undefined, { type: 'region' });
  } catch {
    return null;
  }
})();
/** A country by its name, in the phone's own language; its code where the phone cannot say. */
const countryName = (code: string): string => {
  try {
    return regions?.of(code) ?? code;
  } catch {
    return code;
  }
};

const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };

/**
 * WHO THIS DRIVER DRIVES FOR — and the only place a fleet's offer can be answered.
 *
 * It used to take a fleet's code, and whoever typed one became that fleet's driver. The code names a company at its
 * own sign-in, it is handed round a depot, and it is short enough to guess. So nothing is typed here any more: a
 * fleet offers a place to a driver it names by the phone number they sign in with, and the offer appears HERE, in
 * that driver's own signed-in app. Yes or no is theirs alone — the server refuses anybody else, staff included.
 *
 * Whatever is unfinished is said before they commit, in the server's own words: a shift running, a load in hand, a
 * run of their current fleet's still to go. And what saying yes changes is said before it does.
 *
 * AND THE WAY OUT, which is theirs alone too. A driver in a fleet can leave it from here, with nobody's leave: once
 * their shift has ended and nothing is in their hands. What leaving means is said before the button that does it —
 * above all that no shift can start afterwards until a fleet offers them a place.
 *
 * AND, FOR SOMEBODY IN NO FLEET, THE OTHER WAY BACK ONTO THE ROAD: riding for themselves. On a bicycle or a
 * motorcycle that is done here, at once — the country they live in, the company that follows from it, and the
 * vehicle of their own. On anything heavier it is an ASK, with a photograph of their ID and of their licence, that
 * network staff read before they ride; while it waits the sheet says so, and a refusal is shown in staff's words.
 */
export function FleetSheet({ open, onClose, state, actions, sbg = null }: { open: boolean; onClose: () => void; state: DriverState; actions: DriverActions; sbg?: SbgClient | null }) {
  const t = useT();
  const [error, setError] = useState<SbgError | null>(null);
  const [leaving, setLeaving] = useState(false);
  const driver = state.driver;
  const removed = driver && !driver.managerDid ? driver.removedFrom : undefined;
  const courier = Boolean(driver) && !driver?.managerDid && !removed;

  const close = () => {
    setError(null);
    setLeaving(false);
    onClose();
  };
  const answer = async (act: () => Promise<SbgError | null>, thenClose: boolean) => {
    const failed = await act();
    setError(failed);
    if (!failed && thenClose) close();
  };

  return (
    <Sheet open={open} onClose={close} title={t('driver.fleet.title')}>
      <p class="t-body">{driver?.fleetName ? t('driver.fleet.now', { company: driver.fleetName }) : removed ? t('driver.fleet.nowNone') : t('driver.fleet.nowOwn')}</p>
      {removed ? <Note tone="warn" icon="truck" title={removedLine(removed, formatDate(removed.at, DAY), t)} detail={removalWords(removed, t, Boolean(state.rideAlone?.offered))} /> : null}
      {error ? <RefusalNote error={error} /> : null}
      {/* 2026-11-21 — riding for themselves on a vehicle they bought, whose seller never took it off. */}
      <PlateTakenAsk error={error} sbg={sbg} />

      {/* THEIR DAYS: what the office has said about who drives each coming day. Planning, never a gate — said so. */}
      {driver?.managerDid && driver.fleetName ? (
        <Card title={t('driver.fleet.daysTitle')}>
          {state.rosterDays.length === 0 ? (
            <p class="card__note">{t('driver.fleet.daysNone', { company: driver.fleetName })}</p>
          ) : (
            <ul class="rows">
              {state.rosterDays.map((d) => (
                <li key={d.day} class="row row--static">
                  <span class="row__body">
                    <span class="row__t">{rosterDayName(d.day)}</span>
                    <span class="row__s">{t(d.rostered ? 'driver.fleet.dayOn' : 'driver.fleet.dayOff')}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p class="hint">{t('driver.fleet.daysHint')}</p>
        </Card>
      ) : null}

      {/* THE WAY OUT. Quiet until asked for; then what it means, and one button that does it. A refusal — a shift
          still running, something still in their hands — is shown above in the server's own words. */}
      {driver?.managerDid && driver.fleetName ? (
        leaving ? (
          <Card title={t('driver.fleet.leaveTitle', { company: driver.fleetName })}>
            <Note tone="warn" icon="truck" title={t('driver.fleet.leaveMeans')} detail={t(driver.registry === 'light' ? 'driver.fleet.leaveDetailLight' : 'driver.fleet.leaveDetail', { company: driver.fleetName })} />
            <div class="stack">
              <Button
                chevron={false}
                busy={state.busy === 'fleet-leave'}
                onClick={() =>
                  void answer(async () => {
                    const failed = await actions.leaveFleet();
                    if (!failed) setLeaving(false);
                    return failed;
                  }, false)
                }
              >
                {t('driver.fleet.leaveCta', { company: driver.fleetName })}
              </Button>
              <Button variant="outline" chevron={false} disabled={state.busy === 'fleet-leave'} onClick={() => setLeaving(false)}>
                {t('driver.fleet.leaveStay')}
              </Button>
            </div>
          </Card>
        ) : (
          <Button variant="link" icon="power" onClick={() => setLeaving(true)}>
            {t('driver.fleet.leave', { company: driver.fleetName })}
          </Button>
        )
      ) : null}

      {/* IN NO FLEET: the way back that needs nobody's offer — or, where the app cannot do it, the reason in the
          server's own words. Before the offers, because it is the one thing here they can do by themselves. */}
      {removed && state.rideAlone ? (
        state.rideAlone.waiting ? (
          <Note
            tone="info"
            icon="clock"
            title={t('driver.alone.waitingTitle')}
            detail={t('driver.alone.waiting', { day: formatDate(state.rideAlone.waiting.askedAt, DAY), vehicle: vehicleWord(state.rideAlone.waiting.vehicleClass, t), plate: state.rideAlone.waiting.plate })}
          />
        ) : state.rideAlone.offered ? (
          <RideAloneCard
            main={!state.fleetOffers.length}
            terms={state.rideAlone}
            busy={state.busy === 'ride-alone'}
            upload={actions.uploadPhoto}
            onSubmit={(form) =>
              void answer(
                () =>
                  actions.rideAlone({
                    country: form.country,
                    vehicleClass: form.vehicleClass,
                    plate: form.plate.trim(),
                    ...(form.vehicleClass === 'truck' && form.truckSubtype ? { truckSubtype: form.truckSubtype } : {}),
                    ...(form.energy ? { energy: form.energy } : {}),
                    ...(state.rideAlone?.check ? { idCopyRef: form.idCopyRef, licenceCopyRef: form.licenceCopyRef } : {}),
                  }),
                true,
              )
            }
          />
        ) : state.rideAlone.why ? (
          <Note tone="info" icon="info" title={t('driver.alone.notOfferedTitle')} detail={state.rideAlone.why + '.'} />
        ) : null
      ) : null}

      <Listing rows={state.fleetOffers} words={(offer) => [offer.companyName]}>
        {(shown) => (
          <>
            {shown.map((offer) => (
              <OfferCard key={offer.offerId} main={shown.length === 1} offer={offer} courier={courier} busy={state.busy === 'fleet-offer'} onYes={() => void answer(() => actions.acceptFleetOffer(offer.offerId), true)} onNo={() => void answer(() => actions.declineFleetOffer(offer.offerId), false)} />
            ))}
          </>
        )}
      </Listing>

      {/* No offer waiting: say how one arrives, because the old answer — "type the fleet's code" — is gone. */}
      {state.fleetOffers.length === 0 ? <Note tone="info" icon="info" title={t('driver.fleet.howTitle')} detail={t('driver.fleet.how')} /> : null}

      <Button variant="link" icon="close" onClick={close}>
        {t('driver.fleet.notNow')}
      </Button>
    </Sheet>
  );
}

/**
 * RIDE FOR YOURSELF. Three answers, each one a fleet's driver never had to give, and what follows from the first
 * said before the button: WHICH COMPANY they would be riding for. Where there is one country or one vehicle to
 * choose from, it is chosen already. On anything heavier than a motorcycle, two photographs more, and what happens to
 * them said beside them: staff read them before they ride.
 */
function RideAloneCard({
  main,
  terms,
  busy,
  upload,
  onSubmit,
}: {
  /** The one filled button of this sheet: only with no fleet's offer beside it (2026-12-22). */
  main: boolean;
  terms: RideAloneTerms;
  busy: boolean;
  upload: (kind: 'kyc_id' | 'driving_licence', file: File) => Promise<Uploaded>;
  onSubmit: (form: RideAloneForm) => void;
}) {
  const t = useT();
  const [form, setForm] = useState<RideAloneForm>(() => rideAloneStart(terms));
  // What can be chosen changed under the form (the network opened or closed a country): start from what is true now.
  useEffect(() => setForm(rideAloneStart(terms)), [terms.countries.map((c) => c.jurisdiction).join(','), terms.classes.join(',')]);
  const missing = rideAloneMissing(form, terms);
  const company = rideAloneCompany(terms.countries, form.country);
  return (
    <Card title={t('driver.alone.title')}>
      <p class="card__note">{t(terms.check ? 'driver.alone.ledeCheck' : 'driver.alone.lede')}</p>
      {terms.refused ? <Note tone="warn" icon="warning" title={t('driver.alone.refusedTitle')} detail={terms.refused.reason} /> : null}
      {/* One stack: the questions, what the first one decides, and the button — spaced as the offer's buttons are. */}
      <div class="stack">
        <div class="field">
          <label class="field__label" for="alone-country">
            {t('driver.alone.country')}
          </label>
          <select id="alone-country" class="select" value={form.country} onChange={(e) => setForm({ ...form, country: e.currentTarget.value })}>
            {terms.countries.length === 1 ? null : <option value="">{t('driver.alone.choose')}</option>}
            {terms.countries.map((c) => (
              <option key={c.jurisdiction} value={c.jurisdiction}>
                {countryName(c.jurisdiction)}
              </option>
            ))}
          </select>
        </div>
        {/* WHO THEY WOULD CONTRACT WITH, the moment the country says it — the thing this choice decides. */}
        {form.country ? <Note tone="info" icon="badge" title={company ? t('driver.alone.company', { company }) : t('driver.alone.noCompany', { country: countryName(form.country) })} detail={t(company ? 'driver.alone.companyDetail' : 'driver.alone.noCompanyDetail')} /> : null}
        {/* 2026-11-04 — no company of ours there: the way to ask SeeBuyGet to open in that country. */}
        {form.country && !company ? <AskToOpen country={form.country} kind="carrier" config={driverConfig()} /> : null}
        <div class="field">
          <label class="field__label" for="alone-class">
            {t('driver.alone.vehicle')}
          </label>
          <select id="alone-class" class="select" value={form.vehicleClass} onChange={(e) => { const vehicleClass = e.currentTarget.value; setForm({ ...form, vehicleClass, ...(energyFits(vehicleClass, form.energy ?? '') ? {} : { energy: '' }) }); }}>
            {terms.classes.length === 1 ? null : <option value="">{t('driver.alone.choose')}</option>}
            {terms.classes.map((c) => (
              <option key={c} value={c}>
                {vehicleWord(c, t)}
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="alone-plate">
            {t('driver.alone.plate')}
          </label>
          <input id="alone-plate" class="input input--mono" value={form.plate} maxLength={32} autoComplete="off" spellcheck={false} onInput={(e) => setForm({ ...form, plate: e.currentTarget.value })} />
          {form.vehicleClass === 'bike' ? <p class="hint">{t('driver.alone.plateBike')}</p> : null}
        </div>
        {/* 2026-11-03 — what it runs on, for the vehicle chosen: asked, never assumed. */}
        {form.vehicleClass ? <EnergyChoice id="alone-energy" vehicleClass={form.vehicleClass} value={form.energy ?? ''} onChange={(energy) => setForm({ ...form, energy })} /> : null}
        {form.vehicleClass === 'truck' && terms.bodies?.length ? (
          <div class="field">
            <label class="field__label" for="alone-body">
              {t('driver.alone.body')}
            </label>
            <select id="alone-body" class="select" value={form.truckSubtype ?? ''} onChange={(e) => setForm({ ...form, truckSubtype: e.currentTarget.value })}>
              <option value="">{t('driver.alone.choose')}</option>
              {terms.bodies.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {/* WHAT STAFF READ, said beside the camera rather than after the photograph exists. */}
        {terms.check ? (
          <>
            <Note tone="info" icon="badge" title={t('driver.alone.checkTitle')} detail={t('driver.alone.checkDetail')} />
            <BsnCoverNote country={form.country} />
            <PhotoField id="alone-id" value={form.idCopyRef ?? ''} label={t('driver.alone.idPhoto')} upload={(file) => upload('kyc_id', file)} onCapture={(ref) => setForm({ ...form, idCopyRef: ref })} />
            <PhotoField id="alone-licence" value={form.licenceCopyRef ?? ''} label={t('driver.alone.licencePhoto')} upload={(file) => upload('driving_licence', file)} onCapture={(ref) => setForm({ ...form, licenceCopyRef: ref })} />
          </>
        ) : null}
        <Button variant={main ? 'primary' : 'outline'} chevron={false} disabled={missing !== null} busy={busy} onClick={() => onSubmit(form)}>
          {t(terms.check ? 'driver.alone.ctaAsk' : 'driver.alone.cta')}
        </Button>
        {missing ? <p class="hint">{t(missing)}</p> : null}
      </div>
    </Card>
  );
}

function OfferCard({ main, offer, courier, busy, onYes, onNo }: { main: boolean; offer: FleetOffer; courier: boolean; busy: boolean; onYes: () => void; onNo: () => void }) {
  const t = useT();
  const blocked = offer.blockers.length > 0;
  return (
    <Card title={t('driver.fleet.offerTitle', { company: offer.companyName })}>
      <p class="card__note">{t('driver.fleet.offerUntil', { day: formatDate(offer.expiresAt, DAY) })}</p>
      {blocked ? (
        <Note tone="warn" icon="clock" title={t('driver.fleet.blockedTitle', { company: offer.companyName })} detail={offer.blockers.map((b) => b.charAt(0).toUpperCase() + b.slice(1)).join('. ') + '.'} />
      ) : (
        /* What happens, said before it does. A courier joining a fleet changes who the network pays and whether
           they have a public page — consequences they would otherwise discover afterwards. */
        <Note
          tone="info"
          icon="truck"
          title={t('driver.fleet.confirmTitle', { company: offer.companyName })}
          detail={[
            t('driver.fleet.keeps'),
            offer.fromCompany ? t('driver.fleet.confirmFrom', { from: offer.fromCompany }) : '',
            courier ? t('driver.fleet.confirmCourier', { company: offer.companyName }) : '',
            t('driver.fleet.signedInAgain'),
          ]
            .filter(Boolean)
            .join(' ')}
        />
      )}
      {/* One solid button: yes, when it can happen now and it is the only one asked. No is always there, and never the loud one. */}
      <div class="stack">
        {blocked ? null : (
          <Button variant={main ? 'primary' : 'outline'} chevron={false} busy={busy} onClick={onYes}>
            {t('driver.fleet.cta', { company: offer.companyName })}
          </Button>
        )}
        <Button variant="outline" chevron={false} disabled={busy} onClick={onNo}>
          {t('driver.fleet.decline')}
        </Button>
      </div>
    </Card>
  );
}
