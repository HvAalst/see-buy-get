import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocale, useT } from '../../../shared/i18n';
import { pointsOf } from '../../../shared/legalWords';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { PastLink } from '../../../shared/ui/PastLink';
import { ConsoleDetail } from '../ConsoleDetail';
import { saveFile } from '../fileOut';
import {
  LEVEL_WORDS,
  LINK_TONE,
  STATE_TONE,
  adviserSaid,
  advisersOf,
  answersOf,
  linkLine,
  nationSaid,
  nationsSaid,
  notesOf,
  pastAnswersOf,
  reachable,
  threadOf,
  tickNation,
  undecided,
  unread,
  type LegalAdviser,
  type LegalBoard,
  type LegalEntry,
  type LegalQuestion,
} from '../legal';
import { Facts } from '../Queue';
import { stamp } from '../stamp';
import type { LegalClient, LegalSaid } from './LegalScreen';

interface Answering {
  words: string;
  nations: string[];
  from: string;
  part: boolean;
  /** The adviser's proposal it is made of. */
  proposal?: LegalEntry;
}

/**
 * One legal question, opened: its text, what each adviser wrote (a proposed answer is taken over, with our own changes, or declined with a
 * reason they read), the answer we go by, and our own notes. An answer turns no rule on or off: that stays with each country.
 */
