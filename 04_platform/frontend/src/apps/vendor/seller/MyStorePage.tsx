import { useState } from 'preact/hooks';
import type { SbgClient } from '../../../lib/sbg';
import { CopyButton } from '../../../shared/CopyButton';
import { codeInPicture } from '../../../shared/codePicture';
import { EXAMPLE_PAGE } from '../../../shared/exampleSeller';
import { frontDoorUrl } from '../../../shared/frontDoor';
import { pageNameFor } from '../../../shared/handle';
import { formatDate, useT } from '../../../shared/i18n';
import { LearnCard } from '../../../shared/learn/LearnCard';
import type { LessonAsk } from '../../../shared/learn/LearnPlayer';
import { addPictureGroup } from '../../../shared/learn/pictures';
import { practiceRun } from '../../../shared/learn/practice-boot';
import { IBAN_LENGTH } from '../../../shared/payTo';
import { Button, Card, ErrorNote, Icon, Note, OpensRow, PhotoField, QrBlock, Sheet } from '../../../shared/ui';
import { Scanner } from '../../../shared/ui/Scanner';
import { money } from '../logic';
import type { SellerPayWay, SellerView } from './api';
import { addressSaid, hasPayWay, payChange, payToKept, payToOf } from './logic';
import { PictureChoice, StoppedNote } from './parts';
import { QrGuide } from './QrGuide';
import type { SellerActions, SellerState } from './useSellerApp';

// The pictures of the Store app's lesson: fetched when a page of it first shows one, never at the start.
addPictureGroup('store', () => import('../../../shared/learn/pictures/store'));

/**
 * 2026-12-30 — THE STORE OF SOMEBODY WHO SELLS IN A CHAT: its name, the two things it cannot sell without (where buyers pay, and the
 * photo of an ID that our staff look at once), how much it may sell now, and its lesson, with a practice round on these same pages
 * (../learn). How they sign in stands in the menu, as in every app.
 */
export function MyStorePage({ state, actions, sbg = null, lessonAsk = null }: { state: SellerState; actions: SellerActions; sbg?: SbgClient | null; lessonAsk?: LessonAsk | null }) {
  const t = useT();
  const { me, needs } = state;
  if (!me) return <p class="hint" role="status">{t(state.stale ? 'seller.orders.noSignal' : 'seller.orders.reading')}</p>;
  const close = () => actions.openNeeds(null);
  const id = me.check.state;
  return (
    <div class="scr">
      <h1 class="scr__title"><bdi>{me.name}</bdi></h1>
      <p class="scr__lede">{t('seller.store.lede')}</p>
      <StoppedNote me={me} />
      {me.on ? null : <Note tone="info" icon="clock" title={t('seller.new.notHere')} detail={t('seller.new.notHereSub')} />}
      <section class="sect" aria-labelledby="seller-needs">
        <h2 class="sect__title" id="seller-needs">{t('seller.store.needs')}</h2>
        <div class="rows">
          <OpensRow icon="wallet" title={t('seller.pay.title')} sub={me.payWay.payTo ? <bdi dir="ltr">{me.payWay.payTo}</bdi> : t(me.payWay.code ? 'seller.pay.byCode' : 'seller.pay.none')} asks={!hasPayWay(me.payWay)} onOpen={() => actions.openNeeds('pay')} />
          <OpensRow icon="badge" title={t('seller.id.title')} sub={t(`seller.id.${id}`)} asks={id === 'none' || id === 'refused'} onOpen={() => actions.openNeeds('id')} />
        </div>
      </section>
      <PagePart me={me} />
      <Card title={t('seller.limits.title')}>
        <p class="t-body">{me.openMost ? t('seller.limits.open', { n: me.open, most: me.openMost }) : t('seller.limits.free')}</p>
        {me.most ? <p class="t-body">{t('seller.limits.price', { sum: money(me.most, me.currency) })}</p> : null}
        {me.openMost ? <p class="card__note">{t('seller.limits.why')}</p> : null}
      </Card>
      <LearnCard sbg={sbg} who={me.vendorId} app="vendor" country={me.country} currency={me.currency} ask={lessonAsk} />
      {needs === 'pay' ? <PayWaySheet me={me} state={state} actions={actions} onClose={close} /> : null}
      {needs === 'id' ? <IdSheet me={me} state={state} actions={actions} onClose={close} /> : null}
    </div>
  );
}

