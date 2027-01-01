import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import type { components, SbgClient, SbgError } from '../lib/sbg';
import { AnswerPhotoFields, SentPhotos, useAnswerPhotos } from './AnswerPhotos';
import { formatDate, useT } from './i18n';
import { typedWords } from './typedWords';
import { formsHere, useKeptForm } from './keptForm';
import { Button, Card, ErrorNote, Note, Sheet } from './ui';
import { useLiveTick } from './useLiveTick';

/**
 * 2027-01-01 — STOPPED BY SEEBUYGET, AND THE ANSWER TO IT, in the app of whoever was stopped: a shop, a hub, a driver, a fleet (the owner: "then
 * continue with stopping a shop, hub or driver"; stop-desk.service.ts). Since when, why in our words, what goes on, when we look again, and
 * one button: Answer. Each of the four apps said it its own way, and told whoever wanted to answer to look up the help and write an email.
 *
 * Both sides are heard: what they say is read by somebody else of us than whoever stopped them, who keeps the stop with a reason or lifts it.
 * Never who of us it was. `stop` is what the app's own record says, so the card is there without signal; the rest is read when it can be.
 */
export type MyStop = components['schemas']['MyStop'];
type MyStopView = components['schemas']['MyStopView'];

/** What the bell tells may have changed the stop too: kept, with a reason and a new day. */
const BELL = ['bell'] as const;
const BLANK = { words: '' };
/** The server's own least (stop-desk.service.ts) and most (ANSWER_WORDS_MOST). */
const WORDS_LEAST = 3;
const WORDS_MOST = 1000;

/** A moment on the reader's own clock; and a day we named, which is the same day for everybody. */
const dayAt = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
const dayNamed = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export interface StoppedCardProps {
  sbg: SbgClient | null;
  /** The app whose half-written answer it is, and whose sign-out forgets it (keptForm.ts). */
  app: string;
  /** Who was stopped: their own id. */
  owner?: string;
  stop: { reason: string; at: string } | null | undefined;
  title: string;
  /** What goes on and what does not, in the app's own words. */
  goesOn: ComponentChildren;
  /** Somebody at the counter or on the floor: the owner answers. */
  staff?: boolean;
  /** What only this app adds: what is aboard a driver's vehicle. */
  more?: (stop: MyStop) => ComponentChildren;
}

export function StoppedCard({ stop, ...rest }: StoppedCardProps) {
  return stop ? <Stopped key={stop.at} stop={stop} {...rest} /> : null;
}

