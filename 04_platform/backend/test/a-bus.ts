import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

/**
 * 2026-12-04 — A BUS ON STAFF'S CORRIDOR LIST, the one driver with no app a bag is loaded onto: a shop, a hub or staff load
 * a bag only onto a driver on shift or a bus on a corridor list, never onto a badge nobody has (PudoController.loadBag; the
 * review of 12-04 found a bag loaded onto a made-up one). For the tests that load a bag onto a bus and are about something
 * else: a line of its own, nobody's risk rating on it, and the card the register gives the bus (its badge and code).
 */
export async function aBus(app: INestApplication, operator: Record<string, string>, name = 'Corridor bus'): Promise<string> {
  const http = () => request(app.getHttpServer());
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-10);
  const line = (await http().post('/v1/sbg/corridors').set(operator).send({ name: `${name} line ${stamp}`, originZone: `BusFrom${stamp}`, destZone: `BusTo${stamp}` }).expect(201)).body as { corridorId: string };
  const bus = (await http().post('/v1/sbg/drivers').set(operator).send({ driverDid: `did:glos:bus${stamp}`, name, corridorId: line.corridorId }).expect(201)).body as { badgeId: string; cardCode: string };
  // 2026-12-13 — what a counter is shown: the badge and the code on the bus driver's card (round C).
  return `${bus.badgeId}-${bus.cardCode}`;
}
