import { useState } from 'preact/hooks';
import { Button, Card, Note, PhoneField } from '../../../shared/ui';
import { Choice } from '../../../shared/ui/Choice';
import { useT, type Translate } from '../../../shared/i18n';
import { money } from '../logic';
import type { CounterMoney } from '../counterPay';
import type { PhonePay } from '../types';
import type { AgentActions } from '../useAgentApp';
import { PaySaid, phonePayWords } from './PhonePayCard';

/**
 * 2026-12-27 — HOW IT IS PAID AT THIS COUNTER (counterPay.ts; the owner: "all money should enter our system digital"). By a code on this
 * screen or a prompt on the payer's phone first, cash one tap away while the country takes it. Asked last, once everything else the
 * parcel needs is there, so nobody pays for one that cannot be taken in; paid and not used, it is given back here.
 */
export interface CounterPayProps {
  m: CounterMoney;
  /** What has to be done before the payment is asked, in words — or null. */
  before?: string | null;
  /** The phone the parcel's sender gave, to start from. */
  phone?: string;
  online: boolean;
  busy: string | null;
  actions: Pick<AgentActions, 'askCounterPay' | 'payInCash' | 'giveCounterPayBack'>;
}

export function CounterPayCard(props: CounterPayProps) {
  const t = useT();
  return (
    <Card label={t('agent.counterPay.title')}>
      <CounterPay {...props} labelHidden />
    </Card>
  );
}

