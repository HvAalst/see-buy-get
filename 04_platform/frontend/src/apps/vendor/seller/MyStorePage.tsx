import { useState } from 'preact/hooks';
import type { SbgClient } from '../../../lib/sbg';
import { codeInPicture } from '../../../shared/codePicture';
import { formatDate, useT } from '../../../shared/i18n';
import { LearnCard } from '../../../shared/learn/LearnCard';
import type { LessonAsk } from '../../../shared/learn/LearnPlayer';
import { addPictureGroup } from '../../../shared/learn/pictures';
import { Button, Card, ErrorNote, Icon, Note, OpensRow, PhotoField, QrBlock, Sheet } from '../../../shared/ui';
import { Scanner } from '../../../shared/ui/Scanner';
import { money } from '../logic';
import type { SellerPayWay, SellerView } from './api';
import { hasPayWay, payChange } from './logic';
import { StoppedNote } from './parts';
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

/** Where buyers pay them: a number, a QR code of their own bank or wallet, or both. A change is shown to buyers a day later, and that is said first. */
export function PayWaySheet({ me, state, actions, onClose }: { me: SellerView; state: SellerState; actions: SellerActions; onClose: () => void }) {
  const t = useT();
  const kept: SellerPayWay = me.payWay;
  const [payTo, setPayTo] = useState(kept.payTo ?? '');
  const [code, setCode] = useState(kept.code ?? '');
  const [scanning, setScanning] = useState(false);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const change = payChange(kept, { payTo, code });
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
  return (
    <Sheet open onClose={onClose} title={t('seller.pay.title')}>
      <p class="t-body">{t('seller.pay.lede')}</p>
      {kept.pausedUntil ? <Note tone="warn" icon="clock" title={t('seller.pay.waits', { when: formatDate(kept.pausedUntil, { dateStyle: 'medium', timeStyle: 'short' }) })} /> : null}
      <div class="field">
        <label class="field__label" for="seller-payto">
          {t('seller.pay.number')}
        </label>
        <input id="seller-payto" class="input" maxLength={120} autocomplete="off" value={payTo} onInput={(e) => { const v = e.currentTarget.value; edit(() => setPayTo(v)); }} />
        <p class="card__note">{t('seller.pay.numberHint')}</p>
      </div>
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
        <label class="btn btn--link">
          <Icon name="image" size={20} class="btn__ic" />
          <span>{t('seller.pay.picture')}</span>
          <input
            id="seller-paycode-picture"
            class="sr-only"
            type="file"
            data-upload="photo"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (file) void picture(file);
            }}
          />
        </label>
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
  const { check } = me;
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
          {state.error ? <ErrorNote error={state.error} showDetail /> : null}
          <Button chevron={false} icon="send" busy={state.busy === 'id'} disabled={!ref} onClick={() => void actions.sendId(ref).then((ok) => ok && onClose())}>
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
