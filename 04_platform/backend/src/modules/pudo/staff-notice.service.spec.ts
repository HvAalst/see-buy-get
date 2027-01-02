import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { StaffCountryRegistry } from '../../foundation/auth/staff-country.registry';
import { OperatorAccountService, operatorKey } from '../../foundation/entity/operator-account.service';
import type { MailService } from '../../foundation/mail/mail.service';
import type { CorridorService } from './corridor.service';
import type { DriverService } from './driver.service';
import { ExchangeRatesService } from './exchange-rates.service';
import type { LiveService } from './live.service';
import type { MdpService } from './mdp.service';
import { NotificationService } from './notification.service';
import { OutboxPushSender } from './push-sender';
import type { RenewedIdService } from './renewed-id.service';
import type { RiskRegisterService } from './risk-register.service';
import { clockIn, inQuietHours, rowRuleOf, StaffNoticeService, type StaffPerson } from './staff-notice.service';
import type { NoticeReads } from './staff-notice.sources';
import { StaffNoticesController } from './staff-notices.controller';

/*
 * 2026-12-05 — STAFF NOTICES (the owner: "We need notification of staff when they do not have their console open"). Held to
 * here: each thing is told to the staff whose role and country it is for and to nobody else, never to the first person of a
 * two-person step; urgent things at once, the rest hourly and only with no console open, and the morning on their own clock;
 * nothing off duty or in quiet hours, except an urgent thing nobody opened in 30 minutes, which goes to everybody it is for
 * and by email; counts and screen names only.
 */

const T0 = Date.parse('2026-12-04T10:00:00Z'); // 13:00 in Nairobi
const MIN = 60_000;

const person = (operatorId: string, name: string, roles: string[], countries: string[]): StaffPerson => ({ operatorId, name, email: `${operatorId}@seebuyget.example`, roles, countries });
const AMINA = person('op-amina', 'Amina Otieno', ['support'], ['KE']);
const BRIAN = person('op-brian', 'Brian de Vries', ['support'], ['NL']);
const CHLOE = person('op-chloe', 'Chloe Wanjiru', ['support', 'vetting'], ['*']);
const DAWIT = person('op-dawit', 'Dawit Bekele', ['vetting'], ['KE']);
const ESTHER = person('op-esther', 'Esther Mwangi', ['admin'], ['*']);
const FAITH = person('op-faith', 'Faith Njeri', ['languages'], ['KE']);

const country = (id: string) => (id.includes(':KE') ? ['KE'] : id.includes(':NL') ? ['NL'] : id.includes(':TZ') ? ['TZ'] : []);

function setUp(people: StaffPerson[] = [AMINA, BRIAN, CHLOE, DAWIT, ESTHER, FAITH]) {
  const sender = new OutboxPushSender();
  const notifications = new NotificationService(sender);
  const registry = new StaffCountryRegistry();
  for (const kind of ['flag-subject', 'driver', 'account-move', 'parcel', 'freight', 'id-dispute', 'entity', 'stop-subject', 'hand-credit'] as const) registry.register(kind, country);
  const open = new Set<string>();
  const live = { consoleOpenFor: (key: string) => open.has(key) } as unknown as LiveService;
  const mail = { send: jest.fn(async () => true) };
  const staff = { onStaff: () => people.map((p) => ({ ...p })) } as unknown as OperatorAccountService;
  const svc = new StaffNoticeService(notifications, staff, live, registry, mail as unknown as MailService);
  const q = {
    cases: [] as Array<{ caseId: string; subject: string; severity: string; escalatedAt?: string }>,
    drivers: [] as Array<{ did: string }>,
    moves: [] as Array<{ moveId: string; state: 'asked' | 'checked'; first?: { name: string; key?: string } }>,
    support: [] as Array<{ reference: string; urgent?: boolean }>,
    fleets: [] as Array<{ did: string; jurisdiction?: string; step: 'papers' | 'approve' | 'bond' }>,
    badges: [] as Array<{ did: string; portraitSent?: { sentAt?: string }; renewed?: { at: string; first: { name: string; key?: string } } }>,
    notMe: [] as Array<{ did: string; portraitDisputed?: { saidAt?: string } }>,
    checklists: [] as Array<{ id: string; country: string; first: { name: string; key?: string } }>,
  };
  const reads: NoticeReads = {
    cases: { openNow: () => q.cases },
    drivers: { kycQueue: () => q.drivers, idPhotoQueue: () => [], badgePhotoQueue: () => q.badges, badgePhotoDisputes: () => q.notMe },
    moves: { staffWaiting: () => q.moves, answers: () => [] },
    support: { inbox: () => ({ items: q.support }) },
    fleets: { setupWaiting: () => q.fleets },
    checklists: { staffWaiting: () => q.checklists },
  };
  svc.useReads(reads);
  const keys = { p256dh: 'BPk_p256dh_key', auth: 'auth_secret' };
  for (const p of people) svc.subscribe(p.operatorId, { endpoint: `https://push/${p.operatorId}`, keys });
  const bell = (p: StaffPerson) => notifications.inboxFor(operatorKey(p.operatorId), 50);
  const unread = (p: StaffPerson) => notifications.unreadCount(operatorKey(p.operatorId));
  const pushed = (p: StaffPerson) => sender.outboxFor(operatorKey(p.operatorId)).filter((d) => d.payload.kind === 'staff_waiting');
  return { svc, q, open, mail, notifications, sender, bell, unread, pushed };
}

