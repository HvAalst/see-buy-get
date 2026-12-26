import { useT } from '../i18n';
import { Button } from './Button';
import { Note } from './ErrorNote';

/**
 * 2026-12-26 — WHAT WAS FILLED IN BEFORE IS BACK (keptForm.ts): said once at the top of the form, with the one way to be rid of it —
 * which is left out where the form shows its own "Start again" beside it.
 */
export function KeptNote({ back, onAgain }: { back: boolean; onAgain?: () => void }) {
  const t = useT();
  if (!back) return null;
  return (
    <>
      <Note tone="info" icon="check" title={t('common.kept.title')} />
      {onAgain ? (
        <Button variant="link" icon="refresh" full={false} onClick={onAgain}>
          {t('common.kept.again')}
        </Button>
      ) : null}
    </>
  );
}
