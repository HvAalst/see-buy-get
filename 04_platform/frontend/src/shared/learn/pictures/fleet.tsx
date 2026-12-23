import { addEnglish, formatDate, t, wordsOf } from '../../i18n';
import { enFleet } from '../../i18n/catalogs/en.fleet';
import { cash } from '../../money';
import { PALETTE } from '../../palette';
import { paperLine, paperLineClass } from '../../papers';
import { qrMatrix, qrPath } from '../../qr';
import { checkPrinted } from '../../sticker';
import { Button, Card, Icon, Pill } from '../../ui';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-14 — PICTURES FOR THE FLEET LESSONS' PAGES (../pictures.tsx says what a picture is): the Fleet app's own screens,
 * drawn from its parts with example data. The Fleet app's words come with them, so a picture shows in the reader's language
 * wherever it is shown (the console carries no Fleet words of its own); a sticker's words (common.*) are every app's.
 */
addEnglish(enFleet);
wordsOf('fleet');

/** Example data: names, a plate and codes as the app shows them. Never words. */
const PLATE = 'KDA 123B';
const DRIVER = 'Amos K.';
const STICKER = 'VEH-1042';
const CHECK = 'K7M2QX';
const CURRENCY = 'KES';

/** A picture does nothing: a tap here is never asked for. */
const nothing = () => undefined;

/** A day so many days from today, as a paper's date is kept: example dates that never look stale. */
function dayFrom(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function minutesAgo(minutes: number): Date {
  return new Date(Date.now() - minutes * 60_000);
}

/** A QR code as the sticker shows it (QrBlock draws the same), of the example code only: it opens nothing. */
function stickerQr(value: string) {
  const matrix = qrMatrix(value, { ecc: 'Q' });
  const quiet = 4;
  const span = matrix.length + quiet * 2;
  return (
    <svg class="qr__svg" width={132} height={132} viewBox={`0 0 ${span} ${span}`} shape-rendering="crispEdges" focusable="false">
      <g transform={`translate(${quiet} ${quiet})`}>
        <path d={qrPath(matrix)} fill={PALETTE.navy} />
      </g>
    </svg>
  );
}

export const PICTURES: PictureSet = {
  /** The Fleet screen's "Papers" card: a vehicle off the road for a lapsed date, a driver's licence running out (PapersCard). */
  papers: () => (
    <Screen>
      <Card title={t('fleet.papers.cardTitle')}>
        <div class="rows">
          <div class="row row--static">
            <span class="row__ic">
              <Icon name="truck" size={24} />
            </span>
            <span class="row__body">
              <span class="row__t">{PLATE}</span>
              <span class={paperLineClass('lapsed')}>{paperLine({ kind: 'insurance', state: 'lapsed', expiresAt: dayFrom(-2), daysLeft: -2 }, t)}</span>
              <span class="row__s">{t('fleet.papers.onShiftEnds')}</span>
            </span>
            <span class="row__end">
              <Pill tone="danger" dot>
                {t('fleet.papers.offRoad')}
              </Pill>
            </span>
          </div>
          <div class="row row--static">
            <span class="row__ic">
              <Icon name="person" size={24} />
            </span>
            <span class="row__body">
              <span class="row__t">{DRIVER}</span>
              <span class={paperLineClass('due')}>{paperLine({ kind: 'licence', state: 'due', expiresAt: dayFrom(12), daysLeft: 12 }, t)}</span>
              <span class="row__s row__s--warn">{t('fleet.papers.cardSentRow')}</span>
            </span>
            <span class="row__end">
              <Pill tone="warn" dot>
                {t('fleet.papers.runningOut')}
              </Pill>
            </span>
          </div>
        </div>
        <p class="hint">{t('fleet.papers.counts', { inDate: 9, unrecorded: 1 })}</p>
      </Card>
    </Screen>
  ),
  /** A vehicle's dashboard sticker, under its "QR": the code, its check code, "Print this sticker" and "Make a new sticker". */
  codes: () => (
    <Screen>
      <Card title={t('fleet.vehicles.qrSheetTitle', { plate: PLATE })}>
        <p class="t-body">{t('fleet.vehicles.qrBody')}</p>
        <div class="qr">
          {stickerQr(STICKER)}
          <p class="qr__cap">{STICKER}</p>
        </div>
        <p class="t-body">
          <strong>{t('common.sticker.checkLine', { check: checkPrinted(CHECK) })}</strong>
        </p>
        <p class="hint">{t('common.sticker.checkWhy')}</p>
        <Button variant="outline" chevron={false} onClick={nothing}>
          {t('fleet.vehicles.printSticker')}
        </Button>
        <Button variant="link" icon="badge" full={false} onClick={nothing}>
          {t('common.sticker.renew')}
        </Button>
      </Card>
    </Screen>
  ),
  /** The Fleet screen's "Standing still or silent": one vehicle standing, where, and how the call went (StandstillCard). */
  still: () => (
    <Screen>
      <Card
        title={t('fleet.still.title')}
        aside={
          <Pill tone="warn" dot>
            {t('fleet.still.toCall', { n: 1 })}
          </Pill>
        }
      >
        <div class="kv">
          <span>
            <span class="mono-t">{PLATE}</span>
            {` · ${DRIVER}`}
          </span>
          <Pill tone="warn">{t('fleet.still.stateOpen')}</Pill>
        </div>
        <p class="hint">{t('fleet.still.lineStanding', { minutes: '45 min', since: formatDate(minutesAgo(45), { hour: '2-digit', minute: '2-digit' }) })}</p>
        <span class="openmaps">
          <Icon name="pin" size={20} />
          <span>{t('fleet.still.where')}</span>
        </span>
        <p class="hint">{t('fleet.still.callFirst')}</p>
        <div class="btnrow">
          <Button chevron={false} full={false} onClick={nothing}>
            {t('fleet.still.outcome.all_well')}
          </Button>
          <Button chevron={false} variant="outline" full={false} onClick={nothing}>
            {t('fleet.still.outcome.no_answer')}
          </Button>
          <Button chevron={false} variant="outline" full={false} onClick={nothing}>
            {t('fleet.still.outcome.problem')}
          </Button>
        </div>
        <p class="hint">
          {t('fleet.still.silenceOn', { minutes: '30 min' })}{' '}
          <Button variant="link" icon="edit" full={false} onClick={nothing}>
            {t('fleet.still.change')}
          </Button>
        </p>
      </Card>
    </Screen>
  ),
  /** Earnings' "Where the money is": booked as owed, on its way, and paid out, three lines and never one number. */
  money: () => (
    <Screen>
      <p class="scr__title">{t('fleet.earn.title')}</p>
      <Card title={t('fleet.earn.moneyTitle')}>
        <div class="kv">
          <span>{t('fleet.earn.owed')}</span>
          <b class="mono-t">{cash(48200, CURRENCY)}</b>
        </div>
        <div class="kv">
          <span>{t('fleet.earn.inFlight')}</span>
          <b class="mono-t">{cash(12500, CURRENCY)}</b>
        </div>
        <div class="kv">
          <span>{t('fleet.earn.settled')}</span>
          <b class="mono-t">{cash(35700, CURRENCY)}</b>
        </div>
        <p class="card__note">{t('fleet.earn.moneyNote')}</p>
      </Card>
    </Screen>
  ),
};