describe('staff notices: who is told', () => {
  it('a critical case nobody has taken is told at once to support staff of its country and to those of every country, and to nobody else', async () => {
    const { svc, q, bell, pushed } = setUp();
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    for (const p of [AMINA, CHLOE]) {
      expect(bell(p)).toHaveLength(1);
      expect(bell(p)[0]).toMatchObject({ kind: 'staff_waiting', tag: 'staff:held', title: 'A critical case nobody has taken', link: '/?go=cases' });
      expect(pushed(p)).toHaveLength(1);
    }
    for (const p of [BRIAN, DAWIT, ESTHER, FAITH]) {
      expect(bell(p)).toEqual([]);
      expect(pushed(p)).toEqual([]);
    }
  });

  it('a decision waiting for a second person is never told to the first, and is told to whoever else may make it', async () => {
    const { svc, q, bell } = setUp();
    q.moves.push({ moveId: 'm:KE1', state: 'checked', first: { name: DAWIT.name, key: operatorKey(DAWIT.operatorId) } });
    await svc.sweep(T0);
    expect(bell(DAWIT)).toEqual([]);
    expect(bell(CHLOE)[0]).toMatchObject({ tag: 'staff:second', title: 'A decision waits for a second member of staff', body: 'Somebody else on staff did the first part, and a different person finishes it: Account moves: 1.', link: '/?go=accountmoves&moving=m%3AKE1' });
    // Support only, or another country: not theirs.
    expect(bell(AMINA)).toEqual([]);
    expect(bell(BRIAN)).toEqual([]);
  });

  it('2026-12-16 — a tick list waiting for a second person opens that country’s tick list in one tap; several countries, Where we operate', async () => {
    const one = setUp();
    one.q.checklists.push({ id: 'KE:criminal_record', country: 'KE', first: { name: DAWIT.name, key: operatorKey(DAWIT.operatorId) } });
    await one.svc.sweep(T0);
    expect(one.bell(ESTHER)[0]).toMatchObject({ tag: 'staff:second', link: '/?go=presence&checklist=KE' });
    const two = setUp();
    two.q.checklists.push({ id: 'KE:criminal_record', country: 'KE', first: { name: DAWIT.name, key: operatorKey(DAWIT.operatorId) } }, { id: 'NL:criminal_record', country: 'NL', first: { name: DAWIT.name, key: operatorKey(DAWIT.operatorId) } });
    await two.svc.sweep(T0);
    expect(two.bell(ESTHER)[0]).toMatchObject({ tag: 'staff:second', link: '/?go=presence' });
  });

  it('2026-12-31 — a partner’s account or payment key that waits opens its money step by step, in one tap; never for whoever did the first part', async () => {
    const SARA = person('op-sara', 'Sara Lemma', ['money'], ['*']);
    const OMAR = person('op-omar', 'Omar Said', ['money'], ['*']);
    const first = { name: SARA.name, key: operatorKey(SARA.operatorId) };
    const keys = { partnerAccounts: { staffWaiting: () => [] }, partnerKeys: { staffWaiting: () => [{ entityId: 'partner-bg-sofia', country: 'BG', at: '2026-12-04T09:00:00Z', first }] } };
    const w = setUp([SARA, OMAR, AMINA]);
    w.svc.useReads(keys);
    await w.svc.sweep(T0);
    expect(w.bell(OMAR)[0]).toMatchObject({ tag: 'staff:second', link: '/?go=companies&partnermoney=partner-bg-sofia', data: expect.objectContaining({ screen: 'companies', partnermoney: 'partner-bg-sofia' }) });
    expect([w.bell(SARA), w.bell(AMINA)]).toEqual([[], []]);
    // Its account, given and seen by nobody yet: for both of them, and the same way in.
    const a = setUp([SARA, OMAR, AMINA]);
    a.svc.useReads({ partnerAccounts: { staffWaiting: () => [{ entityId: 'partner-bg-sofia', country: 'BG', at: '2026-12-04T09:00:00Z' }] }, partnerKeys: { staffWaiting: () => [] } });
    await a.svc.sweep(T0);
    for (const p of [SARA, OMAR]) expect(a.bell(p)[0]).toMatchObject({ link: '/?go=companies&partnermoney=partner-bg-sofia' });
  });

  it('2027-01-01 — whoever asked for an exchange rate is told what became of it, by the service as it is put together: it was built and never connected', async () => {
    const SARA = person('op-sara', 'Sara Lemma', ['money'], ['*']);
    const OMAR = person('op-omar', 'Omar Said', ['money'], ['*']);
    const notifications = new NotificationService(new OutboxPushSender());
    const staff = { onStaff: () => [SARA, OMAR] } as unknown as OperatorAccountService;
    const fxRates = { staffWaiting: () => [], toLookAt: () => [], answers: () => [{ currency: 'KES', at: '2026-12-04T09:00:00.000Z', used: true, staffId: SARA.operatorId }] };
    // The constructor's own order, never a place counted by hand; no stand-in for what it reads (useReads).
    const made = (Reflect.getMetadata('design:paramtypes', StaffNoticeService) as unknown[]).map((type) => (type === NotificationService ? notifications : type === OperatorAccountService ? staff : type === ExchangeRatesService ? fxRates : undefined));
    const svc = new StaffNoticeService(...(made as ConstructorParameters<typeof StaffNoticeService>));
    await svc.sweep(T0);
    const bell = (p: StaffPerson) => notifications.inboxFor(operatorKey(p.operatorId), 50);
    expect(bell(SARA)).toHaveLength(1);
    expect(bell(SARA)[0]).toMatchObject({ link: '/?go=fxrates&rate=KES' });
    expect(bell(OMAR)).toEqual([]);
  });

  it('2026-12-17 (q4 2) — a closed box waiting long opens its row of Awaiting disposal in one tap; two boxes, the screen', async () => {
    const boxes = (ids: string[]): NoticeReads['unclaimed'] => ({ awaitingDisposal: () => ids.map((parcelId) => ({ parcelId, box: { where: 'shop', waitingLong: true } })) });
    const one = setUp();
    one.svc.useReads({ unclaimed: boxes(['PKG-KE-1']) });
    await one.svc.sweep(T0);
    // A parcel whose country is not known: support of every country is told (the test after this one: a country's own).
    expect(one.bell(CHLOE)[0]).toMatchObject({ tag: 'staff:routine', link: '/?go=disposal&box=PKG-KE-1', data: expect.objectContaining({ screen: 'disposal', box: 'PKG-KE-1' }) });
    const two = setUp();
    two.svc.useReads({ unclaimed: boxes(['PKG-KE-1', 'PKG-KE-2']) });
    await two.svc.sweep(T0);
    expect(two.bell(CHLOE)[0]).toMatchObject({ tag: 'staff:routine', link: '/?go=disposal' });
  });

  it('2026-12-17 (round 5, V2) — a fleet office past the limit opens its own line on Approvals, marked; beside a shop, Approvals', async () => {
    const one = setUp();
    one.svc.useReads({ records: { overdue: () => [{ kind: 'fleet', id: 'did:fleet:1', country: 'KE' }] } });
    await one.svc.sweep(T0);
    // Vetting in Kenya and of every country: the office's line, in one tap.
    for (const p of [DAWIT, CHLOE]) expect(one.bell(p)[0]).toMatchObject({ tag: 'staff:routine', link: '/?go=approvals&record=did%3Afleet%3A1', data: expect.objectContaining({ screen: 'approvals', record: 'did:fleet:1' }) });
    const two = setUp();
    two.svc.useReads({ records: { overdue: () => [{ kind: 'fleet', id: 'did:fleet:1', country: 'KE' }, { kind: 'shop', id: 'did:shop:1', country: 'KE' }] } });
    await two.svc.sweep(T0);
    expect(two.bell(DAWIT)[0]).toMatchObject({ tag: 'staff:routine', link: '/?go=approvals' });
  });

  it('2026-12-17 (y6) — a night’s take-outs brought in line: told on its own, once, to money staff of that country, opening its take-outs on Money', async () => {
    const GRACE = person('op-grace', 'Grace Achieng', ['money'], ['KE']);
    const HANS = person('op-hans', 'Hans Bakker', ['money'], ['NL']);
    const IMANI = person('op-imani', 'Imani Said', ['support', 'money'], ['*']);
    const { svc, bell, pushed, open } = setUp([GRACE, HANS, IMANI, AMINA, CHLOE, ESTHER]);
    const rows = [{ entityId: 'sbg-ke', country: 'KE', day: '2026-12-04', count: 3 }];
    svc.useReads({ takeOutFixes: { broughtInLine: () => rows } });
    // Their console open: told all the same — it happened, and is not on a list they are looking at.
    open.add(operatorKey(GRACE.operatorId));
    await svc.sweep(T0);
    for (const p of [GRACE, IMANI]) {
      expect(bell(p)).toHaveLength(1);
      expect(bell(p)[0]).toMatchObject({
        kind: 'staff_waiting',
        tag: 'staff:own:takeoutfix:sbg-ke:2026-12-04',
        title: '3 shops’ take-outs were brought in line with their payouts',
        link: '/?go=money&takeouts=sbg-ke',
        data: expect.objectContaining({ screen: 'money', takeouts: 'sbg-ke' }),
      });
      expect(bell(p)[0].body).toMatch(/^In Kenya, the night’s look put 3 take-outs right/);
      expect(pushed(p)).toHaveLength(1);
    }
    // Another country's money staff, and staff without the money role: nothing.
    for (const p of [HANS, AMINA, CHLOE, ESTHER]) expect(bell(p)).toEqual([]);
    // Told once: not again an hour later, nor the next morning, nor a day after — and never in the hourly notice or the morning's.
    for (const later of [T0 + 61 * MIN, Date.parse('2026-12-05T06:00:00Z'), T0 + 25 * 60 * MIN, T0 + 49 * 60 * MIN]) await svc.sweep(later);
    expect(bell(GRACE)).toHaveLength(1);
    expect(bell(IMANI)).toHaveLength(1);
    expect(pushed(GRACE)).toHaveLength(1);
    expect(pushed(IMANI)).toHaveLength(1);
    // One of a company with no country known: money staff of every country only.
    const other = setUp([GRACE, IMANI]);
    other.svc.useReads({ takeOutFixes: { broughtInLine: () => [{ entityId: 'sbg-x', country: '', day: '2026-12-04', count: 1 }] } });
    await other.svc.sweep(T0);
    expect(other.bell(GRACE)).toEqual([]);
    expect(other.bell(IMANI)[0]).toMatchObject({ title: 'A shop’s take-out was brought in line with its payout', body: expect.stringMatching(/^The night’s look put 1 take-out right/) });
  });

  it('2026-12-27 — something in our apps goes less well: told on its own, once, to the administrators of that country, opening App health', async () => {
    const HANNAH = person('op-hannah', 'Hannah Kamau', ['admin'], ['KE']);
    const HANS = person('op-hans', 'Hans Bakker', ['admin'], ['NL']);
    const { svc, bell } = setUp([HANNAH, HANS, ESTHER, AMINA, CHLOE]);
    const rows = [{ country: 'KE', since: '2026-12-04', count: 2 }];
    svc.useReads({ appHealth: { toTell: () => rows } });
    await svc.sweep(T0);
    for (const p of [HANNAH, ESTHER]) {
      expect(bell(p)).toHaveLength(1);
      expect(bell(p)[0]).toMatchObject({ kind: 'staff_waiting', tag: 'staff:own:apphealth:KE:2026-12-04', title: 'Our apps go less well than they did: 2', body: expect.stringMatching(/^In Kenya, 2 things go less well/), link: '/?go=apphealth' });
    }
    for (const p of [HANS, AMINA, CHLOE]) expect(bell(p)).toEqual([]);
    // As long as it lasts, not again; found on another day, it is another one.
    for (const later of [T0 + 61 * MIN, T0 + 25 * 60 * MIN, T0 + 49 * 60 * MIN]) await svc.sweep(later);
    expect(bell(HANNAH)).toHaveLength(1);
    rows.push({ country: 'KE', since: '2026-12-07', count: 1 });
    await svc.sweep(T0 + 72 * 60 * MIN);
    expect(bell(HANNAH)).toHaveLength(2);
  });

  it('2026-12-29 — a night with no copy of the records: told once to the administrators who work in every country, opening Connections; a next night is another one', async () => {
    const HANNAH = person('op-hannah', 'Hannah Kamau', ['admin'], ['KE']);
    const { svc, bell } = setUp([HANNAH, ESTHER, AMINA, CHLOE]);
    const rows: Array<{ kind: 'unset' | 'missed' | 'broken'; since: string }> = [{ kind: 'missed', since: '2026-12-04' }];
    svc.useReads({ copies: { toTell: () => rows } });
    await svc.sweep(T0);
    expect(bell(ESTHER)).toHaveLength(1);
    expect(bell(ESTHER)[0]).toMatchObject({ kind: 'staff_waiting', tag: 'staff:own:copies:missed:2026-12-04', title: 'Last night’s copy of our records was not made', body: expect.stringMatching(/^It is tried again every hour/), link: '/?go=connections' });
    for (const p of [HANNAH, AMINA, CHLOE]) expect(bell(p)).toEqual([]);
    await svc.sweep(T0 + 61 * MIN);
    expect(bell(ESTHER)).toHaveLength(1);
    rows.splice(0, 1, { kind: 'missed', since: '2026-12-05' }, { kind: 'broken', since: '2026-12-05' });
    await svc.sweep(T0 + 25 * 60 * MIN);
    expect(bell(ESTHER)).toHaveLength(3);
    rows.splice(0, 2, { kind: 'unset', since: '2026-12-06' });
    await svc.sweep(T0 + 49 * 60 * MIN);
    expect(bell(ESTHER)[0]).toMatchObject({ title: 'Our records are not saved every night' });
  });

  it('2026-12-23 — invoice details not complete as the month ends: how many were reminded, then how many are left, each once, to money staff of that country, opening who on Money', async () => {
    const GRACE = person('op-grace', 'Grace Achieng', ['money'], ['KE']);
    const HANS = person('op-hans', 'Hans Bakker', ['money'], ['NL']);
    const { svc, bell } = setUp([GRACE, HANS, AMINA]);
    let row: { step: 'asked' | 'last'; count: number } = { step: 'asked', count: 4 };
    svc.useReads({ invoiceDetails: { detailsNotices: () => [{ entityId: 'sbg-nl', country: 'NL', month: '2026-12', ...row }] } });
    await svc.sweep(T0);
    expect(bell(HANS)).toHaveLength(1);
    expect(bell(HANS)[0]).toMatchObject({
      tag: 'staff:own:invoicedetails:sbg-nl:2026-12:asked',
      title: 'Invoice details missing: 4 reminded',
      body: expect.stringMatching(/^In the Netherlands, 4 of those we pay were reminded in their app|^In Netherlands, 4 of those we pay were reminded in their app/),
      link: '/?go=money&invoices=sbg-nl',
      data: expect.objectContaining({ screen: 'money', invoices: 'sbg-nl' }),
    });
    // Not another country's, nor staff without the money role; and not again the next hours or days.
    for (const p of [GRACE, AMINA]) expect(bell(p)).toEqual([]);
    for (const later of [T0 + 61 * MIN, T0 + 25 * 60 * MIN, T0 + 49 * 60 * MIN]) await svc.sweep(later);
    expect(bell(HANS)).toHaveLength(1);
    // Two days before the month ends: who is left, once.
    row = { step: 'last', count: 1 };
    await svc.sweep(T0 + 72 * 60 * MIN);
    await svc.sweep(T0 + 73 * 60 * MIN);
    expect(bell(HANS)).toHaveLength(2);
    expect(bell(HANS).find((n) => n.tag?.endsWith(':last'))).toMatchObject({ title: 'Invoice details still missing: 1', body: expect.stringMatching(/1 of those we pay has not answered the reminder/), link: '/?go=money&invoices=sbg-nl' });
  });

  it('2026-12-17 — Awaiting disposal is split by country: a Kenyan box is told to support in Kenya and of every country, not in the Netherlands', async () => {
    const { svc, bell } = setUp();
    svc.useReads({ unclaimed: { awaitingDisposal: () => [{ parcelId: 'P:KE1', box: { where: 'shop', waitingLong: true } }] } });
    await svc.sweep(T0);
    for (const p of [AMINA, CHLOE]) expect(bell(p)[0]).toMatchObject({ tag: 'staff:routine', link: '/?go=disposal&box=P%3AKE1' });
    for (const p of [BRIAN, DAWIT, FAITH]) expect(bell(p)).toEqual([]);
  });

  it('a row whose country is not known reaches only staff of every country, as the list itself shows it', async () => {
    const { svc, q, bell } = setUp();
    q.cases.push({ caseId: 'c1', subject: 'bag:nowhere', severity: 'critical' });
    await svc.sweep(T0);
    expect(bell(CHLOE)).toHaveLength(1);
    expect(bell(AMINA)).toEqual([]);
  });

  it('a list that reads its rows’ country from a field of its own: a fleet setting up in Kenya is told to vetting staff of Kenya, one in the Netherlands is not', async () => {
    const { svc, q, bell } = setUp();
    q.fleets.push({ did: 'fl-ke', jurisdiction: 'KE', step: 'papers' }, { did: 'fl-nl', jurisdiction: 'NL', step: 'papers' });
    await svc.sweep(T0);
    expect(bell(DAWIT)[0]).toMatchObject({ tag: 'staff:routine', body: 'Joining the network: 1.', link: '/?go=approvals' });
    expect(bell(CHLOE)[0]).toMatchObject({ tag: 'staff:routine', body: 'Joining the network: 2.' });
    for (const p of [AMINA, BRIAN]) expect(bell(p)).toEqual([]);
  });

  it('a list’s rule is the one for the place in its answer a source reads, else the rule for every place; none where the list is not split by country', () => {
    expect(rowRuleOf({ route: 'GET sbg/border-routes', at: 'arrivals' })).toEqual({ at: 'arrivals', row: { field: 'country' } });
    expect(rowRuleOf({ route: 'GET sbg/border-routes', at: 'changes' })).toEqual({ at: 'changes', row: { field: ['country', 'to'] } });
    expect(rowRuleOf({ route: 'GET sbg/account-moves', at: 'items' })).toEqual({ at: '*', row: { of: 'account-move', id: 'moveId' } });
    expect(rowRuleOf({ route: 'GET sbg/border-routes', at: 'elsewhere' })).toBeNull();
    expect(rowRuleOf({ route: 'GET sbg/ops/support', at: 'items' })).toEqual({ at: 'items', row: { field: 'country' }, general: true });
    expect(rowRuleOf({ route: 'GET sbg/fleet/papers' })).toBeNull();
    expect(rowRuleOf({ route: 'GET sbg/operators/me' })).toBeNull();
  });

  it('somebody who wrote about their safety is told at once to support, in Messages', async () => {
    const { svc, q, bell } = setUp();
    q.support.push({ reference: 'SUP-1', urgent: true }, { reference: 'SUP-2' });
    await svc.sweep(T0);
    // Written from an app, which names no country: staff of every country only.
    expect(bell(CHLOE).find((n) => n.tag === 'staff:safety')).toMatchObject({ title: 'Somebody wrote to us about their safety', link: '/?go=messages' });
    expect(bell(AMINA)).toEqual([]);
  });

  it('2026-12-29 — an email to a country’s address is told to support there; one its partner answers, only once its day is over', async () => {
    const { svc, q, bell } = setUp();
    const mail = (reference: string, more: object) => ({ reference, country: 'KE', turn: { kind: 'staff' as const }, ...more });
    q.support.push(mail('SBG-OURS22', {}), mail('SBG-THEIRS', { turn: { kind: 'partner' } }));
    await svc.sweep(T0);
    // Of the two, the one that is ours to answer.
    for (const p of [AMINA, CHLOE]) expect(bell(p)[0]).toMatchObject({ tag: 'staff:routine', body: 'Messages: 1.', link: '/?go=messages' });
    for (const p of [BRIAN, DAWIT]) expect(bell(p)).toEqual([]);
    const late = setUp();
    late.q.support.push(mail('SBG-THEIRS', { turn: { kind: 'partner' }, late: true }));
    await late.svc.sweep(T0);
    expect(late.bell(AMINA)[0]).toMatchObject({ body: 'Messages: 1.' });
  });

  it('2026-12-29 — an email its partner left unanswered is told to the partner’s contacts who may answer it, by itself, opening it', async () => {
    const { svc, bell } = setUp();
    // Amina answers messages in Kenya; Dawit checks companies there, and may not.
    svc.useReads({ partnerMail: { late: () => [{ reference: 'SBG-THEIRS', country: 'KE', since: '2026-12-03T08:00:00.000Z', contacts: [AMINA.operatorId, DAWIT.operatorId] }] } });
    await svc.sweep(T0);
    expect(bell(AMINA)).toHaveLength(1);
    expect(bell(AMINA)[0]).toMatchObject({ title: 'An email is not answered', link: '/?go=messages&message=SBG-THEIRS', body: expect.stringContaining('our address in Kenya') });
    for (const p of [BRIAN, CHLOE, DAWIT]) expect(bell(p)).toEqual([]);
    // Said once, not every hour.
    await svc.sweep(T0 + 90 * MIN);
    expect(bell(AMINA)).toHaveLength(1);
  });

  it('a driver who says the badge photo counters show is not them is told at once to vetting staff of where they work, in Joining the network', async () => {
    const { svc, q, open, bell, pushed } = setUp();
    q.notMe.push({ did: 'd:KE1', portraitDisputed: { saidAt: '2026-12-05T08:00:00Z' } });
    // At once, even with the console open.
    open.add(operatorKey(DAWIT.operatorId));
    await svc.sweep(T0);
    for (const p of [DAWIT, CHLOE]) {
      expect(bell(p)).toHaveLength(1);
      expect(bell(p)[0]).toMatchObject({
        kind: 'staff_waiting',
        tag: 'staff:notme',
        title: 'A driver says their badge photo is not them',
        body: 'Counters stopped showing it. Look at it in Joining the network, then take it off for good or put it back: if nobody opens it within 30 minutes, everybody it is for is told and emailed.',
        link: '/?go=approvals',
      });
      expect(pushed(p)).toHaveLength(1);
    }
    for (const p of [AMINA, BRIAN, ESTHER, FAITH]) expect(bell(p)).toEqual([]);
    // A second driver saying so: the one notice, its count brought up to date.
    q.notMe.push({ did: 'd:KE2', portraitDisputed: { saidAt: '2026-12-05T08:05:00Z' } });
    await svc.sweep(T0 + 60_000);
    expect(bell(DAWIT).filter((n) => n.tag === 'staff:notme')).toHaveLength(1);
    expect(bell(DAWIT)[0].title).toBe('2 drivers say their badge photo is not them');
  });

  it('a renewed card’s number read off a badge photo’s ID waits for a second member of staff: never told to whoever read it', async () => {
    const { svc, q, bell } = setUp();
    q.badges.push({ did: 'd:KE3', portraitSent: { sentAt: '2026-12-05T07:00:00Z' }, renewed: { at: '2026-12-05T08:00:00Z', first: { name: DAWIT.name, key: operatorKey(DAWIT.operatorId) } } });
    await svc.sweep(T0);
    expect(bell(DAWIT)).toEqual([]);
    expect(bell(CHLOE)[0]).toMatchObject({ tag: 'staff:second', title: 'A decision waits for a second member of staff', body: 'Somebody else on staff did the first part, and a different person finishes it: Joining the network: 1.', link: '/?go=approvals' });
    for (const p of [AMINA, BRIAN, ESTHER, FAITH]) expect(bell(p)).toEqual([]);
  });

  it('counts and the console’s own screen names only: never a record, a name or a place', async () => {
    const { svc, q, bell, pushed } = setUp();
    q.cases.push({ caseId: 'case-zebra-77', subject: 'bag:KE-okapi-12', severity: 'critical' });
    // 2027-01-02 — the one request it is about is in the address it opens, by an id that says nothing (mv_…).
    q.moves.push({ moveId: 'mv_9', state: 'checked', first: { name: DAWIT.name, key: operatorKey(DAWIT.operatorId) } });
    await svc.sweep(T0);
    const said = JSON.stringify([...bell(CHLOE), ...pushed(CHLOE).map((d) => d.payload)]);
    for (const secret of ['zebra', 'okapi', DAWIT.name, operatorKey(DAWIT.operatorId)]) expect(said).not.toContain(secret);
    // The icon's number, pushed with each: the notices unread in their bell, the one just sent counted.
    expect(pushed(CHLOE).map((d) => [d.payload.tag, d.payload.unread])).toEqual([
      ['staff:second', 2],
      ['staff:held', 1],
    ]);
  });

  /**
   * 2026-12-09 — A HUB STAFF STOPPED THAT HAS HELD A BAG MORE THAN A DAY (w-stop 1): told to staff who vet places in its country, on
   * its own, opening the hub's card in one tap — once for the stop, however often the sweep runs; never in the hourly notice; a new
   * stop of the same hub is a new thing to tell. How many bags, never which.
   */
  it('a stopped hub holding bags more than a day: told once for the stop, on its own, opening its card — to vetting staff of its country', async () => {
    const { svc, q, bell, pushed } = setUp();
    const stops: Array<{ mdpId: string; country: string; stoppedByStaff: { at: string; bagsWaiting?: number }; heldLongSince?: string; oldestHeldSince?: string }> = [];
    svc.useReads({ fleets: { setupWaiting: () => q.fleets }, hubStops: { hubStops: () => stops } });
    // Stopped, holding bags, but none more than a day: nothing yet.
    stops.push({ mdpId: 'mdp_ke', country: 'KE', stoppedByStaff: { at: '2026-12-03T09:00:00.000Z', bagsWaiting: 2 }, oldestHeldSince: '2026-12-03T09:30:00.000Z' });
    await svc.sweep(T0);
    for (const p of [DAWIT, CHLOE]) expect(bell(p)).toEqual([]);
    // One has waited more than a day: told — and a fleet waiting is told in the hourly notice beside it, never folded with it.
    stops[0].heldLongSince = '2026-12-04T09:30:00.000Z';
    q.fleets.push({ did: 'fl-ke', jurisdiction: 'KE', step: 'papers' });
    await svc.sweep(T0 + MIN);
    for (const p of [DAWIT, CHLOE]) {
      const own = bell(p).find((n) => n.tag === 'staff:own:hubstop:mdp_ke:2026-12-03T09:00:00.000Z');
      // 2026-12-09 — with how long the oldest bag has waited (w2-hub 1): 24 hours and a half, said as 24 hours.
      expect(own).toMatchObject({ kind: 'staff_waiting', title: 'A hub stopped by staff has held bags for more than a day', body: '2 bags wait where they stand because of the stop; the oldest has waited 24 hours. Open the hub to read why it was stopped, and decide whether it may work again.', link: '/?go=network&hub=mdp_ke' });
      expect(bell(p).find((n) => n.tag === 'staff:routine')).toMatchObject({ body: 'Joining the network: 1.' });
    }
    // Support staff of Kenya, and anybody of another country, are not told.
    for (const p of [AMINA, BRIAN]) expect(bell(p)).toEqual([]);
    // The sweep runs on, hours later: not told again.
    const count = pushed(DAWIT).length;
    await svc.sweep(T0 + 3 * 60 * MIN);
    expect(pushed(DAWIT).filter((d) => String(d.payload.tag).startsWith('staff:own:'))).toHaveLength(1);
    expect(pushed(DAWIT).length).toBe(count);
    // Stopped again, after it was let work: a new stop, told again.
    stops[0] = { mdpId: 'mdp_ke', country: 'KE', stoppedByStaff: { at: '2026-12-05T09:00:00.000Z', bagsWaiting: 1 }, heldLongSince: '2026-12-06T09:30:00.000Z', oldestHeldSince: '2026-12-01T14:00:00.000Z' };
    await svc.sweep(T0 + 4 * 60 * MIN);
    // Past two days, said in whole days.
    expect(bell(DAWIT).find((n) => n.tag === 'staff:own:hubstop:mdp_ke:2026-12-05T09:00:00.000Z')).toMatchObject({ body: '1 bag waits where it stands because of the stop; the oldest has waited 3 days. Open the hub to read why it was stopped, and decide whether it may work again.' });
  });

  it('a stopped hub holding bags more than a day is not told off duty — it is told once they are back', async () => {
    const { svc, bell } = setUp();
    svc.useReads({ hubStops: { hubStops: () => [{ mdpId: 'mdp_ke', country: 'KE', stoppedByStaff: { at: '2026-12-03T09:00:00.000Z', bagsWaiting: 3 }, heldLongSince: '2026-12-04T09:30:00.000Z' }] } });
    svc.setSettings(DAWIT.operatorId, { offDuty: true });
    await svc.sweep(T0);
    expect(bell(DAWIT)).toEqual([]);
    svc.setSettings(DAWIT.operatorId, { offDuty: false });
    await svc.sweep(T0 + MIN);
    expect(bell(DAWIT).map((n) => n.link)).toEqual(['/?go=network&hub=mdp_ke']);
  });
});

