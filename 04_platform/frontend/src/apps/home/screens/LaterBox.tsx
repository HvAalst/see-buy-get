import { formatDate, useT } from '../../../shared/i18n';
import { Button, Card } from '../../../shared/ui';
import { roleFor, roleMeta } from '../logic';

/**
 * 2026-12-25 — A SIGN-UP KEPT WITH "FINISH LATER" (joinMemory.ts), said at the top of the front page for as long as it is kept:
 * what it is, until when, what is NOT kept, the one button to go on, and the way to remove it there and then. A live fact about
 * this phone or computer, so it cannot be put away — only finished or removed. Not in the finished page nor in the first
 * download: what a browser keeps is read after the first paint, and this is fetched only where there is something to say
 * (lazyScreens.ts).
 */
export function LaterBox({ later, onGoOn, onRemove }: { later: { roleId: string; until: number; sells?: string }; onGoOn: () => void; onRemove: () => void }) {
  const t = useT();
  const role = roleFor(later.roleId, later.sells);
  if (!role) return null;
  return (
    <div class="pub__in" data-later={later.roleId}>
      <Card title={t('home.later.title')} tone="soft">
        <p class="card__note">{t('home.later.body', { role: roleMeta(role, t).labelLower, date: formatDate(later.until) })}</p>
        <div class="btnrow" style="margin-top:10px">
          <Button full={false} onClick={onGoOn}>
            {t('home.later.goOn')}
          </Button>
        </div>
        <Button variant="link" icon="trash" onClick={onRemove}>
          {t('home.later.remove')}
        </Button>
      </Card>
    </div>
  );
}
