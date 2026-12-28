import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { useCountryRuleBook } from '../src/modules/pudo/country-checklist';
import { UseDaysService } from '../src/modules/pudo/use-days.service';

/**
 * 2026-12-27 — A REFUSAL COUNTED AS IT LEAVES (use-days.middleware.ts), over the wire: the one at the door too, which no interceptor sees, with the
 * route as it is written and the code it carried — and nothing at all where the country did not switch it on, or the phone turned it off.
 */
describe('what our apps are refused, counted', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const from = (country: string, more: Record<string, string> = {}) => ({ 'x-sbg-client': 'driver/v1', 'cf-ipcountry': country, 'x-sbg-lang': 'sw', 'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) Chrome/129.0.0.0 Mobile Safari/537.36', ...more });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    useCountryRuleBook({ answerOf: (country: string, item: string) => ((item === 'use_counts' && country === 'KE') || (item === 'visit_counts' && country === 'BG') ? { on: true } : undefined) } as never);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('counts a refusal at the door and a refusal inside, by its route and its code, and reads them back to staff', async () => {
    // At the door: no sign-in at all is the app's own housekeeping only where the code says so.
    for (let i = 0; i < 10; i += 1) await http().post('/v1/sbg/ops/interest').set(from('KE')).send({}).expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    const wrong = (headers: Record<string, string>) => http().post('/v1/sbg/identity/login').set(headers).send({ phone: 7 }).expect(400);
    for (let i = 0; i < 12; i += 1) await wrong(from('KE'));
    await wrong(from('NL'));
    await wrong(from('KE', { 'x-sbg-count': 'off' }));
    await wrong(from('KE', { 'x-sbg-client': 'tower/v1' }));

    const token = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const view = (await http().get('/v1/sbg/ops/use/acts?days=7').set({ authorization: `Bearer ${token}` }).expect(200)).body as { items: Array<Record<string, unknown>> };
    const step = view.items.find((r) => r.act === 'POST sbg/identity/login');
    expect(step).toMatchObject({ country: 'KE', app: 'driver', asked: 12, refused: 12, reasons: [{ code: 'VALIDATION_FAILED', times: 12 }], device: [{ name: 'android', asked: 12, refused: 12 }], lang: [{ name: 'sw', asked: 12, refused: 12 }], town: [] });
    expect(view.items.every((r) => r.country === 'KE')).toBe(true);
    await http().get('/v1/sbg/ops/use/acts').expect(401);
    expect(app.get(UseDaysService).acts(7).items.length).toBe(view.items.length);
  });

  it('takes what an app added up of its own steps, signed in or not, and reads it back to staff', async () => {
    const steps = [{ step: 'sign-in', n: 10, ok: 0 }, { step: 'sign-in/ask', n: 12, ok: 1, codes: ['TIMEOUT'] }];
    const send = (headers: Record<string, string>, body: object = { steps }) => http().post('/v1/sbg/use/report').set(headers).send(body);
    expect((await send(from('KE')).expect(200)).body).toEqual({ counting: true });
    expect((await send(from('NL')).expect(200)).body).toEqual({ counting: false });
    // A sign-in that ran out is no reason to turn it away: it is read as none.
    expect((await send(from('KE', { authorization: 'Bearer old' })).expect(200)).body).toEqual({ counting: true });
    await send(from('KE'), { steps: [{ step: 'a sentence', n: 1, ok: 0 }] }).expect(400);
    const token = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const view = (await http().get('/v1/sbg/ops/use/paths?days=7').set({ authorization: `Bearer ${token}` }).expect(200)).body as { items: unknown[] };
    expect(view.items).toEqual([expect.objectContaining({ country: 'KE', app: 'driver', path: 'sign-in', begun: 20, device: [{ name: 'android', asked: 20, refused: 20 }], steps: [expect.objectContaining({ step: 'ask', reached: 24, left: 22, problems: [{ code: 'TIMEOUT' }] })] })]);
    await http().get('/v1/sbg/ops/use/paths').expect(401);
  });

  it('takes what went wrong in the app itself and how long it took, and says of each release how it does', async () => {
    const send = (version: string, body: object) => http().post('/v1/sbg/use/report').set(from('KE', { 'x-sbg-client': `fleet/${version}` })).send(body);
    for (let i = 0; i < 10; i += 1) await send('v1', { faults: [{ name: 'TypeError', at: 'index:1:20345', n: 1 }], waits: [{ what: 'open', took: [6, 0, 0, 4, 0] }, { what: 'answer', took: [2, 1, 0, 0, 0] }] }).expect(200);
    // A message of an error can hold a name: it is not taken.
    await send('v1', { faults: [{ name: 'TypeError', message: 'x of Amina is undefined', n: 1 }], waits: [{ what: 'open', took: [1] }] }).expect(200);
    await send('v1', { faults: [{ name: 'Cannot read x', n: 1 }] }).expect(400);
    const token = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const view = (await http().get('/v1/sbg/ops/use/health?days=7').set({ authorization: `Bearer ${token}` }).expect(200)).body as { items: Array<{ app: string }>; faults: unknown[]; worse: unknown[] };
    expect(view.items.filter((r) => r.app === 'fleet')).toEqual([{ country: 'KE', app: 'fleet', releases: [expect.objectContaining({ version: 'v1', opened: 101, openedFast: 61, answered: 30, answeredFast: 30, faults: 11 })] }]);
    expect(view.faults).toEqual([expect.objectContaining({ country: 'KE', app: 'fleet', name: 'TypeError', at: 'index:1:20345', times: 10 }), expect.not.objectContaining({ at: expect.anything() })]);
    // One time is under ten: named, and no number to it.
    expect(view.faults[1]).toEqual({ country: 'KE', app: 'fleet', name: 'TypeError', device: [{ name: 'android' }], lang: [{ name: 'sw' }], version: [{ name: 'v1', from: expect.any(String) }], town: [] });
    expect(JSON.stringify(view)).not.toContain('Amina');
    expect(view.worse).toEqual([]);
    await http().get('/v1/sbg/ops/use/health').expect(401);
  });

  it('2026-12-28 — takes how far the visits to the site came, where a country switched on that alone, and reads them back to staff', async () => {
    const send = (country: string, visits: object[]) => http().post('/v1/sbg/use/report').set(from(country, { 'x-sbg-client': 'home/v1' })).send({ visits });
    const open = { at: 'open', from: 'search', landed: 'front', n: 12 };
    expect((await send('BG', [open, { at: 'tap', from: 'search', landed: 'front', first: 'earn', n: 11 }]).expect(200)).body).toEqual({ counting: true });
    // KE counts the use of the apps and not the visits: the site is answered that something is counted, and no visit is.
    expect((await send('KE', [open]).expect(200)).body).toEqual({ counting: true });
    expect((await send('NL', [open]).expect(200)).body).toEqual({ counting: false });
    await send('BG', [{ ...open, from: 'https://a.page/of-somebody' }]).expect(400);
    const token = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const view = (await http().get('/v1/sbg/ops/use/visits?days=7').set({ authorization: `Bearer ${token}` }).expect(200)).body as { items: unknown[]; countingIn: string[] };
    expect(view.countingIn).toEqual(['BG']);
    expect(view.items).toEqual([expect.objectContaining({ country: 'BG', opened: 12, tapped: 11, first: [{ name: 'earn', tapped: 11 }], lang: [{ name: 'sw', opened: 12, tapped: 11 }] })]);
    await http().get('/v1/sbg/ops/use/visits').expect(401);
  });
});
