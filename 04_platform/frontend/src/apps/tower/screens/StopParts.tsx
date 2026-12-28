import { formatNumber, t as say, useT, type MessageKey } from '../../../shared/i18n';
import { errorSentence } from '../../../shared/ui/ErrorNote';
import type { SbgError } from '../../../lib/sbg';
import { languageNameOf } from '../company';
import { Queue } from '../Queue';
import { stamp } from '../stamp';
import { ConsolePick } from '../ConsolePick';
import { countryNameOf } from '../presence';
import { stampDay } from '../stamp';
import { PHONE_CODE, STOP_APPS, STOP_CUTS, STOP_SPANS, refusedShare, type StopCut, type StopPart, type StopSpan } from '../stops';

/*
 * 2026-12-27 — THE PIECES "WHERE PEOPLE STOP" AND "APP HEALTH" ARE MADE OF (StopsScreen.tsx, StopPathsPanel.tsx, HealthScreen.tsx): how to turn the
 * counting on where it is off; which days and which app; how often with its share, why in the
 * words people read, and the same numbers by device, by language, by version and by town — one cut at a time, so no small group is ever made.
 */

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

/** The sentence a person read when it was refused: the app's own words for that code; for what the phone itself said no to, ours. */
export const reasonWords = (code: string): string => (PHONE_CODE[code] ? say(PHONE_CODE[code]) : errorSentence({ code, status: 400, title: '', detail: '', retryable: false } as SbgError));

/** An app by the name it goes by to people. */
export const appName = (id: string): string => (STOP_APPS[id] ? say(STOP_APPS[id]) : id);

/** No country counts: how to switch it on. What is counted has its own switch, and its own sentences to publish first. */
export function CountingOff({ said = 'tower.stops.off', item = 'tower.checklist.item.use_counts' }: { said?: 'tower.stops.off' | 'tower.visits.off'; item?: MessageKey }) {
  const t = useT();
  return (
    <section class="cons__panel" data-stops-off>
      <h2 class="cons__panelt">{t('tower.stops.offTitle')}</h2>
      <p class="chint">{t(said, { where: t('tower.nav.presence'), what: t(item) })}</p>
    </section>
  );
}

/** Which days and which app, where it is counted, and how long it is kept. */
export function CountsPick({ days, setDays, app, setApp, view }: { days: StopSpan; setDays: (d: StopSpan) => void; app: string; setApp: (a: string) => void; view: { since: string; countingIn: string[] } | null }) {
  const t = useT();
  return (
    <section class="cons__panel" data-stops-pick>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end">
        <ConsolePick label={t('tower.stops.period')} value={String(days)} onChange={(v) => setDays(Number(v) as StopSpan)} options={STOP_SPANS.map((n) => ({ value: String(n), label: t('tower.stops.days', { n }) }))} />
        <ConsolePick label={t('tower.stops.app')} value={app} onChange={setApp} options={[{ value: '', label: t('tower.stops.allApps') }, ...Object.entries(STOP_APPS).map(([value, key]) => ({ value, label: t(key) }))]} />
      </div>
      {view?.countingIn.length ? (
        <p class="chint" data-stops-on>
          {t('tower.stops.on', { countries: view.countingIn.map((c) => countryNameOf(c, null)).join(', '), since: stampDay(view.since) })}
        </p>
      ) : null}
      <p class="chint">{t('tower.stops.kept')}</p>
    </section>
  );
}

/** How often: the number, and where the whole is known its share of it. */
export function OutOf({ n, of, few }: { n?: number; of?: number; few: string }) {
  if (n === undefined) return <>{few}</>;
  const share = refusedShare({ asked: of, refused: n });
  return <>{share === null ? formatNumber(n) : `${formatNumber(n)} · ${formatNumber(share, { style: 'percent', maximumFractionDigits: 0 })}`}</>;
}

/** Why, the most often first. */
export function Reasons({ rows, head, times, few }: { rows: ReadonlyArray<{ code: string; times?: number }>; head: string; times: string; few: string }) {
  return (
    <Queue
      rows={rows}
      rowKey={(r) => r.code}
      cols={[
        { head, lead: true, words: true, cell: (r) => reasonWords(r.code), sub: (r) => r.code },
        { head: times, num: true, cell: (r) => (r.times === undefined ? few : formatNumber(r.times)) },
      ]}
    />
  );
}

/** The same numbers four times over: by kind of device, by language, by version of the app and by town. */
export function CutPanels({ of, head, ofWords, few, least }: { of: Record<StopCut, StopPart[]>; head: string; ofWords: MessageKey; few: string; least: number }) {
  const t = useT();
  return (
    <>
      {STOP_CUTS.map((cut) => (
        <section class="cons__panel" key={cut} data-cut={cut}>
          <h3 class="cons__panelt">{t(CUT_LABEL[cut].title)}</h3>
          {of[cut].length ? (
            <Queue
              rows={of[cut]}
              rowKey={(p) => p.name}
              cols={[
                { head: t(CUT_LABEL[cut].head), lead: true, cell: (p) => <PartName cut={cut} part={p} />, sub: (p) => (cut === 'version' && p.from ? p.name : null) },
                { head, num: true, cell: (p) => <OutOf n={p.refused} of={p.asked} few={few} />, sub: (p) => (p.asked !== undefined ? t(ofWords, { n: formatNumber(p.asked) }) : null) },
              ]}
            />
          ) : (
            <p class="chint">{t(cut === 'town' ? 'tower.stops.noTown' : 'tower.stops.noPart')}</p>
          )}
          {cut === 'town' ? <p class="chint">{t('tower.stops.townNote', { n: least })}</p> : null}
        </section>
      ))}
    </>
  );
}

export function PartName({ cut, part }: { cut: StopCut; part: StopPart }) {
  const t = useT();
  if (cut === 'device') return <>{DEVICE_LABEL[part.name] ? t(DEVICE_LABEL[part.name]) : part.name}</>;
  if (cut === 'lang') return <>{languageNameOf(part.name)}</>;
  if (cut === 'version') return <>{part.from ? t('tower.stops.firstSeen', { when: stamp(part.from) }) : part.name}</>;
  return <>{part.name}</>;
}