/** Their page for everybody, /@name: its address to put in a profile; before their ID is looked at, what it will be. */
function PagePart({ me }: { me: SellerView }) {
  const t = useT();
  const door = new URL(frontDoorUrl(), globalThis.location?.href ?? 'https://seebuyget.com/').href;
  const name = practiceRun() ? EXAMPLE_PAGE : pageNameFor(me.name, me.country);
  if (me.handle && me.pageUrl)
    return (
      <section class="sect" aria-labelledby="seller-page-part">
        <h2 class="sect__title" id="seller-page-part">{t('seller.page.title')}</h2>
        <Card>
          <p class="t-body">{t('seller.page.lede')}</p>
          <p class="salepage"><bdi dir="ltr">{addressSaid(me.pageUrl)}</bdi></p>
          <div class="saleshare">
            <CopyButton text={me.pageUrl} label={t('seller.page.copy')} copied={t('seller.copied')} variant="primary" />
            <CopyButton text={me.pageUrl} words={t('seller.page.words')} withWords share label={t('seller.link.share')} copied={t('seller.copied')} />
          </div>
          <div class="linkcol">
            <a class="btn btn--link" href={me.pageUrl} target="_blank" rel="noopener noreferrer" data-example={practiceRun() ? '' : undefined}>
              <Icon name="eye" size={20} class="btn__ic" />
              <span>{t('seller.page.see')}</span>
            </a>
          </div>
        </Card>
      </section>
    );
  // A name in other letters than ours gives no address that can be said beforehand.
  if (!name) return null;
  return (
    <section class="sect" aria-labelledby="seller-page-part">
      <h2 class="sect__title" id="seller-page-part">{t('seller.page.title')}</h2>
      <Card>
        <p class="t-body">{t('seller.page.willBe')}</p>
        <p class="salepage"><bdi dir="ltr">{addressSaid(door)}@{name}</bdi></p>
        <p class="card__note">{t('seller.page.taken')}</p>
      </Card>
    </section>
  );
}

/** Where buyers pay them: a number, a QR code of their own bank or wallet, or both. A change is shown to buyers a day later, and that is said first. */
export function PayWaySheet({ me, state, actions, onClose }: { me: SellerView; state: SellerState; actions: SellerActions; onClose: () => void }) {
  const t = useT();
  const kept: SellerPayWay = me.payWay;
  const first = payToKept(kept.payTo);
  const [typed, setTyped] = useState(first.typed);
  const [name, setName] = useState(first.name);
  const [code, setCode] = useState(kept.code ?? '');
  const [scanning, setScanning] = useState(false);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [guide, setGuide] = useState(false);
  const to = payToOf(typed, name);
  // What stands there as it was kept is no change, however the spaces in it fall.
  const same = typed === first.typed && to.name === first.name;
  const change = to.iban === 'wrong' ? null : payChange(kept, { payTo: same ? (kept.payTo ?? '') : to.payTo, code });
  const had = hasPayWay(kept);
  const busy = state.busy === 'pay' || reading;
  const edit = (fn: () => void) => {
    setProblem(null);
    actions.clearError();
    fn();
  };
  const picture = async (file: File) => {
    setReading(true);
    setProblem(null);
    const found = await codeInPicture(file).catch(() => null);
    setReading(false);
    if (found) edit(() => setCode(found));
    else setProblem(t('seller.pay.noCode'));
  };
  // In place of the sheet, so nothing lies over another; what was typed is kept here.
  if (guide)
    return (
      <QrGuide
        onScan={() => {
          setGuide(false);
          setScanning(true);
        }}
        onPicture={(file) => {
          setGuide(false);
          void picture(file);
        }}
        onClose={() => setGuide(false)}
      />
    );
  return (
    <Sheet open onClose={onClose} title={t('seller.pay.title')}>
      <p class="t-body">{t('seller.pay.lede')}</p>
      {kept.pausedUntil ? <Note tone="warn" icon="clock" title={t('seller.pay.waits', { when: formatDate(kept.pausedUntil, { dateStyle: 'medium', timeStyle: 'short' }) })} /> : null}
      <div class="field">
        <label class="field__label" for="seller-payto">
          {t('seller.pay.number')}
        </label>
        <input id="seller-payto" class="input" maxLength={120} autocomplete="off" value={typed} aria-describedby="seller-payto-said" onInput={(e) => { const v = e.currentTarget.value; edit(() => setTyped(v)); }} />
        <p class="card__note" id="seller-payto-said">{t(IBAN_LENGTH[me.country] ? 'seller.pay.numberHintIban' : 'seller.pay.numberHint')}</p>
        <div role="status">
          {to.iban === 'ok' ? (
            <p class="salesaid">
              <Icon name="check" size={20} /> <span>{t('seller.pay.ibanOk')}</span>
            </p>
          ) : to.iban === 'wrong' ? (
            <p class="salesaid">
              <Icon name="warning" size={20} /> <span>{t('seller.pay.ibanWrong')}</span>
            </p>
          ) : null}
        </div>
      </div>
      {to.iban === 'ok' ? (
        <div class="field">
          <label class="field__label" for="seller-payname">
            {t('seller.pay.name')}
          </label>
          <input id="seller-payname" class="input" maxLength={70} autocomplete="name" value={to.name} onInput={(e) => { const v = e.currentTarget.value; edit(() => setName(v)); }} />
          <p class="card__note">{t('seller.pay.nameHint')}</p>
        </div>
      ) : null}
      <p class="field__label">{t('seller.pay.code')}</p>
      {code ? (
        <div class="saleqr">
          <QrBlock value={code} size={180} ecc="M" label={t('seller.pay.codeLabel')} />
          <p class="card__note">{code === kept.code && kept.payee ? t('seller.pay.payee', { name: kept.payee }) : t('seller.pay.tryIt')}</p>
        </div>
      ) : (
        <p class="card__note">{t('seller.pay.codeHint')}</p>
      )}
      <div class="linkcol">
        <Button variant="link" icon="camera" full={false} disabled={busy} onClick={() => setScanning(true)}>
          {t('seller.pay.scan')}
        </Button>
        <PictureChoice id="seller-paycode-picture" disabled={busy} onCodePicture={(file) => void picture(file)} />
        <Button variant="link" icon="info" full={false} onClick={() => setGuide(true)}>
          {t('seller.qr.more')}
        </Button>
        {code ? (
          <Button variant="link" icon="close" full={false} disabled={busy} onClick={() => edit(() => setCode(''))}>
            {t('seller.pay.takeOff')}
          </Button>
        ) : null}
      </div>
      {problem ? <Note tone="warn" icon="warning" title={problem} /> : null}
      {state.error ? <ErrorNote error={state.error} showDetail /> : null}
      <p class="hint">{t('seller.pay.never')}</p>
      {change && had ? <p class="hint">{t('seller.pay.dayLater')}</p> : null}
      <Button chevron={false} icon="check" busy={state.busy === 'pay'} disabled={busy || !change} onClick={() => void actions.setPayWay(change!).then((ok) => ok && onClose())}>
        {t('seller.pay.save')}
      </Button>
      <Button variant="link" icon="chevronLeft" onClick={onClose}>
        {t('common.back')}
      </Button>
      <Scanner open={scanning} expect="paycode" title={t('seller.pay.scan')} instead={t('seller.pay.instead')} onResult={(v) => edit(() => setCode(v))} onClose={() => setScanning(false)} />
    </Sheet>
  );
}