function Stopped({ sbg, app, owner, stop, title, goesOn, staff = false, more }: StoppedCardProps & { stop: { reason: string; at: string } }) {
  const t = useT();
  const tick = useLiveTick(BELL);
  const [mine, setMine] = useState<MyStop | null>(null);
  const [unread, setUnread] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<SbgError | null>(null);
  const [form, setForm] = useState(BLANK);
  const store = useMemo(() => formsHere(app, owner), [app, owner]);
  // Half an answer is not lost: kept until it is sent, a day at most, and gone at sign-out.
  const photos = useAnswerPhotos(sbg);
  const kept = useKeptForm({ store, kind: `stop:${stop.at}`, form, blank: BLANK, put: setForm, live: !staff });

  const read = useCallback(async (): Promise<MyStop | null> => {
    if (!sbg || staff) return null;
    const r = await sbg.request<MyStopView>((c) => c.GET('/v1/sbg/stopped/mine') as never);
    const now = r.error ? null : (r.data?.stop ?? null);
    setUnread(Boolean(r.error));
    if (now) setMine(now);
    return now;
  }, [sbg, staff]);
  useEffect(() => {
    void read();
  }, [read, tick]);
  // A notice tapped brings the app back to this very screen: what was decided meanwhile is read then.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') void read();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [read]);

  const begin = () => {
    setRefused(null);
    setOpen(true);
    if (!mine) void read();
  };
  const send = async () => {
    if (!sbg) return;
    setBusy(true);
    setRefused(null);
    const about = mine ?? (await read());
    const r = about ? await sbg.request<MyStopView>((c) => c.POST('/v1/sbg/stopped/mine/answer', { body: { stopId: about.stopId, words: form.words.trim(), ...(photos.refs.length ? { photoRefs: photos.refs } : {}) } }) as never) : null;
    setBusy(false);
    if (!r) return;
    // Refused, as when it was lifted meanwhile: what is so now is read again, and the words stay where they were typed.
    if (r.error) {
      setRefused(r.error);
      void read();
      return;
    }
    if (r.data?.stop) setMine(r.data.stop);
    kept.done();
    photos.clear();
    setForm(BLANK);
    setOpen(false);
  };

  const last = mine?.keptReason ?? stop.reason;
  const due = mine ? Date.parse(mine.lookAgainBy) <= Date.now() : false;
  return (
    <Card title={title}>
      <Note tone="danger" icon="block" title={t('common.stopped.since', { day: dayAt(stop.at) })} detail={t('common.stopped.wrote', { reason: typedWords(stop.reason) })} />
      {mine?.keptAt ? (
        <>
          {mine.keptAnswered ? <p class="t-body">{t('common.stopped.youSaid', { words: typedWords(mine.keptAnswered) })}</p> : null}
          <SentPhotos sbg={sbg} refs={mine.keptPhotoRefs} />
          <Note tone="warn" icon="clock" title={t('common.stopped.kept', { day: dayAt(mine.keptAt) })} detail={t('common.stopped.wrote', { reason: typedWords(mine.keptReason ?? '') })} />
        </>
      ) : null}
      <p class="t-body">{goesOn}</p>
      {mine && more ? more(mine) : null}
      {mine?.answer ? (
        <>
          <Note tone="ok" icon="check" title={t('common.stopped.sent')} detail={t('common.stopped.sentDetail', { day: dayNamed(mine.answer.answerBy) })} />
          <p class="t-body">{t('common.stopped.youSaid', { words: typedWords(mine.answer.words) })}</p>
          <SentPhotos sbg={sbg} refs={mine.answer.photoRefs} />
        </>
      ) : (
        <>
          {mine ? <p class="t-body">{due ? t('common.stopped.lookNow') : t('common.stopped.lookAgain', { day: dayNamed(mine.lookAgainBy) })}</p> : null}
          {staff ? (
            <p class="hint">{t('common.stopped.owner')}</p>
          ) : (
            <Button chevron={false} onClick={begin}>
              {t('common.stopped.answer')}
            </Button>
          )}
        </>
      )}
      {unread && !mine ? (
        <>
          <p class="hint">{t('common.stopped.notRead')}</p>
          <Button variant="link" icon="refresh" onClick={() => void read()}>
            {t('common.retry')}
          </Button>
        </>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={t('common.stopped.answerTitle')}>
        {/* What it is about stands beside what they write. */}
        <Note tone="info" icon="info" title={mine?.keptAt ? t('common.stopped.kept', { day: dayAt(mine.keptAt) }) : t('common.stopped.since', { day: dayAt(stop.at) })} detail={t('common.stopped.wrote', { reason: typedWords(last) })} />
        <div class="field">
          <label class="field__label" for="stopped-words">
            {t('common.stopped.answerLabel')}
          </label>
          <textarea id="stopped-words" class="input" rows={5} maxLength={WORDS_MOST} value={form.words} disabled={busy} onInput={(e) => setForm({ words: e.currentTarget.value })} />
          <p class="hint">{t('common.stopped.answerHint')}</p>
        </div>
        <AnswerPhotoFields photos={photos} disabled={busy} />
        {refused ? <ErrorNote error={refused} asSaid /> : unread && !mine ? <p class="hint">{t('common.stopped.notRead')}</p> : null}
        <Button chevron={false} busy={busy} disabled={form.words.trim().length < WORDS_LEAST || photos.sending} onClick={() => void send()}>
          {t('common.stopped.send')}
        </Button>
        <Button variant="link" icon="close" onClick={() => setOpen(false)}>
          {t('common.close')}
        </Button>
      </Sheet>
    </Card>
  );
}
