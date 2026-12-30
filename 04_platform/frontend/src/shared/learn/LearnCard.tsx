import { useEffect, useState } from 'preact/hooks';
import type { SbgClient } from '../../lib/sbg';
import { useT } from '../i18n';
import { Button, Card } from '../ui';
import type { LessonAsk } from './LearnPlayer';
import { LearnSheet } from './LearnSheet';

/**
 * 2026-12-14 (training, slice 2, part 3) — "LEARN" IN THE HUB, DRIVER AND FLEET APPS: one card where each app keeps its own
 * settings (the Hub's settings, the Driver's home off shift, the Fleet's dashboard), opening the lessons of the app signed in
 * to. Voluntary, as in the Shop app: nothing is withheld from whoever never opens it. Read when opened, never at the start.
 *
 * 2026-12-15 — the Hub's and the Fleet's lessons have their practice rounds on the app's own screens (apps/mdp/learn,
 * apps/fleet/learn): `country` and `currency` are what its examples are in, and `ask` (a round coming back, `?lesson=<id>`)
 * opens the sheet at that lesson.
 *
 * 2026-12-30 — and in the Store app of somebody who sells in a chat (apps/vendor/seller), under My store.
 */
export function LearnCard({ sbg, who, app, country, currency, ask = null }: { sbg: SbgClient | null; who: string | undefined; app: 'mdp' | 'driver' | 'fleet' | 'vendor'; country?: string; currency?: string; ask?: LessonAsk | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (ask) setOpen(true);
  }, [ask]);
  if (!sbg || !who) return null;
  return (
    <>
      <Card title={t('learn.title')}>
        <p class="card__note">{t('learn.rowSub')}</p>
        <Button variant="link" icon="help" full={false} onClick={() => setOpen(true)}>
          {t('learn.open')}
        </Button>
      </Card>
      <LearnSheet open={open} onClose={() => setOpen(false)} sbg={sbg} who={who} app={app} country={country} currency={currency} ask={ask} />
    </>
  );
}
