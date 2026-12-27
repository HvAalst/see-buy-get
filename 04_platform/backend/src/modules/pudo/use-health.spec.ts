import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { useCountryRuleBook } from './country-checklist';
import type { UseDay } from './use-days';
import { UseDaysService } from './use-days.service';
import { UseReportDto } from './use-days.types';
import { UseHealthService } from './use-health.service';

/*
 * 2026-12-27 — APP HEALTH (slice 5 of analytics.html). What these hold: an error is its kind and its place and never its message; a release is held
 * against the one before it, and the last two days against the two weeks before; nothing is called worse on few; and staff are told once.
 */
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
const T0 = Date.parse('2026-12-27T09:00:00Z');
const DAY = 86_400_000;

describe('app health', () => {
  const build = () => {
    const use = new UseDaysService();
    const inside = use as unknown as { days: Map<string, UseDay>; versions: Map<string, unknown> };
    inside.days.clear();
    inside.versions.clear();
    const health = new UseHealthService(use);
    (health as unknown as { firstSeen: Map<string, unknown> }).firstSeen.clear();
    return { use, health, kept: inside.days };
  };
  type Sums = Parameters<UseDaysService['report']>[1];
  const send = (use: UseDaysService, version: string, at: number, sums: Sums, country = 'KE') => use.report({ client: `agent/${version}`, userAgent: ANDROID, lang: 'sw', readCountry: country }, sums, at);
  /** So many begun and finished, in messages of ten. */
  const went = (use: UseDaysService, version: string, at: number, begun: number, finished: number, path = 'take-in') => {
    for (let i = 0; i < begun; i += 10) send(use, version, at, { steps: [{ step: path, n: 10, ok: Math.max(0, Math.min(10, finished - i)) }] });
  };
  beforeEach(() => useCountryRuleBook({ answerOf: (country: string, item: string) => (item === 'use_counts' && ['KE', 'NL'].includes(country) ? { on: true } : undefined) } as never));
  afterEach(() => useCountryRuleBook(undefined as never));

  it('takes an error by its kind and place, and never a message', () => {
    const wrong = (fault: object) => validateSync(plainToInstance(UseReportDto, { faults: [fault] }), { whitelist: true, forbidNonWhitelisted: true }).length;
    expect(wrong({ name: 'TypeError', at: 'SendScreen:1:20345', n: 1 })).toBe(0);
    expect(wrong({ name: 'NotLoaded', n: 1 })).toBe(0);
    for (const bad of [{ name: 'TypeError: x is not a function', n: 1 }, { name: 'TypeError', at: 'https://x/a.js:1:2', n: 1 }, { name: 'TypeError', n: 1, message: 'x' }, { name: 'TypeError', n: 0 }]) expect(wrong(bad)).toBeGreaterThan(0);
    const { use, health } = build();
    for (let i = 0; i < 12; i += 1) send(use, 'v1', T0, { faults: [{ name: 'TypeError', at: 'index:1:20345', n: 1 }] });
    send(use, 'v1', T0, { faults: [{ name: 'NotLoaded', n: 3 }] });
    const { faults } = health.health(7, null, T0);
    expect(faults.map((f) => [f.country, f.app, f.name, f.at, f.times])).toEqual([['KE', 'agent', 'TypeError', 'index:1:20345', 12], ['KE', 'agent', 'NotLoaded', undefined, undefined]]);
    expect(faults[0].version).toMatchObject([{ name: 'v1', refused: 12 }]);
  });

  it('keeps no more than sixty different errors of an app on one day', () => {
    const { use, kept } = build();
    for (let i = 0; i < 80; i += 1) send(use, 'v1', T0, { faults: [{ name: 'TypeError', at: `index:1:${i}`, n: 1 }] });
    expect(kept.size).toBe(60);
    send(use, 'v1', T0, { faults: [{ name: 'TypeError', at: 'index:1:3', n: 1 }] });
    expect(kept.get('2026-12-27|KE|agent|fault|TypeError index:1:3')?.n).toBe(2);
  });

  it('says of each release, the newest first, how it opened, was answered and went', () => {
    const { use, health } = build();
    send(use, 'old', T0 - 5 * DAY, { waits: [{ what: 'open', took: [10, 10, 0, 0, 0] }, { what: 'answer', took: [30, 0, 0, 0, 10] }] });
    send(use, 'new', T0, { waits: [{ what: 'open', took: [5, 0, 0, 7, 0] }] });
    went(use, 'new', T0, 20, 12);
    const [row] = health.health(30, null, T0).items;
    expect(row).toMatchObject({ country: 'KE', app: 'agent' });
    expect(row.releases.map(({ from: _f, ...r }) => r)).toEqual([
      // Five opened fast: under ten is no number.
      { version: 'new', opened: 12, begun: 20, finished: 12 },
      { version: 'old', opened: 20, openedFast: 20, answered: 40, answeredFast: 30 },
    ]);
    expect(health.health(30, ['NL'], T0).items).toEqual([]);
  });

  it('a release that finishes ten of every hundred fewer is worse; nine fewer, or on too few, is not', () => {
    const one = build();
    went(one.use, 'old', T0 - 5 * DAY, 100, 90);
    went(one.use, 'new', T0 - DAY, 100, 80);
    expect(one.health.worse(T0)).toEqual([expect.objectContaining({ country: 'KE', app: 'agent', what: 'finish', path: 'take-in', before: 0.9, now: 0.8, version: 'new', since: '2026-12-27' })]);
    const two = build();
    went(two.use, 'old', T0 - 5 * DAY, 100, 90);
    went(two.use, 'new', T0 - DAY, 100, 81);
    expect(two.health.worse(T0)).toEqual([]);
    const three = build();
    went(three.use, 'old', T0 - 5 * DAY, 100, 90);
    went(three.use, 'new', T0 - DAY, 40, 0);
    expect(three.health.worse(T0)).toEqual([]);
  });

  it('errors are worse at twice as many per opening, from twenty on', () => {
    const { use, health } = build();
    for (const [v, at, n] of [['old', T0 - 5 * DAY, 2], ['new', T0, 8]] as const) for (let i = 0; i < 5; i += 1) send(use, v, at, { waits: [{ what: 'open', took: [20, 0, 0, 0, 0] }], faults: [{ name: 'TypeError', at: 'index:1:9', n }] });
    expect(health.worse(T0)).toEqual([expect.objectContaining({ what: 'faults', before: 0.1, now: 0.4, version: 'new' })]);
  });

  it('what breaks without a release shows in the last two days beside the two weeks before', () => {
    const { use, health } = build();
    for (let d = 3; d < 10; d += 1) send(use, 'v1', T0 - d * DAY, { waits: [{ what: 'answer', took: [100, 0, 0, 0, 0] }] });
    send(use, 'v1', T0, { waits: [{ what: 'answer', took: [40, 0, 0, 0, 60] }] });
    expect(health.worse(T0)).toEqual([{ country: 'KE', app: 'agent', what: 'answer', before: 1, now: 0.4, since: '2026-12-27' }]);
  });

  it('is told once for all that was found on one day, keeps its day while it lasts, and is new when it comes back', () => {
    const { use, health } = build();
    went(use, 'old', T0 - 5 * DAY, 100, 90);
    went(use, 'new', T0, 100, 60);
    went(use, 'old', T0 - 5 * DAY, 100, 90, 'hand-out');
    went(use, 'new', T0, 100, 60, 'hand-out');
    expect(health.toTell(T0)).toEqual([{ country: 'KE', since: '2026-12-27', count: 2 }]);
    expect(health.toTell(T0 + DAY)).toEqual([{ country: 'KE', since: '2026-12-27', count: 2 }]);
    // Put right by a newer release: gone.
    went(use, 'newer', T0 + DAY + 1, 100, 90);
    went(use, 'newer', T0 + DAY + 1, 100, 90, 'hand-out');
    expect(health.toTell(T0 + 2 * DAY)).toEqual([]);
  });
});
