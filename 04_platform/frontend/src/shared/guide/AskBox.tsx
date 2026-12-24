import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, ErrorNote, Icon } from '../ui';
import { useT } from '../i18n';
import type { SbgError } from '../../lib/sbg';
import { frontDoorUrl } from '../frontDoor';
import { lessonHref } from '../learn/learn';
import { Abbreviated } from '../ui/Abbr';
import { GUIDE_APPS, articleById, type GuideApp, type GuideArticle, type PublicApp } from './articles';
import { answerParts, contactHash, publicAsk, type AskDoors, type AskPageLink, type AskView } from './ask';
import { GuideArticle as ArticleRow } from './GuideArticles';
import { HelpText } from './HelpText';
import './guide.css';

const words = (s: string) => <Abbreviated text={s} />;
const QUESTION_MOST = 400;

/**
 * 2026-12-24 — ASK A QUESTION, at the top of every help (the owner: "ai to answer questions based on the help, training and directory pages …
 * It doesn't make up things but it records the questions that it didn't have an answer for").
 *
 * One field and one button. An answer says that AI wrote it and stands above the pages it is from, each opening where it is; where nothing was
 * written the closest pages stand alone; and what our pages do not answer is said to be so, with the way to a person beside it. The question
 * goes out without who asks it (ask.ts).
 */
