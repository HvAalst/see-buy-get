import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { TO_LOOK_ALONG_KEY, isLookingAlong } from '../../foundation/auth/looking-along';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { CarrierController } from './carrier.controller';
import { LiveController } from './live.controller';
import { NotificationsController } from './notifications.controller';
import { PartnerAppController } from './partner-app.controller';
import { PartnerContactService } from './partner-contact.service';
import { LOOK_CODE_MS, PartnerLookService } from './partner-look.service';
import { PartnerStandingService, STUCK_DAYS } from './partner-standing.service';
import { SelfBillingController } from './self-billing.controller';
import { staffNoticeSources } from './staff-notice.sources';

/**
 * 2026-12-29 — A MEMBER OF OUR STAFF FOR EVERY PARTNER (the owner), WHO SEES ITS APP AS THE PARTNER DOES, TO READ. Over the wire it is
 * tested in test/partner-looking-along.e2e-spec.ts; here, what time and people do to it: who is a contact now, how long a code and a
 * notice last, and at which step a partner stands.
 */
const NOW = Date.parse('2026-12-29T09:00:00Z');
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW - days * DAY).toISOString();
const NILE = { entityId: 'nile', did: 'did:glos:nile', name: 'Nile Parcels', kind: 'partner', jurisdiction: 'UG', status: 'draft', createdAt: at(30) };
const LAKE = { entityId: 'lake', did: 'did:glos:lake', name: 'Lake Couriers', kind: 'partner', jurisdiction: 'UG', status: 'active', createdAt: at(90) };
const OURS = { entityId: 'sbg-ug', did: 'did:glos:ug', name: 'SeeBuyGet Uganda', kind: 'sister', jurisdiction: 'UG', status: 'active', createdAt: at(400) };
const person = (operatorId: string, roles: string[], countries: string[]) => ({ operatorId, name: operatorId[0].toUpperCase() + operatorId.slice(1), email: `${operatorId}@sbg.test`, roles, countries });
const actor = (id: string, roles: string[] = []) => ({ active: true, role: 'operator', actorName: id[0].toUpperCase() + id.slice(1), revocationKey: `operator:${id}`, staffRoles: roles }) as unknown as IntrospectionResult;

function aWorld() {
  const staff = [person('ada', ['admin'], ['UG', 'KE']), person('vera', ['vetting'], ['UG']), person('sam', ['support'], ['UG']), person('mo', ['money'], ['UG']), person('kim', ['money'], ['KE'])];
  const list = [NILE, LAKE, OURS].map((e) => ({ ...e })) as Array<typeof NILE & { hold?: unknown }>;
  const told: Array<{ entityId: string; name: string }> = [];
  let looks: (entityId: string, key: string) => boolean = () => false;
  let contact: (entityId: string) => string | undefined = () => undefined;
  const people: Record<string, Array<{ state: string; invitedAt: string; joinedAt?: string }>> = {};
  const changed: Record<string, string> = {};
  const entities = {
    find: (id: string) => list.find((e) => e.entityId === id),
    get: (id: string) => list.find((e) => e.entityId === id)!,
    list: () => list,
    changes: (id: string) => (changed[id] ? [{ at: changed[id] }] : []),
  };
  const members = {
    readLookers: (fn: typeof looks) => void (looks = fn),
    readContact: (fn: typeof contact) => void (contact = fn),
    tellContact: (entityId: string, name: string) => void told.push({ entityId, name }),
    meForLook: (entityId: string, name: string) => ({ entityId, memberName: name, looking: true }),
    membersOf: (id: string) => people[id] ?? [],
  };
  const minted: Array<Record<string, string>> = [];
  const auth = { mintLookingSession: (i: Record<string, string>) => (minted.push(i), { access_token: 'T' }) };
  const read: Array<{ by?: string; route: string; record: string }> = [];
  const reads = { note: (a: IntrospectionResult, route: string, record: string) => void read.push({ by: a.actorName, route, record }) };
  const missing: Record<string, number> = { nile: 2 };
  const permit: Record<string, Record<string, unknown>> = {};
  const permits = { viewFor: (id: string) => ({ state: 'none', possible: true, ...permit[id] }), pricesView: (id: string) => ({ setAt: permit[id]?.setAt }) };
  const readiness = { readinessOf: (id: string) => ({ items: Array.from({ length: 3 }, (_, i) => ({ met: i >= (missing[id] ?? 0) })) }) };
  const contacts = new PartnerContactService(entities as never, { onStaff: () => staff } as never, members as never);
  const look = new PartnerLookService(entities as never, members as never, contacts, auth as never, reads as never);
  const standing = new PartnerStandingService(entities as never, members as never, contacts, permits as never, readiness as never, undefined);
  return { staff, list, told, people, changed, minted, read, missing, permit, contacts, look, standing, mayLook: (id: string, key: string) => looks(id, key), nameOf: (id: string) => contact(id) };
}
const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
    return undefined;
  } catch (err) {
    return (err as { code?: string }).code;
  }
};

