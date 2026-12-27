import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import { formatNumber, useLocale, useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { ConsoleDetail } from '../ConsoleDetail';
import { PAUSE_DAYS, STEP_TONE, dayThatCounts, lineOf, ratingWords, stepLabel, stepOf, waitsOnUs, type LowRating, type PauseDays } from '../lowRatings';
import { Queue } from '../Queue';
import { stamp, stampDayUtc } from '../stamp';
import type { TowerActions, TowerState } from '../useTowerApp';

/**
 * LOW RATINGS — a driver rated below the limit, looked at by a person (2026-12-27; lowRatings.ts, backend rating-review.types.ts).
 *
 * What waits on the reader first, then what waits on the driver or on time, then what is over. Opened: the driver, what the rating is made
 * of, what the driver wrote, what was decided before — and the decision, with a reason the driver reads word for word.
 */
export function LowRatingsScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.lowRatings;
  const me = state.who?.name;
  const [open, setOpen] = useState<string | null>(null);
  const ours = rows?.filter((r) => waitsOnUs(r, me)) ?? [];
  const running = rows?.filter((r) => r.state !== 'over' && !waitsOnUs(r, me)) ?? [];
  const over = rows?.filter((r) => r.state === 'over') ?? [];
  const row = open ? rows?.find((r) => r.did === open) : undefined;

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.lowratings')}</h1>
        <p class="cons__lede">{t('tower.lowrate.lede')}</p>
      </header>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.moves.waitingTitle')}</span>
          {rows ? <span class="chint">{t('tower.moves.waitingCount', { n: ours.length })}</span> : null}
        </div>
        {rows === null ? <p class="cons__empty">{t('tower.imports.loading')}</p> : ours.length === 0 ? <p class="cons__empty">{t('tower.lowrate.waitingNone')}</p> : <Rows rows={ours} me={me} onOpen={setOpen} />}
      </section>

      {running.length ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.lowrate.runningTitle')}</span>
            <span class="chint">{t('tower.moves.doneCount', { n: running.length })}</span>
          </div>
          <Rows rows={running} me={me} onOpen={setOpen} />
        </section>
      ) : null}

      {over.length ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.lowrate.overTitle')}</span>
            <span class="chint">{t('tower.moves.doneCount', { n: over.length })}</span>
          </div>
          <Rows rows={over} me={me} onOpen={setOpen} />
        </section>
      ) : null}

      {row ? <Detail key={row.reviewId} row={row} me={me} actions={actions} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function Rows({ rows, me, onOpen }: { rows: LowRating[]; me?: string; onOpen: (did: string) => void }) {
  const t = useT();
  const locale = useLocale();
  const country = (r: LowRating) => (r.country ? countryNameIn(r.country, locale) : '');
  return (
    <Listing rows={rows} words={(r) => [r.name, r.fleet, country(r), t(stepLabel(r, me)), lineOf(r, t, me)]}>
      {(shown) => (
        <Queue
          rows={shown}
          rowKey={(r) => r.did}
          onOpen={(r) => onOpen(r.did)}
          cols={[
            { head: t('tower.col.state'), cell: (r) => <span class={ctag(STEP_TONE[stepOf(r, me)])}>{t(stepLabel(r, me))}</span> },
            { head: t('tower.col.driver'), lead: true, cell: (r) => r.name },
            { head: t('tower.col.country'), cell: country },
            { head: t('tower.lowrate.now'), cell: (r) => ratingWords(r.averageNow, r.countNow, t) },
            { head: t('tower.col.details'), words: true, cell: (r) => lineOf(r, t, me) },
          ]}
        />
      )}
    </Listing>
  );
}

function Detail({ row, me, actions, onClose }: { row: LowRating; me?: string; actions: TowerActions; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const client = actions.client();
  const [reason, setReason] = useState('');
  const [days, setDays] = useState<PauseDays | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const step = stepOf(row, me);
  // A decision taken: the next one starts with a reason of its own.
  useEffect(() => {
    setReason('');
    setDays(null);
  }, [step]);

  const act = async (fn: (api: NonNullable<typeof client>['api'], why: string) => Promise<{ error?: SbgError | null }>) => {
    if (!client) return;
    setBusy(true);
    setError(null);
    const r = await fn(client.api, reason.trim());
    setBusy(false);
    // Refused, as when somebody decided in the meantime: what is so now is read again, and the reason stays where it was typed.
    if (r.error) setError(refusalSentence(r.error));
    await actions.refresh();
  };
  const said = reason.trim().length >= 3;
  const d = row.decision;
  const decided = d ? (d.act === 'paused' ? t('tower.lowrate.decidedPaused', { by: d.by, at: stamp(d.at), date: stampDayUtc(d.until ?? d.at) }) : t('tower.lowrate.decidedKept', { by: d.by, at: stamp(d.at) })) : '';

  return (
    <ConsoleDetail openKey={row.reviewId} title={row.name} onClose={onClose}>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.col.driver')}</span>
          <span class={ctag(STEP_TONE[step])}>{t(stepLabel(row, me))}</span>
        </div>
        <dl class="cons__facts">
          {row.country ? <Fact k={t('tower.col.country')} v={countryNameIn(row.country, locale)} /> : null}
          {row.fleet ? <Fact k={t('tower.lowrate.fleet')} v={row.fleet} hint={t('tower.lowrate.fleetHint')} /> : null}
          <Fact k={t('tower.lowrate.opened')} v={ratingWords(row.average, row.count, t)} hint={stamp(row.openedAt)} />
          <Fact k={t('tower.lowrate.now')} v={ratingWords(row.averageNow, row.countNow, t)} />
          <Fact k={t('tower.lowrate.answer')} v={row.answer ? `“${row.answer.words}”` : t('tower.lowrate.answerNone')} hint={row.answer ? stamp(row.answer.at) : step === 'answering' ? lineOf(row, t, me) : undefined} />
          {d ? <Fact k={t('tower.lowrate.decision')} v={decided} hint={d.reason} /> : null}
          {row.objection ? <Fact k={t('tower.lowrate.objection')} v={`“${row.objection.words}”`} hint={stamp(row.objection.at)} /> : null}
          {row.second ? <Fact k={t('tower.lowrate.second')} v={t('tower.lowrate.secondKept', { by: row.second.by, at: stamp(row.second.at) })} hint={row.second.reason} /> : null}
          {row.lifted ? <Fact k={t('tower.lowrate.lifted')} v={t('tower.lowrate.liftedBy', { by: row.lifted.by, at: stamp(row.lifted.at) })} hint={row.lifted.reason} /> : null}
          {row.ended ? <Fact k={t('tower.lowrate.ended')} v={t(stepLabel(row, me))} hint={stamp(row.ended.at)} /> : null}
        </dl>
      </section>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.lowrate.madeOf')}</span>
        </div>
        <p class="chint">{t('tower.lowrate.madeOfHint')}</p>
        <Listing rows={row.ratings} words={(r) => [r.by, r.load, ...r.issues.map((i) => t(`tower.lowrate.issue.${i}`))]}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(r) => `${r.at}·${r.load ?? r.by ?? ''}`}
              cols={[
                { head: t('tower.lowrate.stars'), lead: true, cell: (r) => t('tower.lowrate.starsOf', { stars: formatNumber(r.stars) }) },
                { head: t('tower.lowrate.wrong'), words: true, cell: (r) => r.issues.map((i) => t(`tower.lowrate.issue.${i}`)).join(', ') || t('tower.lowrate.wrongNone') },
                { head: t('tower.lowrate.by'), cell: (r) => r.by ?? t('tower.lowrate.byUnknown') },
                { head: t('tower.col.load'), cell: (r) => r.load ?? t('tower.lowrate.counter') },
                { head: t('tower.col.when'), cell: (r) => stamp(r.at) },
              ]}
            />
          )}
        </Listing>
      </section>

      {row.before.length ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.lowrate.before')}</span>
          </div>
          <Queue
            rows={row.before}
            rowKey={(b) => b.openedAt}
            cols={[
              { head: t('tower.col.when'), lead: true, cell: (b) => stampDayUtc(b.openedAt) },
              { head: t('tower.lowrate.decision'), cell: (b) => t(b.act === 'paused' ? 'tower.lowrate.beforePaused' : b.act === 'kept' ? 'tower.lowrate.beforeKept' : 'tower.lowrate.beforeNone') },
              { head: t('tower.col.who'), cell: (b) => b.by ?? '' },
              { head: t('tower.lowrate.why'), words: true, cell: (b) => b.reason ?? '' },
            ]}
          />
        </section>
      ) : null}

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.moves.decideTitle')}</span>
        </div>
        {step === 'over' ? (
          <p class="cons__empty">{t('tower.lowrate.nothingToDo')}</p>
        ) : (
          <>
            <p class="cons__lede">{t(`tower.lowrate.how.${step}`, { date: stampDayUtc(dayThatCounts(row, me)) })}</p>
            <label class="cfield">
              <span class="cfield__label">{t('tower.lowrate.reason')}</span>
              {/* data-waits: on a phone the detail opens at its top, on what there is to read, and not on this field (Sheet.tsx). */}
              <textarea class="cinput" data-waits rows={3} maxLength={1000} value={reason} onInput={(e) => setReason(e.currentTarget.value)} />
              <span class="chint">{t('tower.lowrate.reasonHint')}</span>
            </label>
            {row.state === 'open' ? (
              <>
                {row.mayPause ? (
                  <div class="cfield">
                    <span class="cfield__label">{t('tower.lowrate.howLong')}</span>
                    <div class="twr-ids__choice" role="group" aria-label={t('tower.lowrate.howLong')}>
                      {PAUSE_DAYS.map((n) => (
                        <button type="button" key={n} data-waits class={`cbtn cbtn--ghost${days === n ? ' cbtn--on' : ''}`} aria-pressed={days === n} onClick={() => setDays(n)}>
                          {t('tower.lowrate.weeks', { n: n / 7 })}
                        </button>
                      ))}
                    </div>
                    <span class="chint">{t('tower.lowrate.howLongHint')}</span>
                  </div>
                ) : null}
                <div class="twr-panelend">
                  <button type="button" class="cbtn cbtn--primary" disabled={busy || !said} onClick={() => void act((api, why) => api.keepLoadsOpen(row.did, row.reviewId, why, me))}>
                    {t('tower.lowrate.keep')}
                  </button>
                  {row.mayPause ? (
                    <button type="button" class="cbtn cbtn--ghost" disabled={busy || !said || !days} onClick={() => void act((api, why) => api.pauseLoads(row.did, row.reviewId, why, days!, me))}>
                      {t('tower.lowrate.pause')}
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <div class="twr-panelend">
                {step === 'objection' ? (
                  <button type="button" class="cbtn cbtn--ghost" disabled={busy || !said} onClick={() => void act((api, why) => api.keepPause(row.did, row.reviewId, why, me))}>
                    {t('tower.lowrate.uphold')}
                  </button>
                ) : null}
                <button type="button" class="cbtn cbtn--primary" disabled={busy || !said} onClick={() => void act((api, why) => api.endPause(row.did, row.reviewId, why, me))}>
                  {t('tower.lowrate.lift')}
                </button>
              </div>
            )}
          </>
        )}
        {error ? (
          <p class="cerr" role="alert">
            <Abbreviated text={error} />
          </p>
        ) : null}
      </section>
    </ConsoleDetail>
  );
}

function Fact({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div class="cons__fact">
      <dt class="cons__factk">{k}</dt>
      <dd class="cons__factv">
        {v}
        {hint ? <span class="chint">{hint}</span> : null}
      </dd>
    </div>
  );
}