export function AskBox({ app, doors, articles, site, first }: {
  app: GuideApp;
  /** The console's own: asked as staff, answered from the staff's help. */
  doors?: AskDoors;
  /** The console's own articles, with the staff's lines in place. */
  articles?: GuideArticle[];
  /** On the public site: where an article and "Write to us" are, and the look its own buttons have. */
  site?: { pageHref: (id: string) => string; contactHref: string; button: string };
  /** A question to ask as it opens. */
  first?: string;
}) {
  const t = useT();
  const own = useMemo(() => doors ?? (app === 'console' ? null : publicAsk(app)), [doors, app]);
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<AskView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [helped, setHelped] = useState<boolean | null>(null);
  const turn = useRef(0);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || !own) return;
    const mine = ++turn.current;
    setAsked(q);
    setBusy(true);
    setView(null);
    setError(null);
    setHelped(null);
    const r = await own.ask(q);
    if (mine !== turn.current) return;
    setBusy(false);
    if (r.error || !r.data) setError(r.error);
    else setView(r.data);
  };
  useEffect(() => {
    if (!first?.trim()) return;
    setTyped(first);
    void ask(first);
  }, [first]);
  const say = (yes: boolean) => {
    setHelped(yes);
    if (view) void own?.helped(view.askId, yes);
  };
  if (!own) return null;

  const contact =
    app === 'console' ? null : (
      <a class="btn btn--link ask__contact" href={`${site ? site.contactHref : `${frontDoorUrl()}help/contact/?from=${app}`}${contactHash(asked)}`} {...(site ? {} : { target: '_blank', rel: 'noopener' })}>
        <Icon name="chat" size={20} class="btn__ic" />
        <span>{t('help.ui.stuckCta')}</span>
      </a>
    );

  return (
    <section class="ask">
      <h3 class="ask__h">{t('help.ui.ask.title')}</h3>
      <form
        class="ask__form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void ask(typed);
        }}
      >
        <textarea
          class={`${app === 'console' ? 'ctextarea' : 'input'} ask__field`}
          rows={2}
          maxLength={QUESTION_MOST}
          enterkeyhint="send"
          value={typed}
          placeholder={t('help.ui.ask.placeholder')}
          aria-label={t('help.ui.ask.label')}
          aria-describedby="ask-hint"
          onInput={(e) => setTyped(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
            e.preventDefault();
            if (!busy) void ask(typed);
          }}
        />
        <p class="ask__hint" id="ask-hint">
          {t('help.ui.ask.hint')}
        </p>
        {site ? (
          <button type="submit" class={site.button} disabled={busy || !typed.trim()} aria-busy={busy}>
            {busy ? <span class="btn__spin" aria-hidden="true" /> : null}
            {t('help.ui.ask.button')}
          </button>
        ) : (
          <Button type="submit" busy={busy} disabled={!typed.trim()} chevron={false}>
            {t('help.ui.ask.button')}
          </Button>
        )}
      </form>

      <div aria-live="polite">
        {busy ? <p class="ask__hint">{t('help.ui.ask.asking')}</p> : null}
        {error ? <ErrorNote error={error} /> : null}
        {view ? (
          <div class="ask__found">
            {view.answer ? (
              <div class="ask__answer">
                <h4 class="ask__h">{t('help.ui.ask.answer')}</h4>
                {answerParts(view.answer).map((part, i) =>
                  part.kind === 'words' ? (
                    <p key={i} dir="auto">
                      <HelpText text={part.text} renderText={words} />
                    </p>
                  ) : (
                    <ol key={i} class="guide__steps" dir="auto">
                      {part.steps.map((step) => (
                        <li key={step}>
                          <span>
                            <HelpText text={step} renderText={words} />
                          </span>
                        </li>
                      ))}
                    </ol>
                  ),
                )}
                <p class="ask__hint">{t('help.ui.ask.byAi')}</p>
              </div>
            ) : null}
            {view.outcome === 'none' ? (
              <div class="ask__answer">
                <h4 class="ask__h">{t('help.ui.ask.noneTitle')}</h4>
                <p>{t('help.ui.ask.noneBody')}</p>
                {contact}
              </div>
            ) : null}
            {view.pages.length ? (
              <>
                <h4 class="ask__h">{t(view.outcome === 'answer' ? 'help.ui.ask.from' : 'help.ui.ask.closest')}</h4>
                <div class="guide ask__pages">
                  {view.pages.map((p) => (
                    <Page key={p.id} page={p} app={app} articles={articles} site={site} />
                  ))}
                </div>
              </>
            ) : null}
            {view.outcome === 'none' ? null : helped === null ? (
              <div class="ask__did">
                <p>{t('help.ui.ask.helped')}</p>
                <div class="ask__yesno">
                  <Button variant="outline" full={false} icon="check" onClick={() => say(true)}>
                    {t('common.yes')}
                  </Button>
                  <Button variant="outline" full={false} icon="close" onClick={() => say(false)}>
                    {t('common.no')}
                  </Button>
                </div>
              </div>
            ) : (
              <div class="ask__did">
                <p>{t(helped ? 'help.ui.ask.thanks' : 'help.ui.ask.kept')}</p>
                {helped ? null : contact}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** One page under an answer: an article opens in its place; a lesson, a country's firms and the site's articles are links. */
function Page({ page, app, articles, site }: { page: AskPageLink; app: GuideApp; articles?: GuideArticle[]; site?: { pageHref: (id: string) => string } }) {
  const t = useT();
  const door = frontDoorUrl();
  if (page.kind === 'lesson' && page.lesson) return <Link href={lessonHref(page.lesson, false)} icon="paper" title={page.title} about={t('help.ui.ask.isLesson')} />;
  if (page.href) {
    const href = site ? page.href : `${door}${page.href.replace(/^\//, '')}`;
    return <Link href={href} icon="globe" title={page.title} about={page.kind === 'firms' ? t('help.ui.ask.isDirectory') : undefined} away={!site} />;
  }
  // Another app's page says whose help it is in: what it tells to tap is not on this screen.
  const others = page.apps.filter((x): x is PublicApp => x in GUIDE_APPS && x !== 'home');
  const whose = others.length && !page.apps.includes(app) ? t('help.ui.ask.inHelpOf', { apps: others.map((x) => t(GUIDE_APPS[x])).join(', ') }) : undefined;
  if (site) return page.site ? <Link href={site.pageHref(page.id)} icon="help" title={page.title} /> : <Line title={page.title} about={whose} />;
  const a = articles?.find((x) => x.id === page.id) ?? articleById(page.id, t);
  // The server may know a page this copy of the app does not have yet.
  return a ? <ArticleRow article={a} about={whose} /> : <Line title={page.title} about={whose} />;
}

function Link({ href, icon, title, about, away }: { href: string; icon: 'paper' | 'globe' | 'help'; title: string; about?: string; away?: boolean }) {
  return (
    <a class="ask__page" href={href} {...(away ? { target: '_blank', rel: 'noopener' } : {})}>
      <Icon name={icon} size={20} class="ask__pageic" />
      <span>
        <b>{title}</b>
        {about ? <span class="ask__about">{about}</span> : null}
      </span>
      <Icon name="chevronRight" size={18} class="ask__pageic" />
    </a>
  );
}

function Line({ title, about }: { title: string; about?: string }) {
  return (
    <p class="ask__page">
      <Icon name="paper" size={20} class="ask__pageic" />
      <span>
        <b>{title}</b>
        {about ? <span class="ask__about">{about}</span> : null}
      </span>
    </p>
  );
}
