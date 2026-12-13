import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { LeftAtCounterSheet, leftReasonSaid } from './screens/LeftAtCounterSheet';

/*
 * 2026-12-13 — WHAT STAYED AT THE COUNTER, AND WHY (the counter reviewed by common practice: an exception list at every hand-over).
 * Each parcel the driver's vehicle could not take is named with the server's reason, in the shop's language.
 */
describe('what stayed at the counter after a hand-over', () => {
  it('names each parcel left with why, and says they wait for the next driver', () => {
    const html = renderToString(
      <LeftAtCounterSheet
        open
        items={[
          { parcelId: 'PUD-1', reason: 'vehicle_full' },
          { parcelId: 'PUD-2', reason: 'over_20kg_for_vehicle' },
          { parcelId: 'PUD-3', reason: 'in_a_bag' },
        ]}
        onDone={() => undefined}
      />,
    );
    expect(html).toContain(t('agent.left.titleMany', { count: 3 }));
    for (const id of ['PUD-1', 'PUD-2', 'PUD-3']) expect(html).toContain(id);
    expect(html).toContain(t('agent.left.vehicleFull'));
    expect(html).toContain(t('agent.left.tooHeavy', { kg: 20 }));
    expect(html).toContain(t('agent.left.inABag'));
    expect(html).toContain(t('agent.left.hint'));
  });

  it('says every reason the server gives in words, never its code', () => {
    const said = (r: string) => {
      const w = leftReasonSaid(r);
      return w.key;
    };
    expect(said('fragile_not_allowed_on_vehicle')).toBe('agent.left.fragile');
    expect(said('vehicle_missing_coldChain')).toBe('agent.left.notThisVehicle');
    expect(said('incompatible_cargo')).toBe('agent.left.notWithLoad');
    expect(said('custody_cap')).toBe('agent.left.riderCap');
    expect(said('held')).toBe('agent.left.held');
    expect(said('declared_lost')).toBe('agent.left.lost');
    expect(said('not_at_this_pudo')).toBe('agent.left.notHere');
    expect(said('status_Delivered')).toBe('agent.left.notWaiting');
    expect(said('something_new')).toBe('agent.left.other');
    expect(leftReasonSaid('over_12.5kg_for_vehicle').params).toEqual({ kg: 12.5 });
  });

  it('counts one as one', () => {
    expect(renderToString(<LeftAtCounterSheet open items={[{ parcelId: 'PUD-9', reason: 'held' }]} onDone={() => undefined} />)).toContain(t('agent.left.titleOne'));
  });

  it('opens after the hand-over, once the question about parcels going another way is answered', () => {
    const screen = readFileSync('src/apps/agent/screens/HandoverScreen.tsx', 'utf8');
    expect(screen).toMatch(/<LeftAtCounterSheet open=\{f\.left\.length > 0 && f\.offPlan\.length === 0\}/);
    const hook = readFileSync('src/apps/agent/useAgentApp.ts', 'utf8');
    expect(hook).toMatch(/const stayed = \(v\?\.rejected \?\? \[\]\)\.filter\(\(x\) => x\.reason !== 'off_plan'\)/);
  });
});