describe('a partner’s contact at SeeBuyGet', () => {
  it('chosen among staff of its country, told to the partner once by name, and gone the moment they leave or move', () => {
    const w = aWorld();
    expect(w.contacts.viewFor('nile', actor('ada', ['admin'])).choices?.map((p) => p.staffId)).toEqual(['ada', 'mo', 'sam', 'vera']);
    expect(w.contacts.viewFor('nile', actor('sam', ['support'])).choices).toBeUndefined();
    expect(codeOf(() => w.contacts.set('nile', { leadId: 'kim' }, 'Ada', NOW))).toBe('VALIDATION_FAILED');
    expect(codeOf(() => w.contacts.set('nile', { leadId: 'vera', otherIds: ['kim'] }, 'Ada', NOW))).toBe('VALIDATION_FAILED');
    expect(codeOf(() => w.contacts.set('sbg-ug', { leadId: 'vera' }, 'Ada', NOW))).toBe('NOT_FOUND');

    w.contacts.set('nile', { leadId: 'vera', otherIds: ['sam', 'sam', 'vera'] }, 'Ada', NOW);
    expect(w.nameOf('nile')).toBe('Vera');
    expect(w.contacts.viewFor('nile', actor('sam'))).toMatchObject({ lead: { staffId: 'vera', name: 'Vera' }, others: [{ staffId: 'sam', name: 'Sam' }], setBy: 'Ada', mine: true, mayLook: true });
    // Somebody added beside the same contact is no news to the partner.
    w.contacts.set('nile', { leadId: 'vera', otherIds: [] }, 'Ada', NOW + 1);
    expect(w.told).toEqual([{ entityId: 'nile', name: 'Vera' }]);

    w.staff.find((p) => p.operatorId === 'vera')!.countries = ['KE'];
    expect(w.nameOf('nile')).toBeUndefined();
    expect(w.contacts.isContact('nile', 'operator:vera')).toBe(false);
    expect(w.contacts.withoutOne().map((p) => p.entityId)).toEqual(['nile', 'lake']);
  });

  it('2027-01-01 — says who else keeps the money of its country, before the first part is done, and which of them look after it', () => {
    const w = aWorld();
    const others = (key?: string) => w.contacts.otherKeepersOf('nile', key);
    // Mo alone keeps the money of Uganda: with them the first, nobody is left to be the second.
    expect(others('operator:vera').map((p) => p.name)).toContain('Mo');
    expect(others('operator:mo').map((p) => p.name)).not.toContain('Mo');
    // Somebody who keeps it in Kenya, or who only answers questions here, is not said to be able to.
    expect(others('operator:mo').map((p) => p.name)).not.toEqual(expect.arrayContaining(['Kim']));
    expect(others('operator:mo').map((p) => p.name)).not.toEqual(expect.arrayContaining(['Sam']));
    w.staff.push(person('lee', ['money'], ['*']));
    expect(others('operator:mo')).toEqual(expect.arrayContaining([{ name: 'Lee' }]));
    w.contacts.set('nile', { leadId: 'mo' }, 'Ada', NOW);
    expect(others('operator:lee')).toEqual(expect.arrayContaining([{ name: 'Mo', contact: true }]));
  });

  it('a request taken on: the one chosen with it, else whoever takes it on where they work there, else nobody', () => {
    const w = aWorld();
    expect(w.contacts.forRequest('UG', { leadId: 'vera', otherIds: ['sam'] }, actor('ada'))).toEqual({ leadId: 'vera', otherIds: ['sam'] });
    expect(w.contacts.forRequest('UG', {}, actor('ada'))).toEqual({ leadId: 'ada', otherIds: [] });
    expect(w.contacts.forRequest('UG', {}, actor('kim'))).toBeUndefined();
    expect(codeOf(() => w.contacts.forRequest('UG', { leadId: 'kim' }, actor('ada')))).toBe('VALIDATION_FAILED');
  });

  it('prepares the approval of a partner and never gives it; whoever is not its contact may', () => {
    const w = aWorld();
    w.contacts.set('nile', { leadId: 'vera', otherIds: ['sam'] }, 'Ada', NOW);
    expect(codeOf(() => w.contacts.refuseContact('nile', 'operator:vera'))).toBe('FORBIDDEN');
    expect(codeOf(() => w.contacts.refuseContact('nile', 'operator:sam'))).toBe('FORBIDDEN');
    expect(codeOf(() => w.contacts.refuseContact('nile', 'operator:ada'))).toBeUndefined();
    expect(codeOf(() => w.contacts.refuseContact('lake', 'operator:vera'))).toBeUndefined();
  });
});

