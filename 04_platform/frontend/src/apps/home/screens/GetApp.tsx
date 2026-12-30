import { useT, type MessageKey } from '../../../shared/i18n';
import { isInstalledApp } from '../../../shared/frontDoor';
import { markedInstalled, platformOf } from '../../../shared/install';
import { useIsComputer } from '../../../shared/isComputer';
import { Card, Icon, QrBlock } from '../../../shared/ui';
import type { RoleSpec } from '../logic';

/**
 * 2026-12-30 — THE APP ITSELF, AT THE END OF THE SIGN-UP (the owner: "I missed the download option for the app when I was signing up").
 *
 * An app is put on a phone from its own address, never from the front page, so the way there is what the end of a sign-up gives:
 *  - on a phone, one button that opens the app with the steps to install it already open (`?guide=1`, shared/ui/InstallBar.tsx);
 *  - on a computer, a square code that opens the same on the phone in somebody's hand;
 *  - in a front page that is itself on the home screen, the address in words: a page inside an installed app cannot install another;
 *  - and nothing where the app is on this phone already, or where the browser cannot install one.
 */
export type GetAppWay = 'here' | 'code' | 'address';

/** The app's own name among those that install: its folder at the site ('/fleet/' → 'fleet'). */
const folderOf = (role: RoleSpec): string => role.app.replace(/\//g, '');

/** The app's name as every install screen says it: "Fleet", "Shop". */
export const appNameKey = (role: RoleSpec): MessageKey => `install.app.${folderOf(role)}` as MessageKey;

/** How somebody gets the app from here, or null where there is nothing to give. */
export function useGetApp(role: RoleSpec): GetAppWay | null {
  const computer = useIsComputer();
  if (computer) return 'code';
  if (platformOf() === 'other' || markedInstalled(role.app)) return null;
  return isInstalledApp() ? 'address' : 'here';
}

export function GetApp({ role, way }: { role: RoleSpec; way: GetAppWay | null }) {
  const t = useT();
  if (!way) return null;
  const app = t(appNameKey(role));
  const guide = `${role.app}?guide=1`;
  const at = globalThis.location;
  return (
    <Card title={t('home.getApp.title', { app })}>
      <p class="card__note" data-get-app={way}>
        {t('install.bar.sub')}
      </p>
      {way === 'here' ? (
        <a class="btn btn--primary btn--full" style="margin-top:14px" href={guide} data-tap="install">
          <Icon name="download" size={20} class="btn__ic" />
          <span>{t('home.getApp.button')}</span>
        </a>
      ) : way === 'code' ? (
        <div class="getapp">
          <QrBlock value={new URL(guide, at?.origin ?? 'https://seebuyget.com').href} size={168} label={t('home.getApp.qr', { app })} />
          <p class="card__note">{t('home.getApp.scan')}</p>
        </div>
      ) : (
        <p class="card__note">{t('home.getApp.address', { address: `${at?.host ?? ''}${role.app}` })}</p>
      )}
    </Card>
  );
}
