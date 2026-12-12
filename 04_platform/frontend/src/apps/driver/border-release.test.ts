import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { needsKeeping, noteMark } from '../../shared/keptPapers';
import { neverKept } from '../../shared/readcache';
import { releaseWords } from './screens/LoadsScreen';

/*
 * 2026-12-12 — THE RELEASE ON THE DRIVER'S CARD (part 7's weakness W3). Once the clearing agent records the release by customs on
 * the side the load enters, the load's card says so with the release's number, and the note kept on the phone is fetched again so
 * the copy shown at the border without signal carries it in box 13.
 */
describe('a load released by customs, on the driver’s card', () => {
  const at = '2026-12-12T09:00:00.000Z';

  it('says the release with its number and the agent, and its place where the agent gave one', () => {
    const plain = releaseWords({ reference: 'TZ-REL-9', at, agent: 'Namanga Clearing' }, t);
    expect(plain).toContain('TZ-REL-9');
    expect(plain).toContain('Namanga Clearing');
    expect(plain).not.toContain('{place}');
    const placed = releaseWords({ reference: 'TZ-REL-9', place: 'Namanga', at, agent: 'Namanga Clearing' }, t);
    expect(placed).toContain('Namanga');
    expect(placed).not.toBe(plain);
  });

  it('keeps the note again once the load is released, so the kept copy carries the release', () => {
    expect(noteMark({ status: 'in_transit' })).toBe('in_transit');
    const released = noteMark({ status: 'in_transit', borderRelease: { reference: 'TZ-REL-9' } });
    expect(released).not.toBe('in_transit');
    expect(released).toContain('TZ-REL-9');
    const kept = { html: '<html/>', keptAt: new Date().toISOString(), status: 'in_transit' };
    expect(needsKeeping(kept, noteMark({ status: 'in_transit' }))).toBe(false);
    expect(needsKeeping(kept, released)).toBe(true);
    expect(needsKeeping({ ...kept, status: released }, released)).toBe(false);
  });

  it('keeps the list of loads on the phone with the release on it, so a cold start with no signal at the border still shows it', () => {
    // The read cache keeps every read of the driver's loads; one taken out of it would show an empty list at the border.
    expect(neverKept('/v1/sbg/fleet/drivers/did%3Asbg%3Adriver-1/claims')).toBe(false);
  });
});
