import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import { triggerDownloadBlob } from '../../../shared/download';
import { addEnglish, formatDate, useLocale, useT, wordsOf, type MessageKey } from '../../../shared/i18n';
import { enAdvice } from '../../../shared/i18n/catalogs/en.advice';
import { areaWord, pointsOf } from '../../../shared/legalWords';
import { paperForUpload } from '../../../shared/media';
import { uploadHint } from '../../../shared/upload';
import { CodeBoxes, Icon, Listing } from '../../../shared/ui';
import { Choice } from '../../../shared/ui/Choice';
import { refusalSentence, uploadFailureSentence } from '../../../shared/ui/ErrorNote';
import {
  ADDRESS_KEPT_DAYS,
  ADVICE_SHOWS,
  EVERY_NATION,
  SESSION_DAYS,
  adviceAt,
  adviceCode,
  adviceFile,
  adviceHash,
  adviseOn,
  dropDrafts,
  dropSession,
  enterAdvice,
  heldDraft,
  heldSession,
  keepDraft,
  keepSession,
  lookAt,
  nationsFirst,
  openAdvice,
  readAdvice,
  sendAdviceCode,
  showOf,
  shutOut,
  tickOne,
  type Advice,
  type AdviceEntry,
  type AdviceLink,
  type AdviceQuestion,
  type AdviceShow,
  type Draft,
} from '../advice';
import { PRIVACY_PATH } from '../pages';
import '../pages.css';
import './advice.css';

// The page's words come with its code, never in the front page's first download.
addEnglish(enAdvice);
wordsOf('advice');

/**
 * 2026-12-30 — THE PAGE OF A LEGAL ADVISER (the owner: "Legal should be run from within the console and staff grants access to the
 * information, to view / to give comments / to collaborate. Access is by sharing an invitation link with legal advisors for specific
 * questions"). Opened from the link staff made in the console (apps/tower LegalScreen.tsx).
 *
 * The link alone shows for whom it is and how many questions there are; a code to the address staff wrote down opens them. Then a list, and
 * one question at a time: what is asked, when it comes up, an example, what we do until then, what we go by today, what was written between
 * us, and the box to write in — a remark, or an answer with its countries and a document, as far as the link allows. A lawyer reads this
 * between other work: what was typed is kept until the window is closed, and Back goes from a question to the list.
 *
 * The page is built with nothing in it and is kept out of search engines (prerender.tsx). A visit to it is not counted (shared/visits.ts).
 */
type Phase = { at: 'start' } | { at: 'ask'; wrong?: string } | { at: 'door'; code: string; link: AdviceLink; wrong?: string } | { at: 'inside'; code: string; session: string; view: Advice };

const MAY: Record<Advice['level'], MessageKey> = { view: 'advice.may.view', comment: 'advice.may.comment', collaborate: 'advice.may.collaborate' };
const SHOW: Record<AdviceShow, MessageKey> = { todo: 'advice.todo', done: 'advice.done', watch: 'advice.watch' };

