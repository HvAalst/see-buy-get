import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { readFileSync } from 'node:fs';
import { formatDate, t } from '../../shared/i18n';
import { leftAboardLine, trackSummary } from './logic';
import { TrackScreen } from './screens/TrackScreen';
import type { TrackView } from './types';
import type { SendActions, SendState } from './useSendApp';

/* 2026-12-17 — E13: a parcel whose bag stayed aboard its vehicle when the driver's shift ended says so on its page in Send, with why
   and when — never the driver's own words, which the server does not send here. */
describe('a parcel kept aboard at a shift’s end, in Send', () => {
  const at = '2026-12-17T16:30:00.000Z';
  it('says when the shift ended and why, in words', () => {
    const when = formatDate(at, { dateStyle: 'medium', timeStyle: 'short' });
    expect(leftAboardLine({ why: 'breakdown', at }, t)).toBe(t('send.leftAboard.line', { when, reason: t('send.leftAboard.why.breakdown') }));
    expect(leftAboardLine({ why: 'staff', at }, t)).toContain(t('send.leftAboard.why.staff'));
    // A why this app does not know yet reads as another reason, never as a code.
    expect(leftAboardLine({ why: 'snowed_in', at }, t)).toContain(t('send.leftAboard.why.other'));
    expect(leftAboardLine({ why: 'snowed_in', at }, t)).not.toContain('snowed_in');
  });

  it('shows a note on the parcel’s page while it is aboard', () => {
    const screen = readFileSync('src/apps/genesis/screens/MyParcelsScreen.tsx', 'utf8');
    expect(screen).toContain(`{parcel.leftAboard ? <Note tone="info" icon="bag" title={t('send.leftAboard.title')} detail={leftAboardLine(parcel.leftAboard, t)} /> : null}`);
  });
});

/* 2026-12-17 (round 5) — the page a sender or receiver opens to follow a parcel by its tracking code says it too: the same line, the
   reason its steps carry, never the driver's own words (the server sends none here). Read aloud as it is shown. */
describe('a parcel kept aboard, on the public tracking page', () => {
  const at = '2026-12-17T16:30:00.000Z';
  const parcel = (over: Partial<TrackView> = {}): TrackView => ({ ref: 'PUD-1', status: 'On_Bus', size: 'M', destination: 'Mama Njeri', destZone: 'Z-B', steps: [], ...over }) as TrackView;
  const tracked = (v: TrackView) => renderToString(<TrackScreen state={{ result: v, key: 'K', recent: [] } as unknown as SendState} actions={{} as SendActions} />);

  it('shows why and when while it is aboard, and nothing once it is not', () => {
    const html = tracked(parcel({ leftAboard: { why: 'several_days', at } }));
    expect(html).toContain(t('send.leftAboard.title'));
    expect(html).toContain(escape(leftAboardLine({ why: 'several_days', at }, t)));
    expect(tracked(parcel())).not.toContain(t('send.leftAboard.title'));
  });

  it('reads it aloud as it is shown', () => {
    const said = trackSummary(parcel({ leftAboard: { why: 'breakdown', at } }), t);
    expect(said).toContain(t('send.leftAboard.title'));
    expect(said).toContain(leftAboardLine({ why: 'breakdown', at }, t));
    expect(trackSummary(parcel(), t)).not.toContain(t('send.leftAboard.title'));
  });
});

/** As the page writes text: the few characters a renderer escapes. */
function escape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
