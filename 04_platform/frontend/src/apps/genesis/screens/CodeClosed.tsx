import { useEffect, useRef, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { Button, Note } from '../../../shared/ui';

/**
 * 2027-01-02 — THE CODE WAS CLOSED by too many wrong ones at the counter: that it was, and one button for a new one. Whoever reads the code of
 * this parcel takes it themselves; until then somebody at a counter had to call us. It comes into view by itself: the notice about it opens the
 * parcel, and what it asks for stands halfway down.
 */
export function CodeClosed({ sent, take }: { sent: boolean; take: () => Promise<string | null> }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => here.current?.scrollIntoView?.({ block: 'center' }), []);
  const go = async () => {
    setBusy(true);
    setFailed(null);
    const error = await take();
    setBusy(false);
    setFailed(error);
  };
  return (
    <>
      <div ref={here}>
        <Note tone="warn" icon="lock" title={t('send.parcels.codeClosed.title')} detail={t(sent ? 'send.parcels.codeClosed.sent' : 'send.parcels.codeClosed.received')} />
      </div>
      {failed ? <Note tone="danger" icon="warning" title={failed} /> : null}
      <Button chevron={false} busy={busy} onClick={() => void go()}>
        {t('send.parcels.codeClosed.get')}
      </Button>
    </>
  );
}