export function AdviceScreen() {
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ at: 'start' });
  const [question, setQuestion] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const code = useRef<string | null>(null);

  const look = useCallback(async (given: string, wrong?: string) => {
    code.current = given;
    setBusy(true);
    const r = await lookAt(given);
    const session = heldSession(given);
    const inside = r.data?.inside && session ? await readAdvice(given, session) : null;
    setBusy(false);
    if (code.current !== given) return;
    if (r.error) {
      setTyped(adviceHash(given).slice(1));
      return setPhase({ at: 'ask', wrong: refusalSentence(r.error) });
    }
    if (inside?.data && session) return setPhase({ at: 'inside', code: given, session, view: inside.data });
    setPhase({ at: 'door', code: given, link: r.data, ...(wrong ? { wrong } : inside?.error ? { wrong: refusalSentence(inside.error) } : {}) });
  }, []);

  // The address says which link and which question: opened from an email, loaded again, or gone back to.
  useEffect(() => {
    const follow = () => {
      const at = adviceAt(location.hash);
      setQuestion(at.question);
      if (at.code && at.code !== code.current) void look(at.code);
      else if (!at.code && !code.current) setPhase({ at: 'ask' });
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [look]);

  /** A code is asked for again: the seven days are over, or staff withdrew the link while it was open here. */
  const again = (given: string, e: SbgError) => {
    dropSession(given);
    void look(given, refusalSentence(e));
  };

  if (phase.at === 'inside') {
    const one = question ? phase.view.questions.find((q) => q.id === question) : undefined;
    const take = (q: AdviceQuestion) => setPhase((p) => (p.at === 'inside' ? { ...p, view: { ...p.view, questions: p.view.questions.map((x) => (x.id === q.id ? q : x)) } } : p));
    return one ? (
      <Question key={one.id} code={phase.code} session={phase.session} view={phase.view} q={one} onRead={take} onAgain={(e) => again(phase.code, e)} />
    ) : (
      <Questions
        code={phase.code}
        view={phase.view}
        onLeave={() => {
          dropSession(phase.code);
          dropDrafts();
          void look(phase.code);
        }}
      />
    );
  }
  if (phase.at === 'door') return <Door code={phase.code} link={phase.link} wrong={phase.wrong} onIn={() => void look(phase.code)} />;

  const given = adviceCode(typed);
  return (
    <article class="land pg adv">
      <header class="pg__head">
        <h1 class="land__title">{t('advice.title')}</h1>
        <p class="land__lede" role="status">
          {t(phase.at === 'start' ? 'advice.reading' : 'advice.lede')}
        </p>
      </header>
      {phase.at === 'ask' ? (
        <form
          class="adv__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!given || busy) return;
            history.replaceState(history.state, '', `${location.pathname}${location.search}${adviceHash(given)}`);
            void look(given);
          }}
        >
          {phase.wrong ? <Said alert>{phase.wrong}</Said> : null}
          <label class="land__tracklabel" for="adv-link">
            {t('advice.link')}
          </label>
          <div class="land__trackrow">
            <input id="adv-link" class="input adv__code" maxLength={300} autocomplete="off" spellcheck={false} placeholder="ABCDE-FGHJK" value={typed} onInput={(e) => setTyped(e.currentTarget.value)} />
            <button type="submit" class="btn btn--primary land__trackgo" disabled={!given || busy}>
              {t('advice.open')}
            </button>
          </div>
        </form>
      ) : null}
    </article>
  );
}

function Said({ children, alert }: { children: preact.ComponentChildren; alert?: boolean }) {
  return (
    <p class="adv__said" role={alert ? 'alert' : 'status'}>
      {children}
    </p>
  );
}

function Confidential() {
  const t = useT();
  return (
    <p class="adv__box">
      <Icon name="lock" size={20} />
      <span>
        <b>{t('advice.confidential')}.</b> {t('advice.confidentialNote')}
      </span>
    </p>
  );
}

/** What we keep about whoever reads this: said before the code is asked for, and again under the questions. */
function Keep() {
  const t = useT();
  return (
    <section class="land__sec">
      <h2 class="land__h2">{t('advice.keep')}</h2>
      <p class="land__p">{t('advice.keepMany', { days: ADDRESS_KEPT_DAYS, week: SESSION_DAYS })}</p>
      <p class="pg__links">
        <a class="land__link" href={PRIVACY_PATH}>
          {t('front.foot.data')}
          <Icon name="chevronRight" size={18} />
        </a>
      </p>
    </section>
  );
}

