import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { useLocale, useT } from '../../../shared/i18n';
import { onLaunch } from '../../../shared/launch';
import { areaWord } from '../../../shared/legalWords';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { ConsolePick } from '../ConsolePick';
import { LEGAL_WHENS, LEVEL_WORDS, LINK_TONE, STATE_TONE, adviserSaid, firstWords, linkLine, nationsSaid, nationsShort, shownIn, showsOf, type LegalBoard, type LegalRow, type LegalShow } from '../legal';
import { Queue } from '../Queue';
import { stamp } from '../stamp';
import { holds, offered } from '../staffRoles';
import type { TowerActions, TowerState } from '../useTowerApp';
import { LegalAdviserDetail } from './LegalAdviserDetail';
import { LegalQuestionDetail } from './LegalQuestionDetail';
import { LegalQuestionSheet } from './LegalQuestionSheet';
import { LegalShareSheet } from './LegalShareSheet';

/** The console's client, once somebody is signed in. */
export type LegalClient = NonNullable<ReturnType<TowerActions['client']>>;
export type LegalSaid<T> = { data?: T; error?: SbgError | null };

/**
 * 2026-12-30 — LEGAL (the owner: "Legal should be run from within the console and staff grants access to the information, to view / to give
 * comments / to collaborate. Access is by sharing an invitation link with legal advisors for specific questions").
 *
 * Two lists. The questions: what an adviser wrote first, then what has no answer yet; ticked, they are shared in one go. The advisers: what
 * each was given, whether they opened it, and until when. A question opens with its text, the answer we go by, what each adviser wrote and
 * our own notes. Every working role reads it, in the countries they work in; administration shares and decides (the server says).
 */
