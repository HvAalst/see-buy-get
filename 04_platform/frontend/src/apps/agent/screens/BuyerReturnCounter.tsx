import { useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import type { BuyerReturnsApi, CounterReturnDone, CounterReturnView } from '../../../lib/sbg/personas/buyer-returns';
import { formatMoney, useT } from '../../../shared/i18n';
import type { Uploaded } from '../../../shared/upload';
import { Button, Card, ErrorNote, Note } from '../../../shared/ui';
import { counterBlock, counterMoney, counterPaid, type CounterMoneyAsk } from '../counterPay';
import type { AgentActions } from '../useAgentApp';
import { CounterPay, type CounterPayProps } from './CounterPayCard';
import { PhotoField } from './PhotoField';
import { TakenInLabel } from './TakenInLabel';

/**
 * 2026-12-15 — A RETURN A BUYER BRINGS (backend buyer-return.service.ts), at the counter it was collected at. The code from the
 * buyer's app is looked up first — whose, where it goes back to, and the cash to take where the buyer pays — then, with a photo
 * of the parcel as it is handed in, taken in: made, billed to whoever pays, on this shop's shelf like any parcel.
 */
export function BuyerReturnCounter({ did, api, upload, counter }: {
  did: string | undefined;
  api: BuyerReturnsApi | undefined;
  upload: (file: File) => Promise<Uploaded>;
  /** 2026-12-27 — paid by phone or QR code where that works here (counterPay.ts); absent, the buyer pays in cash. */
  counter?: Omit<CounterMoneyAsk, 'due'> & { busy: string | null; actions: CounterPayProps['actions'] & Pick<AgentActions, 'paymentUsed'> };
}) {
  const t = useT();
  const [code, setCode] = useState('');
  const [found, setFound] = useState<CounterReturnView | null>(null);
  const [photo, setPhoto] = useState('');
  const [done, setDone] = useState<CounterReturnDone | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  if (!api || !did) return null;

  const reset = () => {
    setCode('');
    setFound(null);
    setPhoto('');
    setDone(null);
    setError(null);
  };
  const look = async () => {
    setBusy(true);
    setError(null);
    const r = await api.atCounter(did, code.trim().toUpperCase());
    setBusy(false);
    if (r.error) return setError(r.error);
    setFound(r.data ?? null);
  };
  const paying = counter && found?.cashDue != null ? counterMoney({ ...counter, due: { for: 'buyer_return', ref: code.trim().toUpperCase(), amount: found.cashDue, currency: found.currency } }) : null;
  const digital = paying?.way === 'digital';
  const blocked = counter ? counterBlock(paying, counter.online, t) : null;
  const takeIn = async () => {
    if (blocked) return;
    setBusy(true);
    setError(null);
    const r = await api.takeIn(did, code.trim().toUpperCase(), photo, counterPaid(paying));
    setBusy(false);
    if (r.error) return setError(r.error);
    if (paying) counter?.actions.paymentUsed();
    setDone(r.data ?? null);
  };
  const label = done?.label as { svg?: string } | undefined;

  return (
    <Card title={t('returns.counter.title')}>
      {error ? <ErrorNote error={error} showDetail /> : null}
      {done ? (
        <>
          <Note
            tone="ok"
            icon="check"
            title={done.cashTaken != null ? t('returns.counter.doneCash', { parcel: done.parcelId, amount: formatMoney(done.cashTaken, done.currency) }) : t('returns.counter.done', { parcel: done.parcelId })}
            detail={label?.svg ? t('returns.counter.label') : undefined}
          />
          {label?.svg ? <TakenInLabel label={{ parcelId: done.parcelId, svg: label.svg }} /> : null}
          <Button variant="outline" chevron={false} onClick={reset}>
            {t('returns.counter.another')}
          </Button>
        </>
      ) : found ? (
        <>
          <p class="t-body">
            <b>{t('returns.counter.goesTo', { store: found.storeName, shop: found.toShop })}</b>
          </p>
          {found.fragile ? <p class="hint">{t('returns.counter.fragile')}</p> : null}
          <Note tone={found.cashDue != null && !digital ? 'warn' : 'info'} icon={found.cashDue != null ? 'wallet' : 'info'} title={found.cashDue != null ? t(digital ? 'agent.counterPay.buyerPays' : 'returns.counter.cashDue', { amount: formatMoney(found.cashDue, found.currency) }) : t('returns.counter.storePays')} />
          <PhotoField id="buyer-return-photo" value={photo} label={t('returns.counter.photo')} upload={upload} onCapture={setPhoto} disabled={busy} />
          {paying && counter ? <CounterPay m={paying} before={photo ? null : t('agent.accept.photoFirst')} online={counter.online} busy={counter.busy} actions={counter.actions} /> : null}
          <Button chevron={false} busy={busy} disabled={!photo || Boolean(blocked)} onClick={() => void takeIn()}>
            {t('returns.counter.takeIn')}
          </Button>
          {photo && blocked ? <p class="hint">{blocked}</p> : null}
          <Button variant="link" icon="close" onClick={reset}>
            {t('returns.buyer.cancel')}
          </Button>
        </>
      ) : (
        <>
          <p class="card__note">{t('returns.counter.lede')}</p>
          <div class="field">
            <label class="field__label" for="buyer-return-code">
              {t('returns.counter.code')}
            </label>
            <input id="buyer-return-code" class="input" autoComplete="off" autoCapitalize="characters" spellcheck={false} value={code} placeholder="RET-" onInput={(e) => setCode(e.currentTarget.value)} />
          </div>
          <Button variant="outline" chevron={false} busy={busy} disabled={code.trim().length < 8} onClick={() => void look()}>
            {t('returns.counter.find')}
          </Button>
        </>
      )}
    </Card>
  );
}
