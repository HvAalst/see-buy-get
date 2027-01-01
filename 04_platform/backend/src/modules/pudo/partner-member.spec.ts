import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { AuthService } from '../../foundation/auth/auth.service';
import { ROLE_SCOPES } from '../../foundation/auth/actor-scopes';
import { STAFF_AREAS } from '../../foundation/auth/staff-areas.table';
import { DidService } from '../../foundation/did/did.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { PersonService } from './person.service';
import { MediaService } from './media.service';
import { PartnerMemberService } from './partner-member.service';
import { ContactCardService } from './contact-card.service';
import { NotificationService } from './notification.service';
import { OutboxPushSender } from './push-sender';
import { PaymentHubService } from '../../foundation/payment-hub/payment-hub.service';
import { PartnerAppController } from './partner-app.controller';
import { LiveService } from './live.service';
import { listenerOf } from './live.controller';
import { MOLLIE_CONFIG, MollieConnectService } from '../../foundation/mollie/mollie-connect.service';
import { MailService } from '../../foundation/mail/mail.service';
import { renderMail } from '../../foundation/mail/mail.templates';

/*
 * 2026-11-20 — A PARTNER'S OWN PEOPLE, AND THE PARTNER APP'S DOORS (the payments plan, 3c; the owner: a separate Partner app,
 * with a live view). What is held to here, on the real person, entity and token services: our staff add a partner's people by
 * number, by name; a person sees an invitation only when it is theirs, says yes or no, and opens the partner with a token of
 * its own; whether they are still in it is asked on every request, so taking them out holds from their next tap; an
 * invitation follows the account when it moves to another number, and goes when the account is closed; their screens hear
 * that what the partner owes changed, and nobody else's do.
 */
