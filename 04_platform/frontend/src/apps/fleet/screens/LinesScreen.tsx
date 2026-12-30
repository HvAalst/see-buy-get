import { Button, Card, ErrorNote, Explainer, Listing, Note, Pill, ReadAloud } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { LineEndField, LinePreview, LineReachTools, useLineZones } from '../../../shared/ui/LineEnds';
import { lineBlocker, ownLines } from '../logic';
import type { FleetActions, FleetState } from '../useFleetApp';

/**
 * F1 — THE FLEET'S OWN LINES.
 *
 * A manager could only ever choose among the corridors the network drew, which is right for the network's
 * buses and wrong for a fleet that runs its own road every day. In a country where the network only MATCHES,
 * that fleet IS the local operator, and without a way to put its routes on the map there is nothing to match.
 *
 * So a fleet proposes; the network publishes. The status is said plainly, because a line that is "saved" and
 * a line that routes parcels are different facts, and a manager who confuses them sends a driver to a counter
 * that will refuse the handover.
 *
 * 2026-12-30 — both ends are pinned on the map or taken from the zones we are in, never typed (the owner; shared/lineZones.ts), and a
 * line of theirs with an end where nobody of ours is says so here.
 */
export function LinesScreen({ state, actions }: { state: FleetState; actions: FleetActions }) {
  const t = useT();
  const mine = ownLines(state.corridors, state.manager?.did);
  const waiting = mine.filter((c) => c.status === 'proposed').length;
  const f = state.lForm;
  const blocker = lineBlocker(f, state.corridors);
  const held = useLineZones(actions.lineZones, Boolean(state.manager));
  const countries = state.dashboard?.country ? [state.dashboard.country] : [];
  // 2026-12-07 — stopped by SeeBuyGet staff: no new line until it may work again (the review of W5). Said above the form, and the
  // button that could only be refused is not offered; why is on the dashboard.
  const stopped = Boolean(state.dashboard?.stopped);

  return (
    <div class="scr">
      <h1 class="scr__title">{t('fleet.lines.title')}</h1>
      <Explainer who={state.manager?.did} id="fleet.lines.how" text={t('fleet.lines.lede')} />

      {stopped ? <Note tone="danger" icon="block" title={t('fleet.stopped.title')} detail={t('fleet.lines.stoppedDetail')} /> : null}

      {/* The server's own sentence for a refusal (a stop said by the fleet's name), not the shared "not taking new work". */}
      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} asSaid /> : null}

      <Card>
        {mine.length === 0 ? (
          <p class="hint">{t('fleet.lines.none')}</p>
        ) : (
          <Listing rows={mine} words={(c) => [c.name, c.originZone, c.destZone, c.schedule, c.status]}>
            {(shown) => (
              <div class="rows" role="list">
                {shown.map((c) => (
                  <div key={c.corridorId} class="row row--static" role="listitem">
                    <span class="row__body">
                      <span class="row__t">{c.name}</span>
                      <span class="row__s">{`${c.originZone} → ${c.destZone}${c.schedule ? ` · ${c.schedule}` : ''}`}</span>
                    </span>
                    <span class="row__end">
                      {c.status === 'proposed' ? (
                        <Pill tone="info">{t('fleet.lines.proposed')}</Pill>
                      ) : c.status === 'blocked' ? (
                        <Pill tone="warn">{t('fleet.lines.blocked')}</Pill>
                      ) : (
                        <Pill tone="ok">{t('fleet.lines.active')}</Pill>
                      )}
                    </span>
                    {c.reach ? <LineReachTools line={c} reach={c.reach} held={held} at={actions.lineZoneAt} countries={countries} onChange={actions.changeLineEnds} /> : null}
                  </div>
                ))}
              </div>
            )}
          </Listing>
        )}
      </Card>

      <Card title={t('fleet.lines.newTitle')}>
        <div class="field">
          <span class="field__label">{t('fleet.lines.origin')}</span>
          <LineEndField
            side="origin"
            label={t('fleet.lines.origin')}
            value={{ zone: f.originZone, pin: f.originPin }}
            onChange={(end) => actions.setLForm({ originZone: end.zone, originPin: end.pin })}
            other={f.destZone}
            held={held}
            at={actions.lineZoneAt}
            countries={countries}
          />
        </div>
        <div class="field" style="margin-top:12px">
          <span class="field__label">{t('fleet.lines.dest')}</span>
          <LineEndField
            side="dest"
            label={t('fleet.lines.dest')}
            value={{ zone: f.destZone, pin: f.destPin }}
            onChange={(end) => actions.setLForm({ destZone: end.zone, destPin: end.pin })}
            other={f.originZone}
            held={held}
            at={actions.lineZoneAt}
            countries={countries}
          />
        </div>
        <LinePreview origin={{ zone: f.originZone, pin: f.originPin }} dest={{ zone: f.destZone, pin: f.destPin }} />
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="l-name">
            {t('fleet.lines.name')}
          </label>
          <input
            id="l-name"
            class="input"
            value={f.name}
            placeholder={f.originZone && f.destZone ? `${f.originZone} → ${f.destZone}` : ''}
            onInput={(e) => actions.setLForm({ name: e.currentTarget.value })}
          />
        </div>
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="l-vehicle">
            {t('fleet.lines.vehicle')}
          </label>
          <select id="l-vehicle" class="select" value={f.vehicleType} onChange={(e) => actions.setLForm({ vehicleType: e.currentTarget.value === 'truck' ? 'truck' : 'bus' })}>
            <option value="bus">{t('fleet.lines.bus')}</option>
            <option value="truck">{t('fleet.lines.truck')}</option>
          </select>
        </div>
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="l-schedule">
            {t('fleet.lines.schedule')}
          </label>
          <input id="l-schedule" class="input" value={f.schedule} placeholder={t('fleet.lines.schedulePh')} onInput={(e) => actions.setLForm({ schedule: e.currentTarget.value })} />
        </div>
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="l-note">
            {t('fleet.lines.note')}
          </label>
          <input id="l-note" class="input" value={f.note} onInput={(e) => actions.setLForm({ note: e.currentTarget.value })} />
          <p class="hint">{t('fleet.lines.noteHint')}</p>
        </div>
        <div style="margin-top:14px">
          <Button chevron={false} onClick={() => void actions.proposeLine()} disabled={stopped || blocker !== null} busy={state.busy === 'line'}>
            {t('fleet.lines.cta')}
          </Button>
          {!stopped && blocker ? <p class="hint" style="margin-top:8px">{t(blocker)}</p> : null}
        </div>
      </Card>

      <div class="scr__foot">
        <ReadAloud text={() => t('fleet.lines.aloud', { count: mine.length, waiting })} label={t('fleet.readAloud')} />
      </div>
    </div>
  );
}
