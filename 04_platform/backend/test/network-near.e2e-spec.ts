import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

/**
 * 2026-12-17 — SHOPS NEAR YOU AND WHERE WE ARE, OVER THE WIRE (the front page once live). Read by anybody with no sign-in,
 * cached like the other network reads, and never naming a shop by its internal id; a position is asked with two decimals.
 */
describe('the shops near you, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
  });

  it('answers a town’s shops and the shops near a point, with no sign-in and no shop’s id', async () => {
    const towns = (await http().get('/v1/sbg/network/towns').expect(200)).body.items as Array<{ slug: string; shops: Array<{ location?: { lat: number; lng: number } }> }>;
    const pulse = (await http().get('/v1/sbg/network/pulse').expect(200)).body as { townList: Array<{ slug: string; country: string; collected7d?: number }> };
    // Where we are: every town of the pulse says its country; a week is said only from twenty.
    for (const row of pulse.townList) {
      expect(row.country).toMatch(/^[A-Z]{2}$/);
      if (row.collected7d !== undefined) expect(row.collected7d).toBeGreaterThanOrEqual(20);
    }
    const town = towns[0];
    if (!town) return; // an empty network: nothing near anybody, and nothing to read
    const res = await http().get(`/v1/sbg/network/near?town=${town.slug}`).expect(200);
    expect(res.headers['cache-control']).toContain('max-age=300');
    const items = res.body.items as Array<{ slug: string; open: boolean }>;
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(10);
    expect(items.every((s) => s.slug === town.slug && typeof s.open === 'boolean')).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/did:|"did"|closureId|phone/i);
    // 2026-12-17 — a shop's whole week, Sunday first, where it set hours: seven days of HH:MM spans on a named clock; its planned
    // closures by their days, never why. The same on a town page.
    const shops = [...res.body.items, ...town.shops] as Array<{ week?: string[][][]; clock?: string; closedDays?: Array<Record<string, string>> }>;
    for (const s of shops) {
      if (s.week) {
        expect(s.week).toHaveLength(7);
        for (const day of s.week) for (const span of day) expect(span.join('-')).toMatch(/^\d{2}:\d{2}-\d{2}:\d{2}$/);
      }
      if (s.clock) expect(s.week).toBeDefined();
      for (const c of s.closedDays ?? []) expect(Object.keys(c).sort()).toEqual(['from', 'to']);
    }
    expect(JSON.stringify(towns)).not.toMatch(/closureId|"reason"/);

    const pin = town.shops.find((s) => s.location)?.location;
    if (pin) {
      const near = await http().get(`/v1/sbg/network/near?lat=${pin.lat.toFixed(2)}&lng=${pin.lng.toFixed(2)}`).expect(200);
      expect((near.body.items as unknown[]).length).toBeGreaterThan(0);
    }
  });

  it('refuses a question with neither a town nor a whole position', async () => {
    await http().get('/v1/sbg/network/near').expect(400);
    await http().get('/v1/sbg/network/near?lat=1.2').expect(400);
    await http().get('/v1/sbg/network/near?lat=91&lng=0').expect(400);
    await http().get('/v1/sbg/network/near?town=Not%20a%20slug!').expect(400);
  });
});
