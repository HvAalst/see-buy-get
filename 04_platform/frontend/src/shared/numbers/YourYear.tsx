import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../lib/sbg';
import type { NumbersApi, NumbersOf, NumbersView } from '../../lib/sbg/personas/numbers';
import { canShareFiles, handOverFile, type HandedOver } from '../archive/handOver';
import { getLocale, useT } from '../i18n';
import { isRTL } from '../i18n/locales';
import { Button, Card, GlanceNumber, ReadAloud } from '../ui';
import { ErrorNote } from '../ui/ErrorNote';
import { barsOf, dayShort, madeOf, recapSays, recapWell, TOTAL_WORD, wellLines, whoSees, yearLines } from './numbers';
import { pictureOf } from './recapPicture';
import { Bars, Fact } from './YourNumbers';

/**
 * 2026-12-27 — YOUR YEAR ON SEEBUYGET (analytics.html, slice 6; the owner: "like Spotify"): a year looked back on, in December and until the
 * end of February. What it leaves out it leaves out on purpose: no days in a row, no hours, no place among others. Those would praise
 * whoever never rested. At its end a picture, made on the phone and shown before anything is done with it, that goes only where its
 * owner sends it.
 */
export function YearBody({ api, kind, year, make = pictureOf }: { api: NumbersApi; kind: NumbersOf; year: number; make?: typeof pictureOf }) {
  const t = useT();
  const [v, setView] = useState<NumbersView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let here = true;
    void api.read('year', `${year}-12-31`).then((r) => {
      if (!here) return;
      setError((r.error as SbgError | null) ?? null);
      if (r.data) setView(r.data as NumbersView);
    });
    return () => {
      here = false;
    };
  }, [api, year, again]);
  if (error) return <ErrorNote error={error} onRetry={() => setAgain(again + 1)} />;
  if (!v)
    return (
      <p class="hint" role="status">
        {t('numbers.reading')}
      </p>
    );
  const when = v.year ? yearLines(v.year, t) : [];
  const well = wellLines(v, t);
  return (
    <div class="nums">
      <GlanceNumber label={`${t(TOTAL_WORD[kind])} · ${year}`} value={v.total} sub={madeOf(v, t)} also={v.period.running ? t('numbers.recap.soFar', { year: String(year) }) : undefined} />
      {v.period.from < v.keptFrom ? <p class="hint">{t('numbers.since', { date: dayShort(v.keptFrom) })}</p> : null}
      {when.length ? (
        <Card title={t('numbers.recap.when')}>
          <dl class="nums__facts">
            {when.map((l) => (
              <Fact key={l.key} label={l.label} value={l.value} />
            ))}
          </dl>
          <Bars title={t('numbers.byMonth')} bars={barsOf(v)} />
        </Card>
      ) : null}
      {well.length ? (
        <Card title={t('numbers.well.title')}>
          <dl class="nums__facts">
            {well.map((l) => (
              <Fact key={l.key} label={l.label} value={l.value} note={l.note} />
            ))}
          </dl>
        </Card>
      ) : null}
      {v.year ? <PictureCard v={v} make={make} /> : null}
      <p class="hint">{whoSees(v, t)}</p>
      <ReadAloud text={() => [`${t(TOTAL_WORD[kind])}: ${v.total}`, madeOf(v, t), ...[...when, ...well].map((l) => `${l.label}: ${l.value}`)].filter(Boolean).join('. ')} label={t('common.readAloud')} />
    </div>
  );
}

/** The picture itself, shown whole; how well it went is on it only where its owner leaves that ticked. */
function PictureCard({ v, make }: { v: NumbersView; make: typeof pictureOf }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [well, setWell] = useState(true);
  const [file, setFile] = useState<Blob | null>(null);
  const [state, setState] = useState<HandedOver | 'drawing' | 'cannot' | 'ready'>('drawing');
  const says = useMemo(() => recapSays(v, well, t), [v, well, t]);
  const shares = useMemo(() => canShareFiles('image/png', 'x.png'), []);
  useEffect(() => {
    if (!canvas.current) return;
    let here = true;
    setFile(null);
    void make(canvas.current, says, isRTL(getLocale()))
      .catch(() => null)
      .then((blob) => {
        if (!here) return;
        setFile(blob);
        setState(blob ? 'ready' : 'cannot');
      });
    return () => {
      here = false;
    };
  }, [says, make]);
  // Made before the tap: a phone lets a page open its share sheet only at once after one.
  const hand = async () => {
    if (file) setState(await handOverFile(`seebuyget-${says.year}.png`, file, t('numbers.recap.title'), 'image/png'));
  };
  return (
    <Card title={t('numbers.recap.pic.title')}>
      {state === 'cannot' ? <p class="t-body">{t('numbers.recap.pic.cannot')}</p> : null}
      <canvas ref={canvas} class="nums__pic" hidden={state === 'cannot'} role="img" aria-label={[says.year, `${says.total} ${says.what}`, ...says.facts.map((f) => `${f.value}, ${f.label}`)].join('. ')} />
      {recapWell(v, t) && state !== 'cannot' ? (
        <label class="nums__tick">
          <input type="checkbox" checked={well} onChange={(e) => setWell(e.currentTarget.checked)} />
          <span>{t('numbers.recap.pic.well')}</span>
        </label>
      ) : null}
      {state === 'cannot' ? null : (
        <>
          <Button onClick={() => void hand()} disabled={!file}>
            {t(shares ? 'numbers.recap.pic.share' : 'numbers.recap.pic.save')}
          </Button>
          {state === 'saved' ? (
            <p class="hint" role="status">
              {t('numbers.recap.pic.saved')}
            </p>
          ) : null}
          <p class="hint">{t('numbers.recap.pic.note')}</p>
        </>
      )}
    </Card>
  );
}
