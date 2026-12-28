import { useEffect, useState } from 'preact/hooks';
import { useT, type MessageKey } from '../i18n';
import { Button, Note } from '../ui';
import { dropInvitation, heldInvitation, readInvitation, type InvitationKind, type InvitationView } from '../invitation';

export interface HeldInvitation {
  code: string;
  view: InvitationView;
}

/**
 * 2026-12-28 — THE INVITATION THIS PHONE OR COMPUTER HOLDS (shared/invitation.ts), read again from the server: who asks, and whether it
 * still stands. One that was used, taken back or is over is let go here and never shown; with no signal it is kept, and not shown yet.
 */
export function useHeldInvitation(kind: InvitationKind, on = true): { held: HeldInvitation | null; drop: () => void } {
  const [held, setHeld] = useState<HeldInvitation | null>(null);
  useEffect(() => {
    const code = on ? heldInvitation(kind) : null;
    if (!code) return;
    let live = true;
    void readInvitation(code).then((r) => {
      if (!live || 'away' in r) return;
      if ('view' in r && r.view.kind === kind && r.view.state === 'open') setHeld({ code, view: r.view });
      else dropInvitation();
    });
    return () => {
      live = false;
    };
  }, [kind, on]);
  return {
    held,
    drop: () => {
      dropInvitation();
      setHeld(null);
    },
  };
}

/** Who invited whoever stands at this door, what comes of it once they are in, and the way on without it. */
export function InvitationNote({ kind, detail }: { kind: InvitationKind; detail: MessageKey }) {
  const t = useT();
  const { held, drop } = useHeldInvitation(kind);
  if (!held) return null;
  const from = held.view.from;
  return (
    <div class="invited">
      <Note tone="info" icon="send" title={t(kind === 'carrier' ? 'account.invitation.carrier' : 'account.invitation.contract', { from })} detail={t(detail, { from })} />
      <Button variant="link" icon="close" full={false} onClick={drop}>
        {t('account.invitation.without')}
      </Button>
    </div>
  );
}
