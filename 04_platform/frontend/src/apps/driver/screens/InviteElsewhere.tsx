import { useEffect, useState } from 'preact/hooks';
import { dropDriverInvite, heldDriverInvite, type DriverInvitationView } from '../../../shared/driverInvite';
import { useT } from '../../../shared/i18n';
import { Button, Note } from '../../../shared/ui';
import { readDriverInvite } from '../api';

/**
 * 2026-12-30 — AN INVITATION OPENED ON A PHONE WHERE SOMEBODY IS SIGNED IN (a phone two drivers share, or their own, opened again from the
 * chat). Theirs, or one that did its work: put away without a word. Somebody else's: said, with the one tap that hands the phone over.
 */
export function InviteElsewhere({ name, onSignOut }: { name: string | undefined; onSignOut: () => void }) {
  const t = useT();
  const [theirs, setTheirs] = useState<DriverInvitationView | null>(null);
  useEffect(() => {
    const held = heldDriverInvite();
    if (!held || !name) return;
    let live = true;
    void readDriverInvite(held.code).then((r) => {
      if (!live) return;
      if (r.data && r.data.state === 'open' && r.data.name !== name) return setTheirs(r.data);
      // No signal says nothing about it: asked again the next time the app opens.
      if (r.data || r.error?.code === 'NOT_FOUND') dropDriverInvite();
    });
    return () => {
      live = false;
    };
  }, [name]);
  if (!theirs) return null;
  return (
    <>
      <Note tone="info" icon="person" title={t('driver.welcome.elsewhere.title', { name: theirs.name, fleet: theirs.fleet })} detail={t('driver.welcome.elsewhere.detail', { me: name ?? '' })} />
      <Button variant="outline" chevron={false} onClick={onSignOut}>
        {t('driver.welcome.elsewhere.go', { name: theirs.name })}
      </Button>
      <Button
        variant="link"
        icon="close"
        onClick={() => {
          dropDriverInvite();
          setTheirs(null);
        }}
      >
        {t('driver.welcome.elsewhere.not')}
      </Button>
    </>
  );
}
