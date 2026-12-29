import { useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { notCome } from '../../../shared/carrierPay';
import { countryNameIn } from '../../../shared/documents/documents';
import { formatDate, readerLocale, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import type { LiveState } from '../../../shared/live';
import { cash } from '../../../shared/money';
import { Icon, PastLink } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { InstallBar } from '../../../shared/ui/InstallBar';
import type { PartnerOwed } from '../api';
import { missingOf, type CarrierAccounts, type CarrierPermit } from '../carrier';
import type { Section } from '../logic';
import type { PartnerActions, PartnerState } from '../usePartnerApp';
import { LiveTag, StepRows } from './HomeScreen';
import { LateLine, PayTotal } from './PayScreen';

/**
 * 2026-12-26 — A CARRIER'S HOME (the owner: "the partner app should handle this while the permission runs via staff console"): the
 * permission first — not asked, asked, given, or why no new parcel now — then what is to be paid, and the latest steps.
 */
type Pause = CarrierPermit['pauses'][number];
/** Stopped until somebody is paid: the way to paying stands with it. */
const payFirst = (p: Pick<CarrierPermit, 'pauses'>): boolean => p.pauses.some((w) => w === 'unpaid' || w === 'denied');
/** On hold is said above everything, with why and whom to ask (HoldNote.tsx). */
const WHY: Record<Exclude<Pause, 'hold'>, MessageKey> = {
  denied: 'partner.sell.why.denied',
  unpaid: 'partner.sell.why.unpaid',
  paper: 'partner.sell.why.paper',
  country: 'partner.sell.why.country',
  prices: 'partner.sell.why.prices',
};

/** Where the permission stands, as one tag: a shape and words, the colour beside them. */
export function PermitTag({ p, t }: { p: CarrierPermit; t: Translate }) {
  const [tone, key]: ['ok' | 'warn' | 'quiet', MessageKey] =
    p.state === 'given' ? (p.sells ? ['ok', 'partner.sell.state.sells'] : ['warn', 'partner.sell.state.paused']) : p.state === 'asked' ? ['quiet', 'partner.sell.state.asked'] : p.state === 'ended' ? ['warn', 'partner.sell.state.ended'] : ['quiet', 'partner.sell.state.none'];
  return <span class={ctag(tone)}>{t(key)}</span>;
}

/** The permission: what it needs, what the company takes on, and the one thing to do about it — pure but for its own tick. */
export function PermitPanel({ p, payDays, busy, error, onAsk, onGo, t }: { p: CarrierPermit; payDays: number; busy: boolean; error: SbgError | null; onAsk: () => void; onGo: (s: Section) => void; t: Translate }) {
  const [agreed, setAgreed] = useState(false);
  const country = countryNameIn(p.country, readerLocale() ?? 'en');
  const missing = missingOf(p);
  const canAsk = p.state !== 'given' && p.possible && !p.agreedAt;
  return (
    <section class="cons__panel">
      <p class="cfield__label">
        {t('partner.sell.permit')} <PermitTag p={p} t={t} />
      </p>
      {p.pauses.map((w) =>
        w === 'hold' ? null : (
          <p class="cerr" key={w}>
            {t(WHY[w])}
          </p>
        ),
      )}
      {p.state === 'given' && !p.sells ? <p class="chint">{t('partner.sell.goesOn')}</p> : null}
      {payFirst(p) ? (
        <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={() => onGo('pay')}>
          {t('partner.sell.openPay')}
        </button>
      ) : null}
      {p.state === 'ended' && p.endedReason ? <p class="cerr">{t('partner.sell.endedWhy', { reason: p.endedReason })}</p> : null}
      {p.state === 'given' && p.terms ? <p class="chint">{t('partner.sell.feeIs', { pct: p.terms.feePct })}</p> : null}
      {p.state === 'given' && p.terms?.arrivals ? <p class="chint">{t('partner.sell.arrivals', { country })}</p> : null}
      {p.state === 'asked' ? <p class="chint">{t('partner.sell.askedNext', { date: p.askedAt ? formatDate(p.askedAt) : '' })}</p> : null}

      {p.state !== 'given' && (missing.prices || missing.forStaff.length || missing.country) ? (
        <>
          <p class="cfield__label">{t('partner.sell.missing.title')}</p>
          {missing.prices || missing.forStaff.length ? (
            <ul class="pa-list">
              {missing.prices ? <li>{t('partner.sell.missing.prices')}</li> : null}
              {missing.forStaff.map((m) => (
                <li key={`${m.key}${JSON.stringify(m.vars ?? '')}`}>{t(m.key, m.vars)}</li>
              ))}
            </ul>
          ) : null}
          {missing.forStaff.length ? <p class="chint">{t('partner.sell.missing.send')}</p> : null}
          {missing.country ? <p class="chint">{t('partner.sell.missing.country', { country })}</p> : null}
          {missing.prices ? (
            <button type="button" class={`cbtn cbtn--sm ${canAsk ? 'cbtn--ghost' : 'cbtn--primary'}`} onClick={() => onGo('prices')}>
              <Icon name="edit" size={16} /> {t('partner.sell.missing.setPrices')}
            </button>
          ) : null}
        </>
      ) : null}

      {canAsk ? (
        <>
          <p class="cfield__label">{t('partner.sell.takes.title')}</p>
          <ul class="pa-list">
            <li>{t('partner.sell.takes.sells')}</li>
            <li>{t('partner.sell.takes.price')}</li>
            <li>{t('partner.sell.takes.pays', { n: payDays })}</li>
            <li>{t('partner.sell.takes.number')}</li>
            <li>{t('partner.sell.takes.stops')}</li>
          </ul>
          <label class="cfield--check">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.currentTarget.checked)} />
            <span>{t('partner.sell.takes.tick')}</span>
          </label>
          <button type="button" class="cbtn cbtn--primary" disabled={!agreed || busy} onClick={onAsk}>
            {t('partner.sell.takes.ask')}
          </button>
          {agreed ? null : <p class="chint">{t('partner.sell.takes.tickFirst')}</p>}
        </>
      ) : null}
      {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
    </section>
  );
}

/** The screen's inside, from what the server said — pure, for the test. */
export function CarrierHomeBody({ permit, accounts, owed, failed, live, busy, error, onAsk, onGo, t, install }: { permit: CarrierPermit; accounts: CarrierAccounts | null; owed: PartnerOwed | null; failed: boolean; live: LiveState; busy: boolean; error: SbgError | null; onAsk: () => void; onGo: (s: Section) => void; t: Translate; install?: boolean }) {
  const lines = owed?.lines.filter((l) => l.carrier) ?? [];
  return (
    <>
      {install ? <InstallBar app="partner" /> : null}
      <header class="cons__head">
        <h1 class="cons__title">{t('partner.sell.home.title')}</h1>
        <p class="cons__lede">{t('partner.sell.home.lede', { country: countryNameIn(permit.country, readerLocale() ?? 'en') })}</p>
      </header>
      <p class="pa-live">
        <LiveTag live={live} t={t} />
      </p>
      {failed ? <p class="cerr">{t('partner.app.failed')}</p> : null}
      {accounts && (accounts.toPay > 0 || accounts.cashOut > 0.005 || notCome(accounts) > 0) ? (
        <section class="cons__panel">
          <PayTotal accounts={accounts} t={t} />
          {accounts.overdueHands > 0 && !permit.pauses.includes('unpaid') ? <LateLine accounts={accounts} t={t} /> : null}
          {accounts.cashOut > 0.005 ? <p class="chint">{t('partner.sell.pay.cashOut', { amount: cash(accounts.cashOut, accounts.currency) })}</p> : null}
          {accounts.toPay > 0 && !payFirst(permit) ? (
            <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={() => onGo('pay')}>
              {t('partner.sell.openPay')}
            </button>
          ) : null}
        </section>
      ) : null}
      <PermitPanel p={permit} payDays={accounts?.payDays ?? 7} busy={busy} error={error} onAsk={onAsk} onGo={onGo} t={t} />
      {lines.length ? (
        // 2026-12-27 — who did which step is looked up, not worked with: behind a link. What to pay stands above (PastLink.tsx).
        <div>
          <PastLink look="console" title={t('partner.app.owed.latest')} count={Math.min(lines.length, 100)}>
            <StepRows lines={lines.slice(0, 100)} names={owed?.names ?? {}} t={t} />
          </PastLink>
        </div>
      ) : permit.state === 'given' ? (
        <p class="cons__empty">{t('partner.app.owed.none')}</p>
      ) : null}
    </>
  );
}

export function CarrierHome({ state, actions }: { state: PartnerState; actions: PartnerActions }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  if (!state.permit) return null;
  const ask = async () => {
    setBusy(true);
    setError(null);
    const r = await actions.partnerClient()?.askPermit();
    await actions.refresh();
    setBusy(false);
    setError(r?.error ?? null);
  };
  return <CarrierHomeBody permit={state.permit} accounts={state.accounts} owed={state.owed} failed={state.owedFailed} live={state.live} busy={busy} error={error} onAsk={() => void ask()} onGo={actions.go} t={t} install />;
}