describe('looking along in a partner’s app', () => {
  it('for its contacts and the money role of its country, each by their own account; nobody else', () => {
    const w = aWorld();
    expect(codeOf(() => w.look.start('nile', actor('vera'), NOW))).toBe('FORBIDDEN');
    expect(codeOf(() => w.look.start('nile', actor('kim', ['money']), NOW))).toBe('FORBIDDEN');
    expect(codeOf(() => w.look.start('nile', { active: true, role: 'operator' } as never, NOW))).toBe('FORBIDDEN');
    expect(codeOf(() => w.look.start('sbg-ug', actor('mo', ['money']), NOW))).toBe('NOT_FOUND');
    expect(w.look.start('nile', actor('mo', ['money']), NOW).code).toMatch(/^pl_.{20,}/);
    w.contacts.set('nile', { leadId: 'vera' }, 'Ada', NOW);
    expect(w.look.start('nile', actor('vera'), NOW).code).toMatch(/^pl_/);
    // On record with who looked, at whose app.
    expect(w.read).toEqual([
      { by: 'Mo', route: 'GET /v1/sbg/partner/me', record: 'nile' },
      { by: 'Vera', route: 'GET /v1/sbg/partner/me', record: 'nile' },
    ]);
  });

  it('the code opens it once, within two minutes, and not once they are no contact any more', () => {
    const w = aWorld();
    w.contacts.set('nile', { leadId: 'vera' }, 'Ada', NOW);
    const { code } = w.look.start('nile', actor('vera'), NOW);
    expect(w.look.take(code, NOW + 1000)).toMatchObject({ token: { access_token: 'T' }, partner: { entityId: 'nile', memberName: 'Vera', looking: true } });
    expect(w.minted).toEqual([{ did: 'did:glos:nile', tenant: 'nile', name: 'Vera', staffKey: 'operator:vera' }]);
    expect(codeOf(() => w.look.take(code, NOW + 1000))).toBe('NOT_FOUND');
    const late = w.look.start('nile', actor('vera'), NOW).code;
    expect(codeOf(() => w.look.take(late, NOW + LOOK_CODE_MS))).toBe('NOT_FOUND');
    const gone = w.look.start('nile', actor('vera'), NOW).code;
    w.contacts.set('nile', { leadId: 'sam' }, 'Ada', NOW);
    expect(codeOf(() => w.look.take(gone, NOW + 1000))).toBe('NOT_FOUND');
    // A look already open ends with it: asked on every request (PartnerMemberService.requireReader).
    expect(w.mayLook('nile', 'operator:vera')).toBe(false);
    expect(w.mayLook('nile', 'operator:sam')).toBe(true);
  });

  it('is told from a partner’s own person by the key it answers to', () => {
    expect(isLookingAlong({ role: 'partner', revocationKey: 'operator:vera' })).toBe(true);
    expect(isLookingAlong({ role: 'partner', revocationKey: 'did:person:1' })).toBe(false);
    expect(isLookingAlong({ role: 'partner' })).toBe(false);
    expect(isLookingAlong({ role: 'operator', revocationKey: 'operator:vera' })).toBe(false);
    expect(isLookingAlong(undefined)).toBe(false);
  });

  it('every door marked for it only reads, and each is one we decided on', () => {
    const marked = [PartnerAppController, CarrierController, SelfBillingController, LiveController, NotificationsController].flatMap((c) => {
      const proto = c.prototype as unknown as Record<string, unknown>;
      return Object.getOwnPropertyNames(proto).flatMap((name) => {
        const h = proto[name];
        if (typeof h !== 'function' || Reflect.getMetadata(TO_LOOK_ALONG_KEY, h) !== true) return [];
        return [`${RequestMethod[Reflect.getMetadata(METHOD_METADATA, h) as number]} ${String(Reflect.getMetadata(PATH_METADATA, h))}`];
      });
    });
    expect(marked.sort()).toEqual(
      [
        'GET inbox',
        'GET live',
        'GET partner/me',
        'GET partner/me/accounts',
        'GET partner/me/fee',
        'GET partner/me/fee/:invoiceId/page',
        'GET partner/me/mollie',
        'GET partner/me/money',
        'GET partner/me/owed',
        // 2027-01-01 — where its payment key stands, never the key: whoever helps the company sees what it sees.
        'GET partner/me/payout-key',
        'GET partner/me/payouts',
        'GET partner/me/permit',
        'GET partner/me/prices',
        'GET partner/me/statements',
        'GET self-billing/:kind/:id',
        'GET self-billing/:kind/:id/invoices/:invoiceId/invoice.html',
      ].sort(),
    );
  });
});

