import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { narrow, type SbgError, type TrainingApi } from '../../lib/sbg';
import { formatDate, useT, type Translate } from '../i18n';
import { Button, ErrorNote, Icon, Note, Pill, type IconName } from '../ui';
import { LessonPicture } from './pictures';
import {
  clockSaid,
  lessonMark,
  markPart,
  nextPart,
  openQuestions,
  practiceHere,
  practiceHref,
  progressOf,
  stepPieces,
  testWaitsForPages,
  type LessonPart,
  type LessonProgress,
  type LessonResult,
  type LessonRow,
  type LessonTest,
  type LessonView,
  type PracticeFacts,
} from './learn';

/*
 * 2026-12-14 — LEARN, INSIDE THE APP (the owner: "It should be interactive, visual and they should (voluntary for non staff)
 * take a test per module. The training should give real time examples and training on edge cases as well."; on where the
 * examples come from: "we initiate on guided learning on real screens").
 *
 * One player for every app that has lessons. A lesson is walked through in three parts, in this order, each said by its
 * number and its name, and marked in words once done (never by a colour alone):
 *   1. the practice round on the app's real screens, where this app has one (the app opens as a practice round and comes
 *      back here: shared/learn/practice-boot.ts);
 *   2. "What would you do?": a situation, a choice, what happens next, and the rule in one line;
 *   3. the test: put and marked on the server, every wrong answer explained. For staff it runs against a clock.
 * The host gives it the calls of whoever is signed in and a place to draw: a sheet in the Shop app, a screen in the console.
 */

export interface LessonAsk {
  module: string;
  practised?: boolean;
  /** When it was asked: the same lesson asked again opens again. */
  at: number;
}

export interface LearnPlayerProps {
  api: TrainingApi;
  /** Whose walk through the lessons is kept on this phone: the person's own key, never shown. */
  who: string;
  /** The app this is, as a lesson names the app of its practice round. */
  app: string;
  /** What a practice round is told: the country and the money its examples are in. */
  facts?: PracticeFacts;
  /** A lesson a link asked for. */
  ask?: LessonAsk | null;
  /** Open one of this app's help articles. Absent: no "Read more in Help". */
  onHelp?: (articleId: string) => void;
}

type At =
  | { at: 'list' }
  | { at: 'lesson'; view: LessonView }
  | { at: 'read'; view: LessonView; i: number }
  | { at: 'scenes'; view: LessonView; i: number; chosen: string | null }
  | { at: 'test'; view: LessonView; test: LessonTest; i: number; answers: Record<string, string>; endsAt: number | null }
  | { at: 'result'; view: LessonView; result: LessonResult };

const monotonic = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** A stretch of time in words: 12 minutes 30 seconds. */
export function timeSaid(seconds: number, t: Translate): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return [m ? t('learn.time.minutes', { n: m }) : null, s || !m ? t('learn.time.seconds', { n: s }) : null].filter(Boolean).join(' ');
}

function Mark({ row }: { row: LessonRow }) {
  const t = useT();
  const mark = lessonMark(row);
  return <Pill tone={mark.tone}>{t(mark.key)}</Pill>;
}

/** What stands under a lesson's name: how long it takes, and what is asked of this reader. */
function standing(row: LessonRow, t: Translate): string {
  const parts = [t('learn.minutes', { n: row.minutes })];
  if (row.gates) parts.push(t('learn.gates'));
  else if (row.required && row.state !== 'passed' && row.dueBy) parts.push(t(row.overdue ? 'learn.overdue' : 'learn.dueBy', { date: formatDate(row.dueBy) }));
  else if (row.required) parts.push(t('learn.required'));
  return parts.join(' · ');
}

