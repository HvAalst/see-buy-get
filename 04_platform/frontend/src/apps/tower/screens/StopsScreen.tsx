import { useEffect, useState } from 'preact/hooks';
import { formatNumber, useT, type MessageKey } from '../../../shared/i18n';
import { Listing } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { errorSentence, refusalSentence } from '../../../shared/ui/ErrorNote';
import type { SbgError } from '../../../lib/sbg';
import { languageNameOf } from '../company';
import { ConsoleDetail } from '../ConsoleDetail';
import { ConsolePick } from '../ConsolePick';
import { countryNameOf } from '../presence';
import { Queue } from '../Queue';
import { stamp, stampDay } from '../stamp';
import { STOP_APPS, STOP_CUTS, STOP_SPANS, actName, refusedShare, stopRows, type StopCut, type StopPart, type StopRow, type StopSpan, type StopsView } from '../stops';
import type { TowerActions } from '../useTowerApp';

const CUT_LABEL: Record<StopCut, { title: MessageKey; head: MessageKey }> = {
  device: { title: 'tower.stops.cut.device', head: 'tower.stops.part.device' },
  lang: { title: 'tower.stops.cut.lang', head: 'tower.stops.part.lang' },
  version: { title: 'tower.stops.cut.version', head: 'tower.stops.part.version' },
  town: { title: 'tower.stops.cut.town', head: 'tower.stops.part.town' },
};
const DEVICE_LABEL: Record<string, MessageKey> = {
  android: 'tower.stops.device.android',
  iphone: 'tower.stops.device.iphone',
  tablet: 'tower.stops.device.tablet',
  computer: 'tower.stops.device.computer',
  other: 'tower.stops.device.other',
};

/** The sentence a person read when it was refused: the app's own words for that code. */
const reasonWords = (code: string): string => errorSentence({ code, status: 400, title: '', detail: '', retryable: false } as SbgError);

/**
 * 2026-12-27 — WHERE PEOPLE STOP (stops.ts): what our apps were asked to do and the server refused, the most refused first, with the reason in the
 * words people read. One row opened says it again by kind of device, by language, by version of the app and by town: one cut at a time, so no small
 * group of people is ever made. Nothing under ten is a number, and until a country switched the counting on, the screen says how.
 */
