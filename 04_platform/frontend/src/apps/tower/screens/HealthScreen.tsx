import { useEffect, useState } from 'preact/hooks';
import { formatNumber, useT } from '../../../shared/i18n';
import { Button, Listing } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsoleDetail } from '../ConsoleDetail';
import { MEASURES, MEASURE_HEAD, faultCommand, faultName, measureOf, worseName, type FaultRow, type HealthRow, type HealthView, type Measure, type ReleaseRow, type WorseRow } from '../health';
import { countryNameOf } from '../presence';
import { Queue } from '../Queue';
import { stamp, stampDay } from '../stamp';
import { stopRows, type StopSpan } from '../stops';
import type { TowerActions } from '../useTowerApp';
import { CountingOff, CountsPick, CutPanels, appName } from './StopParts';

/** A share as a percentage; errors as so many for every hundred openings. */
const said = (m: Measure, n: number): string => (m === 'faults' ? formatNumber(n * 100, { maximumFractionDigits: 1 }) : formatNumber(n, { style: 'percent', maximumFractionDigits: 0 }));

/**
 * 2026-12-27 — APP HEALTH (health.ts). First what goes less well than it did, for that is why somebody opens this screen (its notice brings them
 * here); then the newest version of each app beside the one before it, opened to its last six; then the errors in our own code, by kind and place,
 * opened by device, language, version and town. Nothing under ten is a number.
 */
