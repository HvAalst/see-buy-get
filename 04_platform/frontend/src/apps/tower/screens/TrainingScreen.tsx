import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createTrainingApi, type SbgError } from '../../../lib/sbg';
import { useLocale, useT } from '../../../shared/i18n';
import { LOCALE_ENDONYMS, type Locale } from '../../../shared/i18n/locales';
import { countryNameIn } from '../../../shared/documents/documents';
import { frontDoorUrl } from '../../../shared/frontDoor';
import { LearnPlayer } from '../../../shared/learn/LearnPlayer';
import { stepPieces, type LessonPage } from '../../../shared/learn/learn';
import { LessonPicture, addPictureGroup } from '../../../shared/learn/pictures';
import { Icon, ServerListing, Sheet, useServerListing } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsolePick } from '../ConsolePick';
import { printHandout } from '../handout';
import { holds, rolesOf, rolesWords } from '../staffRoles';
import { AUDIENCE_SAID, CHECK_SAID, EVERY, TIME_DAYS, boardCountries, cellSaid, owedCells, practiceLink, trainingViews, waitingFirst, wrongPercent, type BoardStaffRow, type BoardView, type CheckItem, type CheckRow, type CheckView, type TrainingView } from '../training';
import type { TowerActions, TowerState } from '../useTowerApp';
import { stampDay } from '../stamp';
import { Queue } from '../Queue';

// To check reads every lesson, so the console shows every group; the staff lessons' are the console's alone.
addPictureGroup('shop', () => import('../../../shared/learn/pictures/shop'));
addPictureGroup('returns', () => import('../../../shared/learn/pictures/returns'));
addPictureGroup('float', () => import('../../../shared/learn/pictures/float'));
addPictureGroup('hub', () => import('../../../shared/learn/pictures/hub'));
addPictureGroup('driver', () => import('../../../shared/learn/pictures/driver'));
addPictureGroup('fleet', () => import('../../../shared/learn/pictures/fleet'));
addPictureGroup('staff', () => import('../../../shared/learn/pictures/staff'));
addPictureGroup('business', () => import('../../../shared/learn/pictures/business'));
addPictureGroup('store', () => import('../../../shared/learn/pictures/store'));

type Client = NonNullable<ReturnType<TowerActions['client']>>;
type Answer<T> = { data?: T; error?: SbgError | null };
type Showing = TrainingView;

/**
 * 2026-12-14 — TRAINING (the owner: "It should be interactive, visual and they should (voluntary for non staff) take a test per
 * module"; "training language English first always"; "I can check each of the modules").
 *
 * Three things, the first for every member of staff, the other two for administrators:
 * - MY TRAINING: the staff lessons, taken here, in English, each test against the clock.
 * - WHO PASSED, per country: every member of staff against every staff lesson, searched and by page; the people in the apps
 *   counted and never named; and the questions most often answered wrong, which say what to write or to build more plainly.
 * - TO CHECK: every lesson read whole, with its answers, in each language it is written in, before anybody is offered it;
 *   released by an administrator who works in every country (a lesson is the same in each), and taken away again with why.
 */
export function TrainingScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const who = state.who?.name;
  const admin = state.who?.mode !== 'operator' || holds(state.who.roles, 'admin');
  const [show, setShow] = useState<Showing>('mine');
  const api = useMemo(() => (client ? createTrainingApi(client.client.sbg) : null), [client]);
  // To check is an administrator's who works in every country: a lesson is the same in each (training.ts `trainingViews`).
  const views: Showing[] = trainingViews(admin, state.who?.countries);
  const names: Record<Showing, string> = { mine: t('tower.training.view.mine'), board: t('tower.training.view.board'), check: t('tower.training.view.check') };

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.training.title')}</h1>
        <p class="cons__lede">{t('tower.training.lede')}</p>
      </header>
      {views.length > 1 ? (
        <nav class="twr-sisters" aria-label={t('tower.training.title')}>
          {views.map((v) => (
            <button type="button" key={v} class={`twr-sister${v === show ? ' twr-sister--on' : ''}`} aria-pressed={v === show} onClick={() => setShow(v)}>
              <span class="twr-sister__n">{names[v]}</span>
            </button>
          ))}
        </nav>
      ) : null}
      {!client || !api ? (
        <p class="cons__empty">{t('tower.imports.loading')}</p>
      ) : show === 'mine' ? (
        <section class="cons__panel">
          <LearnPlayer api={api} who={`staff:${who ?? ''}`} app="tower" />
        </section>
      ) : show === 'board' ? (
        <Board client={client} countries={state.who?.countries} picked={state.picked} by={who} />
      ) : (
        <Check client={client} by={who} />
      )}
    </>
  );
}

