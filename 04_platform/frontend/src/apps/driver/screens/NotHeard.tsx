import { Button, Icon } from '../../../shared/ui';
import { usePush } from '../../../shared/usePush';
import { followLink } from '../../../shared/launch';
import { practiceRun } from '../../../shared/learn/practice-boot';
import { useT } from '../../../shared/i18n';
import type { NotificationsApi } from '../../../lib/sbg';

/**
 * 2026-12-29 — LOADS WITH THEM, AND A PHONE THAT STAYS SILENT (the owner: "Build all three").
 *
 * The app asks for notifications once, off shift (PushPrompt), and takes no for an answer. But a driver with a load is asked whether
 * it is delivered, told that its door closes early, that it goes to another shop — and a phone with notifications off says none of it:
 * the case of a late load began with "the driver did not answer". So wherever loads are taken and carried, one line says so as long as
 * it is true, with the one tap that ends it. It is a fact and not an ask, so it is not put away; and it stands in nobody's way: nothing
 * waits for it, and it is gone the moment notifications are on or nothing is carried.
 *
 * Blocked, or a phone that cannot show them from here (an iPhone in Safari): the phone's own settings are the way, and the app's guide
 * shows where they are on this kind of phone.
 */
export function NotHeard({ api, loads }: { api: NotificationsApi | null; loads: number }) {
  const t = useT();
  const push = usePush(api);
  // Not while it is being read or finished without asking, and never in a practice round: its loads are examples.
  if (!api || loads === 0 || push.state === 'loading' || push.settling || practiceRun()) return null;
  if (push.state === 'on') {
    return push.flash ? (
      <p class="pushask__flash pushask__flash--ok" role="status">
        {push.flash.text}
      </p>
    ) : null;
  }
  const asks = push.state === 'prompt';
  return (
    <section class="pushask" data-not-heard={push.state}>
      <span class="pushask__ic">
        <Icon name="bell" size={24} />
      </span>
      <div class="pushask__body">
        <p class="pushask__t">{t(asks ? 'driver.notHeard.off' : push.state === 'denied' ? 'driver.notHeard.blocked' : 'driver.notHeard.cannot')}</p>
        {asks && push.flash ? <p class={`pushask__flash pushask__flash--${push.flash.tone}`}>{push.flash.text}</p> : null}
        <div class="pushask__acts">
          {asks ? (
            <Button variant="outline" full={false} busy={push.busy === 'enable'} onClick={() => void push.enable()}>
              {t('driver.push.turnOn')}
            </Button>
          ) : (
            <Button variant="link" icon="info" full={false} onClick={() => void followLink('/?guide=1')}>
              {t('driver.notHeard.how')}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
