import { Button, Card, ErrorNote, Icon } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import type { MdpActions } from '../useMdpApp';

export interface LockScreenProps {
  actions: MdpActions;
  /** The hub's account the kept sign-in is for. */
  name: string;
  error: SbgError | null;
  busy: boolean;
}

/**
 * 2026-12-08 — THE HUB'S SIGN-IN, KEPT ON THIS CONFIRMED PHONE, LOCKED (hub plan part 2; the owner, D3: "Yes, confirmed device").
 * The browser was closed since; the sign-in was not lost with it. One tap asks the phone's own fingerprint, face or PIN — with or
 * without signal — and the hub opens as it was. Another way in is the sign-in screen, as ever.
 */
export function LockScreen({ actions, name, error, busy }: LockScreenProps) {
  const t = useT();
  return (
    <div class="scr">
      <h1 class="scr__title">{t('mdp.lock.title')}</h1>
      <p class="scr__lede">{t('mdp.lock.lede', { name })}</p>
      {error ? <ErrorNote error={error} /> : null}
      <Card>
        <Button busy={busy} onClick={() => void actions.unlock()}>
          <Icon name="lock" size={20} /> {t('mdp.lock.unlock')}
        </Button>
      </Card>
      <Button variant="link" icon="person" full={false} onClick={actions.signInInstead}>
        {t('mdp.lock.other')}
      </Button>
    </div>
  );
}
