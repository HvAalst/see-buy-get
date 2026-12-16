import { useMemo, useState } from 'preact/hooks';
import { createTrainingApi, type SbgClient } from '../../lib/sbg';
import { useT } from '../i18n';
import { LearnPlayer, type LessonAsk } from './LearnPlayer';
import { LessonHelp } from './LessonHelp';
import { Sheet } from '../ui';

/**
 * 2026-12-14 — LEARN, IN THE SHOP APP (the owner: "It should be interactive, visual and they should (voluntary for non staff)
 * take a test per module"): the shop's lessons, for its owner and for each of its people at the counter alike, each as
 * themselves. A lesson's practice round opens this same app on example parcels (apps/agent/learn); its situations and its
 * test are in this sheet. Nothing is asked of a shop: a lesson is theirs to take or to leave, and passing one gives the
 * mark "Trained". Read when the sheet is opened, never at the start of the app.
 *
 * 2026-12-14 (slice 2, part 3) — the same sheet in the Hub, Driver and Fleet apps (`app`): the server offers each the lessons
 * of the app it is signed in to. 2026-12-15 — the Hub's and the Fleet's lessons have practice rounds too (apps/mdp/learn,
 * apps/fleet/learn); the Driver's goes from its pages to the situations, as a round there would need a made-up position.
 */
export function LearnSheet({ open, onClose, sbg, who, app = 'agent', country, currency, ask = null }: { open: boolean; onClose: () => void; sbg: SbgClient; who: string; app?: string; country?: string; currency?: string; ask?: LessonAsk | null }) {
  const t = useT();
  const api = useMemo(() => createTrainingApi(sbg), [sbg]);
  const [help, setHelp] = useState<string | null>(null);
  return (
    <>
      <Sheet open={open} onClose={onClose} title={t('learn.title')}>
        {open ? <LearnPlayer api={api} who={who} app={app} facts={{ country, currency }} ask={ask} onHelp={setHelp} /> : null}
      </Sheet>
      <LessonHelp article={help} onClose={() => setHelp(null)} />
    </>
  );
}
