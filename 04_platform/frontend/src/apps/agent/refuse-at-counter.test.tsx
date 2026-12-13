import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { COUNTER_REFUSAL_REASONS, RefuseAtCounterSheet, refuseReady } from './screens/RefuseAtCounterSheet';

/*
 * 2026-12-13 — A BOOKED PARCEL REFUSED AT THE COUNTER (the counter reviewed by common practice: a refusal is recorded with a
 * photo, and the sender told why). Why from a list, a photo of the parcel as it is, a few words for "something else"; the
 * booking stays open. Offered only for a booked parcel not yet taken in.
 */
describe('a booked parcel refused at the counter', () => {
  it('is sent only with a reason and a photo, and for something else a few words', () => {
    expect(refuseReady('', 'm1', '')).toBe(false);
    expect(refuseReady('damaged', '', '')).toBe(false);
    expect(refuseReady('damaged', 'm1', '')).toBe(true);
    expect(refuseReady('other', 'm1', '   ')).toBe(false);
    expect(refuseReady('other', 'm1', 'smells of fuel')).toBe(true);
  });

  it('offers the server’s reasons, each in the shop’s words, and says the booking stays open', () => {
    expect(COUNTER_REFUSAL_REASONS.map((r) => r.value)).toEqual(['forbidden_goods', 'poorly_packed', 'damaged', 'too_big', 'no_papers', 'label_unreadable', 'other']);
    const html = renderToString(<RefuseAtCounterSheet open parcelId="PUD-1" upload={async () => ({ mediaId: 'm1' }) as never} onRefuse={() => undefined} onClose={() => undefined} />);
    for (const r of COUNTER_REFUSAL_REASONS) expect(html).toContain(t(r.labelKey));
    expect(html).toContain(t('agent.refuse.lede'));
    expect(html).toContain(t('agent.refuse.title', { parcel: 'PUD-1' }));
  });

  it('is offered on the take-in only for a booked parcel not yet taken in, and starts afresh for each parcel', () => {
    const screen = readFileSync('src/apps/agent/screens/AcceptScreen.tsx', 'utf8');
    expect(screen).toMatch(/\{pm\.status === 'Created' && booked \? \(/);
    expect(screen).toMatch(/<RefuseAtCounterSheet\s+key=\{pm\.parcelId\}/);
  });
});