export function LearnPlayer({ api, who, app, facts, ask, onHelp }: LearnPlayerProps) {
  const t = useT();
  const [rows, setRows] = useState<LessonRow[] | null>(null);
  const [at, setAt] = useState<At>({ at: 'list' });
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<LessonProgress | null>(null);
  const [left, setLeft] = useState<number | null>(null);

  const loadList = useCallback(async () => {
    const r = await api.modules();
    if (r.error) return setError(r.error);
    setError(null);
    setRows(narrow<{ items: LessonRow[] }>(r.data).items);
  }, [api]);

  const openLesson = useCallback(
    async (moduleId: string, practised = false) => {
      setBusy(true);
      const r = await api.module(moduleId);
      setBusy(false);
      if (r.error) return setError(r.error);
      setError(null);
      const view = narrow<LessonView>(r.data);
      // An answer without its lesson (a server of another version, a lesson withdrawn meanwhile): stay on the list.
      if (!view?.module) return;
      const kept = practised ? markPart(who, view.module, 'practice') : progressOf(who, view.module);
      setProgress(kept);
      // Back from the practice round: straight on to the situations, the next part.
      if (practised && view.scenes.length) setAt({ at: 'scenes', view, i: 0, chosen: null });
      else setAt({ at: 'lesson', view });
    },
    [api, who],
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const asked = useRef<number | null>(null);
  useEffect(() => {
    if (!ask || asked.current === ask.at) return;
    asked.current = ask.at;
    void openLesson(ask.module, ask.practised);
  }, [ask, openLesson]);

  const toList = () => {
    setAt({ at: 'list' });
    setError(null);
    void loadList();
  };

  const startTest = async (view: LessonView) => {
    setBusy(true);
    const r = await api.startTest(view.module.id);
    setBusy(false);
    if (r.error) return setError(r.error);
    setError(null);
    const test = narrow<LessonTest>(r.data);
    // The clock runs on the phone's own steady count from the moment the questions arrive, never on its wall clock,
    // which may be wrong; the server keeps the time that counts.
    const seconds = test.secondsEach ? test.secondsEach * test.questions.length : null;
    setLeft(seconds);
    setAt({ at: 'test', view, test, i: 0, answers: {}, endsAt: seconds ? monotonic() + seconds * 1000 : null });
  };

  const sending = useRef(false);
  const send = useCallback(
    async (now: Extract<At, { at: 'test' }>) => {
      if (sending.current) return;
      sending.current = true;
      setBusy(true);
      const r = await api.answerTest(now.view.module.id, now.test.attemptId, now.answers);
      sending.current = false;
      setBusy(false);
      if (r.error) return setError(r.error);
      setError(null);
      setLeft(null);
      const result = narrow<LessonResult>(r.data);
      setAt({ at: 'result', view: { ...now.view, module: result.module }, result });
    },
    [api],
  );

  // A timed test: the clock said every second; at nothing left the answers so far are sent, as the server would count them.
  const running = at.at === 'test' ? at : null;
  const runningRef = useRef(running);
  runningRef.current = running;
  const endsAt = running?.endsAt ?? null;
  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const s = Math.max(0, Math.ceil((endsAt - monotonic()) / 1000));
      setLeft(s);
      if (s === 0 && runningRef.current) void send(runningRef.current);
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [endsAt, send]);

  const notes = (
    <>
      {/* A refusal here is the server's own sentence, in the reader's language (a lesson not released, a test already sent): said as written. */}
      {error ? <ErrorNote error={error} asSaid /> : null}
      {busy && at.at !== 'test' ? (
        <p class="t-body" role="status">
          {t('common.loading')}
        </p>
      ) : null}
    </>
  );

  /* ------------------------------------------------------------------------------------------------- the list -- */

  if (at.at === 'list') {
    return (
      <div class="train">
        <p class="train__lede">{t('learn.lede')}</p>
        {notes}
        {rows === null && !error ? (
          <p class="t-body" role="status">
            {t('common.loading')}
          </p>
        ) : null}
        {rows && !rows.length ? <p class="t-body">{t('learn.none')}</p> : null}
        <div class="train__list">
          {(rows ?? []).map((row) => (
            <button type="button" class="train__mod" key={row.id} onClick={() => void openLesson(row.id)}>
              <span class="train__modbody">
                <span class="train__modt">{row.title}</span>
                <span class="train__mods">{standing(row, t)}</span>
              </span>
              <span class="train__modend">
                <Mark row={row} />
                <Icon name="chevronRight" size={22} />
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const row = at.view.module;
  const back = (
    <button type="button" class="train__back" onClick={toList}>
      <Icon name="chevronLeft" size={20} />
      {t('learn.all')}
    </button>
  );

  /* ----------------------------------------------------------------------------------------------- one lesson -- */

  if (at.at === 'lesson') {
    const kept = progress ?? progressOf(who, row);
    const lesson = practiceHere(row, app);
    const next: LessonPart = nextPart(row, kept, app);
    const waits = testWaitsForPages(row, kept);
    const parts: Array<{ part: LessonPart; title: string; sub: string; done: boolean }> = [
      ...(row.pages ? [{ part: 'read' as const, title: t('learn.part.read'), sub: t('learn.part.readSub', { n: row.pages }), done: Boolean(kept.read) }] : []),
      ...(lesson ? [{ part: 'practice' as const, title: t('learn.part.practice'), sub: t('learn.part.practiceSub'), done: Boolean(kept.practice) }] : []),
      ...(row.scenes ? [{ part: 'scenes' as const, title: t('learn.part.scenes'), sub: t('learn.part.scenesSub', { n: row.scenes }), done: Boolean(kept.scenes) }] : []),
      {
        part: 'test' as const,
        title: t('learn.part.test'),
        sub: row.seconds ? t('learn.part.testTimed', { n: row.questions, time: timeSaid(row.seconds, t), percent: row.passPercent }) : t('learn.part.testSub', { n: row.questions, percent: row.passPercent }),
        done: row.state === 'passed',
      },
    ];
    const go = (part: LessonPart) => {
      if (part === 'practice' && lesson) return void globalThis.location?.assign(practiceHref(lesson, row.id, facts));
      if (part === 'read') return setAt({ at: 'read', view: at.view, i: 0 });
      if (part === 'scenes') return setAt({ at: 'scenes', view: at.view, i: 0, chosen: null });
      return void startTest(at.view);
    };
    const start: Record<LessonPart, string> = { read: t('learn.start.read'), practice: t('learn.start.practice'), scenes: t('learn.start.scenes'), test: t('learn.start.test') };
    return (
      <div class="train">
        {back}
        <h3 class="train__h">{row.title}</h3>
        <p class="train__where">
          <Mark row={row} />
          <span class="train__mods">{standing(row, t)}</span>
        </p>
        <p class="train__lede">{row.summary}</p>
        {row.pass && row.state === 'passed' ? <p class="train__mods">{t('learn.passedOn', { date: formatDate(row.pass.at), right: row.pass.right, of: row.pass.of })}</p> : null}
        {row.state === 'again' ? <Note tone="warn" icon="refresh" title={t('learn.state.again')} detail={t('learn.againWhy')} /> : null}
        {/* 2026-12-14 (slice 2) — a staff role's screens wait for this lesson; or an administrator gave more time, with why. */}
        {row.gates ? <Note tone="warn" icon="lock" title={t('learn.gates')} detail={t('learn.gatesWhy')} /> : null}
        {row.moreTime && !row.gates && row.state !== 'passed' ? <Note tone="info" icon="clock" title={t('learn.moreTime', { date: formatDate(row.moreTime.until) })} detail={t('learn.moreTimeWhy', { by: row.moreTime.by, why: row.moreTime.why })} /> : null}
        {row.checking ? <Note tone="info" icon="clock" title={t('learn.state.checking')} detail={t('learn.checkingNote')} /> : null}
        {notes}
        <ol class="train__parts">
          {parts.map((p, n) => (
            <li class="train__part" key={p.part}>
              <span class="train__num" aria-hidden="true">
                {n + 1}
              </span>
              <span class="train__partbody">
                <span class="train__modt">{p.title}</span>
                <span class="train__mods">{p.sub}</span>
                {p.done ? (
                  <span class="train__done">
                    <Icon name="check" size={18} />
                    {p.part === 'test' ? t('learn.state.passed') : t('learn.part.done')}
                  </span>
                ) : null}
              </span>
              {p.part !== next && (p.part !== 'test' || (row.open && !waits)) ? (
                <Button variant="link" icon="play" onClick={() => go(p.part)} disabled={busy}>
                  {start[p.part]}
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
        {next === 'test' && !row.open ? (
          <Note tone="info" icon="clock" title={t('learn.state.checking')} detail={t('learn.closed')} />
        ) : (
          <>
            {next === 'test' && row.seconds ? <p class="train__mods">{t('learn.start.timedNote', { time: timeSaid(row.seconds, t) })}</p> : null}
            <Button onClick={() => go(next)} busy={busy}>
              {start[next]}
            </Button>
          </>
        )}
      </div>
    );
  }

  /* ------------------------------------------------------------------------------------- the lesson, page by page -- */

  if (at.at === 'read') {
    const page = at.view.pages[at.i];
    const last = at.i === at.view.pages.length - 1;
    const onward = () => {
      if (!last) return setAt({ ...at, i: at.i + 1 });
      const kept = markPart(who, row, 'read');
      setProgress(kept);
      // Read through: on to what comes next, in one tap where that is the situations on this same sheet.
      if (nextPart(row, kept, app) === 'scenes') return setAt({ at: 'scenes', view: at.view, i: 0, chosen: null });
      setAt({ at: 'lesson', view: at.view });
    };
    return (
      <div class="train">
        {back}
        <p class="train__where">
          <b class="train__stepof">{t('learn.page.of', { at: at.i + 1, total: at.view.pages.length })}</b>
          <span class="train__mods">{row.title}</span>
        </p>
        <div class="train__page">
          <h3 class="train__pageh">
            <span class="train__pageicon" aria-hidden="true">
              <Icon name={page.icon as IconName} size={26} />
            </span>
            {page.title}
          </h3>
          {page.picture ? <LessonPicture id={page.picture} /> : null}
          <p class="train__text">{page.body}</p>
          {page.steps?.length ? (
            <>
              <p class="train__label">{t('learn.page.steps')}</p>
              <ol class="train__steps">
                {page.steps.map((step, n) => (
                  <li class="train__step" key={n}>
                    {stepPieces(step).map((piece, k) =>
                      piece.button ? (
                        <span class="train__btn" key={k}>
                          {piece.text}
                        </span>
                      ) : (
                        piece.text
                      ),
                    )}
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          <p class="train__label">{t('learn.page.remember')}</p>
          <p class="train__rule">{page.remember}</p>
          {page.help && onHelp ? (
            <Button variant="link" icon="help" onClick={() => onHelp(page.help!)}>
              {t('learn.scene.help')}
            </Button>
          ) : null}
        </div>
        <div class="train__nav">
          {at.i > 0 ? (
            <Button variant="outline" full={false} chevron={false} onClick={() => setAt({ ...at, i: at.i - 1 })}>
              {t('learn.test.back')}
            </Button>
          ) : (
            <span />
          )}
          <Button full={false} onClick={onward}>
            {t(last ? (nextPart(row, { ...(progress ?? progressOf(who, row)), read: true }, app) === 'scenes' ? 'learn.page.toScenes' : 'learn.page.done') : 'learn.page.next')}
          </Button>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------------------- what would you do? -- */

  if (at.at === 'scenes') {
    const scene = at.view.scenes[at.i];
    const chosen = scene.options.find((o) => o.id === at.chosen) ?? null;
    const best = chosen?.id === scene.best;
    const last = at.i === at.view.scenes.length - 1;
    const onward = () => {
      if (!last) return setAt({ ...at, i: at.i + 1, chosen: null });
      setProgress(markPart(who, row, 'scenes'));
      setAt({ at: 'lesson', view: at.view });
    };
    return (
      <div class="train">
        {back}
        <p class="train__where">
          <b class="train__stepof">{t('learn.scene.of', { at: at.i + 1, total: at.view.scenes.length })}</b>
          <span class="train__mods">{row.title}</span>
        </p>
        <p class="train__ask">{scene.situation}</p>
        <p class="train__label">{t('learn.scene.ask')}</p>
        <div class="train__choices" role="group" aria-label={t('learn.scene.ask')}>
          {scene.options.map((o) => (
            <button type="button" class="train__choice" key={o.id} aria-pressed={o.id === at.chosen} disabled={best && o.id !== at.chosen} onClick={() => setAt({ ...at, chosen: o.id })}>
              {o.say}
            </button>
          ))}
        </div>
        {chosen ? (
          <div class="train__then" role="status">
            <p class="train__verdict">
              <Icon name={best ? 'check' : 'warning'} size={22} />
              {t(best ? 'learn.scene.best' : 'learn.scene.notBest')}
            </p>
            <p class="train__label">{t('learn.scene.then')}</p>
            <p class="train__text">{chosen.then}</p>
            {best ? (
              <>
                <p class="train__label">{t('learn.scene.rule')}</p>
                <p class="train__rule">{scene.rule}</p>
                {scene.help && onHelp ? (
                  <Button variant="link" icon="help" onClick={() => onHelp(scene.help!)}>
                    {t('learn.scene.help')}
                  </Button>
                ) : null}
              </>
            ) : (
              <p class="train__mods">{t('learn.scene.again')}</p>
            )}
          </div>
        ) : null}
        {best ? <Button onClick={onward}>{t(last ? 'learn.scene.toTest' : 'learn.scene.next')}</Button> : null}
      </div>
    );
  }

  /* ------------------------------------------------------------------------------------------------- the test -- */

  if (at.at === 'test') {
    const q = at.test.questions[at.i];
    const last = at.i === at.test.questions.length - 1;
    const open = openQuestions(at.test, at.answers);
    return (
      <div class="train">
        <p class="train__where">
          <b class="train__stepof">{t('learn.test.of', { at: at.i + 1, total: at.test.questions.length })}</b>
          {left !== null ? (
            <span class="train__clock mono" role="timer">
              <Icon name="clock" size={18} />
              {t('learn.test.left', { time: clockSaid(left) })}
            </span>
          ) : null}
        </p>
        <p class="train__ask">{q.ask}</p>
        <div class="train__choices" role="group" aria-label={q.ask}>
          {q.options.map((o) => (
            <button type="button" class="train__choice" key={o.id} aria-pressed={at.answers[q.id] === o.id} disabled={busy} onClick={() => setAt({ ...at, answers: { ...at.answers, [q.id]: o.id } })}>
              {o.say}
            </button>
          ))}
        </div>
        {error ? <ErrorNote error={error} asSaid onRetry={() => void send(at)} /> : null}
        {last && open ? <p class="train__mods">{t('learn.test.open', { n: open })}</p> : null}
        <div class="train__nav">
          {at.i > 0 ? (
            <Button variant="outline" full={false} chevron={false} disabled={busy} onClick={() => setAt({ ...at, i: at.i - 1 })}>
              {t('learn.test.back')}
            </Button>
          ) : (
            <span />
          )}
          {last ? (
            <Button full={false} chevron={false} busy={busy} onClick={() => void send(at)}>
              {t('learn.test.send')}
            </Button>
          ) : (
            <Button full={false} disabled={busy} onClick={() => setAt({ ...at, i: at.i + 1 })}>
              {t('learn.test.next')}
            </Button>
          )}
        </div>
      </div>
    );
  }

  /* ----------------------------------------------------------------------------------------------- the result -- */

  const result = at.result;
  return (
    <div class="train">
      <p class="train__result">
        <Icon name={result.passed ? 'check' : 'refresh'} size={28} />
        {t(result.passed ? 'learn.result.passed' : 'learn.result.notPassed')}
      </p>
      <h3 class="train__h">{row.title}</h3>
      <p class="train__text">{result.timedOut ? t('learn.result.timedOut') : t('learn.result.score', { right: result.right, of: result.of, percent: result.percent, pass: row.passPercent })}</p>
      {notes}
      {!result.timedOut && !result.wrong.length ? <p class="train__text">{t('learn.result.allRight')}</p> : null}
      {!result.timedOut && result.wrong.length ? (
        <>
          <p class="train__label">{t('learn.result.wrongTitle')}</p>
          <ul class="train__wrongs">
            {result.wrong.map((w) => (
              <li class="train__wrong" key={w.id}>
                <p class="train__modt">{w.ask}</p>
                <p class="train__mods">{w.chosen ? t('learn.result.yours', { say: w.chosen }) : t('learn.result.open')}</p>
                <p class="train__text">{t('learn.result.right', { say: w.right })}</p>
                <p class="train__rule">{w.why}</p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {result.passed || !row.open ? null : (
        <Button busy={busy} onClick={() => void startTest(at.view)}>
          {t('learn.result.again')}
        </Button>
      )}
      <Button variant={result.passed ? 'primary' : 'outline'} chevron={false} onClick={toList}>
        {t('learn.result.done')}
      </Button>
    </div>
  );
}