/*
 * 2026-12-09 — A STOPPED HUB STILL HOLDING BAGS IS REMINDED ONCE A DAY (w2-hub 1; common practice in operations alerting: an
 * unresolved condition is reminded on a fixed cycle until it is resolved, a non-urgent one is not paged every few minutes). To
 * somebody who gets the morning's notice, the day's reminder is a line in it (a digest, not a second notice); else on its own, a day
 * after the last notice. Never two notices of one thing on one day; nothing once no bag waits or the stop is lifted.
 */
describe('staff notices: a stopped hub reminded once a day', () => {
  const H = 3_600_000;
  const DAY1 = Date.parse('2026-12-04T00:00:00Z'); // their clock is UTC
  const TAG = 'staff:own:hubstop:mdp_ke:2026-12-03T09:00:00.000Z';
  type Stop = { mdpId: string; country: string; stoppedByStaff: { at: string; bagsWaiting?: number }; heldLongSince?: string; oldestHeldSince?: string };
  const holding = (bags: number): Stop => ({ mdpId: 'mdp_ke', country: 'KE', stoppedByStaff: { at: '2026-12-03T09:00:00.000Z', bagsWaiting: bags }, heldLongSince: '2026-12-04T09:30:00.000Z', oldestHeldSince: '2026-12-03T09:30:00.000Z' });
  const reads = (stops: Stop[]) => ({ hubStops: { hubStops: () => stops } });
  const own = (pushed: Array<{ payload: { tag?: unknown } }>) => pushed.filter((d) => String(d.payload.tag).startsWith('staff:own:'));
  const mornings = (pushed: Array<{ payload: { tag?: unknown } }>) => pushed.filter((d) => d.payload.tag === 'staff:morning');

  it('who gets the morning’s notice: the day’s reminder is a line in it, with the count and how long the oldest has waited — never a second notice that day', async () => {
    const { svc, bell, pushed } = setUp([DAWIT]);
    const stops = [holding(2)];
    svc.useReads(reads(stops));
    await svc.sweep(DAY1 + 10 * H); // told on its own, the first time
    expect(own(pushed(DAWIT))).toHaveLength(1);
    await svc.sweep(DAY1 + 13 * H);
    expect(pushed(DAWIT)).toHaveLength(1);
    // The next morning: a line in the morning's notice; it opens the hub, the only thing in it.
    await svc.sweep(DAY1 + 32 * H);
    const morning = bell(DAWIT).find((n) => n.tag === 'staff:morning');
    expect(morning).toMatchObject({ title: 'This morning, 1 thing waits for you in the console', body: 'At a glance: 1. A hub stopped by staff still holds 2 bags; the oldest has waited 46 hours.', link: '/?go=network&hub=mdp_ke' });
    expect(own(pushed(DAWIT))).toHaveLength(1);
    // It stays unread while the hub still holds bags: nothing else waits, but the stop does.
    await svc.sweep(DAY1 + 33 * H);
    expect(bell(DAWIT).find((n) => n.tag === 'staff:morning')?.readAt).toBeFalsy();
    // A day after the first notice: the morning said it today, so nothing on its own.
    await svc.sweep(DAY1 + 34 * H);
    await svc.sweep(DAY1 + 40 * H);
    expect(pushed(DAWIT)).toHaveLength(2);
    // The morning after, again — now in whole days.
    await svc.sweep(DAY1 + 56 * H);
    expect(mornings(pushed(DAWIT))).toHaveLength(2);
    expect(bell(DAWIT).find((n) => n.tag === 'staff:morning')?.body).toBe('At a glance: 1. A hub stopped by staff still holds 2 bags; the oldest has waited 2 days.');
    // No bag waits: nothing more, its notice read at once. Bags held again the same day: not told again that day.
    stops[0] = { ...holding(0) };
    await svc.sweep(DAY1 + 57 * H);
    expect(bell(DAWIT).find((n) => n.tag === TAG)?.readAt).toEqual(expect.any(String));
    stops[0] = holding(1);
    await svc.sweep(DAY1 + 58 * H);
    await svc.sweep(DAY1 + 70 * H);
    expect(pushed(DAWIT)).toHaveLength(3);
    // The next morning it is a line again.
    await svc.sweep(DAY1 + 80 * H);
    expect(mornings(pushed(DAWIT))).toHaveLength(3);
  });

  it('a morning already behind them: reminded on its own a day after the last notice, not in their quiet hours — and nothing once the stop is lifted', async () => {
    const { svc, open, bell, pushed } = setUp([DAWIT]);
    const stops = [holding(3)];
    svc.useReads(reads(stops));
    await svc.sweep(DAY1 + 10 * H);
    svc.setSettings(DAWIT.operatorId, { quietFrom: '09:00', quietTo: '12:00' });
    // Their console is open at the morning's hour: the morning is passed, and the reminder waits for its day.
    open.add(operatorKey(DAWIT.operatorId));
    await svc.sweep(DAY1 + 32 * H);
    open.clear();
    expect(mornings(pushed(DAWIT))).toHaveLength(0);
    await svc.sweep(DAY1 + 33 * H);
    expect(own(pushed(DAWIT))).toHaveLength(1);
    // A day on, but in their quiet hours: not yet. Out of them: told, on its own, opening the hub.
    await svc.sweep(DAY1 + 34 * H);
    expect(own(pushed(DAWIT))).toHaveLength(1);
    await svc.sweep(DAY1 + 36 * H);
    expect(own(pushed(DAWIT))).toHaveLength(2);
    expect(bell(DAWIT).find((n) => n.tag === TAG)).toMatchObject({ title: 'A hub stopped by staff still holds bags', body: '3 bags wait where they stand because of the stop; the oldest has waited 2 days. Open the hub to read why it was stopped, and decide whether it may work again.', link: '/?go=network&hub=mdp_ke' });
    await svc.sweep(DAY1 + 40 * H);
    expect(own(pushed(DAWIT))).toHaveLength(2);
    // Lifted: off the list, the notice read, nothing more on any day.
    stops.length = 0;
    await svc.sweep(DAY1 + 41 * H);
    expect(bell(DAWIT).find((n) => n.tag === TAG)?.readAt).toEqual(expect.any(String));
    await svc.sweep(DAY1 + 60 * H);
    await svc.sweep(DAY1 + 90 * H);
    expect(own(pushed(DAWIT))).toHaveLength(2);
  });

  it('a reminder that falls due before the morning waits for the morning’s notice, and is a line in it', async () => {
    const { svc, pushed } = setUp([DAWIT]);
    svc.useReads(reads([holding(1)]));
    await svc.sweep(DAY1 + 2 * H); // first told in the night
    await svc.sweep(DAY1 + 8 * H); // that morning: told today already, nothing to add
    expect(pushed(DAWIT)).toHaveLength(1);
    await svc.sweep(DAY1 + 27 * H); // a day on, in the night: it waits
    expect(pushed(DAWIT)).toHaveLength(1);
    await svc.sweep(DAY1 + 32 * H);
    expect(mornings(pushed(DAWIT))).toHaveLength(1);
    expect(own(pushed(DAWIT))).toHaveLength(1);
  });

  it('what was kept before reminders (told once, by id) is read as told at the sweep: reminded a day on, not told again at once', async () => {
    const { svc, pushed } = setUp([DAWIT]);
    svc.useReads(reads([holding(1)]));
    (svc as unknown as { state: { set(id: string, v: unknown): void } }).state.set(DAWIT.operatorId, { ownIds: ['hubstop:mdp_ke:2026-12-03T09:00:00.000Z'], morningDay: '2026-12-04' });
    await svc.sweep(DAY1 + 14 * H);
    expect(pushed(DAWIT)).toHaveLength(0);
    // The next morning, it is the day's line.
    await svc.sweep(DAY1 + 32 * H);
    expect(mornings(pushed(DAWIT))).toHaveLength(1);
  });
});

