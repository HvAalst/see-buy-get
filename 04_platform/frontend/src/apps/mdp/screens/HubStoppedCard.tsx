import { formatDate, useT } from '../../../shared/i18n';
import { Card, Note } from '../../../shared/ui';
import type { MdpView } from '../types';

/**
 * 2026-12-09 — THE HUB STOPPED BY SEEBUYGET STAFF (the owner's S3: "the same stop for shops and hubs: only new work refused, work
 * already taken in goes on"). Said on its home screen while it lasts: since when, and why in staff's own words — never who of
 * staff. What goes on is said beside it. Nothing to tap: the stop is staff's to lift, and the hub answers through the help.
 * Not its being down (HubDownCard): that switch is its own, and stays.
 */
export function HubStoppedCard({ hub }: { hub: MdpView | null }) {
  const t = useT();
  const stop = hub?.stoppedByStaff;
  if (!stop) return null;
  return (
    <Card title={t('mdp.stopped.title')}>
      <Note tone="danger" icon="warning" title={t('mdp.stopped.since', { since: formatDate(stop.at, { dateStyle: 'medium', timeStyle: 'short' }) })} detail={t('mdp.stopped.why', { reason: stop.reason })} />
      <p class="card__note">{t('mdp.stopped.goesOn')}</p>
      <p class="hint">{t('mdp.stopped.answer')}</p>
    </Card>
  );
}
