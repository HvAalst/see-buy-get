import 'reflect-metadata';
import { ROLES_KEY } from '../../foundation/auth/scopes.decorator';
import { useCountryRuleBook } from './country-checklist';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { addSteps, addUse, middleBand, partsOf, reasonsOf, settled, sumUse, useActOf, useClientOf, useDeviceOf, useLangOf, type UseDay } from './use-days';
import { UseDaysController } from './use-days.controller';
import { UseDaysService, type UseSeen } from './use-days.service';
import { USE_KEPT_DAYS, USE_PATHS, UseReportDto } from './use-days.types';

/*
 * 2026-12-27 — WHERE PEOPLE STOP IN OUR APPS (slice 3 of analytics.html). What these hold: that nothing is counted in a country that did not switch
 * it on, nor where the phone turned it off, nor of the console; that a row holds counts and never who; that a number under ten is never said;
 * that a town is named only where ten accounts of its kind work; and that old days go.
 */
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1';

describe('what a request says of itself', () => {
  it('its app and version: of ours only, and never the console', () => {
    expect(useClientOf('driver/BrT5x9aQ')).toEqual({ app: 'driver', version: 'BrT5x9aQ' });
    expect(useClientOf('driver/<script>')).toEqual({ app: 'driver' });
    for (const other of ['tower/BrT5x9aQ', 'tv/1', 'curl', '', undefined, 'driver/a/b']) expect(useClientOf(other)).toBeUndefined();
  });

  it('a kind of device, and no make or model', () => {
    expect([ANDROID, IPHONE].map(useDeviceOf)).toEqual(['android', 'iphone']);
    expect(useDeviceOf('Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 Chrome/129.0 Safari/537.36')).toBe('tablet');
    expect(useDeviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/129.0 Safari/537.36')).toBe('computer');
    expect([useDeviceOf('curl/8.4'), useDeviceOf(undefined)]).toEqual(['other', 'other']);
  });

  it('a language of ours, and the act as the route is written', () => {
    expect([useLangOf('SW'), useLangOf('bg-BG'), useLangOf('de'), useLangOf(undefined)]).toEqual(['sw', 'bg', undefined, undefined]);
    expect(useActOf('post', '/v1/sbg/parcels/:id/pickup')).toBe('POST sbg/parcels/:id/pickup');
    expect([useActOf('GET', '/v1/health'), useActOf('GET', undefined)]).toEqual([undefined, undefined]);
  });
});

describe('the counts of a day', () => {
  const day = (): UseDay => ({ n: 0, ok: 0, by: {} });

  it('adds one to the act and to each part it is cut by, and says why it was refused', () => {
    const row = day();
    addUse(row, { country: 'KE', device: 'android', lang: 'sw', version: 'v1' }, false, 'CODE_MISMATCH');
    addUse(row, { country: 'KE', device: 'android', version: 'v2' }, true);
    expect(row).toEqual({ n: 2, ok: 1, codes: { CODE_MISMATCH: 1 }, by: { device: { android: [2, 1] }, lang: { sw: [1, 0] }, version: { v1: [1, 0], v2: [1, 1] } } });
    expect(sumUse([row, row])).toMatchObject({ n: 4, ok: 2, codes: { CODE_MISMATCH: 2 }, by: { device: { android: [4, 2] } } });
  });

  it('says no number under ten: not of a reason, not of a part', () => {
    const row = day();
    for (let i = 0; i < 12; i += 1) addUse(row, { country: 'KE', device: 'android' }, false, i < 10 ? 'CODE_MISMATCH' : 'NOT_FOUND');
    for (let i = 0; i < 9; i += 1) addUse(row, { country: 'KE', device: 'iphone' }, false, 'NOT_FOUND');
    expect(reasonsOf(row)).toEqual([{ code: 'NOT_FOUND', times: 11 }, { code: 'CODE_MISMATCH', times: 10 }]);
    expect(partsOf(row, 'device')).toEqual([{ name: 'android', asked: 12, refused: 12 }, { name: 'iphone' }]);
    // A read: only its refusals are counted, so "asked" is never said.
    expect(partsOf(row, 'device', { read: true })[0]).toEqual({ name: 'android', refused: 12 });
  });

  it('puts the versions of an app in order, the newest first', () => {
    const row = day();
    for (const version of ['old', 'new']) for (let i = 0; i < 10; i += 1) addUse(row, { country: 'KE', device: 'android', version }, false, 'X');
    expect(partsOf(row, 'version', { firstDay: (v) => (v === 'new' ? '2026-12-26T10:00:00Z' : '2026-12-01T10:00:00Z') }).map((p) => p.name)).toEqual(['new', 'old']);
  });
});

describe('the count of what our apps are refused', () => {
  const T0 = Date.parse('2026-12-27T09:00:00Z');
  const DAY = 86_400_000;
  const shops = (n: number, city: string, country = 'KE') => Array.from({ length: n }, (_, i) => ({ did: `did:${city}:${i}`, country, city }));
  const build = (list = [...shops(10, 'Nairobi'), ...shops(1, 'Kisii')]) => {
    const agents = { find: (did: string) => list.find((a) => a.did === did), countryOf: (a: { country: string }) => a.country, list: () => list };
    const service = new UseDaysService(agents as never);
    const kept = (service as unknown as { days: Map<string, UseDay> }).days;
    kept.clear();
    (service as unknown as { versions: Map<string, unknown> }).versions.clear();
    return { service, kept };
  };
  const on = (...countries: string[]) => useCountryRuleBook({ answerOf: (country: string, item: string) => (item === 'use_counts' && countries.includes(country) ? { on: true } : undefined) } as never);
  const shop = (did: string): UseSeen['auth'] => ({ active: true, role: 'agent', did, actorName: 'Wanjiru' }) as never;
  const refusal = (over: Partial<UseSeen> = {}): UseSeen => ({ method: 'POST', route: '/v1/sbg/parcels/:id/pickup', status: 409, code: 'CODE_MISMATCH', client: 'agent/v1', userAgent: ANDROID, lang: 'sw', auth: shop('did:Nairobi:0'), ...over });
  afterEach(() => useCountryRuleBook(undefined as never));

  it('counts nothing until a country switched it on', () => {
    const { service, kept } = build();
    useCountryRuleBook(undefined as never);
    service.seen(refusal(), T0);
    on('NL');
    service.seen(refusal(), T0);
    expect(kept.size).toBe(0);
    on('KE');
    service.seen(refusal(), T0);
    expect([...kept.keys()]).toEqual(['2026-12-27|KE|agent|act|POST sbg/parcels/:id/pickup']);
    expect(service.acts(7, null, T0).countingIn).toEqual(['KE']);
  });

  it('counts nothing of a phone that turned it off, of the console, of a sign-in renewed, or where no country is known', () => {
    const { service, kept } = build();
    on('KE');
    service.seen(refusal({ off: true }), T0);
    service.seen(refusal({ client: 'tower/v1' }), T0);
    service.seen(refusal({ status: 401, code: 'UNAUTHORIZED' }), T0);
    service.seen(refusal({ auth: undefined }), T0);
    service.seen(refusal({ auth: undefined, readCountry: 'XX' }), T0);
    expect(kept.size).toBe(0);
    service.seen(refusal({ auth: undefined, readCountry: 'KE' }), T0);
    expect(kept.size).toBe(1);
  });

  it('holds counts and never who: no name, no account, no address', () => {
    const { service, kept } = build();
    on('KE');
    service.seen(refusal(), T0);
    const all = JSON.stringify([...kept.entries()]);
    expect(all).not.toMatch(/did:|Wanjiru|Chrome|Android 10/);
    expect([...kept.values()][0]).toEqual({ n: 1, ok: 0, codes: { CODE_MISMATCH: 1 }, by: { device: { android: [1, 0] }, lang: { sw: [1, 0] }, version: { v1: [1, 0] }, town: { Nairobi: [1, 0] } } });
  });

  it('names a town only where ten or more accounts of its kind work', () => {
    const { service } = build();
    on('KE');
    for (let i = 0; i < 12; i += 1) service.seen(refusal({ auth: shop('did:Nairobi:3') }), T0);
    for (let i = 0; i < 12; i += 1) service.seen(refusal({ auth: shop('did:Kisii:0') }), T0);
    const [row] = service.acts(7, null, T0).items;
    expect(row).toMatchObject({ country: 'KE', app: 'agent', act: 'POST sbg/parcels/:id/pickup', asked: 24, refused: 24, town: [{ name: 'Nairobi', asked: 12, refused: 12 }] });
    expect(JSON.stringify(row)).not.toContain('Kisii');
  });

  it('counts what is done whole and what is looked up only when it is refused; the most refused first', () => {
    const { service } = build();
    on('KE');
    for (let i = 0; i < 30; i += 1) service.seen(refusal({ status: 201, code: undefined }), T0);
    for (let i = 0; i < 11; i += 1) service.seen(refusal(), T0);
    for (let i = 0; i < 40; i += 1) service.seen(refusal({ method: 'GET', route: '/v1/sbg/parcels/:id', status: 200, code: undefined }), T0);
    for (let i = 0; i < 15; i += 1) service.seen(refusal({ method: 'GET', route: '/v1/sbg/parcels/:id', status: 404, code: 'NOT_FOUND' }), T0);
    service.seen(refusal({ route: '/v1/sbg/parcels/accept', status: 201, code: undefined }), T0);
    const items = service.acts(7, null, T0).items;
    expect(items.map((r) => [r.act, r.asked, r.refused, r.read])).toEqual([
      ['GET sbg/parcels/:id', undefined, 15, true],
      ['POST sbg/parcels/:id/pickup', 41, 11, undefined],
    ]);
  });

  it('adds up the days asked for, in the reader’s own countries, and drops days past the ninety kept', () => {
    const { service, kept } = build([...shops(10, 'Nairobi'), ...shops(10, 'Amsterdam', 'NL')]);
    on('KE', 'NL');
    for (const back of [0, 6, 20, USE_KEPT_DAYS]) for (let i = 0; i < 10; i += 1) service.seen(refusal(), T0 - back * DAY);
    for (let i = 0; i < 10; i += 1) service.seen(refusal({ auth: shop('did:Amsterdam:0') }), T0);
    expect(service.acts(7, ['KE'], T0).items.map((r) => [r.country, r.refused])).toEqual([['KE', 20]]);
    expect(service.acts(30, ['KE'], T0)).toMatchObject({ since: '2026-11-28', days: 30, items: [{ refused: 30 }] });
    expect(service.acts(12, null, T0).days).toBe(30);
    service.seen(refusal(), T0 + DAY);
    expect([...kept.keys()].some((k) => k.startsWith('2026-09-28'))).toBe(false);
  });

  it('the apps’ own counting is not something people did', () => {
    const { service, kept } = build();
    on('KE');
    for (const route of ['/v1/sbg/use/report', '/v1/sbg/join/steps']) service.seen(refusal({ route, status: 200, code: undefined }), T0);
    expect(kept.size).toBe(0);
  });

  it('is staff’s to read', () => {
    for (const read of [UseDaysController.prototype.acts, UseDaysController.prototype.paths]) expect(Reflect.getMetadata(ROLES_KEY, read)).toEqual(['operator']);
  });

  /* SLICE 4 — how far people get: what the apps add up of their own steps. */
  const app = (over: Partial<UseSeen> = {}) => ({ client: 'agent/v1', userAgent: ANDROID, lang: 'sw', auth: shop('did:Nairobi:0'), ...over });

  it('takes an app’s sums where the country counts, and says so; elsewhere it takes nothing and tells the app to stop', () => {
    const { service, kept } = build();
    useCountryRuleBook(undefined as never);
    expect(service.report(app(), { steps: [{ step: 'take-in', n: 1, ok: 0 }] }, T0)).toBe(false);
    on('KE');
    expect(service.report(app({ off: true }), { steps: [{ step: 'take-in', n: 1, ok: 0 }] }, T0)).toBe(false);
    expect(service.report(app({ client: 'tower/v1' }), { steps: [{ step: 'take-in', n: 1, ok: 0 }] }, T0)).toBe(false);
    expect(service.report(app({ auth: undefined }), { steps: [{ step: 'take-in', n: 1, ok: 0 }] }, T0)).toBe(false);
    expect(kept.size).toBe(0);
    expect(service.report(app(), { steps: [{ step: 'take-in', n: 1, ok: 0 }, { step: 'take-in/size', n: 1, ok: 1, took: [0, 1, 0, 0, 0], codes: ['CAMERA_DENIED'] }] }, T0)).toBe(true);
    expect([...kept.entries()]).toEqual([
      ['2026-12-27|KE|agent|step|take-in', { n: 1, ok: 0, by: { device: { android: [1, 0] }, lang: { sw: [1, 0] }, version: { v1: [1, 0] }, town: { Nairobi: [1, 0] } } }],
      ['2026-12-27|KE|agent|step|take-in/size', { n: 1, ok: 1, took: [0, 1, 0, 0, 0], codes: { CAMERA_DENIED: 1 }, by: { device: { android: [1, 1] }, lang: { sw: [1, 1] }, version: { v1: [1, 1] }, town: { Nairobi: [1, 1] } } }],
    ]);
    // And they are not read as something the server refused.
    expect(service.acts(7, null, T0).items).toEqual([]);
  });

  it('takes only the paths and steps of the list', () => {
    const { service, kept } = build();
    on('KE');
    service.report(app(), { steps: [{ step: 'take-in/elsewhere', n: 5, ok: 0 }, { step: 'my-name-is', n: 5, ok: 0 }, { step: 'constructor', n: 5, ok: 0 }, { step: 'take-in', n: 0, ok: 0 }] }, T0);
    expect(kept.size).toBe(0);
  });

  it('says how far people got: the path that loses most first, its steps in order, where they stop and why', () => {
    const { service } = build();
    on('KE');
    for (let i = 0; i < 4; i += 1) {
      service.report(app(), { steps: [{ step: 'hand-out', n: 10, ok: 9, took: [0, 9, 0, 0, 0] }] }, T0);
      service.report(app(), { steps: [
        { step: 'take-in/photo', n: 6, ok: 3, took: [0, 0, 0, 3, 0], codes: ['CAMERA_DENIED', 'CAMERA_DENIED', 'CAMERA_DENIED'] },
        { step: 'take-in/size', n: 10, ok: 8, took: [8, 0, 0, 0, 0] },
        { step: 'take-in', n: 10, ok: 5, took: [0, 0, 0, 0, 5] },
      ] }, T0);
    }
    const view = service.paths(7, null, T0);
    expect(view).toMatchObject({ days: 7, least: 10, countingIn: ['KE'] });
    expect(view.items.map((r) => [r.path, r.begun, r.finished, r.took])).toEqual([['take-in', 40, 20, 4], ['hand-out', 40, 36, 1]]);
    expect(view.items[0].steps.map((s) => [s.step, s.reached, s.left, s.took, s.problems])).toEqual([
      // Eight did not go on: under ten is no number.
      ['size', 40, undefined, 0, []],
      ['photo', 24, 12, 3, [{ code: 'CAMERA_DENIED', times: 12 }]],
    ]);
    expect(view.items[0].device).toEqual([{ name: 'android', asked: 40, refused: 20 }]);
    expect(service.paths(7, ['NL'], T0).items).toEqual([]);
  });

  it('reached before midnight and gone on after it: never more gone on than came', () => {
    expect(settled({ n: 1, ok: 3, by: { device: { android: [1, 3] } } })).toEqual({ n: 1, ok: 1, by: { device: { android: [1, 1] } } });
  });

  it('the middle band of time, from ten on', () => {
    expect([middleBand(undefined), middleBand([9, 0, 0, 0, 0]), middleBand([4, 1, 5, 0, 0]), middleBand([4, 0, 6, 0, 0]), middleBand([0, 0, 0, 0, 10])]).toEqual([undefined, undefined, 1, 2, 4]);
  });

  it('a made-up code cannot make a row grow without end', () => {
    const row: UseDay = { n: 0, ok: 0, by: {} };
    addSteps(row, { country: 'KE', device: 'other' }, { n: 1, ok: 0, codes: Array.from({ length: 60 }, (_, i) => `CODE_${i}`) });
    expect(Object.keys(row.codes!).length).toBe(40);
  });

  it('at the door: names, small numbers and codes, and never a sentence', () => {
    const wrong = (step: object) => validateSync(plainToInstance(UseReportDto, { steps: [step] }), { whitelist: true, forbidNonWhitelisted: true }).length;
    expect(wrong({ step: 'take-in/size', n: 1, ok: 1, took: [1, 0, 0, 0, 0], codes: ['NOT_FOUND'] })).toBe(0);
    for (const bad of [{ step: 'take-in/size/more', n: 1, ok: 1 }, { step: 'Wanjiru', n: 1, ok: 1 }, { step: 'take-in', n: 51, ok: 1 }, { step: 'take-in', n: 1.5, ok: 1 }, { step: 'take-in', n: 1, ok: 1, codes: ['My number is 0712'] }, { step: 'take-in', n: 1, ok: 1, took: [1, 1, 1, 1, 1, 1] }, { step: 'take-in', n: 1, ok: 1, note: 'x' }]) expect(wrong(bad)).toBeGreaterThan(0);
    for (const [path, steps] of Object.entries(USE_PATHS)) for (const step of steps) expect(wrong({ step: `${path}/${step}`, n: 1, ok: 0 })).toBe(0);
  });
});