/** The photo of their ID: looked at once by our staff and deleted at the decision; asked again only with the reason. */
export function IdSheet({ me, state, actions, onClose }: { me: SellerView; state: SellerState; actions: SellerActions; onClose: () => void }) {
  const t = useT();
  const [ref, setRef] = useState('');
  const [name, setName] = useState(me.name);
  const { check } = me;
  const said = name.trim();
  const ask = check.state === 'none' || check.state === 'refused';
  return (
    <Sheet open onClose={onClose} title={t('seller.id.title')}>
      {check.state === 'ok' ? <Note tone="ok" icon="check" title={t('seller.id.ok')} detail={t('seller.id.okSub')} /> : null}
      {check.state === 'waiting' ? <Note tone="info" icon="clock" title={t('seller.id.waiting')} detail={t('seller.id.waitingSub')} /> : null}
      {check.state === 'refused' ? <Note tone="warn" icon="warning" title={t('seller.id.refused')} detail={<bdi>{check.reason}</bdi>} /> : null}
      {ask ? (
        <>
          <p class="t-body">{t('seller.id.why')}</p>
          <ul class="bullets">
            <li>{t('seller.id.which')}</li>
            <li>{t('seller.id.cover')}</li>
            <li>{t('seller.id.gone')}</li>
          </ul>
          <PhotoField id="seller-id" value={ref} onCapture={setRef} upload={actions.uploadId} label={t('seller.id.take')} />
          <div class="field">
            <label class="field__label" for="seller-id-name">
              {t('seller.id.name')}
            </label>
            <input id="seller-id-name" class="input" maxLength={60} autocomplete="off" value={name} onInput={(e) => { actions.clearError(); setName(e.currentTarget.value); }} />
            <p class="card__note">{t('seller.id.nameHint')}</p>
          </div>
          {state.error ? <ErrorNote error={state.error} showDetail /> : null}
          <Button chevron={false} icon="send" busy={state.busy === 'id'} disabled={!ref || said.length < 2} onClick={() => void actions.sendId(ref, said === me.name ? undefined : said).then((ok) => ok && onClose())}>
            {t('seller.id.send')}
          </Button>
        </>
      ) : null}
      <Button variant="link" icon="chevronLeft" onClick={onClose}>
        {t('common.back')}
      </Button>
    </Sheet>
  );
}
