import { Test } from '@nestjs/testing';
import { BusinessService } from './business.service';
import { PersonService } from './person.service';
import { MediaService } from './media.service';
import { TrainingController } from './training.controller';
import { TrainingService } from './training.service';
import { BUSINESS_LEARNER_PREFIX, businessLearnerKey } from './training.types';
import { BUSINESS_LOADS } from './training-content/business-loads.def';
import { BUSINESS_BORDERS } from './training-content/business-borders.def';
import { LANG_HEADER } from './reader-language.service';
import { AuthService } from '../../foundation/auth/auth.service';
import { DidService } from '../../foundation/did/did.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { CompanyDocumentService } from '../../foundation/entity/company-documents.service';
import { HandleService } from '../../foundation/handle/handle.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { MailService } from '../../foundation/mail/mail.service';
import { OutboxMailSender } from '../../foundation/mail/outbox-mail.sender';
import { MAIL_SENDER } from '../../foundation/mail/mail.types';

/**
 * 2026-12-25 — TRAINING IN THE BUSINESS APP (the owner: "We need training for business like how it is integrated in hubs"), on the
 * real business, person, token and training services, through the same doors the app calls.
 *
 * What has to hold: each of a business's people learns as themselves, as one of THAT business (the same person in two businesses
 * has a record in each); the app is offered the Business app's lessons and no other app's; "Trained" is said to the owner only,
 * for people who joined; and what somebody passed there goes with them when they are taken out.
 */
