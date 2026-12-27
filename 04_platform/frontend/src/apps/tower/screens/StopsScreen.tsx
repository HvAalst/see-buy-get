import { useEffect, useState } from 'preact/hooks';
import { formatNumber, useT } from '../../../shared/i18n';
import { Listing } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsoleDetail } from '../ConsoleDetail';
import { countryNameOf } from '../presence';
import { Queue } from '../Queue';
import { actName, stopRows, type PathsView, type StopRow, type StopSpan, type StopsView } from '../stops';
import type { TowerActions } from '../useTowerApp';
import { CountingOff, CountsPick, CutPanels, OutOf, Reasons, appName, reasonWords } from './StopParts';
import { StopPathsPanel } from './StopPathsPanel';

/**
 * 2026-12-27 — WHERE PEOPLE STOP (stops.ts). First how far people get in each longer thing they do in our apps, for most who stop were never refused
 * (StopPathsPanel); then what our apps were asked to do and the server refused, the most refused first, with the reason in the words people read. One
 * row opened says it again by kind of device, by language, by version of the app and by town: one cut at a time, so no small group of people is ever
 * made. Nothing under ten is a number, and until a country switched the counting on, the screen says how.
 */
export function StopsScreen({ actions }: { actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [days, setDays] = useState<StopSpan>(30);
  const [app, setApp] = useState('');
  const [view, setView] = useState<StopsView | null>(null);
  const [paths, setPaths] = useState<PathsView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let gone = false;
    void Promise.all([client.api.usePaths(days), client.api.useActs(days)]).then(([p, a]) => {
      if (gone) return;
      const wrong = p.error ?? a.error;
      setFailed(wrong ? refusalSentence(wrong) : null);
      if (!p.error) setPaths(p.data as unknown as PathsView);
      if (!a.error) setView(a.data as unknown as StopsView);
    });
    return () => {
      gone = true;
    };
  }, [client, days]);

  const rows = stopRows(view, app);
  const keyOf = (r: StopRow) => `${r.country}|${r.app}|${r.act}`;
  const open = rows.find((r) => keyOf(r) === openKey) ?? null;
  const least = view?.least ?? 10;
  const few = t('tower.figures.small', { n: least });
  const most = (r: StopRow) => (r.reasons[0] ? reasonWords(r.reasons[0].code) : null);
  const countingIn = view?.countingIn ?? [];
  // Off everywhere and nothing kept: "nothing was refused" would be untrue, so only the way to switch it on is shown.
  const silent = Boolean(view) && !countingIn.length && !stopRows(view, '').length && !stopRows(paths, '').length;

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.stops')}</h1>
        <p class="cons__lede">{t('tower.stops.lede')}</p>
      </header>
      {failed ? (
        <p class="cerr" role="alert">
          <Abbreviated text={failed} />
        </p>
      ) : null}
      {view && !countingIn.length ? <CountingOff /> : null}
      {silent ? null : (
        <>
          <CountsPick days={days} setDays={setDays} app={app} setApp={setApp} view={view} />
          <StopPathsPanel view={paths} app={app} failed={Boolean(failed)} />
          <section class="cons__panel">
            <h2 class="cons__panelt">{t('tower.stops.refusedTitle')}</h2>
            {!view ? (
              failed ? null : <p class="cons__empty">{t('tower.signups.loading')}</p>
            ) : rows.length === 0 ? (
              <p class="cons__empty">{t('tower.stops.none')}</p>
            ) : (
              <Listing rows={rows} words={(r) => [actName(r.act, t), appName(r.app), countryNameOf(r.country, null), most(r) ?? '']}>
                {(shown) => (
                  <Queue
                    data-stops
                    rows={shown}
                    rowKey={keyOf}
                    rowProps={(r) => ({ 'data-act': r.act })}
                    openKey={openKey}
                    onOpen={(r) => setOpenKey(openKey === keyOf(r) ? null : keyOf(r))}
                    cols={[
                      { head: t('tower.stops.col.act'), lead: true, cell: (r) => actName(r.act, t) },
                      { head: t('tower.stops.app'), cell: (r) => appName(r.app) },
                      { head: t('tower.col.country'), cell: (r) => countryNameOf(r.country, null) },
                      { head: t('tower.stops.col.refused'), num: true, cell: (r) => <OutOf n={r.refused} of={r.asked} few={few} />, sub: (r) => (r.asked !== undefined ? t('tower.stops.ofAsked', { n: formatNumber(r.asked) }) : null) },
                      { head: t('tower.stops.col.why'), words: true, cell: most },
                    ]}
                  />
                )}
              </Listing>
            )}
          </section>
        </>
      )}
      {open ? (
        <ConsoleDetail openKey={openKey!} title={actName(open.act, t)} onClose={() => setOpenKey(null)}>
          <section class="cons__panel" data-stop-reasons>
            <h3 class="cons__panelt">{t('tower.stops.reasons')}</h3>
            <Reasons rows={open.reasons} head={t('tower.stops.col.reason')} times={t('tower.stops.col.refused')} few={few} />
            {open.read ? <p class="chint">{t('tower.stops.readOnly')}</p> : null}
          </section>
          <CutPanels of={open} head={t('tower.stops.col.refused')} ofWords="tower.stops.ofAsked" few={few} least={least} />
        </ConsoleDetail>
      ) : null}
    </>
  );
}
