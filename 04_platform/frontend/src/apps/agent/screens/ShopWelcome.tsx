import { useState } from 'preact/hooks';
import { useBackLayer } from '../../../shared/nav';
import { useT } from '../../../shared/i18n';
import { Button, Card, Checklist, Icon } from '../../../shared/ui';
import { SignUpLink } from '../../../shared/ui/AllAppsLink';
import { SignedOutBar } from '../../../shared/ui/SignedOutBar';
import { SignInScreen, type SignInScreenProps } from './SignInScreen';

/** The app signed out: the welcome for a visitor until they ask to sign in — Back is the welcome again — else the sign-in. */
export function ShopDoor({ visitor, ...signIn }: SignInScreenProps & { visitor: boolean }) {
  const [asked, setAsked] = useState(false);
  useBackLayer(visitor && asked, () => setAsked(false));
  if (visitor && !asked && !signIn.error && !signIn.deviceAsk) return <ShopWelcome onSignIn={() => setAsked(true)} />;
  return <SignInScreen {...signIn} />;
}

/**
 * 2026-12-28 — SEEBUYGET.COM/AGENT, FOR A SHOPKEEPER WHO SCANNED THE POSTER (the owner: the poster's codes should land people on content
 * of their own). They met an email and a password they do not have. Now: what a shop earns, what it needs, and the way to sign up; the
 * sign-in is one tap away. Shown where no shop signed in on this browser before, never in the installed app and never to somebody who came
 * by a notice (app.tsx), as the Partner app does. Its words are the public page's own (/for/shops/), which carries the rest.
 */
export function ShopWelcome({ onSignIn }: { onSignIn: () => void }) {
  const t = useT();
  return (
    <div class="scr">
      <h1 class="scr__title">{t('agent.welcome.title')}</h1>
      <p class="scr__lede">{t('agent.welcome.lede')}</p>
      <SignUpLink role="pudo" words={t('agent.welcome.cta')} />
      <div data-tap="signin">
        <Button variant="outline" chevron={false} onClick={onSignIn}>
          {t('agent.welcome.signIn')}
        </Button>
      </div>
      <Card title={t('agent.welcome.needs')} tone="soft">
        <Checklist items={[t('agent.welcome.need1'), t('agent.welcome.need2'), t('agent.welcome.need3')]} />
      </Card>
      <div class="linkcol">
        {/* An address and not a button: a visit goes along over a link only (shared/visits.ts). */}
        <a class="btn btn--link" href="/for/shops/" data-tap="how">
          <Icon name="info" size={20} class="btn__ic" />
          <span>{t('agent.welcome.how')}</span>
        </a>
      </div>
      <SignedOutBar help={{ app: 'agent' }} aloud={() => `${t('agent.welcome.title')}. ${t('agent.welcome.lede')}`} />
    </div>
  );
}
