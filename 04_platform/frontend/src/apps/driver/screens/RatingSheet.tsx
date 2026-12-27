import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createDriverApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { formatDate, formatNumber, useT, type MessageKey } from '../../../shared/i18n';
import { followLink } from '../../../shared/launch';
import { Button, Card, ErrorNote, GlanceNumber, Listing, Note, Sheet } from '../../../shared/ui';
import type { DriverRecord } from '../types';

export type MyRating = components['schemas']['MyRatingView'];
type Review = components['schemas']['MyRatingReview'];

/** The day as the notice says it: the records' own clock, so a pause "until 10 January" is not the 9th further west. */
const dayOf = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthOf = (month: string) => formatDate(`${month}-15T12:00:00Z`, { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** Two places: 2.46 is below 2.5, and one place would say "2.5 is below 2.5". */
const number = (n: number) => formatNumber(n, { maximumFractionDigits: 2 });

/**
 * 2026-12-27 — A LOW RATING, LOOKED AT BY A PERSON: one line where the driver works, with the one tap to "Your rating" (the owner: "build
 * the rating repair next"). New loads paused by SeeBuyGet staff: on Home, on the offers and on the board, for as long as it lasts. A
 * review they can still say something about: on Home alone (`open`). Nothing where there is nothing for them to know or to do.
 */
export function RatingNote({ driver, open = false }: { driver: Pick<DriverRecord, 'freightPaused' | 'ratingReview'> | null | undefined; open?: boolean }) {
  const t = useT();
  const review = driver?.ratingReview;
  if (driver?.freightPaused) {
    const until = review?.state === 'paused' ? review.until : undefined;
    return (
      <>
        <Note tone="warn" icon="star" title={until ? t('driver.rating.paused', { date: dayOf(until) }) : t('driver.rating.pausedNow')} detail={t('driver.rating.pausedDetail')} />
        <Button variant="outline" chevron={false} onClick={() => void followLink('/?go=rating')}>
          {t('driver.rating.why')}
        </Button>
      </>
    );
  }
  if (!open || review?.state !== 'open' || !review.mayAnswer || !review.answerBy) return null;
  const late = Date.parse(review.answerBy) < Date.now();
  return (
    <>
      <Note tone="info" icon="star" title={t('driver.rating.low')} detail={late ? `${t('driver.rating.nothingStopped')}. ${t('driver.rating.sayLate')}` : t('driver.rating.lowDetail', { date: dayOf(review.answerBy) })} />
      <Button variant="outline" chevron={false} onClick={() => void followLink('/?go=rating')}>
        {t('driver.rating.see')}
      </Button>
    </>
  );
}

/**
 * "YOUR RATING" (`?go=rating`: its notices, the note above, and "Your numbers"). First where a look at it stands and the one thing the
 * driver can do about it — say something before staff decide, or object once to a pause — then the number, and what it is made of: the
 * stars, what went wrong, the month, and never who gave it.
 */
export function RatingSheet({ sbg, office, onChanged, onClose }: { sbg: SbgClient | null; office?: string; onChanged: () => void; onClose: () => void }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createDriverApi(sbg) : null), [sbg]);
  const [view, setView] = useState<MyRating | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState('');

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.myRating();
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<MyRating>(r.data));
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);

  const send = async (what: 'answerRating' | 'objectToPause', reviewId: string) => {
    if (!api) return;
    setBusy(true);
    const r = await api[what](reviewId, words.trim());
    setBusy(false);
    // Refused, as when staff decided in the meantime: what is so now is read again, and the words stay where they were typed.
    if (r.error) {
      await load();
      return setError(r.error);
    }
    setError(null);
    setWords('');
    setView(narrow<MyRating>(r.data));
    onChanged();
  };

  const review = view?.review;
  const form = (what: 'answerRating' | 'objectToPause', r: Review, label: MessageKey, hint: string, button: MessageKey) => (
    <>
      <div class="field">
        <label class="field__label" for="rating-words">
          {t(label)}
        </label>
        <textarea id="rating-words" class="input" rows={3} maxLength={1000} value={words} disabled={busy} onInput={(e) => setWords(e.currentTarget.value)} />
        <p class="hint">{hint}</p>
      </div>
      <Button chevron={false} busy={busy} disabled={words.trim().length < 3} onClick={() => void send(what, r.reviewId)}>
        {t(button)}
      </Button>
    </>
  );

  return (
    <Sheet open onClose={onClose} title={t('driver.rating.title')}>
      {error ? <ErrorNote error={error} asSaid onRetry={() => void load()} /> : null}
      {!view && !error ? (
        <p class="hint" role="status">
          {t('common.loading')}
        </p>
      ) : null}

      {view && review?.state === 'paused' && review.decision ? (
        <>
          <Note tone="warn" icon="star" title={t('driver.rating.paused', { date: dayOf(review.decision.until ?? review.openedAt) })} detail={t('driver.rating.reason', { reason: review.decision.reason })} />
          <p class="t-body">{t('driver.rating.pausedDetail')}</p>
          {office ? <p class="hint">{t('driver.rating.office', { company: office })}</p> : null}
          {review.mayObject ? form('objectToPause', review, 'driver.rating.disagree', t('driver.rating.disagreeHint', { days: view.objectionDays }), 'driver.rating.disagreeSend') : null}
          {review.second ? (
            <Note tone="info" icon="info" title={t('driver.rating.second')} detail={t('driver.rating.reason', { reason: review.second.reason })} />
          ) : review.objection ? (
            <>
              <Note tone="info" icon="check" title={t('driver.rating.objected')} detail={t('driver.rating.objectedDetail', { date: dayOf(review.objection.answerBy) })} />
              <p class="t-body">{t('driver.rating.youSaid', { words: review.objection.words })}</p>
            </>
          ) : null}
        </>
      ) : null}

      {view && review?.state === 'open' ? (
        <>
          <Note tone="info" icon="info" title={t('driver.rating.nothingStopped')} detail={t('driver.rating.willLook', { limit: number(view.limit) })} />
          {review.answer ? (
            <>
              <Note tone="ok" icon="check" title={t('driver.rating.said')} detail={t('driver.rating.saidDetail')} />
              <p class="t-body">{t('driver.rating.youSaid', { words: review.answer.words })}</p>
            </>
          ) : review.mayAnswer ? (
            form('answerRating', review, 'driver.rating.say', Date.parse(review.answerBy) < Date.now() ? t('driver.rating.sayLate') : t('driver.rating.sayHint', { date: dayOf(review.answerBy) }), 'driver.rating.saySend')
          ) : null}
        </>
      ) : null}

      {view ? (
        <>
          {view.isNew ? (
            <p class="t-body">{t('driver.rating.new')}</p>
          ) : (
            <GlanceNumber label={t('driver.rating.title')} value={t('driver.rating.outOf', { average: number(view.average) })} sub={t('driver.rating.from', { count: view.count })} />
          )}
          {view.on ? <p class="hint">{t('driver.rating.rule', { limit: number(view.limit) })}</p> : null}
          {view.ratings.length ? (
            <Card title={t('driver.rating.madeOf')}>
              <p class="card__note">{t('driver.rating.noNames')}</p>
              <Listing rows={view.ratings} words={(r) => [monthOf(r.month), ...r.issues.map((i) => t(`driver.rating.issue.${i}`))]}>
                {(shown) => (
                  <div class="rows" role="list">
                    {shown.map((r, i) => (
                      <div key={i} class="row row--static" role="listitem">
                        <span class="row__body">
                          <span class="row__t">{t('driver.rating.outOf', { average: number(r.stars) })}</span>
                          {r.issues.length ? <span class="row__s">{r.issues.map((x) => t(`driver.rating.issue.${x}`)).join(', ')}</span> : null}
                          <span class="row__s">{t(r.about === 'load' ? 'driver.rating.aboutLoad' : 'driver.rating.atCounter', { month: monthOf(r.month) })}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Listing>
            </Card>
          ) : null}
          {review?.state === 'over' && review.decision ? (
            <Card title={t('driver.rating.last')}>
              <p class="t-body">{t(review.decision.act === 'kept' ? 'driver.rating.lastKept' : 'driver.rating.lastPaused', { date: dayOf(review.decision.at) })}</p>
              <p class="t-body">{t('driver.rating.reason', { reason: (review.lifted ?? review.second ?? review.decision).reason })}</p>
            </Card>
          ) : null}
        </>
      ) : null}

      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