describe('training in the Business app', () => {
  let businesses: BusinessService;
  let persons: PersonService;
  let auth: AuthService;
  let training: TrainingService;
  let doors: TrainingController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        BusinessService, PersonService, MediaService, AuthService, DidService, EntityService, CompanyDocumentService, HandleService, TrainingService,
        IdentityVault, OperationalStore, FieldEncryption, EventBus, LedgerService, { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        MailService, OutboxMailSender, { provide: MAIL_SENDER, useExisting: OutboxMailSender },
      ],
    }).compile();
    moduleRef.get(EntityService).seed();
    businesses = moduleRef.get(BusinessService);
    persons = moduleRef.get(PersonService);
    auth = moduleRef.get(AuthService);
    training = moduleRef.get(TrainingService);
    // The doors as the app reaches them: a business's people need neither the shops' service nor the staff accounts.
    doors = new TrainingController(training, undefined as never, undefined as never, undefined, undefined, undefined, businesses);
    // A lesson is offered once an administrator released it (console → Staff tools → Training → To check).
    training.release(BUSINESS_LOADS.def.id, 'The owner');
    training.release(BUSINESS_BORDERS.def.id, 'The owner');
  });

  let seq = 0;
  function aPerson() {
    seq += 1;
    const phone = `+2519120${String(seq).padStart(5, '0')}`;
    const person = persons.ensurePerson(phone);
    persons.setPin(person.personDid, '48261');
    return { personDid: person.personDid, phone };
  }
  const setUp = (personDid: string, country = 'ET') =>
    businesses.create(personDid, { name: `Abebe Import ${(seq += 1)}`, country, registrationNo: `REG-${seq}`, activities: ['shipper'], yourName: 'Abebe Kebede' });
  const signedIn = (personDid: string, entityId: string) => auth.introspect(businesses.session(personDid, entityId).token.access_token);
  const acting = (personDid: string, entityId: string) => businesses.requireMember(signedIn(personDid, entityId));
  const asked = (lang?: string) => ({ headers: lang ? { [LANG_HEADER]: lang } : {} }) as never;
  /** Somebody added to a business who said yes. */
  function joins(ownerDid: string, entityId: string, role: 'booker' | 'finance' | 'viewer', name: string) {
    const person = aPerson();
    const { memberId } = businesses.invite(acting(ownerDid, entityId), { phone: person.phone, name, role });
    businesses.accept(person.personDid, memberId);
    return { ...person, memberId };
  }
  /** The lesson's test, taken and passed through the app's own doors. */
  function passes(personDid: string, entityId: string, lesson = BUSINESS_LOADS) {
    const actor = signedIn(personDid, entityId);
    const test = doors.startTest(lesson.def.id, actor, asked());
    const right = new Map(lesson.def.pool.map((q) => [q.id, q.right]));
    return doors.answerTest(lesson.def.id, test.attemptId, { answers: Object.fromEntries(test.questions.map((q) => [q.id, right.get(q.id)!])) }, actor, asked());
  }

  it('offers a business’s people the Business app’s lessons, in their language, and no other app’s', () => {
    const owner = aPerson();
    const { entity } = setUp(owner.personDid);
    const list = doors.modules(signedIn(owner.personDid, entity.entityId), asked());
    // The two released above. The third, on receiving goods, still waits to be checked here: a lesson not released is offered to nobody.
    expect(list.items.map((m) => m.id).sort()).toEqual(['business.borders', 'business.loads']);
    training.release('business.receiving', 'The owner');
    expect(doors.modules(signedIn(owner.personDid, entity.entityId), asked()).items.map((m) => m.id).sort()).toEqual(['business.borders', 'business.loads', 'business.receiving']);
    expect(list.items.every((m) => m.open)).toBe(true);
    // The first lesson has a practice round on the Business app's own screens.
    expect(list.items.find((m) => m.id === 'business.loads')?.practice).toEqual({ app: 'business', lesson: 'loads' });
    const dutch = doors.modules(signedIn(owner.personDid, entity.entityId), asked('nl'));
    expect(dutch.items.find((m) => m.id === 'business.loads')?.title).toBe(BUSINESS_LOADS.words.nl!.title);
    expect(BUSINESS_LOADS.words.nl!.title).not.toBe(BUSINESS_LOADS.words.en.title);
  });

  it('a viewer may take a lesson too: learning changes nothing of the business', () => {
    const owner = aPerson();
    const { entity } = setUp(owner.personDid);
    const viewer = joins(owner.personDid, entity.entityId, 'viewer', 'Selam Tesfaye');
    expect(passes(viewer.personDid, entity.entityId).passed).toBe(true);
  });

  it('says “Trained” to the owner only, for who joined, in the owner’s language', () => {
    const owner = aPerson();
    const { entity } = setUp(owner.personDid);
    const booker = joins(owner.personDid, entity.entityId, 'booker', 'Selam Tesfaye');
    const waiting = aPerson();
    businesses.invite(acting(owner.personDid, entity.entityId), { phone: waiting.phone, name: 'Not in yet', role: 'viewer' });

    expect(businesses.list(acting(owner.personDid, entity.entityId)).some((m) => 'trained' in m)).toBe(false);
    expect(passes(booker.personDid, entity.entityId).passed).toBe(true);

    const seen = businesses.list(acting(owner.personDid, entity.entityId), 'nl');
    expect(seen.find((m) => m.memberId === booker.memberId)?.trained).toEqual([{ moduleId: 'business.loads', title: BUSINESS_LOADS.words.nl!.title }]);
    // Nobody else's row says it: not the owner's own (they passed nothing), not somebody who has not joined.
    expect(seen.filter((m) => m.memberId !== booker.memberId).some((m) => 'trained' in m)).toBe(false);
    // The booker reads the same list of people without anybody's lessons, their own included: that is the owner's to see.
    expect(businesses.list(acting(booker.personDid, entity.entityId)).some((m) => 'trained' in m)).toBe(false);
  });

  it('keeps a record per business: the same person in two businesses passed it in one of them only', () => {
    const owner = aPerson();
    const first = setUp(owner.personDid).entity;
    const second = setUp(owner.personDid).entity;
    const inFirst = acting(owner.personDid, first.entityId).member.memberId;
    const inSecond = acting(owner.personDid, second.entityId).member.memberId;
    expect(inFirst).not.toBe(inSecond);
    expect(businessLearnerKey(inFirst).startsWith(BUSINESS_LEARNER_PREFIX)).toBe(true);

    passes(owner.personDid, first.entityId);
    const state = (entityId: string) => doors.modules(signedIn(owner.personDid, entityId), asked()).items.find((m) => m.id === 'business.loads')?.state;
    expect(state(first.entityId)).toBe('passed');
    expect(state(second.entityId)).not.toBe('passed');
    // An owner sees their own lessons beside their own name, as anybody's.
    expect(businesses.list(acting(owner.personDid, first.entityId)).find((m) => m.you)?.trained?.map((l) => l.moduleId)).toEqual(['business.loads']);
    expect(businesses.list(acting(owner.personDid, second.entityId)).find((m) => m.you)?.trained).toBeUndefined();
  });

  it('counts them on the board of the business’s country, as people and places, never by name', () => {
    const owner = aPerson();
    const { entity } = setUp(owner.personDid, 'ET');
    passes(owner.personDid, entity.entityId);
    expect(training.passedOf(businessLearnerKey(acting(owner.personDid, entity.entityId).member.memberId), undefined)).toHaveLength(1);
    const board = JSON.stringify(training.board('ET'));
    expect(board).toContain('business.loads');
    expect(board).not.toContain('Abebe Kebede');
  });

  it('taken out of the business: what they passed there goes with them, and its doors close to them', () => {
    const owner = aPerson();
    const { entity } = setUp(owner.personDid);
    const booker = joins(owner.personDid, entity.entityId, 'booker', 'Selam Tesfaye');
    const before = signedIn(booker.personDid, entity.entityId);
    passes(booker.personDid, entity.entityId);
    const key = businessLearnerKey(booker.memberId);
    expect(training.passedOf(key, undefined)).toHaveLength(1);

    businesses.remove(acting(owner.personDid, entity.entityId), booker.memberId);
    expect(training.passedOf(key, undefined)).toEqual([]);
    // Read live: the sign-in they still hold learns nothing more under the business's name.
    expect(() => doors.modules(before, asked())).toThrow();
  });
});
