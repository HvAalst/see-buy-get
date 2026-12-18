import { useEffect, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../lib/sbg';
import { Button, Card, CheckGate, Note, RefusalNote } from './ui';
import { useT } from './i18n';
import { declareRecord, readRecordDeclaration, type RecordOwner } from './recordDeclaration';

/**
 * 2026-12-16 — THE DECLARATION THE COUNTRY NOW ASKS (E5), on the home screen of a shop or a hub let in before its country's law
 * asked a criminal record. The notice "Your declaration…" opens the home screen, and this card is at its top: one tick, one tap.
 * Shown only while it is missing, to the owner signed in as the shop or the hub (never somebody at its counter or on its floor),
 * and gone once declared. Nothing stops meanwhile: an existing licensee is asked, never stopped by the change itself.
 */
export function RecordDeclarationCard({ sbg, who }: { sbg: SbgClient | null; who: RecordOwner | null }) {
  const t = useT();
  const [missing, setMissing] = useState(false);
  // 2026-12-18 (L95) — asked again after its country's months, and whether no new work is taken meanwhile.
  const [again, setAgain] = useState(false);
  const [holds, setHolds] = useState(false);
  const [ticked, setTicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<SbgError | null>(null);
  const [done, setDone] = useState(false);
  const key = who ? (who.kind === 'shop' ? who.did : who.id) : '';

  useEffect(() => {
    if (!sbg || !who) return;
    let live = true;
    void readRecordDeclaration(sbg, who).then((r) => {
      if (!live) return;
      setMissing(Boolean(!r.error && r.data?.missing));
      setAgain(Boolean(!r.error && r.data?.again));
      setHolds(Boolean(!r.error && r.data?.holds));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sbg, key]);

  if (done) return <Note tone="ok" icon="check" title={t('common.recordDeclaration.thanks')} />;
  if (!missing || !who) return null;
  return (
    <Card title={t('common.recordDeclaration.title')}>
      <Note
        tone="warn"
        icon="badge"
        title={t(again ? 'common.recordDeclaration.again' : 'common.recordDeclaration.why')}
        detail={t(holds ? 'common.recordDeclaration.held' : 'common.recordDeclaration.goesOn')}
      />
      <CheckGate items={[{ key: 'record', label: t('common.recordDeclaration.tick') }]} checked={ticked} onChange={setTicked} disabled={busy} />
      {refused ? <RefusalNote error={refused} /> : null}
      <Button
        chevron={false}
        busy={busy}
        disabled={!ticked.includes('record')}
        onClick={async () => {
          if (!sbg || !ticked.includes('record')) return;
          setBusy(true);
          setRefused(null);
          const r = await declareRecord(sbg, who);
          setBusy(false);
          if (r.error) {
            setRefused(r.error);
            return;
          }
          setMissing(Boolean(r.data?.missing));
          setDone(!r.data?.missing);
        }}
      >
        {t('common.recordDeclaration.send')}
      </Button>
    </Card>
  );
}
