import { useMemo, useState } from 'preact/hooks';
import { createTrainingApi, type SbgClient } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { LearnPlayer, type LessonAsk } from '../../../shared/learn/LearnPlayer';
import { LessonHelp } from '../../../shared/learn/LessonHelp';
import { Sheet } from '../../../shared/ui';

/**
 * 2026-12-14 — LEARN, IN THE SHOP APP (the owner: "It should be interactive, visual and they should (voluntary for non staff)
 * take a test per module"): the shop's lessons, for its owner and for each of its people at the counter alike, each as
 * themselves. A lesson's practice round opens this same app on example parcels (apps/agent/learn); its situations and its
 * test are in this sheet. Nothing is asked of a shop: a lesson is theirs to take or to leave, and passing one gives the
 * mark "Trained". Read when the sheet is opened, never at the start of the app.
 */
export function LearnSheet({ open, onClose, sbg, who, country, currency, ask }: { open: boolean; onClose: () => void; sbg: SbgClient; who: string; country?: string; currency?: string; ask: LessonAsk | null }) {
  const t = useT();
  const api = useMemo(() => createTrainingApi(sbg), [sbg]);
  const [help, setHelp] = useState<string | null>(null);
  return (
    <>
      <Sheet open={open} onClose={onClose} title={t('learn.title')}>
        {open ? <LearnPlayer api={api} who={who} app="agent" facts={{ country, currency }} ask={ask} onHelp={setHelp} /> : null}
      </Sheet>
      <LessonHelp article={help} onClose={() => setHelp(null)} />
    </>
  );
}