describe('staff notices: when', () => {
  it('told once; something new in the group brings the one notice up to date in place; taken, it is marked read', async () => {
    const { svc, q, bell, unread, pushed, notifications } = setUp();
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    await svc.sweep(T0 + MIN);
    expect(pushed(AMINA)).toHaveLength(1);
    // Chloe read hers; Amina did not.
    notifications.markRead(operatorKey(CHLOE.operatorId), bell(CHLOE)[0].id);
    q.cases.push({ caseId: 'c2', subject: 'bag:KE2', severity: 'critical' });
    await svc.sweep(T0 + 2 * MIN);
    expect(pushed(AMINA)).toHaveLength(2);
    expect(bell(AMINA)).toHaveLength(1);
    expect(bell(AMINA)[0].title).toBe('2 critical cases nobody has taken');
    // What was read stays, as what happened, beside the new one.
    expect(bell(CHLOE).map((n) => [n.title, Boolean(n.readAt)])).toEqual([
      ['2 critical cases nobody has taken', false],
      ['A critical case nobody has taken', true],
    ]);
    // The icon's number: the one notice unread in their bell, brought up to date.
    expect(pushed(AMINA)[0].payload.unread).toBe(1);
    // Nothing new since: neither of the two is told again.
    await svc.sweep(T0 + 2 * MIN + 30_000);
    expect(pushed(AMINA)).toHaveLength(2);
    q.cases.length = 0;
    await svc.sweep(T0 + 3 * MIN);
    expect(unread(AMINA)).toBe(0);
    expect(pushed(AMINA)).toHaveLength(2);
  });

  // 2026-12-29 — it was marked “Escalated” in the list, and nobody heard of it.
  it('a case of high priority nobody took in its 4 hours is told at once, console open or not, and to everybody and by email 30 minutes on; medium and low wait for the hour', async () => {
    const { svc, q, bell, open, mail } = setUp();
    q.cases.push({ caseId: 'c1', subject: 'freight:KE1', severity: 'high' });
    await svc.sweep(T0);
    expect(bell(AMINA).map((n) => n.tag)).toEqual(['staff:routine']);
    open.add(operatorKey(AMINA.operatorId));
    const late = T0 + 241 * MIN;
    q.cases[0].escalatedAt = new Date(late).toISOString();
    q.cases.push({ caseId: 'c2', subject: 'bag:KE2', severity: 'medium', escalatedAt: new Date(late).toISOString() });
    await svc.sweep(late);
    for (const p of [AMINA, CHLOE]) expect(bell(p).find((n) => n.tag === 'staff:untaken')).toMatchObject({ title: 'A high-priority case nobody took in 4 hours', link: '/?go=cases' });
    for (const p of [BRIAN, DAWIT]) expect(bell(p).some((n) => n.tag === 'staff:untaken')).toBe(false);
    await svc.sweep(late + 5 * MIN);
    expect(bell(AMINA).filter((n) => n.tag === 'staff:untaken')).toHaveLength(1);
    expect(mail.send).not.toHaveBeenCalled();
    await svc.sweep(late + 31 * MIN);
    expect(bell(CHLOE).find((n) => n.tag === 'staff:escalated')).toMatchObject({ title: 'Nobody has opened this in 30 minutes' });
    expect(mail.send).toHaveBeenCalledTimes(2);
    // Taken: nobody is told of it again, and its notice is marked read.
    q.cases.shift();
    await svc.sweep(late + 32 * MIN);
    expect(bell(AMINA).filter((n) => n.tag === 'staff:untaken' && !n.readAt)).toEqual([]);
  });

  it('a case that is not critical waits for the hour, with the rest; taken, its notice is marked read', async () => {
    const { svc, q, bell, unread } = setUp();
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'medium' });
    await svc.sweep(T0);
    expect(bell(AMINA)[0]).toMatchObject({ tag: 'staff:routine', title: '1 thing waits for you in the console', body: 'Cases: 1.' });
    q.cases.length = 0;
    await svc.sweep(T0 + MIN);
    expect(unread(AMINA)).toBe(0);
  });

  // 2026-12-10 (w6-hub round 5) — a place drops its own pin after one of us asked for it: told quietly, once per change.
  it('a place that drops its own pin after one of us asked: told once more, at the hour, to vetting staff of its country — the same row, once per change', async () => {
    const { svc, bell, pushed } = setUp();
    const change: { kind: 'shop'; id: string; country: string; at: string; pinAskedAt?: string; pinnedAt?: string } = { kind: 'shop', id: 'did:glos:duka', country: 'KE', at: '2026-12-04T08:00:00.000Z' };
    svc.useReads({ addressChanges: { waiting: () => [change] } });
    await svc.sweep(T0);
    expect(bell(DAWIT)[0]).toMatchObject({ tag: 'staff:routine', body: 'Joining the network: 1.', link: '/?go=approvals' });
    expect(pushed(CHLOE)).toHaveLength(1);
    for (const p of [AMINA, BRIAN, ESTHER, FAITH]) expect(bell(p)).toEqual([]);
    // Asked for its pin: nothing new for staff.
    change.pinAskedAt = '2026-12-04T10:30:00.000Z';
    await svc.sweep(T0 + 61 * MIN);
    expect(pushed(DAWIT)).toHaveLength(1);
    // It drops its own pin: told once more — never at once, at the hour — and still one row, never two.
    change.pinnedAt = '2026-12-04T12:00:00.000Z';
    await svc.sweep(T0 + 62 * MIN);
    expect(pushed(DAWIT)).toHaveLength(2);
    expect(bell(DAWIT)[0]).toMatchObject({ tag: 'staff:routine', title: '1 thing waits for you in the console', body: 'Joining the network: 1.' });
    // Dropped again for the same change: nobody is told twice.
    change.pinnedAt = '2026-12-04T13:00:00.000Z';
    await svc.sweep(T0 + 130 * MIN);
    expect(pushed(DAWIT)).toHaveLength(2);
    for (const p of [AMINA, BRIAN]) expect(bell(p)).toEqual([]);
  });

  it('the rest waits out their quiet hours too, and is told after them', async () => {
    const { svc, q, bell, pushed } = setUp();
    // On the server's clock, T0 is ten in the morning.
    svc.setSettings(DAWIT.operatorId, { quietFrom: '09:00', quietTo: '11:00' });
    q.drivers.push({ did: 'driver:KE1' });
    await svc.sweep(T0);
    expect(pushed(DAWIT)).toEqual([]);
    await svc.sweep(T0 + 60 * MIN);
    expect(bell(DAWIT)[0]).toMatchObject({ tag: 'staff:routine', body: 'Joining the network: 1.' });
  });

  it('the rest: only what is new, at most hourly, and never while a console of theirs is open — open, it is on their screen', async () => {
    const { svc, q, open, bell, pushed } = setUp();
    open.add(operatorKey(DAWIT.operatorId));
    q.drivers.push({ did: 'driver:KE1' });
    await svc.sweep(T0);
    expect(pushed(DAWIT)).toEqual([]);
    open.clear();
    await svc.sweep(T0 + MIN);
    // What was on their screen is not told again when they close it.
    expect(pushed(DAWIT)).toEqual([]);
    q.drivers.push({ did: 'driver:KE2' });
    await svc.sweep(T0 + 2 * MIN);
    expect(bell(DAWIT)[0]).toMatchObject({ tag: 'staff:routine', title: '2 things wait for you in the console', body: 'Joining the network: 2.', link: '/?go=approvals' });
    q.drivers.push({ did: 'driver:KE3' });
    await svc.sweep(T0 + 30 * MIN);
    expect(pushed(DAWIT)).toHaveLength(1);
    await svc.sweep(T0 + 63 * MIN);
    expect(pushed(DAWIT)).toHaveLength(2);
    expect(bell(DAWIT)[0].title).toBe('3 things wait for you in the console');
    expect(bell(DAWIT).filter((n) => !n.readAt)).toHaveLength(1);
  });

  it('off duty, nothing; back on duty, what still waits is told', async () => {
    const { svc, q, pushed } = setUp();
    svc.setSettings(AMINA.operatorId, { offDuty: true });
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    expect(pushed(AMINA)).toEqual([]);
    svc.setSettings(AMINA.operatorId, { offDuty: false });
    await svc.sweep(T0 + MIN);
    expect(pushed(AMINA)).toHaveLength(1);
  });

  it('quiet hours on their own clock, through midnight', async () => {
    const { svc, q, pushed } = setUp();
    svc.setSettings(AMINA.operatorId, { quietFrom: '22:00', quietTo: '07:00', zone: 'Africa/Nairobi' });
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    // 23:00 in Nairobi.
    await svc.sweep(Date.parse('2026-12-04T20:00:00Z'));
    expect(pushed(AMINA)).toEqual([]);
    // A colleague on duty opened it, so it is not everybody's alarm overnight.
    expect(svc.seen(CHLOE.operatorId, 'cases', Date.parse('2026-12-04T20:05:00Z'))).toBe(1);
    // 07:30 in Nairobi: what still waits is told.
    await svc.sweep(Date.parse('2026-12-05T04:30:00Z'));
    expect(pushed(AMINA)).toHaveLength(1);
    expect(pushed(AMINA)[0].payload.tag).toBe('staff:held');
    expect(inQuietHours({ quietFrom: '22:00', quietTo: '07:00', zone: 'Africa/Nairobi' }, Date.parse('2026-12-04T23:59:00Z'))).toBe(true);
    expect(inQuietHours({ quietFrom: '09:00', quietTo: '17:00', zone: 'Europe/Amsterdam' }, Date.parse('2026-12-04T07:59:00Z'))).toBe(false);
    expect(inQuietHours({ quietFrom: '09:00', quietTo: '17:00', zone: 'Europe/Amsterdam' }, Date.parse('2026-12-04T08:00:00Z'))).toBe(true);
  });

  it('in the morning on their own clock: what still waits, once a day', async () => {
    const { svc, q, bell, pushed } = setUp();
    svc.setSettings(DAWIT.operatorId, { zone: 'Africa/Nairobi' });
    q.drivers.push({ did: 'driver:KE1' });
    await svc.sweep(T0);
    expect(pushed(DAWIT)).toHaveLength(1);
    // 07:30 in Nairobi the next day: not yet.
    await svc.sweep(Date.parse('2026-12-05T04:30:00Z'));
    expect(pushed(DAWIT)).toHaveLength(1);
    // 08:30: what still waits.
    await svc.sweep(Date.parse('2026-12-05T05:30:00Z'));
    expect(pushed(DAWIT)).toHaveLength(2);
    expect(bell(DAWIT)[0]).toMatchObject({ tag: 'staff:morning', title: 'This morning, 1 thing waits for you in the console', body: 'Joining the network: 1.' });
    await svc.sweep(Date.parse('2026-12-05T06:30:00Z'));
    expect(pushed(DAWIT)).toHaveLength(2);
    // Taken: the morning's notice and the hour's are marked read.
    q.drivers.length = 0;
    await svc.sweep(Date.parse('2026-12-05T06:31:00Z'));
    expect(bell(DAWIT).filter((n) => !n.readAt)).toEqual([]);
    expect(clockIn('Africa/Nairobi', Date.parse('2026-12-05T21:30:00Z'))).toEqual({ day: '2026-12-06', minutes: 30 });
  });

  it('no morning past noon, nor while their console is open — it is on their screen — and after their quiet hours, not in them', async () => {
    const waitsSinceYesterday = async (settings: { quietFrom?: string; quietTo?: string }) => {
      const s = setUp();
      s.svc.setSettings(DAWIT.operatorId, { zone: 'Africa/Nairobi', ...settings });
      s.q.drivers.push({ did: 'driver:KE1' });
      await s.svc.sweep(T0);
      expect(s.pushed(DAWIT)).toHaveLength(1);
      return s;
    };
    // Past noon in Nairobi: the morning has gone.
    const late = await waitsSinceYesterday({});
    await late.svc.sweep(Date.parse('2026-12-05T09:30:00Z'));
    expect(late.pushed(DAWIT)).toHaveLength(1);
    // Open at half past eight: nothing that morning, closed or not.
    const looking = await waitsSinceYesterday({});
    looking.open.add(operatorKey(DAWIT.operatorId));
    await looking.svc.sweep(Date.parse('2026-12-05T05:30:00Z'));
    looking.open.clear();
    await looking.svc.sweep(Date.parse('2026-12-05T06:30:00Z'));
    expect(looking.pushed(DAWIT)).toHaveLength(1);
    // Quiet until nine: the morning at nine, not at half past eight.
    const quiet = await waitsSinceYesterday({ quietFrom: '22:00', quietTo: '09:00' });
    await quiet.svc.sweep(Date.parse('2026-12-05T05:30:00Z'));
    expect(quiet.pushed(DAWIT)).toHaveLength(1);
    await quiet.svc.sweep(Date.parse('2026-12-05T06:30:00Z'));
    expect(quiet.pushed(DAWIT)).toHaveLength(2);
    expect(quiet.bell(DAWIT)[0].tag).toBe('staff:morning');
  });
});