export function LegalQuestionDetail({
  id,
  board,
  client,
  writer,
  by,
  areaSaid,
  onShare,
  onEdit,
  onRules,
  onChanged,
  onClose,
}: {
  id: string;
  board: LegalBoard;
  client: LegalClient;
  writer: boolean;
  by: { by?: string };
  areaSaid: (key: string) => string;
  onShare: (id: string) => void;
  onEdit: (id: string) => void;
  /** To the rules each country turns on and off, for whoever has that screen. */
  onRules?: () => void;
  onChanged: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const api = client.api;
  const [q, setQ] = useState<LegalQuestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [answering, setAnswering] = useState<Answering | null>(null);
  const [backing, setBacking] = useState<{ entryId: string; why: string } | null>(null);
  const [note, setNote] = useState('');

  // Read again with the list: somebody else's word, or a change made in a sheet over it.
  const asked = useRef(0);
  useEffect(() => {
    const mine = ++asked.current;
    void (api.legalQuestion(id) as unknown as Promise<LegalSaid<LegalQuestion>>).then((r) => {
      if (mine !== asked.current) return;
      if (r.data) {
        setQ(r.data);
        setError(null);
      } else setError((r.error && refusalSentence(r.error)) || t('tower.conn.unread'));
    });
  }, [id, board]);

  /** One write: the question as it stands after it, or why not, with what was typed left where it is. */
  const act = async (call: Promise<unknown>, then?: () => void) => {
    setBusy(true);
    const mine = ++asked.current;
    const r = (await call) as LegalSaid<LegalQuestion>;
    setBusy(false);
    if (mine !== asked.current) return;
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || t('tower.conn.unread'));
    setError(null);
    setQ(r.data);
    then?.();
    onChanged();
  };
  const file = async (e: LegalEntry) => {
    const ok = await saveFile(async () => ((await api.legalFile(e.entryId)) as LegalSaid<Blob>).data ?? null, e.file?.name ?? 'document');
    setError(ok ? null : t('tower.legal.w.fileFailed'));
  };

  const said = error ? (
    <p class="cerr" role="alert">
      <Abbreviated text={error} />
    </p>
  ) : null;
  if (!q) {
    return (
      <ConsoleDetail openKey={id} title={id} onClose={onClose}>
        {said ?? <p class="cons__empty">{t('tower.imports.loading')}</p>}
      </ConsoleDetail>
    );
  }

  const answers = answersOf(q);
  const past = pastAnswersOf(q);
  const advisers = advisersOf(q, board.advisers);
  const notes = notesOf(q);
  const start = (proposal?: LegalEntry) => setAnswering({ words: proposal?.words ?? '', nations: proposal?.nations ?? (q.choices.length === 1 ? q.choices : []), from: proposal ? proposal.by : '', part: false, ...(proposal ? { proposal } : {}) });
  const answerForm = answering ? (
    <AnswerForm
      form={answering}
      set={setAnswering}
      choices={q.choices}
      busy={busy}
      onKeep={() =>
        void act(
          api.answerLegal(id, {
            words: answering.words.trim(),
            nations: answering.nations,
            ...(answering.from.trim() ? { from: answering.from.trim() } : {}),
            ...(answering.part ? { part: true } : {}),
            ...(answering.proposal ? { proposalId: answering.proposal.entryId } : {}),
            ...by,
          }),
          () => setAnswering(null),
        )
      }
      onCancel={() => setAnswering(null)}
    />
  ) : null;

  return (
    <ConsoleDetail openKey={id} title={`${q.id} · ${areaSaid(q.area)}`} onClose={onClose}>
      {said}
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.legal.q.title')}</span>
          <span class={ctag(STATE_TONE[q.state])}>{t(`tower.legal.state.${q.state}`)}</span>
        </div>
        <Asked words={q.q} />
        <Facts
          rows={[
            [t('tower.legal.col.countries'), nationsSaid(q.nations, locale, t)],
            [t('tower.legal.when'), t(`tower.legal.when.${q.when}`)],
            [t('tower.legal.q.moment'), q.moment && <Written words={q.moment} />],
            [t('tower.legal.q.case'), q.case && <Written words={q.case} />],
            [t('tower.legal.q.meanwhile'), q.meanwhile && <Written words={q.meanwhile} />],
            [
              t('tower.legal.q.source'),
              q.source && (
                <>
                  <Written words={q.source} />
                  <span class="chint">{t('tower.legal.q.sourceHint')}</span>
                </>
              ),
            ],
            [t('tower.legal.q.changed'), q.changedAt && t('tower.legal.q.changedBy', { by: q.changedBy ?? '', at: stamp(q.changedAt) })],
          ]}
        />
        {writer ? (
          <div class="twr-panelend">
            {q.state === 'dropped' ? null : (
              <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => onShare(id)}>
                {t('tower.legal.q.share')}
              </button>
            )}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => onEdit(id)}>
              {t('tower.legal.q.edit')}
            </button>
          </div>
        ) : null}
      </section>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.legal.w.title')}</span>
        </div>
        {advisers.length === 0 ? <p class="cons__empty">{t('tower.legal.w.none')}</p> : null}
        {advisers.map((a) => (
          <Thread
            key={a.adviserId}
            q={q}
            adviser={a}
            writer={writer}
            busy={busy}
            taking={answering?.proposal?.adviserId === a.adviserId ? answering.proposal!.entryId : null}
            form={answerForm}
            onTake={start}
            onFile={(e) => void file(e)}
            onDecline={(e, why, then) => void act(api.declineLegalProposal(id, e.entryId, { why, ...by }), then)}
            onRead={() => void act(api.readLegal(id, a.adviserId, { ...by }))}
            onSay={(words, then) => void act(api.sayLegal(id, { words, adviserId: a.adviserId, ...by }), then)}
          />
        ))}
      </section>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.legal.a.title')}</span>
          {past.length ? (
            <PastLink look="console" title={t('tower.legal.a.past')} count={past.length}>
              {past.map((e) => (
                <Answer key={e.entryId} e={e} onFile={(x) => void file(x)} />
              ))}
            </PastLink>
          ) : null}
        </div>
        {answers.length === 0 ? <p class="cons__empty">{t('tower.legal.a.none')}</p> : null}
        {answers.map((e) => (
          <Answer key={e.entryId} e={e} onFile={(x) => void file(x)}>
            {!writer ? null : backing?.entryId === e.entryId ? (
              <WhyForm
                label={t('tower.legal.a.takeBackWhy')}
                value={backing.why}
                set={(why) => setBacking({ entryId: e.entryId, why })}
                act={t('tower.legal.a.takeBack')}
                busy={busy}
                onAct={() => void act(api.takeBackLegalAnswer(id, e.entryId, { why: backing.why.trim(), ...by }), () => setBacking(null))}
                onCancel={() => setBacking(null)}
              />
            ) : (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setBacking({ entryId: e.entryId, why: '' })}>
                {t('tower.legal.a.takeBack')}
              </button>
            )}
          </Answer>
        ))}
        {writer ? (
          answering && !answering.proposal ? (
            answerForm
          ) : (
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || answering !== null} onClick={() => start()}>
                {t('tower.legal.a.record')}
              </button>
            </div>
          )
        ) : null}
        <p class="chint">{t('tower.legal.a.changesNothing')}</p>
        {onRules ? (
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onRules}>
              {t('tower.rules.open')}
            </button>
          </div>
        ) : null}
      </section>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.legal.n.title')}</span>
        </div>
        <p class="chint">{t('tower.legal.n.hint')}</p>
        {notes.map((e) => (
          <div class="twr-said" key={e.entryId}>
            <p class="cfield__label">{t('tower.legal.w.said', { by: e.by, at: stamp(e.at) })}</p>
            <p class="cons__lede twr-words" dir="auto">
              {e.words}
            </p>
          </div>
        ))}
        {writer ? (
          <>
            <label class="cfield">
              <span class="cfield__label">{t('tower.legal.n.new')}</span>
              <textarea class="cinput" data-waits rows={2} maxLength={6000} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
            </label>
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || !note.trim()} onClick={() => void act(api.sayLegal(id, { words: note.trim(), ...by }), () => setNote(''))}>
                {t('tower.legal.n.save')}
              </button>
            </div>
          </>
        ) : null}
      </section>
    </ConsoleDetail>
  );
}