export function StopsScreen({ actions }: { actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [days, setDays] = useState<StopSpan>(30);
  const [app, setApp] = useState('');
  const [view, setView] = useState<StopsView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let gone = false;
    void client.api.useActs(days).then((r) => {
      if (gone) return;
      if (r.error) return setFailed(refusalSentence(r.error));
      setFailed(null);
      setView(r.data as unknown as StopsView);
    });
    return () => {
      gone = true;
    };
  }, [client, days]);

  const rows = stopRows(view, app);
  const keyOf = (r: StopRow) => `${r.country}|${r.app}|${r.act}`;
  const open = rows.find((r) => keyOf(r) === openKey) ?? null;
  const appName = (id: string) => (STOP_APPS[id] ? t(STOP_APPS[id]) : id);
  const few = t('tower.figures.small', { n: view?.least ?? 10 });
  const most = (r: StopRow) => (r.reasons[0] ? reasonWords(r.reasons[0].code) : null);
  const countingIn = view?.countingIn ?? [];
  // Off everywhere and nothing kept: "nothing was refused" would be untrue, so only the way to switch it on is shown.
  const silent = Boolean(view) && !countingIn.length && !stopRows(view, '').length;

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
      {view && !countingIn.length ? (
        <section class="cons__panel" data-stops-off>
          <h2 class="cons__panelt">{t('tower.stops.offTitle')}</h2>
          <p class="chint">{t('tower.stops.off', { where: t('tower.nav.presence'), what: t('tower.checklist.item.use_counts') })}</p>
        </section>
      ) : null}
      {silent ? null : <section class="cons__panel">
        <h2 class="cons__panelt">{t('tower.stops.refusedTitle')}</h2>
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end">
          <ConsolePick label={t('tower.stops.period')} value={String(days)} onChange={(v) => setDays(Number(v) as StopSpan)} options={STOP_SPANS.map((n) => ({ value: String(n), label: t('tower.stops.days', { n }) }))} />
          <ConsolePick label={t('tower.stops.app')} value={app} onChange={setApp} options={[{ value: '', label: t('tower.stops.allApps') }, ...Object.entries(STOP_APPS).map(([value, key]) => ({ value, label: t(key) }))]} />
        </div>
        {view && countingIn.length ? (
          <p class="chint" data-stops-on>
            {t('tower.stops.on', { countries: countingIn.map((c) => countryNameOf(c, null)).join(', '), since: stampDay(view.since) })}
          </p>
        ) : null}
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
                  { head: t('tower.stops.col.refused'), num: true, cell: (r) => <Refused part={r} few={few} />, sub: (r) => (r.asked !== undefined ? t('tower.stops.ofAsked', { n: formatNumber(r.asked) }) : null) },
                  { head: t('tower.stops.col.why'), words: true, cell: most },
                ]}
              />
            )}
          </Listing>
        )}
        <p class="chint">{t('tower.stops.kept')}</p>
      </section>}
      {open ? (
        <ConsoleDetail openKey={openKey!} title={actName(open.act, t)} onClose={() => setOpenKey(null)}>
          <section class="cons__panel" data-stop-reasons>
            <h3 class="cons__panelt">{t('tower.stops.reasons')}</h3>
            <Queue
              rows={open.reasons}
              rowKey={(r) => r.code}
              cols={[
                { head: t('tower.stops.col.reason'), lead: true, words: true, cell: (r) => reasonWords(r.code), sub: (r) => r.code },
                { head: t('tower.stops.col.refused'), num: true, cell: (r) => (r.times === undefined ? few : formatNumber(r.times)) },
              ]}
            />
            {open.read ? <p class="chint">{t('tower.stops.readOnly')}</p> : null}
          </section>
          {STOP_CUTS.map((cut) => (
            <section class="cons__panel" key={cut} data-cut={cut}>
              <h3 class="cons__panelt">{t(CUT_LABEL[cut].title)}</h3>
              {open[cut].length ? (
                <Queue
                  rows={open[cut]}
                  rowKey={(p) => p.name}
                  cols={[
                    { head: t(CUT_LABEL[cut].head), lead: true, cell: (p) => <PartName cut={cut} part={p} />, sub: (p) => (cut === 'version' && p.from ? p.name : null) },
                    { head: t('tower.stops.col.refused'), num: true, cell: (p) => <Refused part={p} few={few} />, sub: (p) => (p.asked !== undefined ? t('tower.stops.ofAsked', { n: formatNumber(p.asked) }) : null) },
                  ]}
                />
              ) : (
                <p class="chint">{t(cut === 'town' ? 'tower.stops.noTown' : 'tower.stops.noPart')}</p>
              )}
              {cut === 'town' ? <p class="chint">{t('tower.stops.townNote', { n: view?.least ?? 10 })}</p> : null}
            </section>
          ))}
        </ConsoleDetail>
      ) : null}
    </>
  );
}

/** How often it was refused: the number, and where the whole is known its share of it. */
function Refused({ part, few }: { part: { asked?: number; refused?: number }; few: string }) {
  if (part.refused === undefined) return <>{few}</>;
  const share = refusedShare(part);
  return <>{share === null ? formatNumber(part.refused) : `${formatNumber(part.refused)} · ${formatNumber(share, { style: 'percent', maximumFractionDigits: 0 })}`}</>;
}

function PartName({ cut, part }: { cut: StopCut; part: StopPart }) {
  const t = useT();
  if (cut === 'device') return <>{DEVICE_LABEL[part.name] ? t(DEVICE_LABEL[part.name]) : part.name}</>;
  if (cut === 'lang') return <>{languageNameOf(part.name)}</>;
  if (cut === 'version') return <>{part.from ? t('tower.stops.firstSeen', { when: stamp(part.from) }) : part.name}</>;
  return <>{part.name}</>;
}
