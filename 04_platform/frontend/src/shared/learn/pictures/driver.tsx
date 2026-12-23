import { addEnglish, formatDate, readerLocale, t, wordsOf } from '../../i18n';
import { enDriver } from '../../i18n/catalogs/en.driver';
import { BagReceiptFields } from '../../BagSealFields';
import { Button, Card, CheckGate, Icon, Pill, PhotoField } from '../../ui';
import type { Uploaded } from '../../upload';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-14 — PICTURES FOR THE DRIVER LESSONS' PAGES (../pictures.tsx says what a picture is): the Driver app's own screens,
 * drawn from its parts with example data. The Driver app's words come with them, so a picture shows in the reader's language
 * wherever it is shown (the console carries no Driver words of its own); the counter's words (common.*) are every app's.
 */
addEnglish(enDriver);
wordsOf('driver');

/** Example data: names, a plate, places and codes as the app shows them. Never words. */
const BAG = 'BAG-1042';
const SEAL = '48261';
const PLATE = 'KDA 123B';
const HUB = 'Nairobi West';
const LOAD = 'LD-7K4Q';
const RECEIVER = 'Grace W.';

/** A picture does nothing: a tap here is never asked for. */
const nothing = () => undefined;
const noUpload = async (): Promise<Uploaded> => null;

/** Today at a time of day, or so many days back: example times that never look stale. */
function today(hours: number, minutes: number): Date {
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d;
}
function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