/** The link, before the code: for whom, how many questions, until when. Never a question. */
function Door({ code, link, wrong, onIn }: { code: string; link: AdviceLink; wrong?: string; onIn: () => void }) {
  const t = useT();
  const [sent, setSent] = useState(false);
  const [issued, setIssued] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(wrong ?? null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const day = formatDate(link.until);

  const send = async () => {
    setBusy(true);
    const r = await sendAdviceCode(code);
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    setOtp('');
    setIssued(r.data?.code ?? null);
    setSent(true);
  };
  const enter = async () => {
    setBusy(true);
    const r = await enterAdvice(code, otp);
    if (r.error || !r.data) {
      setBusy(false);
      return setError(r.error ? refusalSentence(r.error) : null);
    }
    keepSession(code, r.data);
    onIn();
  };

  return (
    <article class="land pg adv">
      <header class="pg__head">
        <h1 class="land__title" ref={title} tabIndex={-1}>
          {t('advice.title')}
        </h1>
        <p class="adv__who">{t('advice.for', { name: link.firm ? `${link.name}, ${link.firm}` : link.name })}</p>
        {link.state === 'open' ? <p class="land__lede">{t('advice.asks', { n: link.questions })}</p> : null}
      </header>
      {link.state !== 'open' ? (
        <Said>
          <b>{link.state === 'withdrawn' ? t('advice.withdrawn') : t('advice.ended', { date: day })}</b> {t('advice.overNote')}
        </Said>
      ) : (
        <>
          <Confidential />
          <div class="adv__form">
            {error ? <Said alert>{error}</Said> : null}
            {sent ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (otp.length === 6 && !busy) void enter();
                }}
              >
                <p class="land__p" role="status">
                  {t('advice.sent', { email: link.email })}
                </p>
                <label class="land__tracklabel adv__label" for="adv-otp">
                  {t('advice.code')}
                </label>
                <CodeBoxes id="adv-otp" length={6} label={t('advice.code')} value={otp} onInput={setOtp} disabled={busy} />
                {issued ? <p class="land__fine">{t('advice.sandbox', { code: issued })}</p> : null}
                <div class="adv__acts">
                  <button type="submit" class="btn btn--primary land__primary" disabled={busy || otp.length !== 6}>
                    {t('advice.enter')}
                  </button>
                  <button type="button" class="adv__quiet" disabled={busy} onClick={() => void send()}>
                    <Icon name="refresh" size={18} />
                    {t('advice.again')}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p class="land__p">{t('advice.why', { email: link.email })}</p>
                <div class="adv__acts">
                  <button type="button" class="btn btn--primary land__primary" disabled={busy} onClick={() => void send()}>
                    {t('advice.sendCode')}
                  </button>
                </div>
              </>
            )}
            <p class="land__fine">{t('advice.until', { date: day })}</p>
          </div>
          <Keep />
        </>
      )}
    </article>
  );
}

const wroteSelf = (q: AdviceQuestion) => q.entries.some((e) => e.mine);