export function HealthScreen({ actions }: { actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [days, setDays] = useState<StopSpan>(30);
  const [app, setApp] = useState('');
  const [view, setView] = useState<HealthView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let gone = false;
    void client.api.useHealth(days).then((r) => {
      if (gone) return;
      setFailed(r.error ? refusalSentence(r.error) : null);
      if (!r.error) setView(r.data as unknown as HealthView);
    });
    return () => {
      gone = true;
    };
  }, [client, days]);

  const rows = stopRows(view, app);
  const worse = stopRows(view && { items: view.worse }, app);
  const faults = stopRows(view && { items: view.faults }, app);
  const appKey = (r: { country: string; app: string }) => `app|${r.country}|${r.app}`;
  const faultKey = (r: FaultRow) => `fault|${r.country}|${r.app}|${r.name}|${r.at ?? ''}`;
  const toggle = (key: string) => setOpenKey(openKey === key ? null : key);
  const open = rows.find((r) => appKey(r) === openKey) ?? null;
  const fault = faults.find((r) => faultKey(r) === openKey) ?? null;
  const least = view?.least ?? 10;
  const few = t('tower.figures.small', { n: least });
  const counting = view?.countingIn ?? [];
  const silent = Boolean(view) && !counting.length && !stopRows(view, '').length;
  const told = (m: Measure, r: ReleaseRow | undefined) => {
    const v = measureOf(r, m);
    return v === null ? null : v === 'few' ? few : said(m, v);
  };
  const when = (r: ReleaseRow | undefined) => (r ? (r.from ? stamp(r.from) : r.version) : null);
  const measures = <R,>(now: (r: R) => ReleaseRow | undefined, before?: (r: R) => ReleaseRow | undefined) =>
    MEASURES.map((m) => ({
      head: t(MEASURE_HEAD[m]),
      num: true,
      cell: (r: R) => told(m, now(r)),
      sub: before && ((r: R) => (told(m, before(r)) === null ? null : t('tower.health.before', { n: told(m, before(r))! }))),
    }));

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.apphealth')}</h1>
        <p class="cons__lede">{t('tower.health.lede')}</p>
      </header>
      {failed ? (
        <p class="cerr" role="alert">
          <Abbreviated text={failed} />
        </p>
      ) : null}
      {view && !counting.length ? <CountingOff /> : null}
      {!view && !failed ? <p class="cons__empty">{t('tower.signups.loading')}</p> : null}
      {silent || !view ? null : (
        <>
          <section class="cons__panel" data-worse-panel>
            <h2 class="cons__panelt">{t('tower.health.worseTitle')}</h2>
            {worse.length ? (
              <Queue
                data-worse
                rows={worse}
                rowKey={(w: WorseRow) => `${appKey(w)}|${w.what}|${w.path ?? ''}|${w.version ?? ''}`}
                rowProps={(w) => ({ 'data-what': `${w.app}|${w.what}|${w.path ?? ''}` })}
                onOpen={(w) => toggle(appKey(w))}
                cols={[
                  { head: t('tower.health.col.what'), lead: true, words: true, cell: (w) => worseName(w, t) },
                  { head: t('tower.stops.app'), cell: (w) => appName(w.app) },
                  { head: t('tower.col.country'), cell: (w) => countryNameOf(w.country, null) },
                  { head: t('tower.health.col.now'), num: true, cell: (w) => said(w.what, w.now), sub: (w) => t('tower.health.before', { n: said(w.what, w.before) }) },
                  { head: t('tower.health.col.with'), words: true, cell: (w) => (w.version ? t('tower.health.withVersion', { when: w.from ? stamp(w.from) : w.version }) : t('tower.health.withNone')) },
                  { head: t('tower.health.col.since'), cell: (w) => stampDay(w.since) },
                ]}
              />
            ) : (
              <p class="cons__empty">{t('tower.health.worseNone')}</p>
            )}
            <p class="chint">{t('tower.health.worseNote')}</p>
          </section>
          <CountsPick days={days} setDays={setDays} app={app} setApp={setApp} view={view} />
          <section class="cons__panel">
            <h2 class="cons__panelt">{t('tower.health.appsTitle')}</h2>
            {rows.length ? (
              <Queue
                data-health
                rows={rows}
                rowKey={appKey}
                rowProps={(r) => ({ 'data-app': `${r.country}|${r.app}` })}
                openKey={openKey}
                onOpen={(r) => toggle(appKey(r))}
                cols={[
                  { head: t('tower.stops.app'), lead: true, cell: (r: HealthRow) => appName(r.app) },
                  { head: t('tower.col.country'), cell: (r) => countryNameOf(r.country, null) },
                  { head: t('tower.health.col.newest'), cell: (r) => when(r.releases[0]) },
                  ...measures<HealthRow>((r) => r.releases[0], (r) => r.releases[1]),
                ]}
              />
            ) : (
              <p class="cons__empty">{t('tower.health.none')}</p>
            )}
            <p class="chint">{t('tower.health.appsNote')}</p>
          </section>
          <section class="cons__panel">
            <h2 class="cons__panelt">{t('tower.health.faultsTitle')}</h2>
            <p class="chint">{t('tower.health.faultsHint')}</p>
            {faults.length ? (
              <Listing rows={faults} words={(f) => [f.name, f.at ?? '', appName(f.app), countryNameOf(f.country, null)]}>
                {(shown) => (
                  <Queue
                    data-faults
                    rows={shown}
                    rowKey={faultKey}
                    rowProps={(f) => ({ 'data-fault': `${f.name} ${f.at ?? ''}`.trim() })}
                    openKey={openKey}
                    onOpen={(f) => toggle(faultKey(f))}
                    cols={[
                      { head: t('tower.health.col.fault'), lead: true, words: true, cell: (f) => faultName(f.name, t), sub: (f) => [f.name === 'NotLoaded' ? '' : f.name, f.at ?? ''].filter(Boolean).join(' · ') },
                      { head: t('tower.stops.app'), cell: (f) => appName(f.app) },
                      { head: t('tower.col.country'), cell: (f) => countryNameOf(f.country, null) },
                      { head: t('tower.stops.col.times'), num: true, cell: (f) => (f.times === undefined ? few : formatNumber(f.times)) },
                    ]}
                  />
                )}
              </Listing>
            ) : (
              <p class="cons__empty">{t('tower.health.faultsNone')}</p>
            )}
          </section>
        </>
      )}
      {open ? (
        <ConsoleDetail openKey={openKey!} title={`${appName(open.app)} · ${countryNameOf(open.country, null)}`} onClose={() => setOpenKey(null)}>
          <section class="cons__panel" data-releases>
            <h3 class="cons__panelt">{t('tower.health.releases')}</h3>
            <Queue
              rows={open.releases}
              rowKey={(r) => r.version}
              rowProps={(r) => ({ 'data-release': r.version })}
              cols={[
                { head: t('tower.health.col.version'), lead: true, cell: when, sub: (r) => (r.from ? r.version : null) },
                { head: t('tower.health.col.opened'), num: true, cell: (r) => (r.opened === undefined ? few : formatNumber(r.opened)) },
                ...measures<ReleaseRow>((r) => r),
              ]}
            />
            <p class="chint">{t('tower.health.releasesNote', { where: t('tower.nav.stops') })}</p>
            <Button variant="link" icon="block" onClick={() => actions.go('stops')}>
              {t('tower.health.toStops', { where: t('tower.nav.stops') })}
            </Button>
          </section>
        </ConsoleDetail>
      ) : null}
      {fault ? (
        <ConsoleDetail openKey={openKey!} title={`${faultName(fault.name, t)} · ${appName(fault.app)}`} onClose={() => setOpenKey(null)}>
          <section class="cons__panel" data-fault-place>
            <h3 class="cons__panelt">{t('tower.health.where')}</h3>
            {faultCommand(fault) ? (
              <>
                <p>{t('tower.health.whereHow')}</p>
                <p>
                  <code>{faultCommand(fault)}</code>
                </p>
              </>
            ) : (
              <p>{t(fault.name === 'NotLoaded' ? 'tower.health.whereNotLoaded' : 'tower.health.whereNone')}</p>
            )}
          </section>
          <CutPanels of={fault} head={t('tower.stops.col.times')} ofWords="tower.stops.ofAsked" few={few} least={least} />
        </ConsoleDetail>
      ) : null}
    </>
  );
}
