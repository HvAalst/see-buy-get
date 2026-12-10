import { useT } from '../../../shared/i18n';
import { ARTICLE_EXTRAS } from '../../../shared/guide/articles';
import { FREIGHT_BOXES, FREIGHT_WAYS, GROW_WAYS, NOTE_BOXES } from '../../../shared/guide/extras';

export { EXTRA_ANCHOR } from '../../../shared/guide/extras';

/**
 * 2026-12-10 — WHAT THE FRONT PAGE CARRIED, NOW ON A HELP PAGE (the owner: "What do you recommend for the many lines of
 * text towards the bottom of the homepage? … it's a bit of much scrolling now"). Built into the page's HTML at build
 * time like the rest of the article, so a search engine and an AI assistant still read it; its words are the article's
 * own (ARTICLE_EXTRAS, articles.ts), fetched with the help, and its shape is shared with every app's help sheet
 * (shared/guide/extras.ts; GuideExtra.tsx draws it in the apps' face).
 *
 *  - The electronic note's page: a consignment note nobody retypes — the boxes filled from what happened, an example of
 *    the note, and its three ways: the Business app, checking a note, finding a clearing agent. Each a real address.
 *  - Signing up's page: how it works for everyone who helps it grow — where a SeeBuyGet company runs, and where SeeBuyGet
 *    only matches. The front page's "Who earns what" leads to this page.
 */
export function HelpExtra({ id }: { id: string }) {
  if (!ARTICLE_EXTRAS[id]) return null;
  if (id === 'electronic-note') return <FreightExample />;
  if (id === 'sign-up') return <WhereYouJoin />;
  return null;
}

function FreightExample() {
  const t = useT();
  return (
    <section class="hc__extra" id="freight" aria-labelledby="hc-freight">
      <h2 id="hc-freight">{t('help.electronic-note.freightTitle')}</h2>
      <p>{t('help.electronic-note.freightLede')}</p>
      <ul class="hc__boxes">
        {FREIGHT_BOXES.map(([n, title, body]) => (
          <li key={n}>
            <span class="hc__boxn">{n}</span>
            <span>
              <b>{t(title)}</b>
              <span>{t(body)}</span>
            </span>
          </li>
        ))}
      </ul>
      <div class="hc__cmr" role="group" aria-label={t('help.electronic-note.cmrAria')}>
        {NOTE_BOXES.map((b) => (
          <div key={b.n} class={`hc__cmrbox${b.wide ? ' hc__cmrbox--wide' : ''}`}>
            <span class="hc__cmrn">
              <b>{b.n}</b>
              {t(b.label)}
            </span>
            <span class={b.hand ? 'hc__hand' : undefined}>
              {b.photo ? <span class="hc__photo" aria-hidden="true" /> : null}
              {t(b.value)}
            </span>
          </div>
        ))}
      </div>
      <div class="hc__extraways">
        {FREIGHT_WAYS.map(([href, word], i) => (
          <a key={href} class={i === 0 ? 'pbtn pbtn--primary' : 'pbtn'} href={href}>
            {t(word)}
          </a>
        ))}
      </div>
    </section>
  );
}

function WhereYouJoin() {
  const t = useT();
  return (
    <section class="hc__extra" id="grow" aria-labelledby="hc-grow">
      <h2 id="hc-grow">{t('help.sign-up.growTitle')}</h2>
      <p>{t('help.sign-up.growLede')}</p>
      <div class="hc__ways">
        {GROW_WAYS.map((w) => (
          <div key={w.title} class={w.match ? 'hc__way hc__way--match' : 'hc__way'}>
            <h3>{t(w.title)}</h3>
            <p>{t(w.body)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