/** The questions, those without an answer first; what we wrote since they were here is said on the row. */
function Questions({ code, view, onLeave }: { code: string; view: Advice; onLeave: () => void }) {
  const t = useT();
  const locale = useLocale();
  const shows = ADVICE_SHOWS.map((show) => ({ show, n: view.questions.filter((q) => showOf(q) === show).length })).filter((s) => s.n > 0);
  const [picked, setPicked] = useState<AdviceShow | null>(null);
  const show = shows.find((s) => s.show === picked)?.show ?? shows[0]?.show ?? 'todo';
  const rows = view.questions.filter((q) => showOf(q) === show);
  const area = (key: string) => areaWord(key, view.areas.find((a) => a.key === key)?.title, t);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <article class="land pg adv">
      <header class="pg__head">
        <h1 class="land__title" ref={title} tabIndex={-1}>
          {t('advice.title')}
        </h1>
        <p class="adv__who">{t('advice.for', { name: view.firm ? `${view.name}, ${view.firm}` : view.name })}</p>
        <p class="land__lede">
          {t(MAY[view.level])} {t('advice.until', { date: formatDate(view.until) })}
        </p>
      </header>
      <Confidential />
      {shows.length > 1 ? (
        <div class="adv__shows">
          <Choice id="adv-show" label={t('advice.which')} labelHidden as="chips" value={show} onChange={(v) => setPicked(v as AdviceShow)} options={shows.map((s) => ({ value: s.show, label: t(SHOW[s.show], { n: s.n }) }))} />
        </div>
      ) : null}
      {locale === 'en' ? null : <p class="land__fine">{t('advice.english')}</p>}
      {rows.length ? (
        <Listing rows={rows} words={(q) => [q.id, q.q, area(q.area), q.moment]} pageSize={20}>
          {(shown) => (
            <ul class="adv__list">
              {shown.map((q) => {
                const news = q.fresh ? t('advice.new') : !q.read ? t('advice.unopened') : wroteSelf(q) ? t('advice.wrote') : '';
                return (
                  <li key={q.id}>
                    <a class="adv__row" href={adviceHash(code, q.id)}>
                      <b class="adv__n">{q.id}</b>
                      <span class="adv__rowt">
                        <span lang="en" dir="auto">
                          {short(q.q)}
                        </span>
                        <span class="adv__sub">
                          {area(q.area)}
                          {news ? (
                            <>
                              {' · '}
                              <b>{news}</b>
                            </>
                          ) : null}
                        </span>
                      </span>
                      <Icon name="chevronRight" size={20} />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </Listing>
      ) : (
        <p class="land__p">{t('advice.none')}</p>
      )}
      <Keep />
      <p class="pg__links">
        <button type="button" class="adv__quiet" onClick={onLeave}>
          <Icon name="lock" size={18} />
          {t('advice.leave')}
        </button>
      </p>
      <p class="land__fine">{t('advice.leaveNote')}</p>
    </article>
  );
}

/** The first words of a question, for its row. */
function short(text: string, most = 170): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= most) return line;
  const cut = line.slice(0, most);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), most - 30))}…`;
}

function Question({ code, session, view, q, onRead, onAgain }: { code: string; session: string; view: Advice; q: AdviceQuestion; onRead: (q: AdviceQuestion) => void; onAgain: (e: SbgError) => void }) {
  const t = useT();
  const locale = useLocale();
  const [error, setError] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const said = (codes: readonly string[]) => codes.map((c) => (c === EVERY_NATION ? t('advice.everyCountry') : countryNameIn(c, locale))).join(', ');

  // Opened: the server knows it was read, and gives what was written since the list was fetched.
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    let here = true;
    void openAdvice(code, session, q.id).then((r) => {
      if (!here) return;
      if (r.data) onRead(r.data);
      else if (r.error && shutOut(r.error)) onAgain(r.error);
      else if (r.error) setError(refusalSentence(r.error));
    });
    return () => {
      here = false;
    };
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (e: AdviceEntry) => {
    const r = await adviceFile(code, session, e.entryId);
    if (r.data) triggerDownloadBlob(e.file?.name ?? 'document', r.data);
    setError(r.data ? null : t('advice.fileFailed'));
  };
  const facts: Array<[string, string | undefined, boolean]> = [
    [t('advice.about'), areaWord(q.area, view.areas.find((a) => a.key === q.area)?.title, t), false],
    [t('advice.countries'), said(q.nations), false],
    [t('advice.when'), t(`advice.when.${q.when}` as MessageKey), false],
    [t('advice.moment'), q.moment, true],
    [t('advice.case'), q.case, true],
    [t('advice.meanwhile'), q.meanwhile, true],
  ];
  const { lead, points } = pointsOf(q.q);
  return (
    <article class="land pg adv">
      <p class="adv__back">
        <a class="land__link" href={adviceHash(code)}>
          <Icon name="chevronLeft" size={18} />
          {t('advice.back')}
        </a>
      </p>
      <header class="pg__head">
        <h1 class="adv__q" ref={title} tabIndex={-1}>
          <span class="adv__n">{q.id}</span> <span lang="en" dir="auto">
            {lead || points[0]}
          </span>
        </h1>
        {points.length ? (
          <ul class="adv__points" lang="en">
            {(lead ? points : points.slice(1)).map((p) => (
              <li key={p}>
                <span dir="auto">{p}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </header>
      {error ? <Said alert>{error}</Said> : null}
      <dl class="adv__facts">
        {facts.map(([head, words, english]) =>
          words ? (
            <div key={head}>
              <dt>{head}</dt>
              <dd>{english ? <span lang="en" dir="auto">{words}</span> : words}</dd>
            </div>
          ) : null,
        )}
      </dl>

      <section class="land__sec">
        <h2 class="land__h2">{t('advice.answer')}</h2>
        {q.answers.length ? (
          q.answers.map((a) => (
            <div class="adv__entry" key={`${a.nations.join()}${a.at ?? ''}${a.words.slice(0, 20)}`}>
              <p class="adv__sub">
                <b>{t('advice.forCountries', { countries: said(a.nations) })}</b>
              </p>
              <p class="adv__words">
                <span dir="auto">{a.words}</span>
              </p>
              {a.part ? <p class="adv__sub">{t('advice.part')}</p> : null}
            </div>
          ))
        ) : (
          <p class="land__p">{t('advice.noAnswer')}</p>
        )}
      </section>

      {q.entries.length ? (
        <section class="land__sec">
          <h2 class="land__h2">{t('advice.thread')}</h2>
          {q.entries.map((e) => (
            <Entry key={e.entryId} e={e} said={said} onSave={() => void save(e)} />
          ))}
        </section>
      ) : null}

      <section class="land__sec">
        <h2 class="land__h2">{t('advice.write')}</h2>
        {view.level === 'view' ? <p class="land__p">{t('advice.viewOnly')}</p> : <Write code={code} session={session} view={view} q={q} said={said} onRead={onRead} onAgain={onAgain} />}
      </section>
    </article>
  );
}

function Entry({ e, said, onSave }: { e: AdviceEntry; said: (codes: readonly string[]) => string; onSave: () => void }) {
  const t = useT();
  const at = formatDate(e.at, { dateStyle: 'medium', timeStyle: 'short' });
  const proposed = e.kind === 'proposal';
  return (
    <div class={`adv__entry${e.mine ? ' adv__entry--mine' : ''}`}>
      <p class="adv__sub">
        {proposed ? (
          <>
            <b>{t('advice.proposed')}</b>
            {' · '}
          </>
        ) : null}
        {t(e.mine ? 'advice.mine' : 'advice.ours', { at })}
      </p>
      {e.nations?.length ? <p class="adv__sub">{t('advice.forCountries', { countries: said(e.nations) })}</p> : null}
      <p class="adv__words">
        <span dir="auto">{e.words}</span>
      </p>
      {e.file ? (
        <button type="button" class="adv__quiet" onClick={onSave}>
          <Icon name="paper" size={18} />
          {t('advice.saveFile', { name: e.file.name })}
        </button>
      ) : null}
      {proposed ? (
        <p class="adv__became">
          <Icon name={e.became === 'taken' ? 'check' : e.became === 'declined' ? 'close' : 'clock'} size={18} />
          <span>{e.became === 'taken' ? t('advice.taken') : e.became === 'declined' ? t('advice.declined', { why: e.why ?? '' }) : t('advice.undecided')}</span>
        </p>
      ) : null}
    </div>
  );
}

function Write({ code, session, view, q, said, onRead, onAgain }: { code: string; session: string; view: Advice; q: AdviceQuestion; said: (codes: readonly string[]) => string; onRead: (q: AdviceQuestion) => void; onAgain: (e: SbgError) => void }) {
  const t = useT();
  const proposes = view.level === 'collaborate';
  const blank: Draft = { kind: proposes ? 'proposal' : 'remark', words: '', nations: nationsFirst(q, view.nations) };
  const [form, setForm] = useState<Draft>(() => heldDraft(code, q.id) ?? blank);
  const [file, setFile] = useState<{ dataUrl: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Draft['kind'] | null>(null);
  const kind = proposes ? form.kind : 'remark';
  const change = (next: Partial<Draft>) => {
    const now = { ...form, ...next };
    setForm(now);
    setSent(null);
    keepDraft(code, q.id, now);
  };

  const pick = async (input: HTMLInputElement) => {
    const chosen = input.files?.[0];
    // Cleared at once, so that the same file chosen again still counts as a choice.
    input.value = '';
    if (!chosen) return;
    setBusy(true);
    try {
      setFile({ dataUrl: await paperForUpload(chosen), name: chosen.name });
      setError(null);
    } catch (e) {
      setError(uploadFailureSentence(e));
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    setBusy(true);
    const r = await adviseOn(code, session, { questionId: q.id, words: form.words.trim(), ...(kind === 'proposal' ? { nations: form.nations } : {}), ...(kind === 'proposal' && file ? { file: file.dataUrl, fileName: file.name } : {}) });
    setBusy(false);
    // What was typed stays until it has arrived; asked for a code again, it is given back after it.
    if (r.error && shutOut(r.error)) return onAgain(r.error);
    if (r.error || !r.data) return setError(r.error ? refusalSentence(r.error) : null);
    keepDraft(code, q.id, null);
    setForm(blank);
    setFile(null);
    setError(null);
    setSent(kind);
    onRead(r.data);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void send();
      }}
    >
      {proposes ? (
        <Choice
          id="adv-kind"
          label={t('advice.kind')}
          as="chips"
          value={kind}
          onChange={(v) => change({ kind: v as Draft['kind'] })}
          disabled={busy}
          options={[
            { value: 'proposal', label: t('advice.proposal') },
            { value: 'remark', label: t('advice.remark') },
          ]}
        />
      ) : null}
      <label class="land__tracklabel adv__label" for="adv-words">
        {t(kind === 'proposal' ? 'advice.proposalWords' : 'advice.remarkWords')}
      </label>
      <textarea id="adv-words" dir="auto" class="input adv__area" rows={kind === 'proposal' ? 8 : 4} maxLength={6000} value={form.words} disabled={busy} onInput={(e) => change({ words: e.currentTarget.value })} />
      {kind === 'proposal' ? (
        <>
          <p class="land__fine">{t('advice.proposalHint')}</p>
          <fieldset class="adv__for">
            <legend class="land__tracklabel">{t('advice.proposalFor')}</legend>
            {q.choices.map((c) => (
              <label class="adv__tick" key={c}>
                <input type="checkbox" checked={form.nations.includes(c)} disabled={busy} onChange={(e) => change({ nations: tickOne(form.nations, c, e.currentTarget.checked) })} />
                <span>{said([c])}</span>
              </label>
            ))}
          </fieldset>
          {file ? (
            <p class="adv__file">
              <Icon name="paper" size={18} />
              <span>{file.name}</span>
              <button type="button" class="adv__quiet" disabled={busy} onClick={() => setFile(null)}>
                <Icon name="close" size={18} />
                {t('advice.dropFile')}
              </button>
            </p>
          ) : (
            <p class="adv__file">
              <label class="adv__quiet">
                <Icon name="paper" size={18} />
                <span>{t('advice.addFile')}</span>
                <input type="file" data-upload="document" class="adv__pick" accept="application/pdf,image/*" disabled={busy} aria-label={t('advice.addFile')} onChange={(e) => void pick(e.currentTarget)} />
              </label>
              <span class="land__fine">{uploadHint('document')}</span>
            </p>
          )}
        </>
      ) : null}
      {error ? <Said alert>{error}</Said> : null}
      <div class="adv__acts">
        <button type="submit" class="btn btn--primary land__primary" disabled={busy || !form.words.trim() || (kind === 'proposal' && !form.nations.length)}>
          {t(kind === 'proposal' ? 'advice.sendProposal' : 'advice.sendRemark')}
        </button>
      </div>
      {sent ? (
        <p class="adv__became" role="status">
          <Icon name="check" size={18} />
          <span>{t(sent === 'proposal' ? 'advice.sentProposal' : 'advice.sentRemark')}</span>
        </p>
      ) : null}
    </form>
  );
}
