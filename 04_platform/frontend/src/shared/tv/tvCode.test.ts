import { describe, expect, it } from 'vitest';
import { intentOf } from '../launch';
import { checkScan } from '../scan';
import { appWithCode, tvAddress, tvCodeOf, tvCodeSaid, tvLink } from './tvCode';

/*
 * 2026-12-24 — THE CODE A TELEVISION SHOWS, read from whatever the phone meets: the address in its square code, that address handed on
 * to an app, or what somebody typed off the screen — and nothing else taken for one.
 */
describe('the code a television shows', () => {
  it('is read from its address, from the app’s own, and as it is typed', () => {
    expect(tvCodeOf('https://seebuyget.com/tv/?c=K7M2P9QX')).toBe('K7M2P9QX');
    expect(tvCodeOf('https://seebuyget.com/mdp/?screen=K7M2P9QX#top')).toBe('K7M2P9QX');
    for (const typed of ['K7M2P9QX', 'k7m2p9qx', 'K7M2-P9QX', ' k7m2 p9qx ', 'K7M2–P9QX']) expect(tvCodeOf(typed), typed).toBe('K7M2P9QX');
  });

  it('nothing else is one: too short, too long, a letter that is never in one, another address', () => {
    for (const not of ['', null, undefined, 'K7M2P9Q', 'K7M2P9QXX', 'K7M2P9Q0', 'K7M2P9QO', 'K7M2P9Q1', 'K7M2P9QI', 'K7M2P9QL', 'https://seebuyget.com/tv/', 'https://seebuyget.com/send/?parcel=pcl_1', 'pcl_12345678']) expect(tvCodeOf(not), String(not)).toBeNull();
  });

  it('is written in two fours, and its square code carries the page’s own address', () => {
    expect(tvCodeSaid('K7M2P9QX')).toBe('K7M2-P9QX');
    expect(tvLink('https://seebuyget.com', 'K7M2P9QX')).toBe('https://seebuyget.com/tv/?c=K7M2P9QX');
    expect(tvAddress()).toBe('seebuyget.com/tv');
  });

  it('the app’s camera takes it where a screen is wanted, and says any other code is not one', () => {
    expect(checkScan('https://seebuyget.com/tv/?c=K7M2P9QX', 'screen')).toEqual({ value: 'K7M2P9QX', mismatch: false, scannedKind: 'screen' });
    expect(checkScan('sbg:parcel:pcl_1', 'screen')).toMatchObject({ value: null, mismatch: true });
    expect(checkScan('https://example.com/', 'screen')).toMatchObject({ value: null, mismatch: true });
  });

  it('opened from the phone’s own camera, the Hub and the Business app are handed the code; a bad one opens nothing', () => {
    expect(appWithCode('/mdp/', 'K7M2P9QX')).toBe('/mdp/?screen=K7M2P9QX');
    expect(intentOf('https://seebuyget.com/mdp/?screen=K7M2P9QX')?.screen).toBe('K7M2P9QX');
    expect(intentOf('https://seebuyget.com/business/?screen=k7m2-p9qx')?.screen).toBe('K7M2P9QX');
    expect(intentOf('https://seebuyget.com/mdp/?screen=%3Cscript%3E')?.screen).toBeUndefined();
  });
});