export const PICTURES: PictureSet = {
  /** The home screen's "Show my badge", and the "Badge photo" sheet: what counters see now, and "This is not me". */
  badge: () => (
    <Screen>
      <div class="row">
        <span class="row__ic">
          <Icon name="badge" size={24} />
        </span>
        <span class="row__body">
          <span class="row__t">{t('driver.home.showBadge')}</span>
          <span class="row__s">{t('driver.home.showBadgeSub')}</span>
        </span>
        <span class="row__end">
          <Icon name="chevronRight" size={22} />
        </span>
      </div>
      <Card title={t('driver.badgePhoto.row')}>
        <div class="badgeholder">
          <span class="badgeholder__face">
            <Icon name="person" size={40} />
          </span>
          <span class="badgeholder__body">
            <span class="badgeholder__name">{t('common.badgePhoto.shownTitle')}</span>
            <span class="badgeholder__s">{t('common.badgePhoto.checked', { day: daysAgo(20).toLocaleDateString(readerLocale()) })}</span>
          </span>
        </div>
        <p class="hint">{t('driver.badgePhoto.notMeHint')}</p>
        <Button variant="outline" chevron={false} onClick={nothing}>
          {t('driver.badgePhoto.notMe')}
        </Button>
      </Card>
    </Screen>
  ),
  /** A hub's load-out list on the phone: each bag, its seal and parcels, and "Confirm: this is what I took" (LoadOutsSheet). */
  count: () => (
    <Screen>
      <p class="scr__title">{t('driver.loadOut.title')}</p>
      <Card>
        <p class="t-body">
          <b>{HUB}</b>
        </p>
        <p class="hint">{`${formatDate(today(7, 40), { dateStyle: 'medium', timeStyle: 'short' })} · ${t('driver.loadOut.totals', { bags: 2, parcels: 14 })}`}</p>
        <p class="hint">{t('driver.loadOut.vehicle', { plate: PLATE })}</p>
        <div class="kv">
          <span class="mono">{BAG}</span>
          <b>{['Nakuru', t('driver.loadOut.seal', { seal: SEAL }), t('driver.loadOut.parcels', { count: 9 })].join(' · ')}</b>
        </div>
        <div class="kv">
          <span class="mono">BAG-1043</span>
          <b>{['Naivasha', t('driver.loadOut.seal', { seal: '48262' }), t('driver.loadOut.parcels', { count: 5 })].join(' · ')}</b>
        </div>
        <Button chevron={false} onClick={nothing}>
          {t('driver.loadOut.confirm')}
        </Button>
        <p class="hint">{t('driver.loadOut.notRight')}</p>
      </Card>
    </Screen>
  ),
  /** A bag on board under "My loads": "Read its seal", "Something is not right with this bag", and the reading itself (BagTake). */
  bags: () => (
    <Screen>
      <div class="row row--static">
        <span class="row__ic">
          <Icon name="box" size={24} />
        </span>
        <span class="row__body">
          <span class="row__t mono">{BAG}</span>
          <span class="row__s">{t('driver.loads.meta', { pickup: HUB, dest: 'Nakuru', kg: 18 })}</span>
        </span>
        <span class="row__end">
          <Pill tone="ok" dot>
            {t('driver.loads.onBoard')}
          </Pill>
        </span>
      </div>
      <div class="btnrow">
        <Button full={false} onClick={nothing}>
          {t('driver.bag.read')}
        </Button>
        <Button variant="link" icon="warning" full={false} onClick={nothing}>
          {t('driver.bag.report')}
        </Button>
      </div>
      <Card title={t('driver.bag.readTitle', { ref: BAG })}>
        <BagReceiptFields id="pic-driver-bag" take closedWith="seal" value={{ sealNumber: SEAL, photoRef: '', asClosed: null }} onChange={nothing} upload={noUpload} onReport={nothing} />
        <Button chevron={false} onClick={nothing}>
          {t('driver.bag.send')}
        </Button>
      </Card>
    </Screen>
  ),
  /** At the door: the delivery code typed, the name checked, "Confirm delivery", and "I could not deliver" (LoadsScreen). */
  door: () => (
    <Screen>
      <div class="row row--static">
        <span class="row__ic">
          <Icon name="truck" size={24} />
        </span>
        <span class="row__body">
          <span class="row__t mono">{LOAD}</span>
          <span class="row__s">{t('driver.loads.meta', { pickup: HUB, dest: 'Thika', kg: 240 })}</span>
        </span>
        <span class="row__end">
          <Pill tone="idle">{t('driver.loads.inProgress')}</Pill>
        </span>
      </div>
      <div class="field">
        <span class="field__label">{t('driver.loads.deliveryCode')}</span>
        <input class="input" inputMode="numeric" value="582913" readOnly tabIndex={-1} />
        <p class="hint">{t('driver.loads.deliveryCodeHint')}</p>
        <label class="checkline">
          <input type="checkbox" checked readOnly tabIndex={-1} />
          <span>{t('driver.loads.checkName', { name: RECEIVER })}</span>
        </label>
      </div>
      <Button chevron={false} onClick={nothing}>
        {t('driver.loads.confirmDelivery')}
      </Button>
      <Button variant="link" icon="warning" onClick={nothing}>
        {t('driver.loads.couldNotDeliver')}
      </Button>
    </Screen>
  ),
  /** What the receiver found, at the door: one package damaged, and the photo of it (FoundSection). */
  damage: () => (
    <Screen>
      <CheckGate items={[{ key: 'found', label: t('driver.found.toggle') }]} checked={['found']} onChange={nothing} />
      <Card title={t('driver.found.title')} tone="soft">
        <p class="t-body">{t('driver.found.against', { n: 6 })}</p>
        <div class="field">
          <span class="field__label">{t('driver.found.damaged')}</span>
          <input class="input" inputMode="numeric" value="1" readOnly tabIndex={-1} />
          <p class="hint">{t('driver.found.notIntact')}</p>
          <p class="hint">{t('driver.found.damagedPhoto')}</p>
          <PhotoField id="pic-driver-damage" value="" upload={noUpload} onCapture={nothing} label={t('driver.found.damagedPhoto')} />
        </div>
        <p class="hint">{t('driver.found.hint')}</p>
      </Card>
    </Screen>
  ),
};
