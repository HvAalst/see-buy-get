import { useState } from 'preact/hooks';
import type { SbgClient } from '../../lib/sbg';
import { useT } from '../i18n';
import { Button, Card } from '../ui';
import { LearnSheet } from './LearnSheet';

/**
 * 2026-12-14 (training, slice 2, part 3) — "LEARN" IN THE HUB, DRIVER AND FLEET APPS: one card where each app keeps its own
 * settings (the Hub's settings, the Driver's home off shift, the Fleet's dashboard), opening the lessons of the app signed in
 * to. Voluntary, as in the Shop app: nothing is withheld from whoever never opens it. Read when opened, never at the start.
 */
export function LearnCard({ sbg, who, app }: { sbg: SbgClient | null; who: string | undefined; app: 'mdp' | 'driver' | 'fleet' }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!sbg || !who) return null;
  return (
    <>
      <Card title={t('learn.title')}>
        <p class="card__note">{t('learn.rowSub')}</p>
        <Button variant="link" full={false} onClick={() => setOpen(true)}>
          {t('learn.open')}
        </Button>
      </Card>
      <LearnSheet open={open} onClose={() => setOpen(false)} sbg={sbg} who={who} app={app} />
    </>
  );
}
