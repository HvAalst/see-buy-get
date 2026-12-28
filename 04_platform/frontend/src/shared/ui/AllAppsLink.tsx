import type { Result } from '../../lib/sbg';
import { useState } from 'preact/hooks';
import { useT } from '../i18n';
import { frontDoorLink } from '../frontDoor';
import { AppsSheet } from './AppLauncher';
import { Icon } from './Icon';
import type { MyAppsApi } from '../account/myApps';
import { keptCarry, withCarry } from '../account/carry';

// Where the front door is, and how a link to it opens: shared/frontDoor.ts (kept importable from here, where they were).
export { frontDoorLink, frontDoorUrl, isInstalledApp } from '../frontDoor';

/**
 * THE WAY BACK TO THE OTHER APPS (the user, 2026-10-22: "once installed, there is no other way to get out of it ... there
 * should be an option on the app homepage to return to the browser version homepage and access the other apps").
 * Beside Help: on every sign-in screen, and at the foot of the account menu. The mark in the top bar goes to the front page.
 * `buttonClass` lets an app drawn in the console's buttons (Business) draw it in its own.
 *
 * 2026-11-04 (the owner: "it redirects to the homepage. that is a bit cheap way out") — it opens the apps themselves, as
 * their icons (AppLauncher.tsx); the front page is the first of them.
 */
export function AllAppsLink({ buttonClass = 'btn btn--link', myApps, carry }: { buttonClass?: string; myApps?: MyAppsApi; carry?: () => Promise<Result<{ code: string }>> } = {}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" class={buttonClass} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name="grid" size={20} class="btn__ic" />
        <span>{t('common.allApps')}</span>
      </button>
      <AppsSheet open={open} onClose={() => setOpen(false)} myApps={myApps} carry={carry} />
    </>
  );
}

/**
 * NEW HERE? SIGN UP — on the sign-in screen of every app an account is made for on the front page (the user, 2026-10-23:
 * "the sign up process for the apps should seem more unified and straightforward"). Somebody who reached the shop's, the
 * driver's, the hub's or the fleet's door without an account had no way from it to the form that makes one.
 */
/** 2026-12-28 — with `words` of its own it is the page's main button: a newcomer's welcome (agent/screens/ShopWelcome.tsx). */
export function SignUpLink({ role, words }: { role: 'pudo' | 'driver' | 'mdp' | 'fleet' | 'vendor'; words?: string }) {
  const t = useT();
  const door = frontDoorLink();
  // 2026-11-04 — opened from a signed-in app's "All SeeBuyGet apps": what it carried goes on to the sign-up (carry.ts).
  const [carry] = useState(() => keptCarry());
  return (
    <a class={words ? 'btn btn--primary btn--full' : 'btn btn--link'} data-tap={`join-${role}`} {...door} href={withCarry(`${door.href}?join=${role}`, carry)}>
      <Icon name="plus" size={20} class="btn__ic" />
      <span>{words ?? t('common.signUp')}</span>
    </a>
  );
}
