import { useState } from 'preact/hooks';
import { formatNumber, useT } from '../../../shared/i18n';
import { Listing } from '../../../shared/ui';
import { ConsoleDetail } from '../ConsoleDetail';
import { ConsolePick } from '../ConsolePick';
import { countryNameOf } from '../presence';
import { Queue } from '../Queue';
import { STOP_APPS, mostStopAt, pathName, stepName, stopRows, tookWords, type PathRow, type PathsView } from '../stops';
import { CutPanels, OutOf, Reasons, reasonWords } from './StopParts';

/**
 * 2026-12-27 — HOW FAR PEOPLE GET (slice 4 of analytics.html; stops.ts): each longer thing people do in our apps, how many who began it finished it,
 * and where most of them stop. Opened: step by step with the time it took and what went wrong; and who stopped, by device, language, version and
 * town, for the whole of it or for one step.
 */
export function StopPathsPanel({ view, app, failed }: { view: PathsView | null; app: string; failed: boolean }) {
  const t = useT();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [step, setStep] = useState('');
  const rows = stopRows(view, app);
  const keyOf = (r: PathRow) => `${r.country}|${r.app}|${r.path}`;
  const open = rows.find((r) => keyOf(r) === openKey) ?? null;
  const least = view?.least ?? 10;
  const few = t('tower.figures.small', { n: least });
  const appName = (id: string) => (STOP_APPS[id] ? t(STOP_APPS[id]) : id);
  const stopsAt = (r: PathRow) => {
    const most = mostStopAt(r);
    return most ? stepName(r.path, most.step, t) : null;
  };
  const at = open?.steps.find((s) => s.step === step) ?? null;
  const show = (r: PathRow) => {
    setStep('');
    setOpenKey(openKey === keyOf(r) ? null : keyOf(r));
  };

  return (
    <>
      <section class="cons__panel" data-paths-panel>
        <h2 class="cons__panelt">{t('tower.stops.pathsTitle')}</h2>
        <p class="chint">{t('tower.stops.pathsHint')}</p>
        {!view ? (
          failed ? null : <p class="cons__empty">{t('tower.signups.loading')}</p>
        ) : rows.length === 0 ? (
          <p class="cons__empty">{t('tower.stops.pathsNone')}</p>
        ) : (
          <Listing rows={rows} words={(r) => [pathName(r.path, t), appName(r.app), countryNameOf(r.country, null), stopsAt(r) ?? '']}>
            {(shown) => (
              <Queue
                data-paths
                rows={shown}
                rowKey={keyOf}
                rowProps={(r) => ({ 'data-path': `${r.app}|${r.path}` })}
                openKey={openKey}
                onOpen={show}
                cols={[
                  { head: t('tower.stops.col.path'), lead: true, cell: (r) => pathName(r.path, t) },
                  { head: t('tower.stops.app'), cell: (r) => appName(r.app) },
                  { head: t('tower.col.country'), cell: (r) => countryNameOf(r.country, null) },
                  { head: t('tower.stops.col.finished'), num: true, cell: (r) => <OutOf n={r.finished} of={r.begun} few={few} />, sub: (r) => (r.begun !== undefined ? t('tower.stops.ofBegun', { n: formatNumber(r.begun) }) : null) },
                  { head: t('tower.stops.col.mostStop'), words: true, cell: stopsAt },
                ]}
              />
            )}
          </Listing>
        )}
        <p class="chint">{t('tower.stops.pathsNote', { what: t('tower.signups.title'), where: t('tower.nav.approvals') })}</p>
      </section>
      {open ? (
        <ConsoleDetail openKey={openKey!} title={pathName(open.path, t)} onClose={() => setOpenKey(null)}>
          <section class="cons__panel" data-steps>
            <h3 class="cons__panelt">{t('tower.stops.steps')}</h3>
            <Queue
              rows={open.steps}
              rowKey={(s) => s.step}
              rowProps={(s) => ({ 'data-step': s.step })}
              cols={[
                { head: t('tower.signups.col.step'), lead: true, cell: (s) => stepName(open.path, s.step, t) },
                { head: t('tower.signups.col.stopped'), num: true, cell: (s) => <OutOf n={s.left} of={s.reached} few={few} />, sub: (s) => (s.reached !== undefined ? t('tower.stops.ofReached', { n: formatNumber(s.reached) }) : null) },
                { head: t('tower.stops.col.time'), cell: (s) => tookWords(s.took, t) },
                { head: t('tower.stops.col.wrong'), words: true, cell: (s) => (s.problems[0] ? reasonWords(s.problems[0].code) : null) },
              ]}
            />
            <p class="chint">{t('tower.stops.stepsNote')}</p>
          </section>
          <section class="cons__panel" data-pick-step>
            <ConsolePick label={t('tower.stops.pickStep')} value={step} onChange={setStep} options={[{ value: '', label: t('tower.stops.wholePath') }, ...open.steps.map((s) => ({ value: s.step, label: stepName(open.path, s.step, t) }))]} />
            {at ? (
              <>
                <h3 class="cons__panelt">{t('tower.stops.wrongTitle')}</h3>
                {at.problems.length ? <Reasons rows={at.problems} head={t('tower.stops.col.wrong')} times={t('tower.stops.col.times')} few={few} /> : <p class="chint">{t('tower.stops.wrongNone')}</p>}
                {at.problems.length ? <p class="chint">{t('tower.stops.wrongNote')}</p> : null}
              </>
            ) : null}
          </section>
          <CutPanels of={at ?? open} head={t('tower.signups.col.stopped')} ofWords={at ? 'tower.stops.ofReached' : 'tower.stops.ofBegun'} few={few} least={least} />
        </ConsoleDetail>
      ) : null}
    </>
  );
}
