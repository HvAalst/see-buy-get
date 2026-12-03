import { Explainer, ExplainerReset, ReadAloud, ErrorNote } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { DriverActions, DriverState } from '../useDriverApp';
import { RoadSection } from './RoadSection';
import { RoutesList } from './Routes';
import { CounterSection } from './CounterSection';

export interface RouteScreenProps {
  state: DriverState;
  actions: DriverActions;
}

/**
 * Find work. 2026-12-03 — ONE LIST, NO SWITCH (the owner: "Nr 2 check also the radius of near me"): "On my route" and "Near
 * me" were two halves of this screen behind a switch, each with its own box for the least a load must pay, and "Repeat"
 * under the list repeated a road the list already held — from where the phone was the time before. Now "Loads near me" is
 * the first row of the driver's routes: one tap looks around them, one tap on a route looks along it, each from where the
 * phone is now, each with its own least pay.
 */
export function RouteScreen({ state, actions }: RouteScreenProps) {
  const t = useT();
  return (
    <div class="scr">
      <h1 class="scr__title">{t('driver.route.title')}</h1>
      <Explainer who={state.driver?.did} id="driver.route.how" text={t('driver.route.lede')} />

      {state.error ? <ErrorNote error={state.error} /> : null}

      <RoutesList state={state} actions={actions} onShift />

      <div class="scr__foot">
        <ReadAloud text={() => t('driver.routes.aloud')} label={t('driver.readAloud')} />
        <ExplainerReset who={state.driver?.did} />
      </div>

      {/* Below the search. Whichever way this driver is looking for work, they are about to drive a road — and the map
          of it only exists because the people driving it report it. */}
      <RoadSection state={state} actions={actions} />
      {/* CL5 — the counter beside the road. The same argument in a different building: nobody publishes
          what either will demand this month, so the people who meet them write it down. */}
      <CounterSection state={state} actions={actions} />
    </div>
  );
}
