import { Button, Card } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { DeclaredLegView } from '../types';

/**
 * 2026-12-22 — "YOU'RE AT …" (arrival.ts): the end of the road said is reached, and the next step is one tap. The road done (the
 * loads near you are what you are offered then), the way back to where the road began, or the shift ended — or the card put away,
 * and the road left as it is. Nothing is done for the driver.
 */
export function ArrivalCard({
  leg,
  busy,
  onDone,
  onWayBack,
  onEndShift,
  onLater,
}: {
  leg: DeclaredLegView;
  busy: string | null;
  onDone: () => void;
  onWayBack: () => void;
  onEndShift: () => void;
  onLater: () => void;
}) {
  const t = useT();
  return (
    <Card title={t('driver.arrived.title', { place: leg.toLabel })}>
      <div class="parts" data-arrival>
        <p class="card__note">{t('driver.arrived.sub')}</p>
        {/* 2026-12-22 — three answers side by side, over a screen that has its own main button: none of them is a second one. */}
        <Button variant="outline" busy={busy === 'leg-done'} onClick={onDone}>
          {t('driver.arrived.done')}
        </Button>
        <Button variant="outline" busy={busy === 'way-back'} onClick={onWayBack}>
          {t('driver.arrived.wayBack', { place: leg.fromLabel })}
        </Button>
        <Button variant="outline" onClick={onEndShift}>
          {t('driver.arrived.endShift')}
        </Button>
        <Button variant="link" icon="close" onClick={onLater}>
          {t('driver.arrived.later')}
        </Button>
      </div>
    </Card>
  );
}