/** The question itself, each of its numbered points on a line of its own. */
function Asked({ words }: { words: string }) {
  const { lead, points } = pointsOf(words);
  return (
    <div class="twr-asked twr-words twr-points" lang="en" dir="auto">
      {lead ? <p>{lead}</p> : null}
      {points.map((p) => (
        <p key={p}>{p}</p>
      ))}
    </div>
  );
}

/** What somebody wrote, with its own line ends; the questions are in English in every language of the console. */
function Written({ words }: { words: string }) {
  return (
    <span class="twr-words" lang="en" dir="auto">
      {words}
    </span>
  );
}

/** One answer: for which countries, the words, on whose word, and who recorded it. */
function Answer({ e, onFile, children }: { e: LegalEntry; onFile: (e: LegalEntry) => void; children?: preact.ComponentChildren }) {
  const t = useT();
  const locale = useLocale();
  return (
    <div class="twr-said">
      <p class="cfield__label">
        {nationsSaid(e.nations ?? [], locale, t)} {e.part ? <span class={ctag('info')}>{t('tower.legal.a.part')}</span> : null}
      </p>
      <p class="cons__lede" dir="auto">
        {e.words}
      </p>
      {e.from ? <p class="chint">{t('tower.legal.a.from', { from: e.from })}</p> : null}
      <p class="chint">{e.at ? t('tower.legal.a.by', { by: e.by, at: stamp(e.at) }) : t('tower.legal.a.book')}</p>
      {e.backAt ? <p class="chint">{t('tower.legal.a.takenBack', { by: e.backBy ?? '', at: stamp(e.backAt), why: e.backWhy ?? '' })}</p> : null}
      <FileButton e={e} onFile={onFile} />
      {children}
    </div>
  );
}

function FileButton({ e, onFile }: { e: LegalEntry; onFile: (e: LegalEntry) => void }) {
  const t = useT();
  return e.file ? (
    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onFile(e)}>
      {t('tower.legal.w.saveFile', { name: e.file.name })}
    </button>
  ) : null;
}

/** Everything said with one adviser about this question, oldest first, and what can be done about it now. */
function Thread({
  q,
  adviser: a,
  writer,
  busy,
  taking,
  form,
  onTake,
  onFile,
  onDecline,
  onRead,
  onSay,
}: {
  q: LegalQuestion;
  adviser: LegalAdviser;
  writer: boolean;
  busy: boolean;
  /** The proposal being taken over: the form stands under it. */
  taking: string | null;
  form: preact.ComponentChildren;
  onTake: (e: LegalEntry) => void;
  onFile: (e: LegalEntry) => void;
  onDecline: (e: LegalEntry, why: string, then: () => void) => void;
  onRead: () => void;
  onSay: (words: string, then: () => void) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [declining, setDeclining] = useState<{ entryId: string; why: string } | null>(null);
  const [words, setWords] = useState('');
  const thread = threadOf(q, a.adviserId);
  return (
    <>
      <h3 class="cons__sub">{adviserSaid(a)}</h3>
      <p class="chint">
        {t(LEVEL_WORDS[a.level])} <span class={ctag(LINK_TONE[a.state])}>{linkLine(a, t)}</span>
      </p>
      {thread.length === 0 ? <p class="chint">{t('tower.legal.w.nothing')}</p> : null}
      {thread.map((e) => (
        <div class="twr-said" key={e.entryId}>
          <p class="cfield__label">{t(e.side === 'staff' ? 'tower.legal.w.us' : 'tower.legal.w.said', { by: e.by, at: stamp(e.at) })}</p>
          {e.kind === 'proposal' ? (
            <p class="chint">
              <span class={ctag(undecided(e) ? 'warn' : 'quiet')}>{t('tower.legal.w.proposal')}</span> {t('tower.legal.w.for', { countries: nationsSaid(e.nations ?? [], locale, t) })}
            </p>
          ) : null}
          <p class="cons__lede" dir="auto">
            {e.words}
          </p>
          <FileButton e={e} onFile={onFile} />
          {e.done?.as === 'taken' ? <p class="chint">{t('tower.legal.w.taken', { by: e.done.by, at: stamp(e.done.at) })}</p> : null}
          {e.done?.as === 'declined' ? <p class="chint">{t('tower.legal.w.declined', { by: e.done.by, at: stamp(e.done.at), why: e.done.why ?? '' })}</p> : null}
          {writer && undecided(e) ? (
            taking === e.entryId ? (
              form
            ) : declining?.entryId === e.entryId ? (
              <WhyForm
                label={t('tower.legal.w.declineWhy', { name: a.name })}
                value={declining.why}
                set={(why) => setDeclining({ entryId: e.entryId, why })}
                act={t('tower.legal.w.declineDo')}
                busy={busy}
                onAct={() => onDecline(e, declining.why.trim(), () => setDeclining(null))}
                onCancel={() => setDeclining(null)}
              />
            ) : (
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => onTake(e)}>
                  {t('tower.legal.w.takeOver')}
                </button>
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setDeclining({ entryId: e.entryId, why: '' })}>
                  {t('tower.legal.w.decline')}
                </button>
              </div>
            )
          ) : null}
        </div>
      ))}
      {writer && thread.some(unread) ? (
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={onRead}>
            {t('tower.legal.w.read')}
          </button>
        </div>
      ) : null}
      {writer && reachable(a, q) ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('tower.legal.w.reply', { name: a.name })}</span>
            <textarea class="cinput" data-waits rows={2} maxLength={6000} value={words} onInput={(e) => setWords(e.currentTarget.value)} />
            <span class="chint">{t('tower.legal.w.replyHint')}</span>
          </label>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || !words.trim()} onClick={() => onSay(words.trim(), () => setWords(''))}>
              {t('tower.legal.w.send')}
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}

