import { addEnglish, getLocale, t, wordsOf } from '../../i18n';
import { enMdp } from '../../i18n/catalogs/en.mdp';
import { BagReceiptFields } from '../../BagSealFields';
import { cash } from '../../money';
import { Button, Card, Icon, Pill } from '../../ui';
import type { Uploaded } from '../../upload';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-14 — PICTURES FOR THE HUB LESSONS' PAGES (../pictures.tsx says what a picture is): the Hub app's own screens, drawn
 * from its parts with example data. The Hub app's words come with them, so a picture shows in the reader's language wherever
 * it is shown (the console carries no Hub words of its own); the counter's words (common.*) are every app's.
 */
addEnglish(enMdp);
wordsOf('mdp');

/** Example data: a name, a plate and codes as the app shows them. Never words. */
const BAG = 'BAG-1042';
const SEAL = '48261';
const DRIVER = 'Amos K.';
const PLATE = 'KDA 123B';
const PASS = 'DRV-7CFC59B2-482913';
const PARCEL = 'SBG-4K7Q2M';
const LOAD = 'LD-7K4Q';
/** Example sums for the fee pictures, in an example hub's money. */
const KES = (n: number) => cash(n, 'KES');
const STORE = 'Duka Bora';

/** A picture does nothing: a tap here is never asked for. */
const nothing = () => undefined;
const noUpload = async (): Promise<Uploaded> => null;

