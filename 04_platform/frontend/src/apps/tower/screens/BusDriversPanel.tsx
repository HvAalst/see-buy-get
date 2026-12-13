import { useState } from 'preact/hooks';
import { Listing } from '../../../shared/ui';
import { ConsolePick } from '../ConsolePick';
import { useT, readerLocale } from '../../../shared/i18n';
import { tabAtTheTap } from '../../../shared/openPage';
import { busCardHtml, busDriverBlocker } from '../busDrivers';
import type { TowerActions, TowerState } from '../useTowerApp';

/**
 * 2026-12-13 — BUS DRIVERS ON THE ROUTES (the counter reviewed by common practice, round C). A bus driver with no app is handed
 * parcels at a counter on their card: the badge and its six-digit code typed, or its QR code scanned; the badge alone is refused.
 * Staff add a driver to a route's list, print their card, and give a new card when it is lost or its code seen — the old one
 * stops at once, and why is kept with who did it.
 */
export function BusDriversPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.busDrivers;
  const form = state.busDriverForm;
  const blocker = busDriverBlocker(form);
  const routes = (state.corridors ?? []).filter((c) => c.status !== 'blocked');
  const routeOf = (id: string) => state.corridors?.find((c) => c.corridorId === id)?.name ?? id;
  const [renewing, setRenewing] = useState<string | null>(null);
  const [why, setWhy] = useState('');
  const day = (iso: string) => new Date(iso).toLocaleDateString(readerLocale());
  const print = (badgeId: string) => {
    const driver = rows?.find((d) => d.badgeId === badgeId);
    const html = driver ? busCardHtml(driver, routeOf(driver.corridorId), t) : null;
    if (html) tabAtTheTap().show(html);
  };

  if (state.busDriversShut) return null;

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{rows === null ? t('tower.queues.loading') : t('tower.busDrivers.count', { n: rows.length })}</span>
      </div>
      <p class="chint">{t('tower.busDrivers.lede')}</p>
      {state.busDriversError ? <p class="cerr">{state.busDriversError}</p> : null}

      {rows === null ? null : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.busDrivers.empty')}</p>
      ) : (
        <Listing rows={rows} words={(d) => [d.name, d.badgeId, routeOf(d.corridorId)]}>
          {(shown) => (
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  <th>{t('tower.busDrivers.col.name')}</th>
                  <th>{t('tower.busDrivers.col.route')}</th>
                  <th>{t('tower.busDrivers.col.badge')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d.badgeId}>
                    <td>
                      <div class="ctbl__strong">{d.name}</div>
                      {d.cardIssuedAt ? <div class="ctbl__sub">{t('tower.busDrivers.issued', { date: day(d.cardIssuedAt) })}</div> : null}
                    </td>
                    <td><span class="ctbl__lbl">{t('tower.busDrivers.col.route')}</span>{routeOf(d.corridorId)}</td>
                    <td><span class="ctbl__lbl">{t('tower.busDrivers.col.badge')}</span><span class="ctbl__mono">{d.badgeId}</span></td>
                    <td>
                      <button type="button" class="cbtn cbtn--sm cbtn--primary" disabled={!d.cardQr} onClick={() => print(d.badgeId)}>
                        {t('tower.busDrivers.print')}
                      </button>{' '}
                      {renewing === d.badgeId ? (
                        <span>
                          <input class="cinput" value={why} placeholder={t('tower.busDrivers.newCardWhy')} aria-label={t('tower.busDrivers.newCardWhy')} onInput={(e) => setWhy(e.currentTarget.value)} />{' '}
                          <button
                            type="button"
                            class="cbtn cbtn--sm cbtn--primary"
                            disabled={!why.trim() || state.busyId === `card:${d.badgeId}`}
                            onClick={async () => {
                              if (await actions.newBusCard(d.badgeId, why.trim())) {
                                setRenewing(null);
                                setWhy('');
                              }
                            }}
                          >
                            {t('tower.busDrivers.newCardGive')}
                          </button>
                        </span>
                      ) : (
                        <button type="button" class="cbtn cbtn--sm cbtn--ghost" onClick={() => { setRenewing(d.badgeId); setWhy(''); }}>
                          {t('tower.busDrivers.newCard')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Listing>
      )}

      <div class="twr-corridorform">
        <label class="cfield">
          <span class="cfield__label">{t('tower.busDrivers.f.name')}</span>
          <input class="cinput" value={form.name} onInput={(e) => actions.setBusDriverForm({ name: e.currentTarget.value })} />
        </label>
        <ConsolePick
          label={t('tower.busDrivers.f.route')}
          value={form.corridorId}
          onChange={(v) => actions.setBusDriverForm({ corridorId: v })}
          options={routes.map((c) => ({ value: c.corridorId, label: c.name }))}
        />
      </div>
      <div class="twr-corridorsave">
        <button type="button" class="cbtn cbtn--primary" disabled={blocker !== null || state.busyId === 'busdriver'} onClick={() => void actions.addBusDriver()}>
          {t('tower.busDrivers.add')}
        </button>
        {blocker ? <span class="chint">{t(blocker)}</span> : null}
      </div>
    </section>
  );
}
