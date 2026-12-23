import { addEnglish, readerLocale, useT, wordsOf } from '../../i18n';
import { enAgent } from '../../i18n/catalogs/en.agent';
import { enRefusal } from '../../i18n/catalogs/en.refusal';
import { cash } from '../../money';
import { refusalSays } from '../../refusal';
import { slotName } from '../../shelfSlot';
import { Button, Card, CodeBoxes, Note } from '../../ui';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-14 — pictures for the Shop app's second lesson, a parcel nobody collects and a parcel going back (../pictures.tsx
 * says what a picture is): the counter's "Waiting to be collected" list and its hand-overs (apps/agent/screens/ReleaseScreen.tsx
 * and CollectScreen.tsx), and a load refused at the door as "Freight you posted" shows it (shared/RefusalCard.tsx), drawn with
 * the same parts and the same words, for example parcels in the practice round's style (TRY001). The Shop app's words, and the
 * refusal card's, come with them, so the console's "To check" draws them too.
 */
addEnglish({ ...enAgent, ...enRefusal });
wordsOf('agent', 'goods', 'counter', 'refusal');

/** The example parcel waiting past its free window, and the one waiting inside it. */
const LATE = 'TRY001';
const WAITING = 'TRY003';
/** The example of goods turned round at a hub, back at the shop under a new number. */
const BACK = 'TRY002';
/** Written in the reader's language when it is drawn, never once when the file loads. */
const holding = () => cash(40, 'KES');
const wayBack = () => cash(350, 'KES');
/** A day said as the counter says it, in the reader's language. */
const day = (iso: string) => new Date(iso).toLocaleDateString(readerLocale());

/** "Three free days": the shelf's waiting list, the longest first, one of them past its free window, each with "Message". */
function Waiting() {
  const t = useT();
  const rows = [
    { id: LATE, slot: 'Green-3', since: '2026-12-08T09:00:00Z', late: true },
    { id: WAITING, slot: 'Blue-1', since: '2026-12-13T09:00:00Z', late: false },
  ];
  return (
    <Screen>
      <h1 class="scr__title">{t('agent.counter.title')}</h1>
      <Card title={t('agent.counter.waitingTitle')}>
        <p class="card__note">{t('agent.counter.waitingBody')}</p>
        <div class="rows" role="list">
          {rows.map((x) => (
            <div key={x.id} class="row row--static">
              <span class="row__body">
                <span class="row__t">{x.id}</span>
                <span class="row__s">
                  {t('agent.counter.onShelf', { slot: slotName(x.slot, t) })}
                  {` · ${t('agent.counter.since', { when: day(x.since) })}`}
                  {x.late ? ` · ${t('agent.counter.unclaimed')}` : ''}
                </span>
              </span>
              <span class="row__end">
                <Button variant="link" icon="chat" full={false} chevron={false} onClick={() => undefined}>
                  {t('agent.counter.message')}
                </Button>
              </span>
            </div>
          ))}
        </div>
      </Card>
    </Screen>
  );
}

/** "A late collection": found by its order code, the money for the extra days said before the hand-over button. */
function ExtraDays() {
  const t = useT();
  return (
    <Screen>
      <h1 class="scr__title">{t('agent.counter.title')}</h1>
      <Card label={LATE}>
        <p class="card__note">{t('agent.release.fetchShelf', { slot: slotName('Green-3', t) })}</p>
      </Card>
      <Note tone="warn" icon="clock" title={t('agent.collect.holdingTitle', { amount: holding() })} detail={t('agent.collect.holdingDetail')} />
      <div class="scr__cta">
        <Button onClick={() => undefined}>{t('agent.collect.handOverGood')}</Button>
      </div>
      <Button variant="outline" onClick={() => undefined}>
        {t('agent.collect.reportProblem')}
      </Button>
    </Screen>
  );
}

/** "Goods coming back to their sender": the way back collected in cash before the four-digit code and the hand-over. */
function WayBack() {
  const t = useT();
  return (
    <Screen>
      <h1 class="scr__title">{t('agent.counter.title')}</h1>
      <Card title={t('agent.release.confirmHandover')} label={BACK}>
        <p class="card__note">{t('agent.release.fetchShelf', { slot: slotName('Green-3', t) })}</p>
        <Note tone="warn" icon="wallet" title={t('agent.release.wayBackTitle', { amount: wayBack() })} detail={t('agent.release.wayBackDetail')} />
        <div class="field">
          <span class="field__label">{t('agent.release.enterCode')}</span>
          <CodeBoxes id="picture-wayback-code" label={t('agent.release.codeBoxLabel')} value="4817" onInput={() => undefined} />
        </div>
        <div class="scr__cta">
          <Button onClick={() => undefined}>{t('agent.release.confirmHandover')}</Button>
        </div>
      </Card>
    </Screen>
  );
}

/** "Freight refused at the door": what happened, by when to say where the goods go, and the three answers. */
function Refused() {
  const t = useT();
  // A load posted from the counter is picked up at the shop that posted it.
  const pickup = t('agent.learn.world.shop');
  return (
    <Screen>
      <h1 class="scr__title">{t('agent.freight.title')}</h1>
      <Card title={t('refusal.head')}>
        {refusalSays({ at: '2026-12-14T08:00:00Z', decideBy: '2026-12-16T08:00:00Z' }, pickup, t).map((line) => (
          <p class="card__note" key={line}>
            {line}
          </p>
        ))}
        <div class="btnrow">
          <Button full={false} chevron={false} onClick={() => undefined}>
            {t('refusal.back', { pickup })}
          </Button>
          <Button variant="outline" full={false} onClick={() => undefined}>
            {t('refusal.elsewhere')}
          </Button>
          <Button variant="link" icon="refresh" full={false} onClick={() => undefined}>
            {t('refusal.giveUp')}
          </Button>
        </div>
      </Card>
    </Screen>
  );
}

export const PICTURES: PictureSet = {
  waiting: () => <Waiting />,
  extraDays: () => <ExtraDays />,
  wayBack: () => <WayBack />,
  refused: () => <Refused />,
};
