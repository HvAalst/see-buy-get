import { Button, Card, ErrorNote, Explainer, ExplainerReset, Icon, ReadAloud } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { MAX_WORK_RADIUS_KM } from '../logic';
import type { DriverActions, DriverState } from '../useDriverApp';
import { RoadSection } from './RoadSection';
import { RoutesList } from './Routes';
import { CounterSection } from './CounterSection';

export interface RouteScreenProps {
  state: DriverState;
  actions: DriverActions;
}

export function RouteScreen({ state, actions }: RouteScreenProps) {
  const t = useT();
  const near = state.form.mode === 'near';

  return (
    <div class="scr">
      <h1 class="scr__title">{t('driver.route.title')}</h1>
      <Explainer who={state.driver?.did} id="driver.route.how" text={near ? t('driver.route.ledeNear') : t('driver.route.lede')} />

      {state.error ? <ErrorNote error={state.error} /> : null}

      {/* Two shapes a working day has. A click-only choice, so it is a group of pressed buttons rather than
          a tablist — nothing is being revealed behind a tab, the search itself changes. */}
      <div class="pmap-toggle" role="group" aria-label={t('driver.route.modeAria')}>
        <button type="button" class={`pmap-toggle__btn${!near ? ' is-on' : ''}`} aria-pressed={!near} onClick={() => actions.setForm({ mode: 'route' })}>
          <Icon name="route" size={18} /> {t('driver.route.modeRoad')}
        </button>
        <button type="button" class={`pmap-toggle__btn${near ? ' is-on' : ''}`} aria-pressed={near} onClick={() => actions.setForm({ mode: 'near' })}>
          <Icon name="pin" size={18} /> {t('driver.route.modeNear')}
        </button>
      </div>

      {near ? (
        <>
          <Card>
            {/* No place to name: for a rider there is only here, and how far they will go for a load. */}
            <div class="stepper">
              <span class="stepper__label" id="radius-l">{t('driver.route.radiusLabel')}</span>
              <div class="stepper__ctrl" role="group" aria-labelledby="radius-l">
                <button type="button" class="stepper__btn" aria-label={t('driver.route.radiusLess')} disabled={state.form.radiusKm <= 1} onClick={() => actions.setForm({ radiusKm: state.form.radiusKm - 1 })}>−</button>
                <span class="stepper__val" aria-live="polite">{t('driver.route.radiusValue', { km: state.form.radiusKm })}</span>
                <button type="button" class="stepper__btn" aria-label={t('driver.route.radiusMore')} disabled={state.form.radiusKm >= MAX_WORK_RADIUS_KM} onClick={() => actions.setForm({ radiusKm: state.form.radiusKm + 1 })}>+</button>
              </div>
            </div>
            <p class="card__note">{t('driver.route.radiusNote')}</p>

            <div class="field" style="margin-top:16px">
              <label class="field__label" for="min-earn-near">
                {t('driver.route.minEarnLabel')}
              </label>
              <input
                id="min-earn-near"
                class="input"
                type="number"
                inputMode="decimal"
                min="0"
                step="1"
                placeholder={t('driver.route.minEarnPlaceholder')}
                value={state.form.minEarn}
                onInput={(e) => actions.setForm({ minEarn: e.currentTarget.value })}
              />
            </div>
          </Card>

          <div class="scr__cta">
            <Button onClick={() => void actions.findNearby()} busy={state.busy === 'suggest'}>
              {t('driver.route.findNear')}
            </Button>
          </div>

          <div class="scr__foot">
            <ReadAloud text={() => t('driver.route.aloudNear', { km: state.form.radiusKm })} label={t('driver.readAloud')} />
            <ExplainerReset who={state.driver?.did} />
          </div>
        </>
      ) : (
        <RouteSearch state={state} actions={actions} />
      )}

      {/* Below the search, in both modes. Whichever way this driver is looking for work, they are about to
          drive a road — and the map of it only exists because the people driving it report it. */}
      <RoadSection state={state} actions={actions} />
      {/* CL5 — the counter beside the road. The same argument in a different building: nobody publishes
          what either will demand this month, so the people who meet them write it down. */}
      <CounterSection state={state} actions={actions} />
    </div>
  );
}

/**
 * 2026-12-03 — ON MY ROUTE: THE DRIVER'S ROUTES, ONE TAP EACH (the owner: "it should (like a contact page) open a list with
 * routes and a clear + Add new route … Next time they can just choose that route from their current location to a saved
 * destination"). Two drop-down lists stood here: "Starting from" and "Heading to", each a list of our shops and hubs with
 * "Choose a place" as its first line — which reads as a button that does nothing — and "Somewhere else…" as the only way to
 * name the market a driver actually drives to. Now a route is saved once and chosen with one tap; it starts where the phone
 * is. What a load must pay at least is still asked here, for every route.
 */
function RouteSearch({ state, actions }: RouteScreenProps) {
  const t = useT();
  return (
    <>
      <RoutesList state={state} actions={actions} onShift />
      <Card>
        <div class="field">
          <label class="field__label" for="min-earn">
            {t('driver.route.minEarnLabel')}
          </label>
          <input
            id="min-earn"
            class="input"
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            placeholder={t('driver.route.minEarnPlaceholder')}
            value={state.form.minEarn}
            onInput={(e) => actions.setForm({ minEarn: e.currentTarget.value })}
          />
          <span class="hint">{t('driver.routes.minEarnHint')}</span>
        </div>
      </Card>

      {state.route ? (
        <Button variant="link" full={false} busy={state.busy === 'suggest'} onClick={() => void actions.repeatRoute()}>
          {t('driver.repeat', { from: state.route.fromLabel, to: state.route.toLabel })}
        </Button>
      ) : null}

      <div class="scr__foot">
        <ReadAloud text={() => t('driver.routes.aloud')} label={t('driver.readAloud')} />
        <ExplainerReset who={state.driver?.did} />
      </div>
    </>
  );
}
