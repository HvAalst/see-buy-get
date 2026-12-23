import { addEnglish, useT, wordsOf, type MessageKey } from '../../i18n';
import { enAgent } from '../../i18n/catalogs/en.agent';
import { cash } from '../../money';
import { Button, Card, CheckGate, Choice, GlanceNumber, Icon, Note } from '../../ui';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-14 — pictures for the shop lessons' pages (../pictures.tsx says what a picture is): the Shop app's take-in screen
 * (apps/agent/screens/AcceptScreen.tsx) and its refusal sheet (RefuseAtCounterSheet.tsx), drawn with the same parts and the
 * same words, for the example parcel of the practice round (apps/agent/learn/world.ts: TRY001, 350 shillings, an example shop
 * in another town). The Shop app's words come with them, so the console's "To check" draws them too.
 */
addEnglish(enAgent);
wordsOf('agent', 'goods', 'counter');

/** The practice round's example parcel and its price (apps/agent/learn/world.ts). */
const PARCEL = 'TRY001';
/** Written in the reader's language when it is drawn, never once when the file loads. */
const price = () => cash(350, 'KES');

/** The scan box as the take-in draws it (ScanField), with the example parcel's number in it. */
function ScanBox() {
  const t = useT();
  return (
    <div class="field">
      <label class="field__label">{t('agent.accept.scanLabel')}</label>
      <div class="scanfield">
        <input class="input input--mono scanfield__input" value={PARCEL} readOnly placeholder={t('agent.scanPlaceholder')} />
        <button type="button" class="scanfield__btn" onClick={() => undefined}>
          <Icon name="scan" size={22} />
          <span>{t('common.scan.button')}</span>
        </button>
      </div>
    </div>
  );
}

/** What a booking fills in: where it goes, and its size. */
function Booked({ label }: { label: string }) {
  const t = useT();
  return (
    <Card label={label}>
      <div class="kv">
        <span>{t('agent.accept.goingTo')}</span>
        <b>{t('agent.learn.world.destShop')}</b>
      </div>
      <div class="kv">
        <span>{t('agent.accept.size')}</span>
        <b>{`M · 2 kg · ${t('agent.accept.fragile')}`}</b>
      </div>
    </Card>
  );
}

/** "Scan first": the parcel's number in the box, and the booking filled in by itself. */
function ScanFirst() {
  const t = useT();
  return (
    <Screen>
      <h1 class="scr__title">{t('agent.accept.title')}</h1>
      <Card>
        <ScanBox />
      </Card>
      <Booked label={t('agent.accept.bookedInApp')} />
    </Screen>
  );
}

/** "No signal": a parcel booked to be handed in here, scanned with no signal: set aside, never a walk-up. */
function SetAside() {
  const t = useT();
  return (
    <Screen>
      <h1 class="scr__title">{t('agent.accept.title')}</h1>
      <Card>
        <ScanBox />
      </Card>
      <Note tone="warn" icon="offline" title={t('agent.accept.bookedNoSignal')} detail={t('agent.accept.bookedNoSignalDetail')} />
    </Screen>
  );
}

/** "The price on the screen": collect in cash, locked when booked, and the button that names the amount. */
function PriceOnScreen() {
  const t = useT();
  return (
    <Screen>
      <GlanceNumber label={t('agent.accept.collectCash')} value={price()} sub={t('agent.accept.priceLocked')} />
      <Booked label={t('agent.accept.bookedInApp')} />
      <div class="scr__cta">
        <Button onClick={() => undefined}>{t('agent.accept.collectAndTakeIn', { amount: price() })}</Button>
        <Button variant="link" icon="close" onClick={() => undefined}>
          {t('agent.refuse.open')}
        </Button>
      </div>
    </Screen>
  );
}

/** "A store's parcel that crosses a border": its papers looked for in the pouch, and not ticked before they are seen. */
function CustomsPapers() {
  const t = useT();
  return (
    <Screen>
      <Note tone="info" icon="wallet" title={t('agent.accept.prepaidTitle')} detail={t('agent.accept.prepaidDetail')} />
      <Card label={t('agent.accept.papersLabel')}>
        <p class="card__note">{t('agent.accept.papersNote', { crossing: 'UG→KE' })}</p>
        <CheckGate items={[{ key: 'papers', label: t('agent.accept.papersItem', { n: 2 }) }]} checked={[]} onChange={() => undefined} />
      </Card>
      <div class="scr__cta">
        <Button onClick={() => undefined} disabled>
          {t('agent.accept.takeIn')}
        </Button>
        <p class="hint">{t('agent.accept.papersFirst')}</p>
      </div>
    </Screen>
  );
}

/** The reasons a booked parcel is refused at the counter, as the Shop app lists them (RefuseAtCounterSheet). */
const REASONS: ReadonlyArray<{ value: string; labelKey: MessageKey }> = [
  { value: 'forbidden_goods', labelKey: 'agent.refuse.r.forbiddenGoods' },
  { value: 'poorly_packed', labelKey: 'agent.refuse.r.poorlyPacked' },
  { value: 'damaged', labelKey: 'agent.refuse.r.damaged' },
  { value: 'too_big', labelKey: 'agent.refuse.r.tooBig' },
  { value: 'no_papers', labelKey: 'agent.refuse.r.noPapers' },
  { value: 'label_unreadable', labelKey: 'agent.refuse.r.labelUnreadable' },
  { value: 'other', labelKey: 'agent.refuse.r.other' },
];

/** "Refuse it, and say why": the reason chosen, the photo of the parcel as it is, then the refusal sent. */
function Refuse() {
  const t = useT();
  return (
    <Screen>
      <h2 class="sheet__title">{t('agent.refuse.title', { parcel: PARCEL })}</h2>
      <p class="t-body">{t('agent.refuse.lede')}</p>
      <Choice id="picture-refuse-why" label={t('agent.refuse.why')} options={REASONS.map((r) => ({ value: r.value, label: t(r.labelKey) }))} value="damaged" onChange={() => undefined} />
      <div class="photo">
        <button type="button" class="photo__btn" onClick={() => undefined}>
          <Icon name="camera" size={24} />
          <span>{t('agent.refuse.photo')}</span>
        </button>
      </div>
      <Button chevron={false} disabled onClick={() => undefined}>
        {t('agent.refuse.confirm')}
      </Button>
      <p class="hint">{t('agent.refuse.photoFirst')}</p>
    </Screen>
  );
}

export const PICTURES: PictureSet = {
  scanFirst: () => <ScanFirst />,
  setAside: () => <SetAside />,
  price: () => <PriceOnScreen />,
  papers: () => <CustomsPapers />,
  refuse: () => <Refuse />,
};
