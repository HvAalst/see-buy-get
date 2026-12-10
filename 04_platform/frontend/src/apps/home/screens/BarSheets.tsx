import type { JSX } from 'preact';
import { createPortal } from 'preact/compat';
import { Icon, Sheet } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import type { DeviceApp } from '../logic';
import { ALL_PAGE_LOCALES, LANGUAGE_NAME, type PageLocale } from '../sitePaths';

/*
 * 2026-12-10 — THE SHEETS THE PUBLIC TOP BAR OPENS (BarButtons.tsx), fetched on the first tap. The app's own slide-up sheet,
 * as the finder's choosers open: above the keyboard, closed by a tap beside it, by Back and by a pull. Drawn into the page's
 * body, so the top bar that slides away while reading (barAway.ts) never carries it along.
 *
 * Round 13: in the public pages' type (public.css .pubsheet), not the working apps' — the sheet is drawn outside the
 * page's frame, so the frame's look is given to it by name.
 */
const onBody = (sheet: JSX.Element) => {
  const dressed = <div class="pubsheet">{sheet}</div>;
  return typeof document === 'undefined' ? dressed : createPortal(dressed, document.body);
};

/** The apps this device has signed in to: each its icon and name, each a real address; and a way to sign in to another. */
export function AppsSheet({ apps, onClose }: { apps: DeviceApp[]; onClose: () => void }) {
  const t = useT();
  return onBody(
    <Sheet open onClose={onClose} title={t('front.apps.title')}>
      <div class="optpick__list">
        {apps.map((a) => (
          <a key={a.id} class="optpick__row barsheet__row" href={a.href}>
            <Icon name={a.icon} size={22} />
            <span class="opthelp__text">
              <span class="opthelp__label">{t(`home.landing.back.${a.id}` as MessageKey)}</span>
            </span>
            <Icon name="chevronRight" size={20} />
          </a>
        ))}
        <a class="optpick__row barsheet__row barsheet__other" href="/?go=signin">
          <span class="opthelp__text">
            <span class="opthelp__label">{t('front.nav.signIn')} →</span>
          </span>
        </a>
      </div>
    </Sheet>,
  );
}

/** The languages, each in its own name, the one read now marked; each a real address of this page in that language. */
export function LanguageSheet({
  here,
  hrefOf,
  onChoose,
  onClose,
}: {
  here: PageLocale;
  hrefOf: (l: PageLocale) => string;
  onChoose: (l: PageLocale, e: JSX.TargetedMouseEvent<HTMLAnchorElement>) => void;
  onClose: () => void;
}) {
  const t = useT();
  return onBody(
    <Sheet open onClose={onClose} title={t('front.foot.language')}>
      <div class="optpick__list">
        {ALL_PAGE_LOCALES.map((l) => (
          <a
            key={l}
            class={`optpick__row barsheet__row${l === here ? ' optpick__row--on' : ''}`}
            href={hrefOf(l)}
            hreflang={l}
            lang={l}
            aria-current={l === here ? 'true' : undefined}
            onClick={(e) => onChoose(l, e)}
          >
            <span class="opthelp__text">
              <span class="opthelp__label">{LANGUAGE_NAME[l]}</span>
            </span>
            <span class="optpick__meta">{l.toUpperCase()}</span>
            {l === here ? <Icon name="check" size={20} class="optpick__tick" /> : null}
          </a>
        ))}
      </div>
    </Sheet>,
  );
}