/** A reason, before something is undone or turned down. */
function WhyForm({ label, value, set, act, busy, onAct, onCancel }: { label: string; value: string; set: (why: string) => void; act: string; busy: boolean; onAct: () => void; onCancel: () => void }) {
  const t = useT();
  return (
    <div>
      <label class="cfield">
        <span class="cfield__label">{label}</span>
        <textarea class="cinput" rows={2} maxLength={1000} value={value} onInput={(e) => set(e.currentTarget.value)} />
      </label>
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !value.trim()} onClick={onAct}>
          {act}
        </button>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}

/** What we go by from now on: our own words, or an adviser's with our changes in them. */
function AnswerForm({ form, set, choices, busy, onKeep, onCancel }: { form: Answering; set: (form: Answering) => void; choices: string[]; busy: boolean; onKeep: () => void; onCancel: () => void }) {
  const t = useT();
  const locale = useLocale();
  return (
    <div>
      <label class="cfield">
        <span class="cfield__label">{t('tower.legal.a.words')}</span>
        <textarea class="cinput" rows={5} maxLength={6000} value={form.words} onInput={(e) => set({ ...form, words: e.currentTarget.value })} />
      </label>
      <NationTicks label={t('tower.legal.a.for')} choices={choices} chosen={form.nations} set={(nations) => set({ ...form, nations })} said={(c) => nationSaid(c, locale, t)} />
      <label class="cfield">
        <span class="cfield__label">{t('tower.legal.a.onWord')}</span>
        <input class="cinput" maxLength={200} value={form.from} onInput={(e) => set({ ...form, from: e.currentTarget.value })} />
        <span class="chint">{t('tower.legal.a.onWordHint')}</span>
      </label>
      <label class="cfield cfield--check">
        <input type="checkbox" checked={form.part} onChange={(e) => set({ ...form, part: e.currentTarget.checked })} />
        <span>{t('tower.legal.a.partTick')}</span>
      </label>
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !form.words.trim() || !form.nations.length || !form.from.trim()} onClick={onKeep}>
          {t('tower.legal.a.save')}
        </button>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}

/** Countries to tick; every country is ticked alone. */
export function NationTicks({ label, hint, choices, chosen, set, said }: { label: string; hint?: string; choices: readonly string[]; chosen: readonly string[]; set: (nations: string[]) => void; said: (code: string) => string }) {
  return (
    <div class="cfield" role="group" aria-label={label}>
      <span class="cfield__label">{label}</span>
      <div class="twr-ticks">
        {choices.map((c) => (
          <label class="docs__check" key={c}>
            <input type="checkbox" checked={chosen.includes(c)} onChange={(e) => set(tickNation(chosen, c, e.currentTarget.checked))} />
            <span>{said(c)}</span>
          </label>
        ))}
      </div>
      {hint ? <span class="chint">{hint}</span> : null}
    </div>
  );
}
