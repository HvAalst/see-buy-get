import { addEnglish, readerLocale, useT, wordsOf } from '../../i18n';
import { enAgent } from '../../i18n/catalogs/en.agent';
import { cash } from '../../money';
import { Button, Card, GlanceNumber, Icon, Note } from '../../ui';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-14 — pictures for the Shop app's money lesson (shop.float; ../pictures.tsx says what a picture is): the balance on
 * "My shop" and its Top up sheet (apps/agent/screens/HomeScreen.tsx), the lines under Records › Earnings (RecordsScreen.tsx),
 * a locked counter, and the money taken at hand-out (ReleaseScreen.tsx), drawn with the same parts and the same words, for
 * the practice round's example parcel (apps/agent/learn/world.ts: TRY001, 350 shillings; the example shop charges 35). The
 * Shop app's words come with them, so the console's "To check" draws them too.
 */
addEnglish(enAgent);
wordsOf('agent', 'goods', 'counter');

/** The practice round's example parcel, its price and the example shop's own price (apps/agent/learn/world.ts). */
const PARCEL = 'TRY001';
const CURRENCY = 'KES';
/** A payer's reference as the top-up gives it (foundation/funding: SBG-XXXX-XXXX). Example data, never words. */
const REFERENCE = 'SBG-7K4M-Q9RT';
/** Written in the reader's language when it is drawn, never once when the file loads. */
const kes = (v: number) => cash(v, CURRENCY);

/** A picture does nothing: a tap here is never asked for. */
const nothing = () => undefined;

/** "Your balance": the money the day runs on, as "My shop" shows it to the shop's own sign-in. */
function Balance() {
  const t = useT();
  return (
    <Screen>
      <GlanceNumber
        label={t('agent.home.walletLabel')}
        value={kes(2400)}
        sub={t('agent.home.chargePer', { price: kes(35) })}
        // 2026-12-14 — and its credit line under it, nothing drawn on it yet (example: twenty parcels at the example price).
        also={t('agent.home.creditLeft', { left: kes(700), limit: kes(700) })}
        aside={
          <Button variant="link" icon="wallet" full={false} onClick={nothing}>
            {t('agent.home.topUp')}
          </Button>
        }
      />
    </Screen>
  );
}

/** "Topping up": the sheet that asks to pay; the balance moves only once the payment is confirmed. */
function TopUp() {
  const t = useT();
  return (
    <Screen>
      <h2 class="sheet__title">{t('agent.home.topUpTitle')}</h2>
      <p class="t-body">{t('agent.home.topUpBody')}</p>
      <div class="field">
        <label class="field__label">{t('agent.home.amountIn', { currency: CURRENCY })}</label>
        <input class="input" type="number" value="2000" readOnly />
      </div>
      <div class="field">
        <label class="field__label">{t('agent.home.topUpPhone')}</label>
        <input class="input" type="tel" value="0712 345 678" readOnly />
      </div>
      <Button chevron={false} onClick={nothing}>
        {t('agent.home.askAmountPush', { amount: kes(2000) })}
      </Button>
    </Screen>
  );
}

/** One line of Records › Earnings, as the Shop app draws it (RecordsScreen's EarnRow). */
function Line({ word, sign, amount, reference, day }: { word: string; sign: '+' | '-'; amount: number; reference: string; day: string }) {
  return (
    <div class="row row--static">
      <span class="row__ic">
        <Icon name={sign === '+' ? 'wallet' : 'send'} size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{word}</span>
        <span class="row__s mono-t">{reference}</span>
        <span class="row__meta">{day}</span>
      </span>
      <span class="row__end">
        <b class={`amt amt--${sign === '+' ? 'in' : 'out'}`}>{`${sign}${kes(amount)}`}</b>
      </span>
    </div>
  );
}

/** "What a parcel takes, and what it gives": a top-up, then a cash parcel's price out and its take-in pay in, newest first. */
function Ledger() {
  const t = useT();
  // The day as the Records screen says it: in the reader's own way of writing a date.
  const day = new Date().toLocaleDateString(readerLocale());
  return (
    <Screen>
      <GlanceNumber label={t('agent.records.walletBalance')} value={kes(2085)} sub={t('agent.records.viewSummary', { in: kes(2035), out: kes(350), net: kes(1685) })} />
      <Card title={t('agent.records.earnings')}>
        <div class="rows" role="list">
          <Line word={t('agent.logic.ledgerPayout')} sign="+" amount={35} reference={PARCEL} day={day} />
          <Line word={t('agent.logic.ledgerFee')} sign="-" amount={350} reference={PARCEL} day={day} />
          <Line word={t('agent.logic.ledgerTopUp')} sign="+" amount={2000} reference={REFERENCE} day={day} />
        </div>
      </Card>
    </Screen>
  );
}

/** "Below zero, and a locked counter": the note on "My shop", and taking in closed until a top-up is confirmed. */
function Locked() {
  const t = useT();
  return (
    <Screen>
      <Note tone="danger" icon="lock" title={t('agent.logic.gateLockedTitle')} detail={t('agent.logic.gateLockedDetail')} />
      <Card title={t('agent.home.jobsTitle')}>
        <div class="rows" role="list">
          <button type="button" class="row" disabled onClick={nothing}>
            <span class="row__ic">
              <Icon name="box" size={24} />
            </span>
            <span class="row__body">
              <span class="row__t">{t('agent.accept.title')}</span>
              <span class="row__s">{t('agent.home.topUpFirst')}</span>
            </span>
            <span class="row__end">
              <Icon name="chevronRight" size={22} />
            </span>
          </button>
          <button type="button" class="row" onClick={nothing}>
            <span class="row__ic">
              <Icon name="person" size={24} />
            </span>
            <span class="row__body">
              <span class="row__t">{t('agent.counter.title')}</span>
              <span class="row__s">{t('agent.home.jobCounterSub')}</span>
            </span>
            <span class="row__end">
              <Icon name="chevronRight" size={22} />
            </span>
          </button>
        </div>
      </Card>
    </Screen>
  );
}

/** "Cash at the counter, both ways": money due at hand-out, said before the code, as the hand-out says it. */
function HandOut() {
  const t = useT();
  return (
    <Screen>
      <Card title={t('agent.release.confirmHandover')} label={PARCEL}>
        <Note tone="warn" icon="wallet" title={t('agent.release.wayBackTitle', { amount: kes(350) })} detail={t('agent.release.wayBackDetail')} />
        <Note tone="warn" icon="clock" title={t('agent.collect.holdingTitle', { amount: kes(40) })} detail={t('agent.collect.holdingDetail')} />
        <div class="field">
          <span class="field__label">{t('agent.release.enterCode')}</span>
        </div>
      </Card>
    </Screen>
  );
}

export const PICTURES: PictureSet = {
  balance: () => <Balance />,
  topUp: () => <TopUp />,
  ledger: () => <Ledger />,
  locked: () => <Locked />,
  handOut: () => <HandOut />,
};
