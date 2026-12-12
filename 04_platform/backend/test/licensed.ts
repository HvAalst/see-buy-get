import type { INestApplication } from '@nestjs/common';
import { CLEARING_LICENCES, ClearingLicenceService } from '../src/modules/pudo/clearing-licence.service';
import { ClearingConductService } from '../src/modules/pudo/clearing-conduct.service';

/**
 * 2026-12-11 — A CLEARING AGENT WHOSE LICENCE TWO OF OUR STAFF CHECKED (the clearing-agent plan, part 3), in every country that
 * asks one, for a test that is about something else and appoints it. The licence's own path — recorded by the agent, checked
 * by two, refused without — is the business test's. Twice the same changes nothing.
 */
export function licensed(app: INestApplication, entityId: string): void {
  const licences = app.get(ClearingLicenceService);
  const now = Date.now();
  const nextYear = new Date(now + 360 * 86_400_000).toISOString().slice(0, 10);
  for (const [country, c] of Object.entries(CLEARING_LICENCES)) {
    if (licences.runs(entityId, country, now)) continue;
    licences.declare(entityId, { country, number: `TEST-${country}-0001`, ...(c.dated ? { validUntil: nextYear } : {}) }, 'Test agent', now);
    licences.check(entityId, country, { name: 'First Checker', key: 'test:first' }, { outcome: 'matches', source: 'test list' }, now);
    licences.check(entityId, country, { name: 'Second Checker', key: 'test:second' }, { outcome: 'matches', source: 'test list' }, now);
  }
}

/**
 * 2026-12-11 — A CLEARING AGENT THAT AGREED TO THE CODE OF CONDUCT IN FORCE FOR ITS COUNTRY (the clearing-agent plan, part 6),
 * kept as its offer door keeps it, for a test that is about something else and reads the public directory. The door's own
 * path — refused without, agreed with the versions shown — is the business test's.
 */
export function keepsConduct(app: INestApplication, entityId: string): void {
  const conduct = app.get(ClearingConductService);
  const standing = conduct.standing(entityId);
  if (!standing.needed) return;
  const versions = Object.fromEntries(standing.documents.map((d) => [d.key, d.number]));
  conduct.record(entityId, conduct.requireFor(entityId, { versions })!, 'Test owner');
}