export function LegalScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const locale = useLocale();
  const client = actions.client();
  const roles = state.who?.mode === 'operator' ? state.who.roles : undefined;
  const writer = holds(roles, 'admin');
  const by = state.who?.name ? { by: state.who.name } : {};
  const [board, setBoard] = useState<LegalBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'questions' | 'advisers'>('questions');
  const [show, setShow] = useState<LegalShow | null>(null);
  const [area, setArea] = useState('');
  const [when, setWhen] = useState('');
  const [ticked, setTicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [adviser, setAdviser] = useState<string | null>(null);
  const [sharing, setSharing] = useState<string[] | null>(null);
  /** A question being written: none yet, or the one that is changed. */
  const [writing, setWriting] = useState<{ id?: string } | null>(null);

  // Only the latest read is shown: one asked for the country picked before, coming late, is dropped.
  const asked = useRef(0);
  const load = useCallback(async () => {
    if (!client) return;
    const mine = ++asked.current;
    const r = (await client.api.legalBoard()) as unknown as LegalSaid<LegalBoard>;
    if (mine !== asked.current) return;
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || t('tower.conn.unread'));
    setError(null);
    setBoard(r.data);
  }, [client]);
  useEffect(() => {
    void load();
  }, [load, state.picked]);
  // A link to one question (`?go=legal&record=L01`): opened here.
  useEffect(
    () =>
      onLaunch('record', (id) => {
        setTab('questions');
        setOpen(id);
      }),
    [],
  );

  const rows = board?.questions ?? [];
  const shows = showsOf(rows);
  const now = shows.find((s) => s.show === show)?.show ?? shows[0]?.show ?? 'todo';
  const areaSaid = (key: string) => areaWord(key, board?.areas.find((a) => a.key === key)?.title, t);
  const found = shownIn(rows, now).filter((q) => (!area || q.area === area) && (!when || q.when === when));
  const chosen = ticked.filter((id) => rows.some((q) => q.id === id));
  const nameOf = (id: string) => board?.advisers.find((a) => a.adviserId === id)?.name ?? '';
  const tick = (q: LegalRow, on: boolean) => setTicked((was) => (on ? [...was.filter((x) => x !== q.id), q.id] : was.filter((x) => x !== q.id)));
  const go = (id: string) => {
    setAdviser(null);
    setTab('questions');
    setOpen(id);
  };

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.legal.title')}</h1>
        <p class="cons__lede">{t('tower.legal.lede')}</p>
      </header>
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {board && !writer ? <p class="chint">{t('tower.legal.readOnly')}</p> : null}

      <div class="twr-tabs" role="tablist" aria-label={t('tower.legal.tabs')}>
        {(['questions', 'advisers'] as const).map((one) => (
          <button
            key={one}
            type="button"
            role="tab"
            aria-selected={tab === one}
            class={`cbtn cbtn--sm ${tab === one ? 'cbtn--on' : 'cbtn--ghost'}`}
            onClick={() => {
              setTab(one);
              setOpen(null);
              setAdviser(null);
            }}
          >
            {t(`tower.legal.tab.${one}`)}
          </button>
        ))}
      </div>

      {board === null ? (
        error ? null : (
          <p class="cons__empty">{t('tower.imports.loading')}</p>
        )
      ) : tab === 'questions' ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.legal.tab.questions')}</span>
            {writer ? (
              <span class="twr-panelend">
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setWriting({})}>
                  {t('tower.legal.add')}
                </button>
                <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={!chosen.length} onClick={() => setSharing(chosen)}>
                  {chosen.length ? t('tower.legal.shareChosen', { n: chosen.length }) : t('tower.legal.shareNone')}
                </button>
              </span>
            ) : null}
          </div>
          <div class="twr-ids__choice" role="group" aria-label={t('tower.legal.show')}>
            {shows.map((s) => (
              <button key={s.show} type="button" class={`cbtn cbtn--sm ${now === s.show ? 'cbtn--on' : 'cbtn--ghost'}`} aria-pressed={now === s.show} onClick={() => setShow(s.show)}>
                {t(`tower.legal.show.${s.show}`, { n: s.n })}
              </button>
            ))}
          </div>
          <div class="twr-knobs__row">
            <ConsolePick label={t('tower.legal.about')} value={area} onChange={setArea} options={[{ value: '', label: t('tower.legal.anyArea') }, ...board.areas.map((a) => ({ value: a.key, label: areaWord(a.key, a.title, t) }))]} />
            <ConsolePick label={t('tower.legal.when')} value={when} onChange={setWhen} options={[{ value: '', label: t('tower.legal.anyWhen') }, ...LEGAL_WHENS.map((w) => ({ value: w, label: t(`tower.legal.when.${w}`) }))]} />
          </div>
          {writer ? (
            <>
              <p class="chint">{t('tower.legal.shareHint')}</p>
              <div class="twr-panelend">
                {found.length > 1 && found.some((q) => !chosen.includes(q.id)) ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setTicked([...new Set([...chosen, ...found.map((q) => q.id)])])}>
                    {t('tower.legal.tickAll', { n: found.length })}
                  </button>
                ) : null}
                {chosen.length ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setTicked([])}>
                    {t('tower.legal.tickNone')}
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
          {found.length === 0 ? (
            <p class="cons__empty">{t('tower.legal.none')}</p>
          ) : (
            <Listing rows={found} words={(q) => [q.id, q.q, areaSaid(q.area), nationsSaid(q.nations, locale, t), ...q.nations, ...q.advisers.map(nameOf)]}>
              {(shown) => (
                <Queue
                  rows={shown}
                  rowKey={(q) => q.id}
                  openKey={open}
                  onOpen={(q) => setOpen(q.id)}
                  cols={[
                    writer && {
                      head: t('tower.legal.col.tick'),
                      cell: (q) => <input type="checkbox" class="cdoc__tick" aria-label={t('tower.legal.tickOne', { id: q.id })} checked={chosen.includes(q.id)} onChange={(e) => tick(q, e.currentTarget.checked)} />,
                    },
                    { head: t('tower.legal.col.number'), lead: true, cell: (q) => q.id },
                    { head: t('tower.legal.col.question'), words: true, cell: (q) => <span lang="en" dir="auto">{firstWords(q.q)}</span> },
                    // What an adviser wrote and nobody dealt with stands first; what a question is about is chosen above the list, and said when it is opened.
                    { head: t('tower.col.state'), cell: (q) => <span class={ctag(q.waiting ? 'warn' : STATE_TONE[q.state])}>{q.waiting ? t('tower.legal.toRead', { n: q.waiting }) : t(`tower.legal.state.${q.state}`)}</span> },
                    { head: t('tower.legal.col.countries'), cell: (q) => nationsShort(q.nations, locale, t) },
                    { head: t('tower.legal.when'), cell: (q) => t(`tower.legal.when.${q.when}`) },
                    shown.some((q) => q.advisers.length > 0) && { head: t('tower.legal.col.with'), cell: (q) => q.advisers.map(nameOf).join(', ') },
                  ]}
                />
              )}
            </Listing>
          )}
        </section>
      ) : (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.legal.tab.advisers')}</span>
          </div>
          {board.advisers.length === 0 ? (
            <p class="cons__empty">{t('tower.legal.v.none')}</p>
          ) : (
            <Listing rows={board.advisers} words={(a) => [a.name, a.firm, a.email, ...a.questionIds]}>
              {(shown) => (
                <Queue
                  rows={shown}
                  rowKey={(a) => a.adviserId}
                  openKey={adviser}
                  onOpen={(a) => setAdviser(a.adviserId)}
                  cols={[
                    { head: t('tower.legal.s.name'), lead: true, cell: (a) => adviserSaid(a) },
                    { head: t('tower.legal.v.may'), cell: (a) => t(LEVEL_WORDS[a.level]) },
                    { head: t('tower.legal.tab.questions'), num: true, cell: (a) => a.questionIds.length },
                    { head: t('tower.legal.v.link'), cell: (a) => <span class={ctag(LINK_TONE[a.state])}>{linkLine(a, t)}</span> },
                    { head: t('tower.legal.v.seen'), cell: (a) => (a.seenAt ? stamp(a.seenAt) : t('tower.legal.v.never')) },
                    shown.some((a) => a.waiting > 0) && { head: t('tower.legal.w.title'), cell: (a) => (a.waiting ? <span class={ctag('warn')}>{t('tower.legal.toRead', { n: a.waiting })}</span> : null) },
                  ]}
                />
              )}
            </Listing>
          )}
        </section>
      )}

      {board && client && open && tab === 'questions' ? (
        <LegalQuestionDetail
          key={open}
          id={open}
          board={board}
          client={client}
          writer={writer}
          by={by}
          areaSaid={areaSaid}
          onShare={(id) => setSharing([id])}
          onEdit={(id) => setWriting({ id })}
          onRules={offered('rules', roles) ? () => actions.go('rules') : undefined}
          onChanged={() => void load()}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {board && client && adviser && tab === 'advisers' ? (
        <LegalAdviserDetail key={adviser} id={adviser} board={board} client={client} writer={writer} by={by} areaSaid={areaSaid} onQuestion={go} onChanged={() => void load()} onClose={() => setAdviser(null)} />
      ) : null}
      {board && client && sharing ? (
        <LegalShareSheet
          board={board}
          client={client}
          by={by}
          first={sharing}
          areaSaid={areaSaid}
          onMade={() => {
            setTicked([]);
            void load();
          }}
          onClose={() => setSharing(null)}
        />
      ) : null}
      {board && client && writing ? (
        <LegalQuestionSheet
          board={board}
          client={client}
          by={by}
          id={writing.id}
          onKept={(id) => {
            setWriting(null);
            setTab('questions');
            setOpen(id);
            void load();
          }}
          onClose={() => setWriting(null)}
        />
      ) : null}
    </>
  );
}