/** The same without a card of its own, where the money stands inside another (a parcel being handed over). */
export function CounterPay({ m, before = null, phone = '', online, busy, actions, labelHidden = false }: CounterPayProps & { labelHidden?: boolean }) {
  const t = useT();
  const [typed, setTyped] = useState('');
  const { mine, offer, due } = m;
  const byQr = offer.by === 'qr';
  const payer = typed || phone;
  const held = mine?.state === 'paid';
  const waiting = mine?.state === 'asked';
  const back = mine?.givenBack;
  const said = back == null ? phonePayWords(mine, t) : null;
  const canAsk = online && !before && !m.paid && (!waiting || Boolean(mine?.quiet)) && (byQr || payer.replace(/\D/g, '').length >= 9);
  const asks = () => {
    if (waiting || mine?.state === 'failed') return t('agent.accept.pay.askAgain');
    // With no booking the price is only known once the parcel is measured and has a shop to go to: until then the button names none.
    if (due.amount == null || (due.for === 'take_in' && before)) return t(byQr ? 'agent.accept.pay.askQr' : 'agent.accept.pay.ask');
    return t(byQr ? 'agent.counterPay.askQr' : 'agent.counterPay.askPhone', { amount: money(due.amount, offer.currency) });
  };

  return (
    <>
      {m.other ? <NotUsed pay={m.other} busy={busy === 'payBack'} onBack={actions.giveCounterPayBack} t={t} /> : null}
      {m.noCash ? <p class="card__note">{t(m.noCash === 'country' ? 'agent.counterPay.noCash' : 'agent.counterPay.gateLow')}</p> : null}
      {!online ? <Note tone="warn" icon="offline" title={t(m.way === 'digital' ? 'agent.counterPay.needsSignal' : 'agent.counterPay.offlineCash')} /> : null}
      {online && !m.noCash && !held ? (
        <Choice
          id={`counter-pay-${due.for}`}
          label={t('agent.counterPay.title')}
          labelHidden={labelHidden}
          options={[
            { value: 'digital', label: t(byQr ? 'agent.counterPay.qr' : 'agent.counterPay.phone') },
            { value: 'cash', label: t('agent.counterPay.cash') },
          ]}
          value={m.way}
          onChange={(v) => actions.payInCash(due, v === 'cash')}
        />
      ) : null}
      {m.way === 'cash' ? (
        due.yours ? null : (
          <p class="card__note">{t('agent.counterPay.cashNote')}</p>
        )
      ) : (
        <>
          {waiting && mine.qrSvg ? (
            <div style="margin-top:12px;text-align:center">
              <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(mine.qrSvg)}`} width={240} height={240} alt={t('agent.accept.pay.qrLabel', { amount: money(mine.amount, mine.currency) })} style="display:block;margin:0 auto;max-width:100%;height:auto;background:#fff" />
              <p class="card__note">{t('agent.counterPay.scan')}</p>
            </div>
          ) : null}
          {waiting && mine.payRef ? (
            <div class="field" style="margin-top:12px">
              <span class="field__label">{t('agent.counterPay.refTitle')}</span>
              <p class="payref">{mine.payRef}</p>
              {mine.payHow ? <p class="hint">{mine.payHow}</p> : null}
            </div>
          ) : null}
          {byQr || held || !online ? null : (
            <div class="field" style="margin-top:12px">
              <label class="field__label" for={`counter-pay-phone-${due.for}`}>
                {t('agent.accept.pay.phone')}
              </label>
              <PhoneField id={`counter-pay-phone-${due.for}`} value={payer} onInput={setTyped} autoComplete="off" />
            </div>
          )}
          {mine && said ? <PaySaid tone={said.tone} text={waiting && (mine.byQr || mine.payRef) ? t('agent.counterPay.waiting') : said.text} /> : null}
          {mine && back != null ? <PaySaid tone="ok" text={t(mine.backState === 'owed' ? 'agent.counterPay.gaveBackPhone' : 'agent.counterPay.gaveBack', { amount: money(back, mine.currency) })} /> : null}
          {held && !m.paid ? <Note tone="warn" icon="wallet" title={t('agent.counterPay.moved', { now: money(due.amount ?? 0, offer.currency), paid: money(mine.amount, mine.currency) })} /> : null}
          {(mine?.test ?? offer.test) ? <p class="card__note">{t('agent.accept.pay.test')}</p> : null}
          {m.paid ? null : (
            <div style="margin-top:12px">
              <Button variant="outline" chevron={false} onClick={() => void actions.askCounterPay(m, payer)} disabled={!canAsk} busy={busy === 'counterPay'}>
                {asks()}
              </Button>
              {before && online ? (
                <p class="hint" style="margin-top:8px">
                  {before}
                </p>
              ) : null}
            </div>
          )}
          {held ? (
            <GiveBack pay={mine} busy={busy === 'payBack'} onBack={actions.giveCounterPayBack} t={t} />
          ) : (
            <p class="card__note">{t(due.yours ? 'agent.counterPay.directYours' : 'agent.counterPay.direct')}</p>
          )}
        </>
      )}
    </>
  );
}

/** Paid, and given back before it was used: asked once more, as it cannot be taken back. */
function GiveBack({ pay, busy, onBack, t }: { pay: PhonePay; busy: boolean; onBack: (paymentId: string) => Promise<void>; t: Translate }) {
  const [sure, setSure] = useState(false);
  if (!sure) {
    return (
      <div class="linkcol">
        <Button variant="link" icon="repeat" full={false} onClick={() => setSure(true)}>
          {t('agent.counterPay.giveBack')}
        </Button>
      </div>
    );
  }
  return (
    <div style="margin-top:12px">
      <Button variant="outline" chevron={false} busy={busy} onClick={() => void onBack(pay.paymentId)}>
        {t('agent.counterPay.giveBackSure', { amount: money(pay.amount, pay.currency) })}
      </Button>
      <div class="linkcol">
        <Button variant="link" icon="close" full={false} onClick={() => setSure(false)}>
          {t('agent.counterPay.keepIt')}
        </Button>
      </div>
    </div>
  );
}

/** Money paid here for a parcel that was not taken in: the customer's, said until it is given back (it goes back by itself after some hours). */
function NotUsed({ pay, busy, onBack, t }: { pay: PhonePay; busy: boolean; onBack: (paymentId: string) => Promise<void>; t: Translate }) {
  return (
    <>
      <Note tone="warn" icon="wallet" title={t('agent.counterPay.other', { amount: money(pay.amount, pay.currency), parcel: pay.parcelId })} />
      <GiveBack pay={pay} busy={busy} onBack={onBack} t={t} />
    </>
  );
}
