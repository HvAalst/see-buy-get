import { useEffect, useState } from 'preact/hooks';
import { formatNumber, useT, type MessageKey } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsolePick } from '../ConsolePick';
import { countryNameOf } from '../presence';
import { Queue } from '../Queue';
import { stampDay } from '../stamp';
import { STOP_SPANS, type StopSpan } from '../stops';
import type { TowerActions } from '../useTowerApp';
import { COMPARE_LEAST, VISIT_STAGES, countriesOf, partLabel, rangeOf, readOf, shareOf, type VisitPart, type VisitRead, type VisitsView } from '../visits';
import { CountingOff, PartName } from './StopParts';

/**
 * 2026-12-28 — VISITORS (the owner: "are we able to build a tracker to see what new visitors click first on our site and the conversion rate to sign
 * up?"; visits.ts). One line of numbers from a visit to a sign-up, with the range the true share lies in, so that a small number is not taken for more
 * than it is; then what they tap first and how many of those sign up; then the same by where they came from, by the first page, by device, by
 * language and by country: one cut at a time. Nothing under ten is a number, and until a country switched it on, the screen says how.
 */
export function VisitorsScreen({ actions }: { actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [days, setDays] = useState<StopSpan>(30);
  const [country, setCountry] = useState('');
  const [view, setView] = useState<VisitsView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let gone = false;
    void client.api.useVisits(days).then((r) => {
      if (gone) return;
      setFailed(r.error ? refusalSentence(r.error) : null);
      if (!r.error) setView(r.data as unknown as VisitsView);
    });
    return () => {
      gone = true;
    };
  }, [client, days]);

  const least = view?.least ?? 10;
  const few = t('tower.figures.small', { n: least });
  const countries = countriesOf(view);
  const read = readOf(view, country);
  const items = view?.items ?? [];

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.visitors')}</h1>
        <p class="cons__lede">{t('tower.visits.lede')}</p>
      </header>
      {failed ? (
        <p class="cerr" role="alert">
          <Abbreviated text={failed} />
        </p>
      ) : null}
      {view && !view.countingIn.length ? <CountingOff said="tower.visits.off" item="tower.checklist.item.visit_counts" /> : null}
      {!view ? (
        failed ? null : <p class="cons__empty">{t('tower.signups.loading')}</p>
      ) : countries.length ? (
        <>
          <section class="cons__panel" data-visits-pick>
            <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end">
              <ConsolePick label={t('tower.stops.period')} value={String(days)} onChange={(v) => setDays(Number(v) as StopSpan)} options={STOP_SPANS.map((n) => ({ value: String(n), label: t('tower.stops.days', { n }) }))} />
              {countries.length > 1 ? (
                <ConsolePick label={t('tower.visits.pickCountry')} value={country} onChange={setCountry} options={[{ value: '', label: t('tower.visits.allCountries') }, ...countries.map((c) => ({ value: c, label: countryNameOf(c, null) }))]} />
              ) : null}
            </div>
            {view.countingIn.length ? <p class="chint">{t('tower.stops.on', { countries: view.countingIn.map((c) => countryNameOf(c, null)).join(', '), since: stampDay(view.since) })}</p> : null}
            <p class="chint">{t('tower.stops.kept')}</p>
          </section>
          {read ? <Visits read={read} least={least} few={few} /> : <p class="cons__empty">{t('tower.visits.none')}</p>}
          {!country && items.length > 1 ? (
            <section class="cons__panel" data-visits-cut="country">
              <h2 class="cons__panelt">{t('tower.visits.countries.title')}</h2>
              <Parts rows={items.map((r) => ({ ...r, name: r.country }))} head={t('tower.col.country')} name={(r) => countryNameOf(r.name, null)} few={few} />
            </section>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/** A share as it is read: a small one with one figure behind the point, for from 2% to 3% is half as many again. */
const percent = (x: number): string => formatNumber(x, { style: 'percent', maximumFractionDigits: x < 0.1 ? 1 : 0 });

function Visits({ read, least, few }: { read: VisitRead; least: number; few: string }) {
  const t = useT();
  const { opened } = read;
  const sends = read.as.some((p) => p.name === 'sender');
  const stages = VISIT_STAGES.filter(([name]) => name !== 'booked' || sends);
  const left = opened !== undefined && read.tapped !== undefined ? opened - read.tapped : 0;
  const cut = (of: 'from' | 'landed' | 'first', title: MessageKey, head: MessageKey, whole: 'opened' | 'tapped', ...hints: string[]) => (
    <section class="cons__panel" data-visits-cut={of}>
      <h2 class="cons__panelt">{t(title)}</h2>
      {read[of].length ? <Parts rows={read[of]} head={t(head)} name={(p) => t(partLabel(of, p.name))} few={few} whole={whole} booked={sends && of !== 'first'} /> : <p class="chint">{t('tower.stops.noPart')}</p>}
      {hints.map((hint) => (
        <p class="chint" key={hint}>
          {hint}
        </p>
      ))}
    </section>
  );
  return (
    <>
      <section class="cons__panel" data-visits-funnel>
        <h2 class="cons__panelt">{t('tower.visits.funnel')}</h2>
        <Queue
          rows={stages}
          rowKey={([name]) => name}
          rowProps={([name]) => ({ 'data-stage': name })}
          cols={[
            { head: t('tower.visits.col.stage'), lead: true, words: true, cell: ([, label]) => t(label) },
            { head: t('tower.visits.col.visits'), num: true, cell: ([name]) => <Of n={read[name]} of={name === 'opened' ? undefined : opened} few={few} /> },
          ]}
        />
        <Rate read={read} least={least} />
        {left >= least ? <p class="chint">{t('tower.visits.left', { n: formatNumber(left) })}</p> : null}
        {read.known !== undefined ? <p class="chint">{t('tower.visits.known', { n: formatNumber(read.known) })}</p> : null}
        <p class="chint">{t('tower.visits.notPeople')}</p>
      </section>
      {cut(
        'first',
        'tower.visits.first.title',
        'tower.visits.first.col',
        'tapped',
        t('tower.visits.first.hint', { signin: t('tower.visits.tap.signin'), track: t('tower.visits.tap.track') }),
        // Explained once, where it is met first: whatever is not known of a visit any more, its first tap is not either.
        ...(read.first.some((p) => p.name === 'again') ? [t('tower.visits.again', { again: t('tower.visits.notKnown') })] : []),
      )}
      <section class="cons__panel" data-visits-cut="as">
        <h2 class="cons__panelt">{t('tower.visits.as.title')}</h2>
        {read.as.length ? (
          <Queue
            rows={read.as}
            rowKey={(p) => p.name}
            rowProps={(p) => ({ 'data-part': p.name })}
            cols={[
              { head: t('tower.visits.as.col'), lead: true, cell: (p) => t(partLabel('as', p.name)) },
              { head: t('tower.visits.col.began'), num: true, cell: (p) => <Of n={p.began} few={few} /> },
              { head: t('tower.visits.col.signed'), num: true, cell: (p) => <Of n={p.finished} of={p.began} few={few} /> },
              // Somebody who sends came for a parcel, not for an account: the first one booked is what their visit was for.
              sends && { head: t('tower.visits.as.booked'), num: true, cell: (p) => (p.name === 'sender' ? <Of n={p.booked} of={p.began} few={few} /> : null) },
            ]}
          />
        ) : (
          <p class="cons__empty">{t('tower.visits.as.none')}</p>
        )}
        <p class="chint">{t('tower.visits.as.note', { what: t('tower.signups.title'), where: t('tower.nav.approvals') })}</p>
      </section>
      {cut('from', 'tower.visits.from.title', 'tower.visits.from.col', 'opened', t('tower.visits.from.hint', { direct: t('tower.visits.from.direct'), poster: 'seebuyget.com/?via=poster', ad: 'seebuyget.com/?via=ad' }))}
      {cut('landed', 'tower.visits.landed.title', 'tower.visits.landed.col', 'opened', t('tower.visits.landed.hint'))}
      {(['device', 'lang'] as const).map((of) => (
        <section class="cons__panel" key={of} data-visits-cut={of}>
          <h2 class="cons__panelt">{t(`tower.stops.cut.${of}`)}</h2>
          {read[of].length ? <Parts rows={read[of]} head={t(`tower.stops.part.${of}`)} name={(p) => <PartName cut={of} part={{ name: p.name }} />} few={few} /> : <p class="chint">{t('tower.stops.noPart')}</p>}
        </section>
      ))}
    </>
  );
}

/** What the numbers say, and what they cannot say yet. */
function Rate({ read, least }: { read: VisitRead; least: number }) {
  const t = useT();
  const { opened, finished, before } = read;
  const rate = shareOf(finished, opened);
  const was = shareOf(before?.finished, before?.opened);
  if (!opened) return <p data-visits-rate>{t('tower.visits.tooFew', { least })}</p>;
  const range = rate === null ? null : rangeOf(finished!, opened);
  return (
    <>
      <p data-visits-rate>{rate === null ? t('tower.visits.few', { least, most: percent(Math.min(1, least / opened)) }) : <b>{t('tower.visits.rate', { rate: percent(rate) })}</b>}</p>
      <p class="chint">
        {[range ? t('tower.visits.range', { low: percent(range.low), high: percent(range.high) }) : '', was !== null ? t('tower.visits.before', { rate: percent(was) }) : '', opened < COMPARE_LEAST ? t('tower.visits.compare') : ''].filter(Boolean).join(' ')}
      </p>
    </>
  );
}

/** One cut: each part with how many visits it had, and how many of those ended in a sign-up; and, where people send, in a first booking (`booked`). */
function Parts({ rows, head, name, few, whole = 'opened', booked = false }: { rows: readonly VisitPart[]; head: string; name: (p: VisitPart) => preact.ComponentChildren; few: string; whole?: 'opened' | 'tapped'; booked?: boolean }) {
  const t = useT();
  return (
    <Queue
      rows={rows}
      rowKey={(p) => p.name}
      rowProps={(p) => ({ 'data-part': p.name })}
      cols={[
        { head, lead: true, words: true, cell: name },
        // What is not known any more was never opened or tapped as far as we know: no number, and not "fewer than ten".
        { head: t('tower.visits.col.visits'), num: true, cell: (p) => (p.name === 'again' ? null : <Of n={p[whole]} few={few} />) },
        { head: t('tower.visits.col.signed'), num: true, cell: (p) => <Of n={p.finished} of={p.name === 'again' ? undefined : p[whole]} few={few} /> },
        booked && { head: t('tower.visits.as.booked'), num: true, cell: (p) => <Of n={p.booked} of={p.name === 'again' ? undefined : p[whole]} few={few} /> },
      ]}
    />
  );
}

function Of({ n, of, few }: { n?: number; of?: number; few: string }) {
  if (n === undefined) return <>{few}</>;
  const share = shareOf(n, of);
  return <>{share === null ? formatNumber(n) : `${formatNumber(n)} · ${percent(share)}`}</>;
}
