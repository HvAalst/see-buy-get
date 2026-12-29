import { ctag } from '../../../shared/ui/ctag';
import { useT, type MessageKey, type Translate, readerLocale } from '../../../shared/i18n';
import type { LiveState } from '../../../shared/live';
import { cash } from '../../../shared/money';
import { practiceRun } from '../../../shared/learn/practice-boot';
import { workWords, type PartnerOwedRow } from '../../../shared/partnerOwed';
import { Listing } from '../../../shared/ui/Listing';
import { InstallBar } from '../../../shared/ui/InstallBar';
import type { PartnerOwed, PartnerPayouts } from '../api';
import type { PartnerState } from '../usePartnerApp';

/**
 * 2026-11-20 — WHAT WE OWE (the payments plan, 3c; the owner: "partner app with live view"). What the partner owes in all,
 * and every step newest first — which work, by whom, for which parcel or bag, and its amount — read again as each step is
 * done. Said live or not live, never left to be guessed. What is paid in and out comes with the money itself (step 4).
 */
export const KIND: Record<PartnerOwedRow['payeeKind'], MessageKey> = { shop: 'partner.app.kind.shop', hub: 'partner.app.kind.hub', driver: 'partner.app.kind.driver', fleet: 'partner.app.kind.fleet' };

export const when = (at: string) => new Date(at).toLocaleString(readerLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Live, or not live and why the figures may be behind. In a practice round neither: its figures are examples, and nothing is behind. */
export function LiveTag({ live, t }: { live: LiveState; t: Translate }) {
  if (practiceRun()) return null;
  return <span class={ctag(live === 'live' ? 'ok' : 'quiet')}>{t(live === 'live' ? 'partner.app.owed.live' : 'partner.app.owed.notLive')}</span>;
}

/**
 * 2026-11-20 — WHAT IS STILL TO PAY, AND ITS PAYOUTS (the payments plan, 4c; P3-d "the partner is told"): the figure the screen is
 * for, what it came to in all, what waits for its account to hold enough, in the warning's colour, and what waits in all.
 */
export function PayoutsNote({ owed, payouts, t }: { owed: PartnerOwed; payouts: PartnerPayouts | null; t: Translate }) {
  if (!payouts) return <p class="pa-total">{t('partner.app.owed.total', { amount: cash(owed.owed, owed.currency) })}</p>;
  const open = Math.max(Math.round((owed.owed - payouts.paidAmount) * 100) / 100, 0);
  return (
    <>
      {/* 2026-12-29 — first what is still to pay: the sum of every step ever done, with what was paid out, read as a debt that was not there. */}
      <p class="pa-total">{payouts.paidAmount > 0 ? t('partner.app.hands.open', { amount: cash(open, payouts.currency) }) : t('partner.app.owed.total', { amount: cash(owed.owed, owed.currency) })}</p>
      {payouts.paidAmount > 0 ? <p class="chint">{t('partner.app.hands.inAll', { amount: cash(owed.owed, owed.currency) })}</p> : null}
      {payouts.shortAmount > 0 ? <p class="cerr">{t('partner.app.pay.short', { amount: cash(payouts.shortAmount, payouts.currency) })}</p> : null}
      {payouts.waiting > 0 ? <p class="chint">{t('partner.app.pay.waiting', { n: payouts.waiting, amount: cash(payouts.waitingAmount, payouts.currency) })}</p> : null}
    </>
  );
}

/** Every step, newest first: which work, by whom, for which parcel or bag, and its amount. */
export function StepRows({ lines, names, t }: { lines: PartnerOwedRow[]; names: Record<string, string>; t: Translate }) {
  return (
    <Listing rows={lines} words={(l) => [t(workWords(l)), t(KIND[l.payeeKind]), names[l.payeeId], l.payeeId, l.reference, l.at.slice(0, 10)]}>
      {(shown) => (
        <div class="crows">
          {shown.map((l) => (
            <div class="crow" key={l.lineId}>
              <span class="crow__body">
                <span class="crow__top">
                  <span class="crow__name">{t(workWords(l))}</span>
                  <span class="ctag ctag--quiet">{t(KIND[l.payeeKind])}</span>
                  {l.takenBack ? <span class="ctag ctag--quiet">{t('partner.owed.takenBack')}</span> : null}
                  {l.paid ? <span class="ctag ctag--ok">{t('partner.owed.paid')}</span> : null}
                </span>
                <span class="crow__sub">
                  {names[l.payeeId] ?? l.payeeId} · {l.reference} · {when(l.at)}
                </span>
              </span>
              <span class="crow__tail">{cash(l.amount, l.currency)}</span>
            </div>
          ))}
        </div>
      )}
    </Listing>
  );
}

/** The screen's inside, from what the server said — pure, for the test and the install screenshot. */
export function OwedBody({ owed, payouts = null, failed, live, t, install }: { owed: PartnerOwed | null; payouts?: PartnerPayouts | null; failed: boolean; live: LiveState; t: Translate; /** The call to install, first on the home — left out of a test or a screenshot. */ install?: boolean }) {
  return (
    <>
      {install ? <InstallBar app="partner" /> : null}
      <header class="cons__head">
        <h1 class="cons__title">{t('partner.app.owed.title')}</h1>
        <p class="cons__lede">{t('partner.app.owed.lede')}</p>
      </header>
      <p class="pa-live">
        <LiveTag live={live} t={t} />
      </p>
      {failed ? <p class="cerr">{t('partner.app.failed')}</p> : null}
      {!owed ? (
        <p class="cons__empty" aria-busy="true" />
      ) : owed.lines.length === 0 ? (
        <p class="cons__empty">{t('partner.app.owed.none')}</p>
      ) : (
        <section class="cons__panel">
          <PayoutsNote owed={owed} payouts={payouts} t={t} />
          <p class="cfield__label">{t('partner.app.owed.latest')}</p>
          <StepRows lines={owed.lines.slice(0, 100)} names={owed.names} t={t} />
        </section>
      )}
      <p class="chint">{t('partner.app.pay.daily')}</p>
    </>
  );
}

export function HomeScreen({ state }: { state: PartnerState }) {
  const t = useT();
  return <OwedBody owed={state.owed} payouts={state.payouts} failed={state.owedFailed} live={state.live} t={t} install />;
}
