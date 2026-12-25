import { ctag } from '../../../shared/ui/ctag';
import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { amount } from '../queues';
import { countryInView, moneyLines } from '../countryMoney';
import { countryNameOf } from '../presence';
import { ClosedFleetsHeld } from './ClosedFleetsHeld';
import { holds } from '../staffRoles';
import type { TowerActions, TowerState } from '../useTowerApp';
import { stamp } from '../stamp';

/**
 * 2026-12-25 — THE NETWORK'S LEDGER, on a page of its own.
 *
 * It stood under one company's money, below that company's payouts, though it is no company's: every country's money
 * moving, and the closed fleets still owed by whichever company of ours paid them. Since a company opens into its own
 * pages, what belongs to none of them has its own place among the network's.
 */
export function LedgerScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.ledger')}</h1>
        <p class="cons__lede">{t('tower.ledger.lede')}</p>
      </header>

      {/* The network's own ledger. Network-wide rather than per company — which is why the float is stated per currency:
          two sisters settle in different money, and a total across them would be a figure denominated in nothing. */}
      <NetworkLedger state={state} />

      {/* 2026-12-09 — the closed fleets still owed, and their final settlement by hand (w4-fleet): staff who keep the money, of each
          fleet's country. A closed fleet is owed by whichever sister paid it. */}
      {holds(state.who?.roles, 'money') ? <ClosedFleetsHeld api={actions.client()?.api} by={state.who?.name} again={state.finance} /> : null}
    </>
  );
}

function NetworkLedger({ state }: { state: TowerState }) {
  const t = useT();
  const f = state.finance;
  const [showAll, setShowAll] = useState(false);
  const rows = f?.recentLedger ?? [];
  const shown = showAll ? rows : rows.slice(0, 8);
  const one = countryInView(state) !== null;
  const nameOf = (code: string) => countryNameOf(code, state.catalogue);
  const lines = moneyLines({ floats: f?.floats, fees: f?.todayFees }, one, nameOf);
  const figures = (l: (typeof lines)[number]) => [l.float ?? t('tower.money.noFloat'), ...(l.fees ? [t('tower.money.todayRevenue', { amount: l.fees })] : [])].join(' · ');

  return (
    <section class="cons__panel" style="margin-top:18px">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.money.ledgerTitle')}</span>
        {f && (one || !lines.length) ? <span class="ctbl__sub">{lines.map(figures).join(' · ') || t('tower.money.noFloat')}</span> : null}
      </div>
      {/* 2026-12-23 — several countries in view: each one's money on a line with its name, never the network's. */}
      {f && !one && lines.length ? (
        <ul class="twr-ledgerlines">
          {lines.map((l) => (
            <li key={l.key}>
              {l.where ? <b>{l.where}: </b> : null}
              {figures(l)}
            </li>
          ))}
        </ul>
      ) : null}
      {!f ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <div class="cons__empty">
          <p class="cons__emptyt">{t('tower.money.noLedgerTitle')}</p>
          <p>{t('tower.money.noLedgerBody')}</p>
        </div>
      ) : (
        <>
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.money.col.type')}</th>
                <th class="ctbl__num">{t('tower.money.col.amount')}</th>
                {one ? null : <th>{t('tower.presence.col.country')}</th>}
                <th>{t('tower.money.col.ref')}</th>
                <th>{t('tower.money.col.when')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id}>
                  <td>
                    <span class={ctag(e.sign === '+' ? 'ok' : 'quiet')}>{e.type.replace(/_/g, ' ')}</span>
                  </td>
                  <td class="ctbl__num ctbl__strong">
                    <span class="ctbl__lbl">{t('tower.money.col.amount')}</span>
                    {e.sign}
                    {amount(e.amount, e.currency)}
                  </td>
                  {one ? null : (
                    <td>
                      <span class="ctbl__lbl">{t('tower.presence.col.country')}</span>
                      {e.country ? nameOf(e.country) : '—'}
                    </td>
                  )}
                  <td class="ctbl__mono">
                    <span class="ctbl__lbl">{t('tower.money.col.ref')}</span>
                    {e.reference?.slice(0, 24) ?? '—'}
                  </td>
                  <td class="ctbl__sub">
                    <span class="ctbl__lbl">{t('tower.money.col.when')}</span>
                    {stamp(e.at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 8 ? (
            <p style="padding:8px 0 12px">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setShowAll(!showAll)}>
                {showAll ? t('tower.money.showFewer') : t('tower.money.showAll', { n: rows.length })}
              </button>
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
