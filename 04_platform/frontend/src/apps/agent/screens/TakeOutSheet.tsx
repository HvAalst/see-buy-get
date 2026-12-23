import { useEffect, useState } from 'preact/hooks';
import { Button, Icon, NeedsSignalNote, Note, Sheet } from '../../../shared/ui';
import { formatDate, useT } from '../../../shared/i18n';
import { followLink } from '../../../shared/launch';
import { useConnectivity } from '../../../shared/connectivity';
import type { ShopTakeOutView } from '../../../lib/sbg/personas/agent';
import { money } from '../logic';
import { takeOutAmountProblem, takeOutBackWhy, takeOutFill, takeOutLine, takeOutPassedBy, takeOutShown } from '../takeOut';

/** The day and time a pause ends, as the shop reads it. */
const when = (iso: string) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * 2026-12-15 (E2) — "TAKE MONEY OUT", under the balance on "My shop": one row, one tap to the sheet. Shown only where taking money
 * out is the shop's to do (takeOut.ts), and never to one of its people at the counter — the shop's money is the owner's.
 */
export function TakeOutRow({ view, staff, onOpen }: { view: ShopTakeOutView | null | undefined; staff: unknown; onOpen: () => void }) {
  const t = useT();
  if (staff || !takeOutShown(view)) return null;
  return (
    <button type="button" class="row" onClick={onOpen}>
      <span class="row__ic">
        <Icon name="wallet" size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{t('agent.takeOut.row')}</span>
        <span class="row__s">{takeOutLine(view, t, when)}</span>
      </span>
      <span class="row__end">
        <Icon name="chevronRight" size={22} />
      </span>
    </button>
  );
}

/**
 * THE SHEET: what became of the last one, then — where it may — the amount, filled with all that may be taken out, and one
 * button that names it. Where it may not, why, and the one thing to do about it (a payout number: Settings, on that page).
 */
