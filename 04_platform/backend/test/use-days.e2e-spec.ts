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
    useCountryRuleBook({ answerOf: (country: string, item: string) => (item === 'use_counts' && country === 'KE' ? { on: true } : undefined) } as never);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('counts a refusal at the door and a refusal inside, by its route and its code, and reads them back to staff', async () => {
    // At the door: no sign-in at all is the app's own housekeeping only where the code says so.
    for (let i = 0; i < 10; i += 1) await http().post('/v1/sbg/ops/interest').set(from('KE')).send({}).expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    for (let i = 0; i < 12; i += 1) await http().post('/v1/sbg/join/steps').set(from('KE')).send({ role: 'nobody', step: 'phone' }).expect(400);
    await http().post('/v1/sbg/join/steps').set(from('NL')).send({ role: 'nobody', step: 'phone' }).expect(400);
    await http().post('/v1/sbg/join/steps').set(from('KE', { 'x-sbg-count': 'off' })).send({ role: 'nobody', step: 'phone' }).expect(400);
    await http().post('/v1/sbg/join/steps').set(from('KE', { 'x-sbg-client': 'tower/v1' })).send({ role: 'nobody', step: 'phone' }).expect(400);

    const token = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const view = (await http().get('/v1/sbg/ops/use/acts?days=7').set({ authorization: `Bearer ${token}` }).expect(200)).body as { items: Array<Record<string, unknown>> };
    const step = view.items.find((r) => r.act === 'POST sbg/join/steps');
    expect(step).toMatchObject({ country: 'KE', app: 'driver', asked: 12, refused: 12, reasons: [{ code: 'VALIDATION_FAILED', times: 12 }], device: [{ name: 'android', asked: 12, refused: 12 }], lang: [{ name: 'sw', asked: 12, refused: 12 }], town: [] });
    expect(view.items.every((r) => r.country === 'KE')).toBe(true);
    await http().get('/v1/sbg/ops/use/acts').expect(401);
    expect(app.get(UseDaysService).acts(7).items.length).toBe(view.items.length);
  });
});
