import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { WayCard } from './screens/WayCard';
import type { PublicWay } from './types';

/*
 * 2026-12-13 — THE WAY IT GOES, STOP BY STOP (the owner: "when a parcel is minted, it will calculate and list the route it is
 * going to take … Build both"): the shops and hubs a parcel goes through, as its sender and its receiver read them on the
 * tracking page and in their own parcel.
 */
const rungs = (html: string) => [...html.matchAll(/<li class="([^"]*)"[^>]*>[\s\S]*?<span class="ladder__word">([^<]*)<\/span>(?:<span class="ladder__time">([^<]*)<\/span>)?/g)].map((m) => [m[2], m[3] ?? '', m[1].includes('--done') ? 'done' : m[1].includes('--now') ? 'now' : '']);

describe('a parcel’s way, as its sender and its receiver read it', () => {
  const onTheRoad: PublicWay = {
    kept: true,
    moving: true,
    stops: [
      { label: 'Duka Moja', kind: 'shop', state: 'passed' },
      { label: 'Nakuru', kind: 'hub', state: 'passed' },
      { label: 'Mfano Mini-Market', kind: 'shop', state: 'next' },
    ],
  };

  it('on the road: each stop by name, a hub said as a sorting hub, passed ones ticked and said, the one it is driven to said', () => {
    const html = renderToString(<WayCard way={onTheRoad} />);
    expect(html).toContain(t('send.track.way.title'));
    expect(html).toContain(t('send.track.way.kept'));
    // Never colour alone: a word on every stop that is not later, and the current one marked for a screen reader.
    expect(rungs(html)).toEqual([
      ['Duka Moja', t('send.track.way.passed'), 'done'],
      [t('send.track.way.hub', { name: 'Nakuru' }), t('send.track.way.passed'), 'done'],
      ['Mfano Mini-Market', t('send.track.way.coming'), 'now'],
    ]);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
  });

  it('standing at a hub: "Here now", the next "Next", the later ones only named', () => {
    const html = renderToString(<WayCard way={{ kept: true, moving: false, stops: [{ label: 'A', kind: 'shop', state: 'passed' }, { label: 'H', kind: 'hub', state: 'here' }, { label: 'K', kind: 'hub', state: 'next' }, { label: 'B', kind: 'shop', state: 'later' }] }} />);
    expect(rungs(html).map((r) => r[1])).toEqual([t('send.track.way.passed'), t('send.track.way.here'), t('send.track.way.next'), '']);
  });

  it('before it is taken in: said as the route planned now, not a promise; a store’s dispatch never named', () => {
    const html = renderToString(<WayCard way={{ kept: false, moving: false, stops: [{ label: '', kind: 'dock', state: 'next' }, { label: 'B', kind: 'shop', state: 'later' }] }} />);
    expect(html).toContain(t('send.track.way.planned'));
    expect(html).not.toContain(t('send.track.way.kept'));
    expect(rungs(html)[0][0]).toBe(t('send.track.way.dock'));
  });

  it('a hub by its name and the town it stands in, the town not said twice', () => {
    const html = renderToString(
      <WayCard way={{ kept: true, moving: false, stops: [{ label: 'A', kind: 'shop', state: 'passed' }, { label: 'Rift Sorting Ltd', kind: 'hub', state: 'here', town: 'Nakuru' }, { label: 'Kisumu Hub', kind: 'hub', state: 'next', town: 'Kisumu' }, { label: 'B', kind: 'shop', state: 'later' }] }} />,
    );
    expect(rungs(html).map((r) => r[0])).toEqual(['A', t('send.track.way.hubIn', { name: 'Rift Sorting Ltd', town: 'Nakuru' }), t('send.track.way.hub', { name: 'Kisumu Hub' }), 'B']);
    expect(t('send.track.way.hubIn', { name: 'Rift Sorting Ltd', town: 'Nakuru' })).toContain('Nakuru');
  });

  it('sent another way: says where it is going now', () => {
    expect(renderToString(<WayCard way={{ ...onTheRoad, headingTo: 'Kericho' }} />)).toContain(t('send.track.way.heading', { to: 'Kericho' }));
  });

  it('stands on the tracking page and in the person’s own parcel, and never for a parcel off its ladder', () => {
    const track = readFileSync('src/apps/genesis/screens/TrackScreen.tsx', 'utf8');
    // Inside the block drawn only for a parcel on its ladder.
    const onLadder = track.slice(track.indexOf('{res && !offLadder ? ('));
    expect(onLadder).toMatch(/\{res\.way \? <WayCard way=\{res\.way\} \/> : null\}/);
    expect(readFileSync('src/apps/genesis/screens/MyParcelsScreen.tsx', 'utf8')).toMatch(/\{!off && parcel\.way \? <WayCard way=\{parcel\.way\} \/> : null\}/);
  });
});
