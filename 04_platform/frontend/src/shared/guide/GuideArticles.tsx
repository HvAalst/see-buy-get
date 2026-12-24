import type { GuideArticle as Article } from './articles';
import { HelpText } from './HelpText';
import { HelpPicture } from './HelpPicture';
import { GuideExtra } from './GuideExtra';
import { Abbreviated } from '../ui/Abbr';
import { Listing } from '../ui/Listing';

/** The apps' help says the trade's short forms in full when they are hovered or tapped. */
const words = (s: string) => <Abbreviated text={s} />;
import './guide.css';

/**
 * HELP ARTICLES INSIDE AN APP — the "Help" sheet signed in, and "Trouble signing in?" before it — drawn one way (the
 * review of 2026-10-23 found two layouts and the browser's own triangles). A row per article that opens in place, with a
 * chevron; inside, the summary, the steps numbered, and every button the reader must find as a chip, as the help centre
 * draws them.
 */
export function GuideArticles({ articles }: { articles: Article[] }) {
  return (
    <Listing rows={articles} words={(a) => [a.title, a.summary]}>
      {(shown) => (
        <div class="guide">
          {shown.map((a) => (
            <GuideArticle key={a.id} article={a} />
          ))}
        </div>
      )}
    </Listing>
  );
}

/** One article's row. `about` is a line under its title: whose help it is in, when it is not this app's (AskBox). */
export function GuideArticle({ article: a, about }: { article: Article; about?: string }) {
  return (
    <details class="guide__item">
      <summary class="guide__t">
        <span>
          {a.title}
          {about ? <span class="ask__about">{about}</span> : null}
        </span>
        <span class="guide__chev" aria-hidden="true" />
      </summary>
      <div class="guide__body">
        <p class="guide__s">
          <HelpText text={a.summary} renderText={words} />
        </p>
        {a.picture ? <HelpPicture kind={a.picture.kind} caption={a.picture.caption} /> : null}
        {/* 2026-12-10 (round 17) — what the front page carried, as the public site's page shows it (GuideExtra.tsx). */}
        <GuideExtra id={a.id} />
        {a.steps?.length ? (
          <ol class="guide__steps">
            {a.steps.map((step) => (
              <li key={step}>
                {/* One element for the sentence: the li is a grid (badge | words), and every chip would be a cell. */}
                <span>
                  <HelpText text={step} renderText={words} />
                </span>
              </li>
            ))}
          </ol>
        ) : null}
        {a.notes?.map((note) => (
          <p key={note} class="guide__p">
            <HelpText text={note} renderText={words} />
          </p>
        ))}
      </div>
    </details>
  );
}
