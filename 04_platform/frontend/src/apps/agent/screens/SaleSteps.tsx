import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { Button, Choice, CodeBoxes, ErrorNote, GlanceNumber, Note, QrBlock, Sheet, StepList } from '../../../shared/ui';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { money, otpValid } from '../logic';
import { UNWANTED_WHY, saleStep, type SaleAtCounter, type SaleUnwantedWhy } from '../sale';
import type { AgentActions } from '../useAgentApp';

/**
 * 2026-12-30 — THE STEPS OF A PARCEL SOLD IN A CHAT, before it is handed over (sale.ts). In this order: the buyer's four digits, the look and
 * the payment, straight to the seller, and the seller's word that the money is there. The shop opens the parcel and waits; it takes no money
 * for the goods. The buyer who does not want it leaves it here, and the seller chooses what happens with it.
 */
export function SaleSteps({ sale, quiet = false, otp, online, busy, error, actions }: {
  /** Null while it is asked for. */
  sale: SaleAtCounter | null | undefined;
  /** No longer read by itself: asked for by a tap. */
  quiet?: boolean;
  otp: string;
  online: boolean;
  busy: string | null;
  error: SbgError | null;
  actions: Pick<AgentActions, 'setRelease' | 'proveSaleBuyer' | 'saySalePaid' | 'saySaleUnwanted' | 'lookSaleAgain' | 'nextCustomer'>;
}) {
  const t = useT();
  const [leaving, setLeaving] = useState(false);
  const step = sale ? saleStep(sale) : null;
  // The buyer said on their own phone that they paid while the shop was choosing why: that slide-up is over.
  useEffect(() => {
    if (step !== 'pay') setLeaving(false);
  }, [step]);
  // Said where the counter's hand is, the server's own words where it wrote them for this ("the buyer said that they paid").
  const said = error ? <ErrorNote error={error} asSaid={error.code === 'INVALID_STATE'} /> : null;
  const again = quiet ? (
    <div class="linkcol">
      <Button variant="link" icon="refresh" full={false} disabled={!online} onClick={actions.lookSaleAgain}>
        {t('agent.sale.lookAgain')}
      </Button>
    </div>
  ) : null;

  if (!sale || !step) {
    return (
      <>
        {!online ? <NoSignal t={t} /> : null}
        {said ?? (online && !quiet ? <p class="hint">{t('agent.sale.loading')}</p> : null)}
        {again}
      </>
    );
  }
  const who = { seller: sale.seller, buyer: sale.buyer };

  if (step === 'unwanted') {
    return (
      <>
        <Note tone="info" icon="box" title={t('agent.sale.packAgain')} detail={t('agent.sale.packAgainDetail', who)} />
        <div style="margin-top:12px">
          <Button chevron={false} onClick={actions.nextCustomer}>
            {t('agent.sale.next')}
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <p class="t-body">
        <b><bdi>{sale.what}</bdi></b>
      </p>
      <p class="card__note">{t('agent.sale.who', who)}</p>
      <div style="margin-top:12px">
        <StepList
          title={t('agent.sale.steps')}
          steps={[t('agent.sale.step.code'), t(sale.lookFirst ? 'agent.sale.step.look' : 'agent.sale.step.pay'), t('agent.sale.step.wait'), t('agent.sale.step.hand')]}
          at={step === 'code' ? 0 : step === 'pay' ? 1 : 2}
        />
      </div>
      {!online ? <NoSignal t={t} /> : null}
      {leaving && step === 'pay' ? null : said}
      <div aria-live="polite">
        {step === 'code' ? (
          <>
            <div class="field" style="margin-top:12px">
              <span class="field__label">{t('agent.sale.codeTitle', who)}</span>
              <CodeBoxes id="sale-otp" label={t('agent.sale.codeTitle', who)} value={otp} onInput={(v) => actions.setRelease({ otp: v })} />
              <p class="hint">{t('agent.sale.codeHint')}</p>
            </div>
            <div style="margin-top:12px">
              <Button variant="outline" chevron={false} disabled={!online || !otpValid(otp)} busy={busy === 'sale-code'} onClick={() => void actions.proveSaleBuyer()}>
                {t('agent.sale.check')}
              </Button>
            </div>
          </>
        ) : step === 'pay' ? (
          <>
            {sale.staffNo ? <Note tone="warn" icon="warning" title={t('agent.sale.staffNo')} detail={<span><bdi>{sale.staffNo}</bdi></span>} /> : null}
            {sale.lookFirst ? (
              <Note tone="info" icon="eye" title={t('agent.sale.look')} detail={t('agent.sale.lookDetail', who)} />
            ) : (
              <Note tone="info" icon="lock" title={t('agent.sale.noLook')} detail={t('agent.sale.noLookDetail', who)} />
            )}
            <div style="margin-top:16px">
              <GlanceNumber label={t('agent.sale.pays', who)} value={money(sale.total, sale.currency)} sub={t('agent.sale.notYou')} />
            </div>
            <PayWay sale={sale} t={t} />
            <p class="card__note">{t('agent.sale.theyPress', who)}</p>
            <div style="margin-top:12px">
              <Button variant="outline" chevron={false} disabled={!online} busy={busy === 'sale-paid'} onClick={() => void actions.saySalePaid()}>
                {t('agent.sale.saysPaid')}
              </Button>
              <p class="hint" style="margin-top:8px">{t('agent.sale.saysPaidHint', who)}</p>
            </div>
            <div class="linkcol">
              <Button variant="link" icon="close" full={false} disabled={!online} onClick={() => setLeaving(true)}>
                {t('agent.sale.unwanted')}
              </Button>
            </div>
          </>
        ) : step === 'wait' ? (
          <>
            <Note
              tone="info"
              icon="clock"
              title={t('agent.sale.waiting', who)}
              detail={
                <>
                  {t('agent.sale.waitingDetail', who)}
                  {sale.saidPaidAt ? <> {t('agent.sale.waitingSince', { when: formatDate(sale.saidPaidAt, { timeStyle: 'short' }) })}</> : null}
                </>
              }
            />
            <p class="card__note">{t('agent.sale.tooLate', who)}</p>
          </>
        ) : (
          <>
            <Note tone="warn" icon="warning" title={t('agent.sale.notSeen', who)} detail={t('agent.sale.notSeenDetail')} />
            {sale.pay?.payTo ? (
              <p class="t-body" style="margin-top:12px">
                {t('agent.sale.theirNumber', who)} <b><bdi dir="ltr">{sale.pay.payTo}</bdi></b>
              </p>
            ) : null}
            <div style="margin-top:12px">
              <Button variant="outline" chevron={false} disabled={!online} busy={busy === 'sale-paid'} onClick={() => void actions.saySalePaid()}>
                {t('agent.sale.askAgain', who)}
              </Button>
            </div>
            <p class="card__note">{t('agent.sale.tooLate', who)}</p>
          </>
        )}
      </div>
      {again}
      {/* Its own error inside it: under the slide-up nobody would read it. */}
      <NotWanted open={leaving && step === 'pay'} sale={sale} online={online} busy={busy === 'sale-unwanted'} error={said} onLeave={actions.saySaleUnwanted} onClose={() => setLeaving(false)} t={t} />
    </>
  );
}

/** Said before anybody pays: with no signal nobody can check the digits, or hear from the seller. */
function NoSignal({ t }: { t: Translate }) {
  return <Note tone="warn" icon="offline" title={t('agent.sale.noSignal')} detail={t('agent.sale.noSignalDetail')} />;
}

/** Where the buyer pays, for one without internet: the seller's own code and number, and the name their phone must show before they pay. */
function PayWay({ sale, t }: { sale: SaleAtCounter; t: Translate }) {
  const { payTo, code, payee } = sale.pay ?? {};
  const who = { seller: sale.seller, buyer: sale.buyer };
  if (!payTo && !code) return <Note tone="warn" icon="wallet" title={t('agent.sale.noNumber', who)} detail={t('agent.sale.noNumberDetail', who)} />;
  return (
    <>
      {code ? (
        <div class="paycode">
          <p class="t-body">{t('agent.sale.scan', { amount: money(sale.total, sale.currency) })}</p>
          <QrBlock value={code} size={264} ecc="M" label={t('agent.sale.payCodeLabel', who)} />
        </div>
      ) : null}
      {payTo ? (
        <p class="t-body" style="margin-top:12px">
          {t(code ? 'agent.sale.orPayTo' : 'agent.sale.payTo')} <b><bdi dir="ltr">{payTo}</bdi></b>
        </p>
      ) : null}
      <p class="card__note">{payee ? t('agent.sale.payee', { name: payee }) : t('agent.sale.payeeAsk', who)}</p>
    </>
  );
}

/** The buyer leaves it: why, from the server's four. It cannot be taken back, so it is said with a button and not by the choice itself. */
function NotWanted({ open, sale, online, busy, error, onLeave, onClose, t }: { open: boolean; sale: SaleAtCounter; online: boolean; busy: boolean; error: ComponentChildren; onLeave: (why: SaleUnwantedWhy) => Promise<boolean>; onClose: () => void; t: Translate }) {
  const [why, setWhy] = useState<SaleUnwantedWhy | ''>('');
  return (
    <Sheet open={open} onClose={onClose} title={t('agent.sale.unwanted')}>
      <p class="t-body">{t('agent.sale.unwantedLede', { seller: sale.seller, buyer: sale.buyer })}</p>
      <Choice id="sale-why" label={t('agent.sale.why.label')} options={UNWANTED_WHY.map((w) => ({ value: w.value, label: t(w.labelKey) }))} value={why} onChange={(v) => setWhy(v as SaleUnwantedWhy)} />
      {error}
      <Button chevron={false} busy={busy} disabled={!why || !online} onClick={() => why && void onLeave(why).then((done) => done && onClose())}>
        {t('agent.sale.unwantedSure')}
      </Button>
    </Sheet>
  );
}