export function TakeOutSheet({
  open,
  onClose,
  view,
  busy,
  onAsk,
  onCancel,
}: {
  open: boolean;
  onClose: () => void;
  view: ShopTakeOutView | null;
  busy: boolean;
  onAsk: (amount: number) => Promise<boolean>;
  /** 2026-12-16 (G-2) — cancel the one still asked or raised, not yet sent. */
  onCancel?: (takeOutId: string) => Promise<boolean>;
}) {
  const t = useT();
  const { online } = useConnectivity();
  const [amount, setAmount] = useState('');
  // Filled each time it opens with all that may be taken out now, up to the most at a time: the common ask, one tap.
  const fill = view ? takeOutFill(view) : 0;
  useEffect(() => {
    if (open) setAmount(fill > 0 ? String(fill) : '');
  }, [open, fill]);
  if (!view) return null;
  const value = Number(amount);
  const problem = view.standing === 'ready' ? takeOutAmountProblem(value, view, t) : null;
  const last = view.latest;
  const sum = (n: number) => money(n, last?.currency ?? view.currency);
  const toSettings = () => {
    onClose();
    followLink('/?settings=payout');
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('agent.takeOut.title')}>
      <p class="t-body">{t('agent.takeOut.body')}</p>
      {/* 2026-12-17 (w5) — not yet sent: under it, that it can still be called back until it is (the server's own answer, `cancellable`). */}
      {last?.state === 'asked' ? (
        <Note
          tone="info"
          icon="clock"
          title={t('agent.takeOut.latestAsked', { amount: sum(last.amount), date: when(last.askedAt) })}
          detail={last.cancellable ? `${t('agent.takeOut.latestAskedBody')} ${t('agent.takeOut.stillCallBack')}` : t('agent.takeOut.latestAskedBody')}
        />
      ) : null}
      {/* 2026-12-16 (G-3) — the morning's payments passed it by: why, and when it comes back by itself. */}
      {last?.state === 'asked' && last.passedBy ? (() => {
        const why = takeOutPassedBy(last.passedBy, t, when);
        return <Note tone="warn" icon="info" title={why.title} detail={`${why.detail} ${why.back}`} />;
      })() : null}
      {/* 2026-12-16 (G-2) — until it is sent, the shop may cancel it: back in its balance at once (said under the take-out, w5). */}
      {last?.cancellable && onCancel ? (
        <>
          <Button variant="outline" chevron={false} busy={busy} disabled={!online} onClick={async () => { if (await onCancel(last.takeOutId)) onClose(); }}>
            {t('agent.takeOut.cancel', { amount: sum(last.amount) })}
          </Button>
        </>
      ) : null}
      {last?.state === 'on_its_way' ? <Note tone="info" icon="clock" title={t('agent.takeOut.latestOnItsWay', { amount: sum(last.amount) })} detail={t('agent.takeOut.latestOnItsWayBody', { number: last.to ?? '' })} /> : null}
      {last?.state === 'paid' ? <Note tone="ok" icon="check" title={t('agent.takeOut.latestPaid', { amount: sum(last.amount) })} detail={t('agent.takeOut.latestPaidBody', { number: last.to ?? '', date: when(last.paidAt ?? last.askedAt) })} /> : null}
      {last?.state === 'back' ? (
        <Note
          tone="warn"
          icon="refresh"
          title={t('agent.takeOut.latestBack', { amount: sum(last.amount) })}
          detail={takeOutBackWhy(last, t)}
        />
      ) : null}

      {view.standing === 'ready' ? (
        <>
          <div class="field">
            <label class="field__label" for="takeout">
              {view.currency ? t('agent.home.amountIn', { currency: view.currency }) : t('agent.home.amount')}
            </label>
            <input id="takeout" class="input" type="number" inputMode={view.whole ? 'numeric' : 'decimal'} min="1" step={view.whole ? '1' : '0.01'} max={String(view.available)} value={amount} onInput={(e) => setAmount(e.currentTarget.value)} />
            <p class="hint">{t('agent.takeOut.upTo', { amount: money(view.available, view.currency) })}</p>
            {view.least !== undefined && view.most !== undefined ? <p class="hint">{t('agent.takeOut.limits', { least: money(view.least, view.currency), most: money(view.most, view.currency) })}</p> : null}
          </div>
          {problem ? <Note tone="warn" icon="warning" title={problem} /> : null}
          <p class="t-body">{t('agent.takeOut.goesTo', { number: view.to ?? '' })}</p>
          <NeedsSignalNote title={t('agent.takeOut.needsSignalTitle')} detail={t('agent.takeOut.needsSignalDetail')} />
          <Button
            chevron={false}
            busy={busy}
            disabled={!(value > 0) || Boolean(problem) || !online}
            onClick={async () => {
              if (await onAsk(value)) onClose();
            }}
          >
            {value > 0 ? t('agent.takeOut.button', { amount: money(value, view.currency) }) : t('agent.takeOut.buttonEmpty')}
          </Button>
        </>
      ) : null}
      {view.standing === 'no_number' ? (
        <>
          <Note tone="info" icon="wallet" title={t('agent.takeOut.rowNoNumber')} detail={t('agent.takeOut.noNumberNote')} />
          <Button variant="outline" chevron={false} onClick={toSettings}>
            {t('agent.takeOut.setNumber')}
          </Button>
        </>
      ) : null}
      {view.standing === 'number_new' ? <Note tone="info" icon="clock" title={t('agent.takeOut.numberNewNote', { date: view.until ? when(view.until) : '' })} /> : null}
      {view.standing === 'held' ? <Note tone="warn" icon="lock" title={t('agent.takeOut.heldNote')} /> : null}
      {view.standing === 'asked_today' ? <Note tone="info" icon="clock" title={t('agent.takeOut.onceADayNote', { date: view.until ? when(view.until) : '' })} /> : null}
      {view.standing === 'nothing' ? <Note tone="info" icon="wallet" title={t('agent.takeOut.nothingNote')} /> : null}
      {view.standing === 'below_least' ? <Note tone="info" icon="wallet" title={t('agent.takeOut.belowLeastNote', { amount: money(view.least ?? 0, view.currency) })} /> : null}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('agent.home.notNow')}
      </Button>
    </Sheet>
  );
}