describe('staff notices: nobody opened it', () => {
  it('30 minutes after it was told: to everybody it is for, quiet hours or not, and by email — once', async () => {
    const { svc, q, mail, bell } = setUp();
    svc.setSettings(AMINA.operatorId, { quietFrom: '00:00', quietTo: '23:59', zone: 'Africa/Nairobi' });
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    expect(bell(AMINA)).toEqual([]);
    await svc.sweep(T0 + 29 * MIN);
    expect(mail.send).not.toHaveBeenCalled();
    await svc.sweep(T0 + 31 * MIN);
    for (const p of [AMINA, CHLOE]) expect(bell(p).find((n) => n.tag === 'staff:escalated')).toMatchObject({ title: 'Nobody has opened this in 30 minutes', body: 'Cases: 1, in Kenya. Everybody it is for is told now: open the console and take it.', link: '/?go=cases' });
    expect(bell(BRIAN)).toEqual([]);
    expect(mail.send).toHaveBeenCalledTimes(2);
    expect(mail.send).toHaveBeenCalledWith('staff-waiting', { address: AMINA.email, name: AMINA.name }, expect.objectContaining({ minutes: 30 }), T0 + 31 * MIN);
    await svc.sweep(T0 + 45 * MIN);
    expect(mail.send).toHaveBeenCalledTimes(2);
  });

  it('those off duty only when nobody it is for is on duty', async () => {
    const { svc, q, bell } = setUp();
    svc.setSettings(AMINA.operatorId, { offDuty: true });
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    await svc.sweep(T0 + 31 * MIN);
    expect(bell(CHLOE).some((n) => n.tag === 'staff:escalated')).toBe(true);
    expect(bell(AMINA)).toEqual([]);

    const both = setUp([AMINA, CHLOE]);
    both.svc.setSettings(AMINA.operatorId, { offDuty: true });
    both.svc.setSettings(CHLOE.operatorId, { offDuty: true });
    both.q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await both.svc.sweep(T0);
    await both.svc.sweep(T0 + 31 * MIN);
    for (const p of [AMINA, CHLOE]) expect(both.bell(p).some((n) => n.tag === 'staff:escalated')).toBe(true);
  });

  it('counted from when it was told: somebody back on duty is told, and the 30 minutes start then', async () => {
    const { svc, q, mail, pushed } = setUp([AMINA]);
    svc.setSettings(AMINA.operatorId, { offDuty: true });
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    svc.setSettings(AMINA.operatorId, { offDuty: false });
    await svc.sweep(T0 + 20 * MIN);
    expect(pushed(AMINA)).toHaveLength(1);
    await svc.sweep(T0 + 31 * MIN);
    expect(mail.send).not.toHaveBeenCalled();
    await svc.sweep(T0 + 51 * MIN);
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it('opened in a console, it is not told to everybody', async () => {
    const { svc, q, mail, bell } = setUp();
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    expect(svc.seen(CHLOE.operatorId, 'cases', T0 + 5 * MIN)).toBe(1);
    await svc.sweep(T0 + 31 * MIN);
    expect(mail.send).not.toHaveBeenCalled();
    expect(bell(AMINA).some((n) => n.tag === 'staff:escalated')).toBe(false);
  });

  it('opened by somebody it is not for, or another screen opened: it is still told to everybody at 30 minutes', async () => {
    const { svc, q, mail } = setUp();
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    // Brian works in the Netherlands; Chloe opened Messages.
    expect(svc.seen(BRIAN.operatorId, 'cases', T0 + 5 * MIN)).toBe(0);
    expect(svc.seen(CHLOE.operatorId, 'messages', T0 + 5 * MIN)).toBe(0);
    await svc.sweep(T0 + 31 * MIN);
    expect(mail.send).toHaveBeenCalledTimes(2);
  });

  it('taken and put back, it is new again: told again, and its 30 minutes counted afresh', async () => {
    const { svc, q, mail, pushed } = setUp();
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    expect(svc.seen(CHLOE.operatorId, 'cases', T0 + 5 * MIN)).toBe(1);
    q.cases.length = 0;
    await svc.sweep(T0 + 6 * MIN);
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0 + 10 * MIN);
    expect(pushed(AMINA)).toHaveLength(2);
    await svc.sweep(T0 + 39 * MIN);
    expect(mail.send).not.toHaveBeenCalled();
    await svc.sweep(T0 + 41 * MIN);
    expect(mail.send).toHaveBeenCalledTimes(2);
  });

  it('where nobody on staff can open it at all, the administrators are told, to give somebody the role and the country', async () => {
    const { svc, q, bell, mail } = setUp([AMINA, ESTHER]);
    q.cases.push({ caseId: 'c1', subject: 'bag:TZ1', severity: 'critical' });
    await svc.sweep(T0);
    expect(bell(ESTHER)).toEqual([]);
    await svc.sweep(T0 + 31 * MIN);
    expect(bell(ESTHER)[0]).toMatchObject({ tag: 'staff:nobody', title: 'Something urgent waits that nobody on staff can open', body: 'Cases: 1, in Tanzania: no member of staff holds the role and the country it needs.', link: '/?go=network' });
    expect(mail.send).toHaveBeenCalledWith('staff-waiting', { address: ESTHER.email, name: ESTHER.name }, expect.anything(), T0 + 31 * MIN);
    expect(bell(AMINA)).toEqual([]);
  });
});

describe('staff notices: their own', () => {
  it('each computer in the language its console had when notices were turned on', async () => {
    const { svc, q, sender } = setUp();
    svc.subscribe(AMINA.operatorId, { endpoint: 'https://push/amina-nl', keys: { p256dh: 'BPk_p256dh_key', auth: 'auth_secret' } }, 'nl');
    q.cases.push({ caseId: 'c1', subject: 'bag:KE1', severity: 'critical' });
    await svc.sweep(T0);
    const nl = sender.outboxFor(operatorKey(AMINA.operatorId)).find((d) => d.endpoint === 'https://push/amina-nl')!.payload;
    expect(nl.title).toBe('Een kritieke zaak die niemand heeft opgepakt');
    expect(nl).not.toHaveProperty('say');
  });

  it('quiet hours both or neither, times of day, a zone the server knows; the computer’s clock taken on turning notices on', () => {
    const { svc } = setUp();
    expect(() => svc.setSettings(AMINA.operatorId, { quietFrom: '22:00' })).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    expect(() => svc.setSettings(AMINA.operatorId, { quietFrom: '25:00', quietTo: '07:00' })).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    expect(() => svc.setSettings(AMINA.operatorId, { zone: 'Mars/Olympus' })).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    expect(svc.setSettings(AMINA.operatorId, { quietFrom: '22:00', quietTo: '07:00' })).toMatchObject({ quietFrom: '22:00', quietTo: '07:00', offDuty: false, devices: 1 });
    expect(svc.setSettings(AMINA.operatorId, { quietFrom: '', quietTo: '' })).not.toHaveProperty('quietFrom');
    svc.subscribe(AMINA.operatorId, { endpoint: 'https://push/amina-2', keys: { p256dh: 'BPk_p256dh_key', auth: 'auth_secret' } }, undefined, undefined, 'Europe/Sofia');
    expect(svc.view(AMINA.operatorId)).toMatchObject({ zone: 'Europe/Sofia', devices: 2 });
    // A clock the server does not know is not taken.
    svc.subscribe(AMINA.operatorId, { endpoint: 'https://push/amina-3', keys: { p256dh: 'BPk_p256dh_key', auth: 'auth_secret' } }, undefined, undefined, 'Mars/Olympus');
    expect(svc.view(AMINA.operatorId)).toMatchObject({ zone: 'Europe/Sofia', devices: 3 });
  });

  it('somebody no longer on staff is told nothing more, on no computer', async () => {
    const people = [AMINA, CHLOE];
    const { svc, notifications } = setUp(people);
    await svc.sweep(T0);
    people.splice(0, 1);
    await svc.sweep(T0 + MIN);
    expect(notifications.subscriptionsFor(operatorKey(AMINA.operatorId))).toEqual([]);
    expect(notifications.subscriptionsFor(operatorKey(CHLOE.operatorId))).toHaveLength(1);
  });

  it('what this server reads for two lists: a hub’s papers in the country the console says it is in; a rating past its review day, on an active corridor or an approved hub', () => {
    const NOW = Date.parse('2026-12-05T10:00:00Z');
    const past = new Date(NOW - MIN).toISOString();
    const ahead = new Date(NOW + 60 * MIN).toISOString();
    const hubs = { papersQueue: () => [{ mdpId: 'mdp-1' }], countryOf: (m: { mdpId: string }) => (m.mdpId === 'mdp-1' ? 'KE' : 'NL'), approvedList: () => [{ mdpId: 'mdp-ok' }] };
    const corridors = { listCorridors: () => [{ corridorId: 'co-live', status: 'active' }, { corridorId: 'co-draft', status: 'draft' }] };
    const ratings: Record<string, Record<string, { reviewBy: string }>> = {
      'corridor:co-live': { pilferage: { reviewBy: past }, hijacking: { reviewBy: ahead } },
      'corridor:co-draft': { pilferage: { reviewBy: past } },
      'hub:mdp-ok': { unrest: { reviewBy: past } },
    };
    const risk = { openProposals: () => [], ratingsOf: (subject: string, id: string) => ratings[`${subject}:${id}`] ?? {} };
    const staff = { onStaff: () => [], staffWaiting: () => [] } as unknown as OperatorAccountService;
    // prettier-ignore
    const svc = new StaffNoticeService(new NotificationService(new OutboxPushSender()), staff, undefined, new StaffCountryRegistry(), undefined,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, hubs as unknown as MdpService,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, risk as unknown as RiskRegisterService, corridors as unknown as CorridorService);
    const waiting = svc.waiting(NOW);
    expect(waiting.find((i) => i.id === 'hub:mdp-1')).toMatchObject({ countries: ['KE'] });
    expect(waiting.filter((i) => i.id.startsWith('riskdue:')).map((i) => i.id).sort()).toEqual(['riskdue:corridor:co-live:pilferage', 'riskdue:hub:mdp-ok:unrest']);
  });

  it('what this server reads of badge photos: one waiting, one with a renewed card’s number read by somebody, one a driver said is not them', () => {
    const NOW = Date.parse('2026-12-05T10:00:00Z');
    const first = { name: AMINA.name, key: operatorKey(AMINA.operatorId) };
    const drivers = {
      kycQueue: () => [],
      idPhotoQueue: () => [],
      badgePhotoQueue: () => [
        { did: 'd:KE1', portraitSent: { sentAt: '2026-12-05T08:00:00Z' } },
        { did: 'd:KE2', portraitSent: { sentAt: '2026-12-05T08:30:00Z' } },
      ],
      badgePhotoDisputes: () => [{ did: 'd:NL3', portraitDisputed: { saidAt: '2026-12-05T09:00:00Z' } }],
    };
    // The reading of the photo still waiting only: the service says when a reading has lapsed.
    const renewedIds = { waitingFor: (did: string) => (did === 'd:KE2' ? { did, key: 'k', photoSentAt: '2026-12-05T08:30:00Z', at: '2026-12-05T09:30:00Z', first } : undefined) };
    const registry = new StaffCountryRegistry();
    registry.register('driver', country);
    const staff = { onStaff: () => [] } as unknown as OperatorAccountService;
    // prettier-ignore
    const svc = new StaffNoticeService(new NotificationService(new OutboxPushSender()), staff, undefined, registry, undefined,
      undefined, undefined, undefined, undefined, undefined, drivers as unknown as DriverService, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, renewedIds as unknown as RenewedIdService);
    const waiting = svc.waiting(NOW);
    expect(waiting.find((i) => i.id === 'badge:d:KE1:2026-12-05T08:00:00Z')).toEqual({ id: 'badge:d:KE1:2026-12-05T08:00:00Z', group: 'joining', screen: 'approvals', area: 'vetting', countries: ['KE'] });
    expect(waiting.find((i) => i.id === 'badge:d:KE2:renewed:2026-12-05T09:30:00Z')).toEqual({ id: 'badge:d:KE2:renewed:2026-12-05T09:30:00Z', group: 'second', screen: 'approvals', area: 'vetting', countries: ['KE'], notFor: [first] });
    expect(waiting.find((i) => i.id === 'notme:d:NL3:2026-12-05T09:00:00Z')).toEqual({ id: 'notme:d:NL3:2026-12-05T09:00:00Z', group: 'notme', screen: 'approvals', area: 'vetting', countries: ['NL'] });
    expect(waiting).toHaveLength(3);
  });

  it('the setup key is nobody in particular, and has no notices', () => {
    const { svc } = setUp();
    const controller = new StaffNoticesController(svc);
    const setupKey = { role: 'operator', actorName: 'setup' } as IntrospectionResult;
    expect(() => controller.settings(setupKey)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    const amina = { role: 'operator', actorName: AMINA.name, revocationKey: operatorKey(AMINA.operatorId) } as IntrospectionResult;
    expect(controller.settings(amina)).toMatchObject({ offDuty: false, devices: 1 });
  });
});

/*
 * 2026-12-09 — A NEW VERSION OF THE TERMS WAITING FOR A SECOND PERSON (C2; settled by common practice). Told at once to the
 * staff who may publish it — administrators, of every country, as the publish door is — never to its writer; opening Terms and
 * notices; once published, declined or withdrawn it waits no more: nobody is told of it again, and its notice is settled.
 */
/*
 * 2027-01-01 — SOMEBODY WHO ASKS TO JOIN, AND WHOSE PAPERS WERE NOT AS THEY TOLD US (join-desk.service.ts): a second person who checks papers in
 * that country hears of it at once, never whoever asked, who hears what became of it. Each opens the steps of that one, in one tap.
 */
describe('staff notices: letting somebody in waits for a second person', () => {
  const ODHIS = person('op-odhis', 'Odhis Were', ['vetting'], ['KE']);
  const WANJA = person('op-wanja', 'Wanja Mugo', ['vetting'], ['KE']);
  it('the other one who checks papers there is told, and whoever asked hears the answer; both open those steps', async () => {
    const { svc, bell } = setUp([ODHIS, WANJA, AMINA]);
    const waits = [{ who: 'shop~did:KE1', country: 'KE', at: '2026-12-04T08:00:00.000Z', first: { name: ODHIS.name, key: operatorKey(ODHIS.operatorId) } }];
    const answers: Array<Record<string, unknown>> = [];
    svc.useReads({ joinDesk: { staffWaiting: () => waits, answers: () => answers } } as unknown as Parameters<typeof svc.useReads>[0]);
    await svc.sweep(T0);
    expect(bell(WANJA).map((n) => decodeURIComponent(n.link ?? ''))).toEqual(['/?go=approvals&joining=shop~did:KE1']);
    expect(bell(ODHIS)).toEqual([]);
    // Decided: it waits no more, and whoever asked hears it, once.
    waits.length = 0;
    answers.push({ who: 'shop~did:KE1', at: '2026-12-04T08:20:00.000Z', became: 'in', country: 'KE', staffId: ODHIS.operatorId });
    await svc.sweep(T0 + 60_000);
    await svc.sweep(T0 + 120_000);
    expect(bell(ODHIS).map((n) => n.title)).toEqual(['Whoever you asked a colleague about is in']);
  });
});

describe('staff notices: money credited on our word', () => {
  const ODHIS = person('op-odhis', 'Odhis Were', ['money'], ['KE']);
  const WANJA = person('op-wanja', 'Wanja Mugo', ['money'], ['KE']);
  const ZARA = person('op-zara', 'Zara Banda', ['money'], ['ZM']);
  it('a payment without a name is told where that money is paid; a second person at once; and what became of it to whoever asked', async () => {
    const { svc, bell } = setUp([ODHIS, WANJA, ZARA, AMINA]);
    const unnamed = [{ id: 'unm:KE1', currency: 'KES', at: '2026-12-04T07:00:00.000Z' }];
    const waits: Array<Record<string, unknown>> = [];
    const answers: Array<Record<string, unknown>> = [];
    svc.useReads({ handCredits: { unnamed: () => unnamed, typedNotHere: () => [], staffWaiting: () => waits, answers: () => answers } } as unknown as Parameters<typeof svc.useReads>[0]);
    await svc.sweep(T0);
    await svc.sweep(T0 + 60 * 60_000);
    const opens = (p: StaffPerson) => bell(p).map((n) => decodeURIComponent(n.link ?? ''));
    expect(opens(WANJA)).toEqual(['/?go=money&naming=unm:KE1']);
    expect(opens(ZARA)).toEqual([]);
    unnamed.length = 0;
    waits.push({ id: 'unm:KE1', at: '2026-12-04T10:00:00.000Z', currency: 'KES', country: 'KE', first: { name: ODHIS.name, key: operatorKey(ODHIS.operatorId) } });
    await svc.sweep(T0 + 61 * 60_000);
    expect(bell(WANJA).filter((n) => n.tag === 'staff:second')).toHaveLength(1);
    expect(bell(ODHIS).filter((n) => n.tag === 'staff:second')).toHaveLength(0);
    waits.length = 0;
    answers.push({ id: 'unm:KE1', at: '2026-12-04T10:20:00.000Z', became: 'credited', currency: 'KES', country: 'KE', staffId: ODHIS.operatorId });
    await svc.sweep(T0 + 62 * 60_000);
    await svc.sweep(T0 + 63 * 60_000);
    expect(bell(ODHIS).filter((n) => n.tag?.startsWith('staff:own:named')).map((n) => n.title)).toEqual(['The payment you asked about is credited']);
  });
});

describe('staff notices: a new Terms version waiting for a second person', () => {
  const HANNAH = person('op-hannah', 'Hannah Achieng', ['admin'], ['*']);
  const GRACE = person('op-grace', 'Grace Kamau', ['admin'], ['KE']);
  const writer = { name: ESTHER.name, key: operatorKey(ESTHER.operatorId) };

  function withDocuments(people: StaffPerson[]) {
    const set = setUp(people);
    const versions: Array<{ versionId: string; key: string; country?: string; writer: { name: string; key?: string } }> = [];
    const answers: ReturnType<NonNullable<NoticeReads['documents']>['answers']> = [];
    set.svc.useReads({ documents: { waitingForSecond: () => versions, answers: () => answers } });
    return { ...set, versions, answers };
  }

  it('told at once to the administrators of every country who did not write it — not to its writer, an administrator of one country, or another role', async () => {
    const { svc, versions, bell, pushed } = withDocuments([ESTHER, HANNAH, GRACE, CHLOE, AMINA]);
    versions.push({ versionId: 'dv_terms', key: 'terms', writer });
    await svc.sweep(T0);
    expect(bell(HANNAH)).toHaveLength(1);
    // 2027-01-01 — at that one text, step by step.
    expect(bell(HANNAH)[0]).toMatchObject({ kind: 'staff_waiting', tag: 'staff:second', title: 'A decision waits for a second member of staff', body: 'Somebody else on staff did the first part, and a different person finishes it: Terms and notices: 1.', link: '/?go=documents&doc=terms' });
    expect(pushed(HANNAH)).toHaveLength(1);
    for (const p of [ESTHER, GRACE, CHLOE, AMINA]) expect(`${p.name}: ${bell(p).length}`).toBe(`${p.name}: 0`);
  });

  it('a country’s own version too: told to administrators of every country, as only they may publish it', async () => {
    const { svc, versions, bell } = withDocuments([ESTHER, HANNAH, GRACE]);
    versions.push({ versionId: 'dv_ke', key: 'terms@KE', country: 'KE', writer });
    await svc.sweep(T0);
    expect(bell(HANNAH)).toHaveLength(1);
    expect(bell(GRACE)).toEqual([]);
    expect(bell(ESTHER)).toEqual([]);
  });

  it('2027-01-01 — whoever wrote it hears what became of it: published, for its day, or given back; once, on its own, opening that text', async () => {
    const { svc, answers, bell } = withDocuments([ESTHER, HANNAH]);
    answers.push(
      { versionId: 'dv_1', key: 'terms', became: 'published', at: '2026-12-04T08:00:00.000Z', staffId: ESTHER.operatorId },
      { versionId: 'dv_2', key: 'privacy', became: 'announced', at: '2026-12-04T08:10:00.000Z', staffId: ESTHER.operatorId },
      { versionId: 'dv_3', key: 'terms@KE', country: 'KE', became: 'declined', at: '2026-12-04T08:20:00.000Z', staffId: ESTHER.operatorId },
    );
    await svc.sweep(T0);
    await svc.sweep(T0 + 5 * MIN);
    const mine = bell(ESTHER).map((n) => [n.title, decodeURIComponent(n.link ?? '')]);
    expect(mine).toHaveLength(3);
    expect(mine).toEqual(expect.arrayContaining([
      ['The text you wrote is published', '/?go=documents&doc=terms'],
      ['The text you wrote starts on its day', '/?go=documents&doc=privacy'],
      ['The text you wrote is not published', '/?go=documents&doc=terms@KE'],
    ]));
    expect(bell(HANNAH)).toEqual([]);
  });

  it('2027-01-01 — whoever asked for a new colleague hears each thing that became of it, once, opening that colleague’s steps', async () => {
    const set = setUp([ESTHER, HANNAH]);
    const became: ReturnType<NonNullable<NoticeReads['staff']>['newcomers']> = [];
    set.svc.useReads({ staff: { staffWaiting: () => [], newcomers: () => became } });
    const say = (what: string) => became.splice(0, became.length, { id: `opr_1:${what}:x`, opens: 'spr_1', became: what, countries: ['KE'], staffId: ESTHER.operatorId });
    for (const [i, what] of ['approved', 'lapsed', 'guessed', 'in', 'declined'].entries()) {
      say(what);
      await set.svc.sweep(T0 + i * 10 * MIN);
      await set.svc.sweep(T0 + i * 10 * MIN + MIN);
    }
    expect(set.bell(ESTHER).map((n) => n.title).sort()).toEqual(['The code of your new colleague was typed wrong too often', 'The colleague you asked for was not approved', 'Your new colleague has not come in', 'Your new colleague is in', 'Your new colleague was approved: tell them the code']);
    for (const n of set.bell(ESTHER)) expect(n.link).toBe('/?go=staff&newcomer=spr_1');
    expect(set.bell(HANNAH)).toEqual([]);
  });

  it('published, declined or withdrawn: nobody is told of it again, and its notice is settled', async () => {
    const { svc, versions, bell, unread } = withDocuments([ESTHER, HANNAH]);
    versions.push({ versionId: 'dv_terms', key: 'terms', writer });
    await svc.sweep(T0);
    expect(unread(HANNAH)).toBe(1);
    versions.length = 0;
    await svc.sweep(T0 + 2 * MIN);
    await svc.sweep(T0 + 120 * MIN);
    expect(bell(HANNAH)).toHaveLength(1);
    expect(unread(HANNAH)).toBe(0);
  });

  it('a new version written later is a new thing to tell, even on the same line', async () => {
    const { svc, versions, bell } = withDocuments([ESTHER, HANNAH]);
    versions.push({ versionId: 'dv_one', key: 'terms', writer });
    await svc.sweep(T0);
    versions.splice(0, 1, { versionId: 'dv_two', key: 'terms', writer });
    await svc.sweep(T0 + 5 * MIN);
    expect(bell(HANNAH).filter((n) => !n.readAt)).toHaveLength(1);
    expect(bell(HANNAH).map((n) => n.link)).toEqual(['/?go=documents&doc=terms']);
  });
});