/* ---------------------------------------------------------------------------------------------- who passed -- */

function Board({ client, countries, picked, by }: { client: Client; countries: string[] | undefined; picked: string | null; by: string | undefined }) {
  const t = useT();
  const locale = useLocale();
  const choices = boardCountries(countries, picked);
  const [country, setCountry] = useState(choices[0]);
  const [view, setView] = useState<BoardView | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Slice 2 — more time for one member of staff: the row it is given on.
  const [giving, setGiving] = useState<BoardStaffRow | null>(null);
  const nameOf = (code: string) => (code === EVERY ? t('tower.training.board.every') : countryNameIn(code, locale));

  const list = useServerListing<BoardStaffRow>(
    async (ask) => {
      const r = (await client.api.trainingBoard(country, { ...(ask.q ? { q: ask.q } : {}), limit: ask.limit, offset: ask.offset })) as unknown as Answer<BoardView>;
      if (r.error || !r.data) {
        setError(r.error ? refusalSentence(r.error) : null);
        return null;
      }
      setError(null);
      setView(r.data);
      return { items: r.data.staff, total: r.data.staffTotal };
    },
    [country],
  );

  return (
    <>
      {choices.length > 1 ? (
        <nav class="twr-sisters" aria-label={t('tower.training.board.country')}>
          {choices.map((c) => (
            <button type="button" key={c} class={`twr-sister${c === country ? ' twr-sister--on' : ''}`} aria-pressed={c === country} onClick={() => setCountry(c)}>
              <span class="twr-sister__n">{nameOf(c)}</span>
            </button>
          ))}
        </nav>
      ) : null}
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">
            {t('tower.training.board.staff')} · {nameOf(country)}
          </span>
        </div>
        <p class="chint">{t('tower.training.board.staffHint')}</p>
        <ServerListing list={list} loading={<p class="cons__empty">{t('tower.imports.loading')}</p>} empty={<p class="cons__empty">{t('tower.training.board.none')}</p>}>
          {(rows) => (
            <>
              <table class="ctbl ctbl--stack">
                <thead>
                  <tr>
                    <th>{t('tower.training.board.name')}</th>
                    {(view?.staffModules ?? []).map((m) => (
                      <th key={m.id}>{m.title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.operatorId}>
                      <td>
                        <div class="ctbl__strong">{row.name}</div>
                        <div class="ctbl__sub">{rolesWords(rolesOf(row.roles), t)}</div>
                        {owedCells(row).length ? (
                          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setGiving(row)}>
                            {t('tower.training.time.give')}
                          </button>
                        ) : null}
                      </td>
                      {(view?.staffModules ?? []).map((m) => {
                        const cell = row.modules.find((c) => c.moduleId === m.id);
                        if (!cell) return <td key={m.id} />;
                        const said = cellSaid(cell);
                        return (
                          <td key={m.id}>
                            <span class="ctbl__lbl">{m.title}</span>
                            <span class={ctag(said.tone)}>{t(said.key, said.date ? { date: stampDay(said.date) } : undefined)}</span>
                            {cell.tests ? <span class="chint"> {t('tower.training.cell.tests', { n: cell.tests })}</span> : null}
                            {cell.moreTime ? <div class="chint">{t('tower.training.cell.moreTime', { date: stampDay(cell.moreTime.until), why: cell.moreTime.why, by: cell.moreTime.by })}</div> : null}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </ServerListing>
      </section>
      {giving ? (
        <TimeSheet
          client={client}
          row={giving}
          titleOf={(id) => view?.staffModules.find((m) => m.id === id)?.title ?? id}
          by={by}
          onClose={() => setGiving(null)}
          onGiven={() => {
            setGiving(null);
            list.reload();
          }}
        />
      ) : null}

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.training.board.outside')}</span>
        </div>
        <p class="chint">{t('tower.training.board.outsideHint')}</p>
        {view && !view.outside.length ? <p class="cons__empty">{t('tower.training.board.outsideNone')}</p> : null}
        <Queue
          rows={view?.outside ?? []}
          rowKey={(o) => o.moduleId}
          cols={[
            { head: t('tower.training.time.lesson'), lead: true, cell: (o) => o.title },
            { head: t('tower.col.who'), cell: (o) => t(AUDIENCE_SAID[o.audience]) },
            { head: t('tower.training.col.people'), num: true, cell: (o) => o.people },
            { head: t('tower.training.col.places'), num: true, cell: (o) => o.places },
            { head: t('tower.training.col.tests'), num: true, cell: (o) => o.tests },
          ]}
        />
      </section>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.training.board.hard')}</span>
        </div>
        <p class="chint">{t('tower.training.board.hardHint')}</p>
        {view && !view.hard.length ? <p class="cons__empty">{t('tower.training.board.hardNone')}</p> : null}
        <Queue
          rows={view?.hard ?? []}
          rowKey={(q) => `${q.moduleId}|${q.questionId}`}
          cols={[
            { head: t('tower.training.time.lesson'), lead: true, cell: (q) => q.title },
            { head: t('tower.col.what'), words: true, cell: (q) => q.ask },
            { head: t('tower.col.details'), words: true, cell: (q) => t('tower.training.board.hardLine', { wrong: q.wrong, asked: q.asked, percent: wrongPercent(q) }) },
          ]}
        />
      </section>
    </>
  );
}

/**
 * Slice 2 — MORE TIME, given by an administrator to one member of staff for one lesson asked of them, with why: from today,
 * so many days. Their role's screens open again until then, and they are told on their bell. The lesson is picked from
 * those they have not passed; never on one's own row (training.ts `owedCells`).
 */
function TimeSheet({ client, row, titleOf, by, onClose, onGiven }: { client: Client; row: BoardStaffRow; titleOf: (moduleId: string) => string; by: string | undefined; onClose: () => void; onGiven: () => void }) {
  const t = useT();
  const owed = owedCells(row);
  const [moduleId, setModuleId] = useState(owed[0]?.moduleId ?? '');
  const [days, setDays] = useState('7');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const give = async () => {
    setBusy(true);
    const r = (await client.api.trainingGiveTime(row.operatorId, { moduleId, days: Number(days), why: why.trim(), ...(by ? { by } : {}) })) as Answer<BoardStaffRow>;
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    onGiven();
  };

  return (
    <Sheet open onClose={onClose} title={t('tower.training.time.title', { name: row.name })}>
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      <ConsolePick label={t('tower.training.time.lesson')} value={moduleId} onChange={setModuleId} options={owed.map((c) => ({ value: c.moduleId, label: titleOf(c.moduleId) }))} />
      <ConsolePick label={t('tower.training.time.days')} value={days} onChange={setDays} options={TIME_DAYS.map((n) => ({ value: String(n), label: t('tower.training.time.daysN', { n }) }))} />
      <label class="cfield">
        <span class="cfield__label">{t('tower.training.time.why')}</span>
        <input class="cinput" maxLength={300} value={why} onInput={(e) => setWhy((e.target as HTMLInputElement).value)} />
      </label>
      <p class="chint">{t('tower.training.time.hint')}</p>
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button type="button" class="cbtn cbtn--primary" disabled={busy || !moduleId || !why.trim()} onClick={() => void give()}>
          {t('tower.training.time.give')}
        </button>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------------------------------------ to check -- */

function Check({ client, by }: { client: Client; by: string | undefined }) {
  const t = useT();
  const [rows, setRows] = useState<CheckRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = (await client.api.trainingCheck()) as unknown as Answer<{ items: CheckRow[] }>;
    if (r.error || !r.data) return setError(r.error ? refusalSentence(r.error) : null);
    setError(null);
    setRows(waitingFirst(r.data.items));
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.training.view.check')}</span>
      </div>
      <p class="chint">{t('tower.training.check.hint')}</p>
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      {rows === null && !error ? <p class="cons__empty">{t('tower.imports.loading')}</p> : null}
      <Queue
        rows={rows ?? []}
        rowKey={(row) => row.id}
        cols={[
          { head: t('tower.col.state'), cell: (row) => <span class={ctag(CHECK_SAID[row.state].tone)}>{t(CHECK_SAID[row.state].key)}</span> },
          { head: t('tower.training.time.lesson'), lead: true, cell: (row) => row.title },
          { head: t('tower.col.who'), cell: (row) => t(AUDIENCE_SAID[row.audience]) },
          {
            head: t('tower.training.col.version'),
            num: true,
            cell: (row) => row.version,
            sub: (row) => (row.released && row.released !== row.version ? t('tower.training.check.releasedVersion', { version: row.released }) : null),
          },
          { head: t('tower.col.language'), cell: (row) => row.langs.map((l) => LOCALE_ENDONYMS[l as Locale] ?? l).join(', ') },
          {
            head: t('tower.col.act'),
            cell: (row) => (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setOpen(row.id)}>
                {t('tower.training.check.read')}
              </button>
            ),
          },
        ]}
      />
      {open ? (
        <CheckSheet
          client={client}
          moduleId={open}
          by={by}
          onClose={() => setOpen(null)}
          onChanged={() => {
            void load();
          }}
        />
      ) : null}
    </section>
  );
}

/** One lesson as its checker reads it: every word, the answers marked in words, in each language it is written in. */
function CheckSheet({ client, moduleId, by, onClose, onChanged }: { client: Client; moduleId: string; by: string | undefined; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const [lang, setLang] = useState('en');
  const [view, setView] = useState<CheckView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  // Slice 2, part 2 — the hand-out went to a file because the browser opened no window.
  const [savedInstead, setSavedInstead] = useState(false);
  const named = by ? { by } : {};

  const load = useCallback(async () => {
    const r = (await client.api.trainingCheckOne(moduleId, lang)) as unknown as Answer<CheckView>;
    if (r.error || !r.data) return setError(r.error ? refusalSentence(r.error) : null);
    setError(null);
    setView(r.data);
  }, [client, moduleId, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (call: () => Promise<unknown>) => {
    setBusy(true);
    const r = (await call()) as Answer<CheckRow>;
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    setWhy(null);
    onChanged();
    void load();
  };

  const row = view?.module;
  const practice = row ? practiceLink(row, frontDoorUrl()) : null;
  const waits = row ? row.state !== 'released' : false;

  return (
    <Sheet open onClose={onClose} title={row?.title ?? t('tower.training.view.check')}>
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      {!view || !row ? (
        error ? null : (
          <p class="cons__empty">{t('tower.imports.loading')}</p>
        )
      ) : (
        <>
          <p class="chint">
            <span class={ctag(CHECK_SAID[row.state].tone)}>{t(CHECK_SAID[row.state].key)}</span> {t(AUDIENCE_SAID[row.audience])} · {t('tower.training.check.version', { version: row.version })} ·{' '}
            {t('tower.training.check.test', { draw: row.draw, pool: row.questions, percent: row.passPercent })}
            {row.secondsEach ? ` ${t('tower.training.check.timed', { seconds: row.secondsEach })}` : ''}
          </p>
          <p class="chint">{view.summary}</p>
          {row.langs.length > 1 ? (
            <ConsolePick label={t('tower.training.check.language')} value={lang} onChange={setLang} options={row.langs.map((l) => ({ value: l, label: LOCALE_ENDONYMS[l as Locale] ?? l }))} />
          ) : null}
          {practice ? (
            <p class="chint">
              <a class="cbtn cbtn--ghost cbtn--sm" href={practice} target="_blank" rel="noopener">
                {t('tower.training.check.practice')}
              </a>{' '}
              {t('tower.training.check.practiceHint')}
            </p>
          ) : null}

          <p class="chint">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setSavedInstead(!printHandout(view))}>
              {t('tower.training.handout.print')}
            </button>{' '}
            {t('tower.training.handout.hint')}
          </p>
          {savedInstead ? (
            <p class="chint" role="status">
              {t('tower.training.handout.saved')}
            </p>
          ) : null}

          {view.pages.length ? (
            <>
              <h3 class="cons__panelt">{t('tower.training.check.pages')}</h3>
              <Pages pages={view.pages} />
            </>
          ) : null}
          <h3 class="cons__panelt">{t('tower.training.check.scenes')}</h3>
          <Items items={view.scenes} mark={t('tower.training.check.best')} whyKey="tower.training.check.rule" />
          <h3 class="cons__panelt">{t('tower.training.check.questions')}</h3>
          <Items items={view.questions} mark={t('tower.training.check.right')} whyKey="tower.training.check.why" />

          <h3 class="cons__panelt">{t('tower.training.check.history')}</h3>
          {row.history.length ? (
            <ul class="twr-checklist">
              {row.history.map((h, i) => (
                <li key={i}>
                  {h.what === 'withdrawn'
                    ? t('tower.training.check.h.withdrawn', { date: stampDay(h.at), by: h.by, why: h.why ?? '' })
                    : t('tower.training.check.h.released', { date: stampDay(h.at), by: h.by, version: h.version })}
                </li>
              ))}
            </ul>
          ) : (
            <p class="chint">{t('tower.training.check.h.none')}</p>
          )}

          {why === null ? (
            <div class="twr-panelend">
              {waits ? (
                <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void act(() => client.api.trainingRelease(moduleId, named))}>
                  {t('tower.training.check.release', { version: row.version })}
                </button>
              ) : null}
              {row.state === 'released' || row.state === 'changed' ? (
                <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setWhy('')}>
                  {t('tower.training.check.withdraw')}
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.training.check.withdrawWhy')}</span>
                <input class="cinput" maxLength={300} value={why} onInput={(e) => setWhy((e.target as HTMLInputElement).value)} />
              </label>
              <p class="chint">{t('tower.training.check.withdrawHint')}</p>
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setWhy(null)}>
                  {t('common.cancel')}
                </button>
                <button type="button" class="cbtn cbtn--primary" disabled={busy || !why.trim()} onClick={() => void act(() => client.api.trainingWithdraw(moduleId, { why: why.trim(), ...named }))}>
                  {t('tower.training.check.withdraw')}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

/** Situations or questions, each with its choices; the one to make says so in words beside a tick. */
/** The lesson's pages as its checker reads them: each with its picture, its steps (the app's buttons as buttons) and its rule. */
function Pages({ pages }: { pages: LessonPage[] }) {
  const t = useT();
  return (
    <ol class="twr-checklist">
      {pages.map((page) => (
        <li key={page.id}>
          <b>{page.title}</b>
          {page.picture ? <LessonPicture id={page.picture} apart={!page.picture.startsWith('staff.')} /> : null}
          <p class="chint">{page.body}</p>
          {page.steps?.length ? (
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
          ) : null}
          <span class="chint">{t('tower.training.check.remember', { remember: page.remember })}</span>
        </li>
      ))}
    </ol>
  );
}

function Items({ items, mark, whyKey }: { items: CheckItem[]; mark: string; whyKey: 'tower.training.check.rule' | 'tower.training.check.why' }) {
  const t = useT();
  return (
    <ol class="twr-checklist">
      {items.map((item) => (
        <li key={item.id}>
          <b>{item.ask}</b>
          <ul class="twr-checklist">
            {item.options.map((o) => (
              <li key={o.id}>
                {o.say}
                {o.right ? (
                  <>
                    {' '}
                    <span class={ctag('ok')}>
                      <Icon name="check" size={14} /> {mark}
                    </span>
                  </>
                ) : null}
                {o.then ? <span class="chint"> {t('tower.training.check.then', { then: o.then })}</span> : null}
              </li>
            ))}
          </ul>
          <span class="chint">{t(whyKey, { why: item.why })}</span>
        </li>
      ))}
    </ol>
  );
}