describe('a partner’s own people', () => {
  let members: PartnerMemberService;
  let persons: PersonService;
  let entities: EntityService;
  let auth: AuthService;
  let contacts: ContactCardService;
  let partnerId: string;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [PartnerMemberService, ContactCardService, PersonService, MediaService, AuthService, DidService, EntityService, IdentityVault, OperationalStore, FieldEncryption, EventBus, LedgerService, { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter }],
    }).compile();
    entities = moduleRef.get(EntityService);
    entities.seed();
    contacts = moduleRef.get(ContactCardService);
    members = moduleRef.get(PartnerMemberService);
    persons = moduleRef.get(PersonService);
    auth = moduleRef.get(AuthService);
    partnerId = entities.createCompany({ kind: 'partner', jurisdiction: 'UG', name: `Kampala Courier ${(seq += 1)}` }, 'Amina').entityId;
  });

  let seq = 0;
  const aNumber = () => `+2567010${String((seq += 1)).padStart(5, '0')}`;
  const aPerson = (phone = aNumber()) => {
    const person = persons.ensurePerson(phone);
    persons.setPin(person.personDid, '48261');
    return { personDid: person.personDid, phone };
  };
  /** Read for the partner, through the same token-and-check a request goes through. */
  const asPartner = (personDid: string, entityId = partnerId) => auth.introspect(members.session(personDid, entityId).token.access_token);

  it('added by our staff, by number and by name: the same answer whether or not the number has an account', () => {
    const before = aNumber();
    const added = members.invite(partnerId, { phone: before, name: 'Selam Tesfaye' }, 'Amina Otieno');
    expect(added).toMatchObject({ name: 'Selam Tesfaye', phoneEnds: before.slice(-3), state: 'invited', invitedBy: 'Amina Otieno' });
    expect(JSON.stringify(added)).not.toContain(before);
    expect(() => members.invite(partnerId, { phone: before, name: 'Again' }, 'Amina Otieno')).toThrow(/already in this partner/);
    expect(() => members.invite(partnerId, { phone: 'not a number', name: 'X' }, 'Amina Otieno')).toThrow(/phone number/);
    expect(() => members.invite(partnerId, { phone: aNumber(), name: '  ' }, 'Amina Otieno')).toThrow(/Say who this is/);
    // Only a partner company has a Partner app.
    expect(() => members.invite('sbg-ke', { phone: aNumber(), name: 'X' }, 'Amina Otieno')).toThrow(/no such partner/);
    expect(members.membersOf(partnerId).map((m) => m.state)).toEqual(['invited']);
  });

  it('a person sees only an invitation that is theirs, says yes, and opens the partner with a token of its own', () => {
    const selam = aPerson();
    const stranger = aPerson();
    const { memberId } = members.invite(partnerId, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    expect(members.mine(stranger.personDid)).toEqual([]);
    expect(() => members.accept(stranger.personDid, memberId)).toThrow(/No such invitation/);
    expect(members.mine(selam.personDid)).toMatchObject([{ memberId, entityId: partnerId, state: 'invited' }]);
    // 2026-12-09 (the owner) — the person reads "SeeBuyGet staff", never the name of who of our staff added them.
    expect(JSON.stringify(members.mine(selam.personDid))).not.toContain('Amina');
    // Not in it yet: no session.
    expect(() => members.session(selam.personDid, partnerId)).toThrow(/No such partner/);
    expect(members.accept(selam.personDid, memberId)).toMatchObject({ state: 'joined' });
    const actor = asPartner(selam.personDid);
    expect(actor).toMatchObject({ role: 'partner', tenant: partnerId, personDid: selam.personDid, actorName: 'Selam Tesfaye' });
    expect(members.me(actor)).toMatchObject({ entityId: partnerId, country: 'UG', currency: 'UGX', memberName: 'Selam Tesfaye' });
    // 2026-11-26 — and its own inbox, the Partner app's bell (partner-bell.spec.ts).
    expect(ROLE_SCOPES.partner).toEqual(['partner:read:own', 'notification:manage:self']);
  });

  it('an invitation says "SeeBuyGet staff" with the office of the partner’s country, as that country published it — never a name of staff', () => {
    // The owner, 2026-12-09: the person reads who to reach, read now from the country's own card (never copied), and no person.
    const kePartner = entities.createCompany({ kind: 'partner', jurisdiction: 'KE', name: `Nairobi Courier ${(seq += 1)}` }, 'Amina').entityId;
    contacts.set('sbg-ke', { contactName: 'Grace Wanjiku', phone: '+254 20 765 4321', email: 'office@sbg-ke.example', address: 'Mombasa Road, Nairobi', hours: 'Mon–Fri 08:00–17:00' }, 'Amina Otieno');
    const wanjiru = aPerson();
    members.invite(kePartner, { phone: wanjiru.phone, name: 'Wanjiru Kamau' }, 'Amina Otieno');
    const [invited] = members.mine(wanjiru.personDid);
    expect(invited).toMatchObject({ entityId: kePartner, state: 'invited', office: { company: 'SeeBuyGet Kenya', phone: '+254 20 765 4321', email: 'office@sbg-ke.example', address: 'Mombasa Road, Nairobi', hours: 'Mon–Fri 08:00–17:00' } });
    expect(invited).not.toHaveProperty('invitedBy');
    expect(JSON.stringify(invited)).not.toMatch(/Amina|Grace/);
    // The country changes its card: the invitation reads the new one at once.
    contacts.set('sbg-ke', { phone: '+254 20 111 2222' }, 'Amina Otieno');
    expect(members.mine(wanjiru.personDid)[0].office?.phone).toBe('+254 20 111 2222');
    // 2026-12-09 (weakness 6) — joined, the Partner app's Settings reads the same office from who is signed in.
    members.accept(wanjiru.personDid, invited.memberId);
    const me = members.me(asPartner(wanjiru.personDid, kePartner));
    expect(me.office).toMatchObject({ company: 'SeeBuyGet Kenya', phone: '+254 20 111 2222' });
    expect(JSON.stringify(me)).not.toMatch(/Amina|Grace/);
    // A country with no office of ours (Uganda here), or one that gave no way to reach it: no office line, nothing invented.
    const selam = aPerson();
    members.invite(partnerId, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    expect(members.mine(selam.personDid)[0]).not.toHaveProperty('office');
    contacts.set('sbg-ke', { phone: '', email: '', address: '' }, 'Amina Otieno');
    expect(members.mine(wanjiru.personDid)[0]).not.toHaveProperty('office');
    expect(members.me(asPartner(wanjiru.personDid, kePartner))).not.toHaveProperty('office');
    // Our staff still read who added them.
    expect(members.membersOf(kePartner)).toMatchObject([{ name: 'Wanjiru Kamau', invitedBy: 'Amina Otieno' }]);
  });

  it('nobody of our own staff is a partner’s person: refused when they are added, and again when they say yes (2026-12-29)', () => {
    const staffKeyOfEmail = (email: string) => (email === 'amina@sbg.test' ? 'operator:op_amina' : undefined);
    const guarded = new PartnerMemberService(entities, persons, auth, undefined, undefined, undefined, undefined, contacts, { staffKeyOfEmail } as never);
    const amina = aPerson();
    const selam = aPerson();
    const emails: Record<string, string> = {};
    jest.spyOn(persons, 'emailOf').mockImplementation((p) => emails[p.personDid]);
    // Invited while the number was nobody's we knew, and theirs by the time they say yes.
    const { memberId } = guarded.invite(partnerId, { phone: amina.phone, name: 'Amina' }, 'Brian Otieno');
    emails[amina.personDid] = 'amina@sbg.test';
    expect(() => guarded.accept(amina.personDid, memberId)).toThrow(/member of SeeBuyGet staff/);
    const other = entities.createCompany({ kind: 'partner', jurisdiction: 'UG', name: `Lira Courier ${(seq += 1)}` }, 'Amina').entityId;
    expect(() => guarded.invite(other, { phone: amina.phone, name: 'Amina' }, 'Brian Otieno')).toThrow(/member of SeeBuyGet staff/);
    expect(guarded.membersOf(other)).toEqual([]);
    // Anybody else, with an email or without one, as before.
    emails[selam.personDid] = 'selam@partner.test';
    expect(guarded.invite(partnerId, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Brian Otieno')).toMatchObject({ state: 'invited' });
    jest.restoreAllMocks();
  });

  it('taken out by our staff: from the next request, nothing more — and kept on the record, by name', () => {
    const selam = aPerson();
    const { memberId } = members.invite(partnerId, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    members.accept(selam.personDid, memberId);
    const actor = asPartner(selam.personDid);
    expect(() => members.requireMember(actor)).not.toThrow();
    expect(members.remove(partnerId, memberId, 'Brian Otieno')).toMatchObject({ state: 'removed', removedBy: 'Brian Otieno' });
    expect(() => members.requireMember(actor)).toThrow(/no longer in this partner/);
    expect(() => members.remove(partnerId, memberId, 'Brian Otieno')).toThrow(/no such person/);
    expect(members.membersOf(partnerId)).toMatchObject([{ memberId, state: 'removed' }]);
    // A business sign-in, or anybody else's, is not a partner's.
    expect(() => members.requireMember({ role: 'business', tenant: partnerId, personDid: selam.personDid } as never)).toThrow(/Partner app sign-in/);
  });

  it('taken out by our staff: the person is told in their own bell and by email — "SeeBuyGet staff", the office, never a name (w2-fleet 3)', async () => {
    const sent: Array<{ template: string; params: Record<string, unknown> }> = [];
    const mail = { send: async (template: string, _to: unknown, params: Record<string, unknown>) => (sent.push({ template, params }), true), delivers: () => false };
    const told: Array<{ did: string; n: Record<string, unknown> }> = [];
    const notices = { notify: async (did: string, n: Record<string, unknown>) => void told.push({ did, n }), dropDevicesOf: () => undefined, onDeviceAsked: () => undefined };
    const told2 = new PartnerMemberService(entities, persons, auth, undefined, mail as never, notices as never, undefined, contacts);
    const kePartner = entities.createCompany({ kind: 'partner', jurisdiction: 'KE', name: `Nairobi Courier ${(seq += 1)}` }, 'Amina').entityId;
    contacts.set('sbg-ke', { contactName: 'Grace Wanjiku', phone: '+254 20 765 4321', email: 'office@sbg-ke.example', website: 'https://ke.seebuyget.example' }, 'Amina Otieno');
    const selam = aPerson();
    persons.setEmail(selam.personDid, 'selam@courier.example');
    const { memberId } = told2.invite(kePartner, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    told2.accept(selam.personDid, memberId);
    told2.remove(kePartner, memberId, 'Brian Otieno');
    // The bell of their own account, in phrases: who did it is "SeeBuyGet staff", the partner by name, the office to ask.
    expect(told).toHaveLength(1);
    expect(told[0].did).toBe(selam.personDid);
    expect(told[0].n).toMatchObject({ kind: 'security', say: { title: { key: 'partner.removed.title' } } });
    expect(JSON.stringify(told[0].n)).toContain('partner.removed.nextOffice');
    expect(JSON.stringify(told[0].n)).toContain('https://ke.seebuyget.example');
    // The email: the same, with the office beneath, and its website as a button.
    const [email] = sent.filter((s) => s.template === 'account-safety');
    expect(email.params.office).toMatchObject({ company: 'SeeBuyGet Kenya', phone: '+254 20 765 4321', website: 'https://ke.seebuyget.example' });
    const written = renderMail('account-safety', email.params as never);
    expect(written.text).toContain('SeeBuyGet staff took you out of');
    expect(written.html).toContain('href="https://ke.seebuyget.example"');
    for (const out of [JSON.stringify(told), JSON.stringify(sent), written.text, written.html]) expect(out).not.toMatch(/Brian|Amina|Grace/);
    // A country with no office: told all the same, with no office line, nothing invented.
    const ugPerson = aPerson();
    const ug = told2.invite(partnerId, { phone: ugPerson.phone, name: 'Dawit Bekele' }, 'Amina Otieno');
    told2.accept(ugPerson.personDid, ug.memberId);
    told2.remove(partnerId, ug.memberId, 'Brian Otieno');
    expect(JSON.stringify(told[1].n)).toContain('partner.removed.next"');
    expect(JSON.stringify(told[1].n)).not.toContain('nextOffice');
  });

  it('2026-12-31 — the payment key, put in and taken away by the partner itself: everybody of it is told, by email as well, and none of ours is named', async () => {
    const sent: Array<{ template: string; to: { address: string }; params: Record<string, unknown> }> = [];
    const mail = { send: async (template: string, to: { address: string }, params: Record<string, unknown>) => (sent.push({ template, to, params }), true), delivers: () => false };
    const told: Array<{ did: string; n: Record<string, unknown> }> = [];
    const notices = { notify: async (did: string, n: Record<string, unknown>) => void told.push({ did, n }), dropDevicesOf: () => undefined, onDeviceAsked: () => undefined };
    const withMail = new PartnerMemberService(entities, persons, auth, undefined, mail as never, notices as never, undefined, contacts);
    const sofia = entities.createCompany({ kind: 'partner', jurisdiction: 'BG', name: `Sofia Partner ${(seq += 1)}` }, 'Amina').entityId;
    const [maria, georgi] = [aPerson(), aPerson()];
    for (const [p, name] of [[maria, 'maria'], [georgi, 'georgi']] as const) {
      persons.setEmail(p.personDid, `${name}@sofia.example`);
      withMail.accept(p.personDid, withMail.invite(sofia, { phone: p.phone, name }, 'Amina Otieno').memberId);
    }
    told.length = 0;
    const revolut = { id: 'revolut', balance: async () => ({ amount: 1000, currency: 'EUR' }), opens: async () => ({ numbers: ['BG18RZBB91550123456789'], holder: 'Sofia Partner OOD' }) };
    const hub = new PaymentHubService(entities, { publish: async () => undefined } as never, [revolut as never]);
    const none = {} as never;
    const doors = new PartnerAppController(withMail, none, none, none, none, none, none, hub);
    const actor = { role: 'partner', tenant: sofia, personDid: maria.personDid } as never;
    expect(doors.myKey(actor)).toEqual({ asked: true, provider: 'revolut', state: 'none' });
    expect(await doors.putKey({ key: 'a-live-key-0123456789', test: false }, actor)).toMatchObject({ state: 'waits', by: 'maria', ends: '6789', opensEnds: '6789' });
    expect(told[0].n).toMatchObject({ kind: 'security', link: '/?go=money', say: { title: { key: 'partner.key.given.title' } } });
    expect(sent.map((s) => s.to.address).sort()).toEqual(['georgi@sofia.example', 'maria@sofia.example']);
    expect(renderMail('account-safety', sent[0].params as never).text).toMatch(/maria put in a key that ends in 6789/);
    hub.switchLive(sofia, { name: 'Brian Kamau', key: 'operator:brian' });
    withMail.tellKey(sofia, { what: 'live', ends: '6789', at: '2026-12-31T10:00:00Z' });
    expect(told[1].n).toMatchObject({ kind: 'partner_money', say: { title: { key: 'partner.key.live.title' } } });
    expect(doors.takeKey(actor)).toEqual({ asked: true, provider: 'revolut', state: 'none' });
    expect(renderMail('account-safety', sent[2].params as never).text).toMatch(/maria took away the key that ends in 6789/);
    // Put in by one of ours: said so, never by name.
    withMail.tellKey(sofia, { what: 'given', ends: '6789', at: '2026-12-31T11:00:00Z' });
    expect(renderMail('account-safety', sent[4].params as never).text).toMatch(/SeeBuyGet staff put in a key that ends in 6789/);
    expect(JSON.stringify([told, sent])).not.toMatch(/a-live-key|Brian/);
    // Somebody who is not in it puts nothing in.
    await expect(doors.putKey({ key: 'a-live-key-0123456789', test: false }, { role: 'partner', tenant: sofia, personDid: aPerson().personDid } as never)).rejects.toThrow();
  });

  it('the partner’s own administrators read who is in it, and who was taken out and when — "SeeBuyGet staff", never a name (w2-fleet 3)', () => {
    const selam = aPerson();
    const { memberId } = members.invite(partnerId, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    members.accept(selam.personDid, memberId);
    members.remove(partnerId, memberId, 'Brian Otieno');
    const [row] = members.membersForCompany(partnerId);
    expect(row).toMatchObject({ memberId, name: 'Selam Tesfaye', state: 'removed', removedByStaff: true, removedAt: expect.any(String) });
    expect(row).not.toHaveProperty('invitedBy');
    expect(row).not.toHaveProperty('removedBy');
    expect(JSON.stringify(members.membersForCompany(partnerId))).not.toMatch(/Brian|Amina/);
    // Our staff still read both names.
    expect(members.membersOf(partnerId)[0]).toMatchObject({ invitedBy: 'Amina Otieno', removedBy: 'Brian Otieno' });
    // Only its own administrators: another company's are refused as if there were no such partner.
    const doors = new PartnerAppController(members, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    const other = entities.createCompany({ kind: 'partner', jurisdiction: 'UG', name: `Another Courier ${(seq += 1)}` }, 'Amina').entityId;
    expect(() => doors.membersOf(partnerId, { role: 'entity_admin', tenant: other } as never)).toThrow(/no such partner/i);
    expect(() => doors.membersOf(partnerId, { role: 'entity_admin' } as never)).toThrow(/no such partner/i);
    expect(doors.membersOf(partnerId, { role: 'entity_admin', tenant: partnerId } as never).items[0]).not.toHaveProperty('removedBy');
    expect(doors.membersOf(partnerId, { role: 'operator' } as never).items[0]).toMatchObject({ removedBy: 'Brian Otieno' });
  });

  it('the list is searched and read a page at a time, past the 25 who can be in at once; never found by a staff name for the company (gap 3)', () => {
    // Thirty people over the years: each taken out before the next comes in, so the 25 in at once is never reached.
    for (let i = 1; i <= 30; i += 1) {
      const p = aPerson();
      const { memberId } = members.invite(partnerId, { phone: p.phone, name: `Person ${String(i).padStart(2, '0')}` }, 'Amina Otieno');
      members.accept(p.personDid, memberId);
      if (i < 30) members.remove(partnerId, memberId, 'Brian Otieno');
    }
    const doors = new PartnerAppController(members, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    const company = { role: 'entity_admin', tenant: partnerId } as never;
    const first = doors.membersOf(partnerId, company, { limit: '20', offset: '0' });
    expect(first).toMatchObject({ total: 30, joined: 1 });
    expect(first.items).toHaveLength(20);
    expect(first.items[0]).toMatchObject({ name: 'Person 30', state: 'joined' });
    // The second page: the last ten — and who is in now still counted over the whole list.
    expect(doors.membersOf(partnerId, company, { limit: '20', offset: '20' })).toMatchObject({ total: 30, joined: 1 });
    expect(doors.membersOf(partnerId, company, { limit: '20', offset: '20' }).items).toHaveLength(10);
    // Asked with no page: the whole list, in the same envelope.
    expect(doors.membersOf(partnerId, company).items).toHaveLength(30);
    // Searched by a name: found; by a staff name: nothing for the company, every row for staff.
    expect(doors.membersOf(partnerId, company, { q: 'person 07' })).toMatchObject({ total: 1, items: [{ name: 'Person 07' }] });
    expect(doors.membersOf(partnerId, company, { q: 'Brian' }).total).toBe(0);
    expect(doors.membersOf(partnerId, { role: 'operator' } as never, { q: 'Brian' }).total).toBe(29);
  });

  it('said no to: kept, so our staff see it; and never opened', () => {
    const selam = aPerson();
    const { memberId } = members.invite(partnerId, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    expect(members.decline(selam.personDid, memberId)).toEqual({ declined: true });
    expect(members.mine(selam.personDid)).toEqual([]);
    expect(members.membersOf(partnerId)).toMatchObject([{ memberId, state: 'declined' }]);
  });

  it('an invitation follows the account to another number — and is closed with the account', () => {
    // Invited before they have an account on that number…
    const phone = aNumber();
    const { memberId } = members.invite(partnerId, { phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    const selam = aPerson(phone);
    expect(members.mine(selam.personDid).map((m) => m.memberId)).toEqual([memberId]);
    // …then their account moves to another number before they answer: the invitation goes with the account.
    persons.movePhone(selam.personDid, aNumber(), 'self');
    expect(members.mine(selam.personDid).map((m) => m.memberId)).toEqual([memberId]);
    members.accept(selam.personDid, memberId);
    expect(members.forgetPerson(selam.personDid, persons.requireByDid(selam.personDid).phoneHash)).toBe(1);
    expect(members.membersOf(partnerId)).toMatchObject([{ memberId, name: 'Closed account', phoneEnds: '', state: 'removed' }]);
  });

  it('what the partner owes, read for it: the same record our staff read', () => {
    const selam = aPerson();
    const { memberId } = members.invite(partnerId, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    members.accept(selam.personDid, memberId);
    const ledger = { ledgerOf: jest.fn((id: string) => ({ partnerEntityId: id, owed: 40, byPayee: [{ payeeId: 'did:glos:shop-k', payeeKind: 'shop', amount: 40, steps: 1 }], lines: [{ payeeId: 'mdp_k', payeeKind: 'hub', amount: 0 }, { payeeId: 'did:glos:gone', payeeKind: 'driver', amount: 0 }] })) };
    const agents = { get: () => ({ shopName: 'Duka la Kampala' }) };
    const mdps = { require: () => ({ name: 'Kampala Sort' }) };
    const drivers = { get: () => { throw new Error('no such driver'); } };
    // 4c — what its payouts have paid is marked on the record it reads.
    const payouts = { paidLineIds: () => new Set<string>() };
    const doors = new PartnerAppController(members, ledger as never, agents as never, mdps as never, drivers as never, {} as never, payouts as never);
    // Each hand by its name; one that cannot be found is left without one, and nothing else is in the answer.
    expect(doors.owed(asPartner(selam.personDid))).toMatchObject({ partnerEntityId: partnerId, owed: 40, names: { 'did:glos:shop-k': 'Duka la Kampala', mdp_k: 'Kampala Sort' } });
    expect(Object.keys(doors.owed(asPartner(selam.personDid)).names)).toEqual(['did:glos:shop-k', 'mdp_k']);
    expect(ledger.ledgerOf).toHaveBeenCalledWith(partnerId, { paidLineIds: expect.any(Set) });
  });

  it('4e — its money: paid in (never a try), given back, paid out, what waits, our fee it owes — each hand by its name, never a phone', async () => {
    const selam = aPerson();
    const { memberId } = members.invite(partnerId, { phone: selam.phone, name: 'Selam Tesfaye' }, 'Amina Otieno');
    members.accept(selam.personDid, memberId);
    const at = '2026-11-20T10:00:00.000Z';
    const hub = {
      accountView: async () => ({ provider: 'stand-in', test: true, currency: 'ETB', ready: ['stand-in'], balance: 935, feeOwed: 7.5 }),
      totalsOf: () => ({ paidIn: 250, givenBack: 250, paidOut: 65 }),
      kept: () => [
        { paymentId: 'hp_1', kind: 'in', reference: 'PUD-1', amount: 250, currency: 'ETB', state: 'paid', askedAt: at, settledAt: at, phoneEnds: '123', phoneHash: 'secret-hash' },
        { paymentId: 'hp_2', kind: 'in', reference: 'try_x', amount: 5, currency: 'ETB', state: 'paid', askedAt: at, askedBy: 'Staff Ann', phoneEnds: '777', phoneHash: 'h2' },
        { paymentId: 'hp_3', kind: 'refund', reference: 'PUD-1', amount: 250, currency: 'ETB', state: 'paid', askedAt: at, refundOf: 'hp_1', phoneEnds: '123', phoneHash: 'secret-hash' },
      ],
    };
    const payouts = { paidLineIds: () => new Set<string>(), viewOf: () => ({ currency: 'ETB', waiting: 1, waitingAmount: 300, shortAmount: 300, paidAmount: 65, rows: [{ payoutId: 'pp_1', payeeId: 'did:glos:shop-k', payeeKind: 'shop', amount: 65, currency: 'ETB', steps: 2, state: 'paid', day: '2026-11-20' }] }) };
    const agents = { get: () => ({ shopName: 'Duka la Kampala' }) };
    const doors = new PartnerAppController(members, {} as never, agents as never, {} as never, {} as never, {} as never, payouts as never, hub as never);
    const money = await doors.myMoney(asPartner(selam.personDid));
    expect(money).toMatchObject({ currency: 'ETB', balance: 935, test: true, paidIn: 250, givenBack: 250, paidOut: 65, waiting: 1, waitingAmount: 300, shortAmount: 300, feeOwed: 7.5, names: { 'did:glos:shop-k': 'Duka la Kampala' } });
    expect(money.ins).toEqual([{ reference: 'PUD-1', amount: 250, currency: 'ETB', state: 'paid', at, givenBack: true }]);
    expect(JSON.stringify(money)).not.toMatch(/123|secret-hash|Staff Ann/);
  });

  it('a person’s phone is the partner’s to reach only while they are in it (2026-12-02)', async () => {
    const sender = new OutboxPushSender();
    const notices = new NotificationService(sender);
    const withBell = new PartnerMemberService(entities, persons, auth, undefined, undefined, notices);
    const partnerDid = entities.find(partnerId)!.did;
    const join = (name: string) => {
      const p = aPerson();
      const invited = withBell.invite(partnerId, { phone: p.phone, name }, 'Amina Otieno');
      withBell.accept(p.personDid, invited.memberId);
      notices.subscribe(partnerDid, 'partner', { endpoint: 'https://push.example/' + name, keys: { p256dh: 'k', auth: 'a' } }, undefined, undefined, p.personDid);
      return { ...p, memberId: invited.memberId };
    };
    const selam = join('selam');
    const dawit = join('dawit');
    const reached = async (kind: string) => {
      await notices.pushToOwner(partnerDid, { kind: kind as never, title: 'T', body: 'B', link: '/' });
      return sender.outboxFor(partnerDid).filter((d) => d.payload.kind === kind).map((d) => d.endpoint.split('/').pop()).sort();
    };
    expect(await reached('partner_money')).toEqual(['dawit', 'selam']);
    expect(withBell.stillIn(partnerDid, selam.personDid)).toBe(true);
    // Taken out: their phone is dropped at once, the other's is kept.
    withBell.remove(partnerId, selam.memberId, 'Amina Otieno');
    expect(notices.subscriptionsFor(partnerDid).map((d) => d.endpoint.split('/').pop())).toEqual(['dawit']);
    expect(withBell.stillIn(partnerDid, selam.personDid)).toBe(false);
    // A place that ends by another road — the account is closed — is found out as the push leaves.
    withBell.forgetPerson(dawit.personDid, 'no-hash');
    expect(notices.subscriptionsFor(partnerDid)).toHaveLength(1);
    expect(await reached('test')).toEqual([]);
    expect(notices.subscriptionsFor(partnerDid)).toEqual([]);
    // Somebody never in it, or a DID that is no partner: not reached.
    expect(withBell.stillIn(partnerDid, 'did:person:stranger')).toBe(false);
    expect(withBell.stillIn('did:glos:sbg-ke', dawit.personDid)).toBe(false);
  });
});

describe('the partner’s live view', () => {
  it('a step it owes is told to that partner’s screens, and nobody else’s', () => {
    const bus = new EventBus();
    const live = new LiveService(bus);
    live.onModuleInit();
    const heard: Record<string, string[][]> = { mine: [], theirs: [], console: [] };
    live.open({ kind: 'partner', partnerEntityId: 'partner-ug' }, (t) => heard.mine.push(t));
    live.open({ kind: 'partner', partnerEntityId: 'partner-et' }, (t) => heard.theirs.push(t));
    live.open({ kind: 'console' }, (t) => heard.console.push(t));
    live.toPartner('partner-ug', 'owed');
    expect(heard.mine).toEqual([['owed']]);
    expect(heard.theirs).toEqual([]);
    expect(live.count()).toEqual({ console: 1, fleets: 0, partners: 2, hubs: 0 });
    expect(listenerOf({ role: 'partner', tenant: 'partner-ug' } as never)).toEqual({ kind: 'partner', partnerEntityId: 'partner-ug' });
    expect(() => listenerOf({ role: 'business', tenant: 'x' } as never)).toThrow();
    live.onModuleDestroy();
  });

  it('wired: the event that a step was owed reaches the partner’s screens', () => {
    const live = read('live.service.ts');
    // …and, 4c, that a payout was made, paid or is waiting.
    expect(live).toMatch(/if \(e\.type === GlosEvent\.Pudo\.PartnerOwed \|\| e\.type === GlosEvent\.Pudo\.PartnerPayout \|\| e\.type === GlosEvent\.Pudo\.PartnerBank \|\| e\.type === GlosEvent\.Pudo\.PartnerMail\) this\.toPartner\(\(e\.payload as \{ partnerEntityId\?: string \} \| undefined\)\?\.partnerEntityId, 'owed'\);/);
    expect(GlosEvent.Pudo.PartnerOwed).toBe('pudo.partner_owed');
    // 4e — and money asked of a phone, paid or failed, in the partner's account.
    expect(live).toContain("if (e.type === GlosEvent.Pudo.HubPayment) this.toPartner((e.payload as { ownerEntityId?: string } | undefined)?.ownerEntityId, 'owed');");
    // 2026-12-09 — a hub's phones listen too (weakness A), its people through the counter's door.
    expect(read('live.controller.ts')).toMatch(/@Roles\('fleet_manager', 'entity_admin', 'operator', 'partner', 'mdp'\)\s*(\/\/[^\n]*\n\s*)?@AtTheCounter\(\)\s*(\/\/[^\n]*\n\s*)?@ForTheWall\(\)\s*(\/\/[^\n]*\n\s*)?@ToLookAlong\(\)\s*@Sse\('live'\)/);
  });
});

const read = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');

/*
 * 2026-12-09 (the owner: "go ahead" on weakness 6) — THE COUNTERS' MOLLIE ACCOUNT CHANGED, AND WHO THE PARTNER'S PEOPLE READ DID IT.
 * Its own person is named, as before. Where the sign-in was SeeBuyGet staff's, its people read "SeeBuyGet staff" and, in the
 * email, the office of the partner's country — never the staff member's name, which stays on the connection for staff.
 */
describe('the counters’ Mollie account changed: who the partner’s people read', () => {
  it('SeeBuyGet staff: "SeeBuyGet staff" with the office of the country, never a name; the partner’s own person: named', async () => {
    const sent: Array<{ template: string; params: Record<string, unknown> }> = [];
    const mail = { send: async (template: string, _to: unknown, params: Record<string, unknown>) => (sent.push({ template, params }), true), delivers: () => false };
    const moduleRef = await Test.createTestingModule({
      providers: [
        PartnerMemberService, ContactCardService, PersonService, MediaService, AuthService, DidService, EntityService, IdentityVault, OperationalStore, FieldEncryption, EventBus, LedgerService,
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        MollieConnectService,
        { provide: MOLLIE_CONFIG, useValue: { testKey: 'test_partner_counters', testmode: true } },
        { provide: MailService, useValue: mail },
      ],
    }).compile();
    const entities = moduleRef.get(EntityService);
    entities.seed();
    const persons = moduleRef.get(PersonService);
    const members = moduleRef.get(PartnerMemberService);
    const mollie = moduleRef.get(MollieConnectService);
    const sister = entities.activate(entities.createCompany({ kind: 'sister', jurisdiction: 'NL', name: 'SeeBuyGet Nederland' }, 'Amina').entityId, 'Amina');
    moduleRef.get(ContactCardService).set(sister.entityId, { contactName: 'Grace Wanjiku', phone: '+31 20 765 4321', email: 'kantoor@sbg-nl.example', address: 'Damrak 1, Amsterdam' }, 'Amina Otieno');
    const partner = entities.createCompany({ kind: 'partner', jurisdiction: 'NL', name: 'Amsterdam Balie' }, 'Amina').entityId;
    const phone = '+31612345678';
    const person = persons.ensurePerson(phone);
    persons.setEmail(person.personDid, 'elena@balie.example');
    const { memberId } = members.invite(partner, { phone, name: 'Elena Visser' }, 'Amina Otieno');
    members.accept(person.personDid, memberId);

    // SeeBuyGet staff connect it.
    mollie.connectPartner(partner, 'NL', { name: 'Brian Ouma', byStaff: true });
    const [byStaff] = sent.filter((s) => s.template === 'account-safety');
    expect(byStaff.params.what).toMatchObject({ key: 'partner.mollie.connected.whatStaff' });
    expect(byStaff.params.office).toMatchObject({ company: 'SeeBuyGet Nederland', phone: '+31 20 765 4321', email: 'kantoor@sbg-nl.example', address: 'Damrak 1, Amsterdam' });
    expect(JSON.stringify(byStaff.params)).not.toMatch(/Brian|Grace|Amina/);
    // Written out: "SeeBuyGet staff", and the office beneath.
    const written = renderMail('account-safety', byStaff.params as never);
    expect(written.text).toContain('SeeBuyGet staff connected a Mollie account.');
    expect(written.text).toContain('+31 20 765 4321');
    expect(`${written.subject}\n${written.text}\n${written.html}`).not.toMatch(/Brian|Grace|Amina/);
    // Kept for staff on the connection; the Partner app's Money reads "SeeBuyGet staff" (partner-app.controller.ts myMollie).
    expect(mollie.connection(partner)).toMatchObject({ connectedBy: 'Brian Ouma', connectedByStaff: true });
    const none = {} as never;
    const doors = new PartnerAppController(members, none, none, none, none, none, none, undefined, undefined, mollie);
    const actor = moduleRef.get(AuthService).introspect(members.session(person.personDid, partner).token.access_token);
    const money = doors.myMollie(actor);
    expect(money).toMatchObject({ connectedByStaff: true });
    expect(money).not.toHaveProperty('connectedBy');

    // Its own person disconnects it: named, and no office line.
    await mollie.disconnectPartner(partner, 'NL', 'Elena Visser');
    const own = sent.filter((s) => s.template === 'account-safety')[1];
    expect(own.params.what).toMatchObject({ key: 'partner.mollie.disconnected.what', vars: { by: 'Elena Visser' } });
    expect(own.params).not.toHaveProperty('office');
  });
});

describe('wired', () => {
  it('our staff add and take out; a person handles their own invitations; the partner reads its own', () => {
    expect(STAFF_AREAS['GET sbg/entities/:entityId/partner-members']).toBe('any');
    expect(STAFF_AREAS['POST sbg/entities/:entityId/partner-members']).toBe('admin');
    expect(STAFF_AREAS['DELETE sbg/entities/:entityId/partner-members/:memberId']).toBe('admin');
    for (const door of ['GET sbg/partner/mine', 'POST sbg/partner/invitations/:memberId/accept', 'POST sbg/partner/invitations/:memberId/decline', 'POST sbg/partner/:entityId/session', 'GET sbg/partner/me', 'GET sbg/partner/me/owed']) expect(STAFF_AREAS[door]).toBe('none');
    const doors = read('partner-app.controller.ts');
    // Adding and taking out stay staff's alone; 2026-12-09 (w2-fleet 3) the list is read by staff and by the partner's own administrators.
    expect(doors.match(/@Roles\('operator'\)\s*@(Post|Delete)\('entities\/:entityId\/partner-members/g)).toHaveLength(2);
    expect(doors).toMatch(/@Roles\('operator', 'entity_admin'\)\s*@Get\('entities\/:entityId\/partner-members'\)/);
    expect(doors).toContain("if (!this.members.administers(actor?.tenant, entityId)) throw refused('NOT_FOUND'");
    expect(doors).toContain('return this.members.membersPage(entityId, q, true);');
    expect(doors.match(/@Roles\('consumer'\)\s*@(Get|Post)\('partner\//g)).toHaveLength(4);
    // 4c — and its own payouts.
    // 4e — and its money. 2026-11-24 — and what our companies owe it, week by week (route plan part 4).
    // 2026-11-26 — and its own Mollie account, for the money its counters take (payment-hub.mollie.spec.ts).
    expect(doors.match(/@Roles\('partner'\)\s*@Get\('partner\/me/g)).toHaveLength(7);
    // 2026-12-31 — and the key its shops and drivers are paid with, put in by itself.
    for (const verb of ['GET', 'POST', 'DELETE']) expect(STAFF_AREAS[`${verb} sbg/partner/me/payout-key`]).toBe('none');
    expect(STAFF_AREAS['GET sbg/partner/me/mollie']).toBe('none');
    expect(STAFF_AREAS['GET sbg/partner/me/statements']).toBe('none');
    expect(STAFF_AREAS['GET sbg/partner/me/payouts']).toBe('none');
    expect(STAFF_AREAS['GET sbg/partner/me/money']).toBe('none');
    expect(read('account-closing.service.ts')).toMatch(/this\.partnerMembers\?\.forgetPerson\(personDid, phoneHash, now\);/);
    expect(read('pudo.module.ts')).toMatch(/PartnerChecksService, PartnerMemberService,/);
    expect(read('pudo.module.ts')).toMatch(/PartnerLedgerController, PartnerAppController,/);
  });
});