/** A country's name in the reader's language. */
function countryName(code: string): string {
  try {
    return new Intl.DisplayNames([getLocale()], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** A field a code is scanned into (ScanField), with what was scanned in it. */
function scanBox(label: string, value: string) {
  return (
    <div class="field">
      <span class="field__label">{label}</span>
      <div class="scanfield">
        <input class="input input--mono scanfield__input" value={value} readOnly tabIndex={-1} />
        <button type="button" class="scanfield__btn" tabIndex={-1}>
          <Icon name="scan" size={22} />
          <span>{t('common.scan.button')}</span>
        </button>
      </div>
    </div>
  );
}

/** Who a badge is, under the field it is scanned into (BadgeHolder): the face to compare, the name and the plate. */
function badgeHolder() {
  return (
    <div class="badgeholder">
      <span class="badgeholder__face">
        <Icon name="person" size={40} />
      </span>
      <span class="badgeholder__body">
        <span class="badgeholder__name">{DRIVER}</span>
        <span class="badgeholder__s">{t('common.badgeHolder.vehicle', { plate: PLATE })}</span>
        <span class="badgeholder__ask">{t('common.badgeHolder.check')}</span>
      </span>
    </div>
  );
}

/** Hub settings, the card "Your sort fee" (SettingsScreen): the fee for a parcel, for a bag passed on, and a fee that waits. */
function feeCard(waits?: number) {
  return (
    <Card title={t('mdp.home.yourFee')} aside={<b class="mono">{KES(50)}</b>}>
      <p class="card__note">{t('mdp.home.feeNote')}</p>
      <p class="card__note">{t('mdp.home.passOnFee', { fee: KES(30) })}</p>
      {waits ? <p class="card__note">{t('mdp.home.feeWaiting', { fee: KES(waits) })}</p> : null}
      <div class="btnrow">
        <Button variant="link" icon="wallet" full={false} onClick={nothing}>
          {t('mdp.home.feesNear')}
        </Button>
        <Button variant="link" icon="wallet" full={false} onClick={nothing}>
          {t('mdp.home.changeFee')}
        </Button>
      </div>
    </Card>
  );
}

export const PICTURES: PictureSet = {
  /** "Drop a bag": the bag's tag scanned, the number read off its seal, a photograph, and "As it was closed" (DropScreen). */
  seal: () => (
    <Screen>
      <p class="scr__title">{t('mdp.drop.title')}</p>
      <Card>
        {scanBox(t('mdp.drop.bagCode'), BAG)}
        <p class="hint">
          <Icon name="check" size={16} /> {t('common.sticker.scanned')}
        </p>
      </Card>
      <Card>
        <BagReceiptFields id="pic-hub-seal" closedWith="seal" value={{ sealNumber: SEAL, photoRef: 'example', asClosed: true }} onChange={nothing} upload={noUpload} onReport={nothing} />
      </Card>
      <Button onClick={nothing}>{t('mdp.drop.empty')}</Button>
    </Screen>
  ),
  /** The same bag, cut or its seal broken: "Do not open it", and the report that holds it. */
  held: () => (
    <Screen>
      <p class="scr__title">{t('mdp.drop.title')}</p>
      <Card>
        <BagReceiptFields id="pic-hub-held" closedWith="seal" value={{ sealNumber: '', photoRef: 'example', asClosed: false }} onChange={nothing} upload={noUpload} onReport={nothing} />
      </Card>
    </Screen>
  ),
  /** "Parcels abroad" on the Sort screen: one waiting for customs, one customs holds (AbroadCard). */
  customs: () => (
    <Screen>
      <Card title={t('mdp.abroad.title')} tone="soft">
        <p class="t-body">
          <b>{t('mdp.abroad.customs')}</b>
        </p>
        <p class="hint">{t('mdp.abroad.customsLede')}</p>
        <p class="mono">{t('mdp.abroad.row', { parcel: PARCEL, country: countryName('KE'), departure: 'AMS', arrival: 'NBO', seal: SEAL })}</p>
        <div class="btnrow">
          <Button full={false} chevron={false} onClick={nothing}>
            {t('mdp.abroad.released')}
          </Button>
          <Button full={false} variant="outline" chevron={false} onClick={nothing}>
            {t('mdp.abroad.held')}
          </Button>
        </div>
        <p class="t-body">
          <b>{t('mdp.abroad.heldTitle', { count: 1 })}</b>
        </p>
        <p class="hint">{t('mdp.abroad.heldLede')}</p>
        <p class="mono">{t('mdp.abroad.row', { parcel: 'SBG-9T3W5N', country: countryName('KE'), departure: 'AMS', arrival: 'NBO', seal: '48263' })}</p>
        <p class="hint">{t('mdp.abroad.heldLine', { amount: '1250.00', currency: 'KES', reference: 'C-88412' })}</p>
        <Button full={false} chevron={false} onClick={nothing}>
          {t('mdp.abroad.paid')}
        </Button>
      </Card>
    </Screen>
  ),
  /** "Going to a door": a parcel set aside whose load a driver has taken, their pass scanned, and "Hand it over" (HandoverCard). */
  door: () => (
    <Screen>
      <Card title={t('mdp.handover.title')} tone="soft">
        <p class="hint">{t('mdp.handover.lede')}</p>
        <p class="mono">{t('mdp.handover.row', { parcel: PARCEL, code: LOAD })}</p>
        <p class="hint">{t('mdp.handover.takenBy', { name: DRIVER, code: LOAD })}</p>
        {scanBox(t('mdp.handover.passLabel'), PASS)}
        {badgeHolder()}
        <Button full={false} chevron={false} onClick={nothing}>
          {t('mdp.handover.hand')}
        </Button>
      </Card>
    </Screen>
  ),
  /** "Load a bag onward": the driver's badge scanned, and under it the photo, the name and the plate to compare (LoadScreen). */
  load: () => (
    <Screen>
      <p class="scr__title">{t('mdp.load.title')}</p>
      <Card title={t('mdp.load.passTitle')}>
        {scanBox(t('mdp.load.driverBadge'), PASS)}
        {badgeHolder()}
      </Card>
      <Button onClick={nothing}>{t('mdp.load.loadOnto', { code: BAG })}</Button>
    </Screen>
  ),
  /** "Hub settings", its card "Your sort fee": the owner's alone, with "Fees near you" and "Change my fee" (SettingsScreen). */
  fee: () => (
    <Screen>
      <p class="scr__title">{t('mdp.settings.title')}</p>
      {feeCard()}
    </Screen>
  ),
  /** "Change my fee": the ceiling said, the fee for a parcel and for a bag passed on, save or keep (SettingsScreen's PriceSheet). */
  feeSheet: () => (
    <Screen>
      <Card title={t('mdp.home.feeSheetTitle')}>
        <p class="t-body">{t('mdp.home.feeSheetBody')}</p>
        <p class="hint">{t('mdp.home.feeCeiling', { sort: KES(60), passOn: KES(45) })}</p>
        <div class="field">
          <span class="field__label">{t('mdp.home.feeSheetLabelIn', { currency: 'KES' })}</span>
          <input class="input" value="50.00" readOnly tabIndex={-1} />
        </div>
        <div class="field">
          <span class="field__label">{t('mdp.home.passOnLabelIn', { currency: 'KES' })}</span>
          <input class="input" value="30.00" readOnly tabIndex={-1} />
          <p class="hint">{t('mdp.home.passOnHint')}</p>
        </div>
        <Button chevron={false} onClick={nothing}>
          {t('mdp.home.feeSheetSave')}
        </Button>
        <Button variant="link" icon="close" onClick={nothing}>
          {t('mdp.home.feeSheetKeep')}
        </Button>
      </Card>
    </Screen>
  ),
  /** The same card while a fee above the country's ceiling waits for SeeBuyGet staff: paid the fee as it was until then. */
  feeWaits: () => <Screen>{feeCard(80)}</Screen>,
  /** "Coming in": what the hub charges to take each unit in, and an arrival counted in at the door, with what it was paid (ArrivalsScreen, ArrivalScreen). */
  receiving: () => (
    <Screen>
      <p class="scr__title">{t('mdp.arrivals.title')}</p>
      <Card title={t('mdp.bulk.title')} aside={<Pill tone="ok">{t('mdp.bulk.taking')}</Pill>}>
        <p class="card__note">{t('mdp.bulk.fees', { fees: t('mdp.bulk.feeEach.pallet', { price: KES(200) }) })}</p>
        <Button variant="link" icon="clock" full={false} onClick={nothing}>
          {t('mdp.bulk.change')}
        </Button>
      </Card>
      <Card title={STORE}>
        <p class="card__note">{t('mdp.arrival.feePaid', { amount: KES(2400), units: t('mdp.arrivals.units.pallet', { n: 12 }) })}</p>
      </Card>
    </Screen>
  ),
};
