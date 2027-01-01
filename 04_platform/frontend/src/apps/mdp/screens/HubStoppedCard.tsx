import type { SbgClient } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { StoppedCard } from '../../../shared/StoppedCard';
import type { MdpView } from '../types';

/**
 * 2026-12-09 — THE HUB STOPPED BY SEEBUYGET STAFF (the owner's S3: "the same stop for shops and hubs: only new work refused, work
 * already taken in goes on"). Said on its home screen while it lasts: since when, and why in staff's own words — never who of
 * staff. What goes on is said beside it. 2027-01-01 — and its answer, in the card all four apps share; its people on the floor read it,
 * the hub answers. Not its being down (HubDownCard): that switch is its own, and stays.
 */
export function HubStoppedCard({ hub, sbg, staff = false }: { hub: MdpView | null; sbg: SbgClient | null; staff?: boolean }) {
  const t = useT();
  return <StoppedCard sbg={sbg} app="mdp" owner={hub?.mdpId} stop={hub?.stoppedByStaff} title={t('mdp.stopped.title')} goesOn={t('mdp.stopped.goesOn')} staff={staff} />;
}
