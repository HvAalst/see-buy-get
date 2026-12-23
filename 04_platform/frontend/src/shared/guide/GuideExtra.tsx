import { useT } from '../i18n';
import { ARTICLE_EXTRAS } from './articles';
import { FREIGHT_BOXES, FREIGHT_WAYS, GROW_WAYS, NOTE_BOXES } from './extras';
import { Icon } from '../ui/Icon';
import './guide.css';

/**
 * 2026-12-10 (round 17) — WHAT THE FRONT PAGE CARRIED, IN EVERY APP'S HELP TOO: the electronic note's article shows a
 * consignment note nobody retypes — its boxes, an example, its three ways — and signing up's shows how it works for
 * everyone who helps it grow, wherever the shared help shows them (the Shop, Hub, Driver, Fleet, Store and Business apps,
 * "Trouble signing in?", the front door's joining help). The same shape and words as the public site's page
 * (extras.ts; apps/home/screens/HelpExtra.tsx draws the site's face), in the apps' own: the guide's card and the shared
 * buttons.
 *
 * Its three ways lead out of the app — the Business app, the front door's note check and its clearing agents — so each
 * opens as a real link in a tab of its own: the app, and what the reader was doing in it, stay where they were.
 */
export function GuideExtra({ id }: { id: string }) {
  if (!ARTICLE_EXTRAS[id]) return null;
  if (id === 'electronic-note') return <FreightInApp />;
  if (id === 'sign-up') return <GrowInApp />;
  return null;
}

function FreightInApp() {
  const t = useT();
  return (
    <section class="guide__extra" aria-label={t('help.electronic-note.freightTitle')}>
      <h3 class="guide__h">{t('help.electronic-note.freightTitle')}</h3>
      <p class="guide__p">{t('help.electronic-note.freightLede')}</p>
      <ul class="guide__boxes">
        {FREIGHT_BOXES.map(([n, title, body]) => (
          <li key={n}>
            <span class="guide__boxn">{n}</span>
            <span>
              <b>{t(title)}</b>
              <span>{t(body)}</span>
            </span>
          </li>
        ))}
      </ul>
      <div class="guide__cmr" role="group" aria-label={t('help.electronic-note.cmrAria')}>
        {NOTE_BOXES.map((b) => (
          <div key={b.n} class={`guide__cmrbox${b.wide ? ' guide__cmrbox--wide' : ''}`}>
            <span class="guide__cmrn">
              <b>{b.n}</b>
              {t(b.label)}
            </span>
            <span class={b.hand ? 'guide__hand' : undefined}>
              {b.photo ? <span class="guide__photo" aria-hidden="true" /> : null}
              {t(b.value)}
            </span>
          </div>
        ))}
      </div>
      {/* The apps' buttons as they rank: one solid, one outlined, the rest plain links. In the Business app itself, "Open
          the Business app" would open the app the reader is in: it is left out there. */}
      <div class="guide__ways">
        {FREIGHT_WAYS.filter(([href]) => !(href === '/business/' && inBusinessApp())).map(([href, word, sign], i) => (
          <a key={href} class={i === 0 ? 'btn btn--primary' : i === 1 ? 'btn btn--outline' : 'btn btn--link'} href={href} target="_blank" rel="noopener">
            <Icon name={sign} size={20} class="btn__ic" />
            <span>{t(word)}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

/** Whether this help is read inside the Business app (its address is /business/…). */
function inBusinessApp(): boolean {
  return Boolean(globalThis.location?.pathname?.startsWith('/business/'));
}

function GrowInApp() {
  const t = useT();
  return (
    <section class="guide__extra" aria-label={t('help.sign-up.growTitle')}>
      <h3 class="guide__h">{t('help.sign-up.growTitle')}</h3>
      <p class="guide__p">{t('help.sign-up.growLede')}</p>
      <div class="guide__grow">
        {GROW_WAYS.map((w) => (
          <div key={w.title} class={w.match ? 'guide__way guide__way--match' : 'guide__way'}>
            <b>{t(w.title)}</b>
            <span>{t(w.body)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