describe('where each partner stands', () => {
  it('the first step not done, whose turn it is, and those that work without one', () => {
    const w = aWorld();
    w.permit.lake = { state: 'given', agreedAt: at(60), givenAt: at(58), setAt: at(61) };
    w.missing.lake = 0;
    w.people.lake = [{ state: 'joined', invitedAt: at(80), joinedAt: at(79) }];
    const row = (id: string) => w.standing.list(actor('vera'), NOW).items.find((r) => r.entityId === id)!;
    expect(row('nile')).toMatchObject({ next: 'invited', turn: 'staff', days: 30, stuck: true, mine: false, mayLook: false });
    expect(row('lake')).toMatchObject({ stuck: false });
    expect(row('lake')).not.toHaveProperty('next');
    // Those that stopped stand first; a company of ours is no partner.
    expect(w.standing.list(undefined, NOW).items.map((r) => r.entityId)).toEqual(['nile', 'lake']);

    w.people.nile = [{ state: 'invited', invitedAt: at(3) }];
    expect(row('nile')).toMatchObject({ next: 'joined', turn: 'partner', days: 3, stuck: false });
    w.people.nile = [{ state: 'joined', invitedAt: at(3), joinedAt: at(2) }];
    expect(row('nile')).toMatchObject({ next: 'papers', turn: 'partner' });
    expect(row('nile').steps.find((s) => s.step === 'papers')).toEqual({ step: 'papers', done: false, missing: 2 });
    w.missing.nile = 0;
    w.changed.nile = at(1);
    expect(row('nile')).toMatchObject({ next: 'prices', days: 1 });
    w.permit.nile = { setAt: at(1) };
    expect(row('nile')).toMatchObject({ next: 'permission', turn: 'partner' });
    // It asked: the permission is ours to give.
    w.permit.nile = { setAt: at(1), agreedAt: at(0), state: 'asked' };
    expect(row('nile')).toMatchObject({ next: 'live', turn: 'staff', days: 0 });
  });

  it('nothing done for a week is told to its contacts, again each week, and never of one on hold', () => {
    const w = aWorld();
    w.contacts.set('nile', { leadId: 'vera', otherIds: ['sam'] }, 'Ada', NOW - 30 * DAY);
    w.people.nile = [{ state: 'joined', invitedAt: at(9), joinedAt: at(STUCK_DAYS) }];
    const stuck = (now: number) => w.standing.stuck(now).filter((p) => p.entityId === 'nile');
    expect(stuck(NOW - 1)).toEqual([]);
    expect(stuck(NOW)).toEqual([{ entityId: 'nile', country: 'UG', weeks: 1, lastAt: at(STUCK_DAYS), contacts: ['vera', 'sam'] }]);
    const ids = (now: number) =>
      staffNoticeSources({ partnersStuck: w.standing })
        .flatMap((s) => s.read(now))
        .filter((r) => r.opens === 'nile')
        .map((r) => [r.id, r.onlyFor]);
    expect(ids(NOW)).toEqual(ids(NOW + 6 * DAY));
    expect(ids(NOW + 7 * DAY)[0][0]).not.toBe(ids(NOW)[0][0]);
    expect(ids(NOW)[0][1]).toEqual(['vera', 'sam']);
    w.list[0].hold = { at: at(1) };
    expect(stuck(NOW)).toEqual([]);
  });

  it('whoever is chosen is told so for two weeks at most, each of them by themselves', () => {
    const w = aWorld();
    w.contacts.set('nile', { leadId: 'vera', otherIds: ['sam'] }, 'Ada', NOW);
    const told = (now: number) =>
      staffNoticeSources({ partnerContacts: w.contacts })
        .flatMap((s) => s.read(now))
        .filter((r) => r.alone);
    expect(told(NOW).map((r) => r.onlyFor)).toEqual([['vera'], ['sam']]);
    // Changed to somebody else beside them: those who stay are not told again.
    const before = told(NOW + DAY).map((r) => r.id);
    w.contacts.set('nile', { leadId: 'vera', otherIds: ['sam', 'mo'] }, 'Ada', NOW + DAY);
    expect(told(NOW + DAY).map((r) => r.id)).toEqual(expect.arrayContaining(before));
    expect(told(NOW + 15 * DAY)).toEqual([]);
  });
});
