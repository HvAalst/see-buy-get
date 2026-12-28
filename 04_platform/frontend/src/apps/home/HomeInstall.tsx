import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../shared/i18n';
import { useInstall } from '../../shared/install';
import { hide, isHidden, subscribe } from '../../shared/tips';
import { Icon } from '../../shared/ui/Icon';
import { InstallBar, InstallGuideSheet } from '../../shared/ui/InstallBar';

/**
 * 2026-12-10 — ADD TO HOME SCREEN, FROM THE FRONT PAGE (the owner: the front page's native feel, part 2).
 *
 * The same call to install the other apps carry (shared/ui/InstallBar.tsx), at the top of the front page on a phone that
 * can install it — and, unlike theirs, put away with one tap ("Not now"): the front page is read by visitors, and a call
 * that cannot be put away is a nuisance to somebody who will never install anything. Put away, it is remembered on this
 * phone (shared/tips.ts: teaching that can be dismissed); the way back is in the foot of every public page, "Add SeeBuyGet
 * to your home screen", which opens the same steps. Installed, both are gone. Not in the front page's first download:
 * fetched once the page is up (lazyScreens.ts).
 */

/** The tip this call is remembered under, for anybody, signed in or not. */
export const INSTALL_TIP = 'home.install' as const;

function useInstallPutAway(): boolean {
  const [, seen] = useState(0);
  useEffect(() => {
    const off = subscribe(() => void seen((n) => n + 1));
    return () => void off();
  }, []);
  return isHidden(null, INSTALL_TIP);
}

/** The call at the top of the front page: until it is installed, or put away. */
export function HomeInstall() {
  const install = useInstall();
  const away = useInstallPutAway();
  if (!install.offer || away) return null;
  return (
    <div class="pub__in fr-install" data-tap="install">
      <InstallBar app="home" onDismiss={() => hide(null, INSTALL_TIP)} />
    </div>
  );
}

/** The way back, in the foot of the public pages: once the call is put away, and only while installing is still possible. */
export function InstallAgain() {
  const t = useT();
  const install = useInstall();
  const away = useInstallPutAway();
  const [open, setOpen] = useState(false);
  if (!open && (!install.offer || !away)) return null;
  return (
    <>
      <button type="button" class="pub__install" data-tap="install" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name="download" size={18} />
        <span>{t('install.bar.again', { app: t('install.app.home') })}</span>
      </button>
      <InstallGuideSheet open={open} onClose={() => setOpen(false)} app="home" />
    </>
  );
}
