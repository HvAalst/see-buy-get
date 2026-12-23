import { Button, Icon, OpenInMaps } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { DriverActions, DriverState } from '../useDriverApp';

/** The road this shift is on, where the driver said it themselves: nothing for a patch, or for a road we worked out. */
export function saidRoute(state: Pick<DriverState, 'session'>): { fromLabel: string; toLabel: string; to: { lat: number; lng: number } } | null {
  const work = state.session.active ? state.session.assignment?.work : undefined;
  if (!work || work.kind === 'area' || work.source === 'derived') return null;
  return { fromLabel: work.fromLabel, toLabel: work.toLabel, to: work.to };
}

/**
 * 2026-12-02 — "YOUR ROUTE IS SET", AND THE WAY THERE IN ONE TAP (the owner: "When a route is set I expect a kind of
 * confirmation and want to be able to redirect to Google maps navigation immediately preferable without retyping the
 * destination").
 *
 * Setting a route jumped straight to the loads on it — or to "Nothing on this route" — and never said the route itself
 * had been taken. So it is said, where the driver lands, with where to and a link the phone's own maps app opens with the
 * destination already in it. A link, not a map of ours: the navigation is the phone's.
 */
/** How far around them this shift looks, where the driver said so ("Loads near me"); nothing for a road. */
export function saidArea(state: Pick<DriverState, 'session'>): number | null {
  const work = state.session.active ? state.session.assignment?.work : undefined;
  return work?.kind === 'area' ? work.radiusKm : null;
}

export function RouteSetNote({ state, actions }: { state: DriverState; actions: Pick<DriverActions, 'go'> }) {
  const t = useT();
  // 2026-12-03 — "Loads near me" is confirmed the same way: how far, and the way to change it. No maps: there is no place.
  const km = saidArea(state);
  if (km !== null)
    return (
      <div class="routeset" role="status" data-near-set>
        <p class="routeset__t">
          <Icon name="check" size={20} /> {t('driver.routes.nearSetTitle')}
        </p>
        <p class="routeset__line">{t('driver.home.workArea', { km })}</p>
        <Button variant="link" icon="route" full={false} onClick={() => actions.go('route')}>
          {t('driver.routes.nearChange')}
        </Button>
      </div>
    );
  const route = saidRoute(state);
  if (!route) return null;
  return (
    <div class="routeset" role="status" data-route-set>
      <p class="routeset__t">
        <Icon name="check" size={20} /> {t('driver.route.setTitle')}
      </p>
      <p class="routeset__line">{t('driver.home.legLine', { from: route.fromLabel, to: route.toLabel })}</p>
      <OpenInMaps point={route.to} label={t('driver.navigateTo', { label: route.toLabel })} />
      <Button variant="link" icon="route" full={false} onClick={() => actions.go('route')}>
        {t('driver.home.headingChange')}
      </Button>
    </div>
  );
}
