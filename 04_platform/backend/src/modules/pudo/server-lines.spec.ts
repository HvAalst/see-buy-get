import { Test } from '@nestjs/testing';
import { offRoadLine, offRoadLineSaid, PAPER_KINDS, type PaperStatus } from './papers';
import { foundNoteOf, legNoteOf, scanNoteOf, scanSaid, scanShown } from './load-shown';
import { said, sayEnglish, sayIn, type Said } from './notice-words/say';
import { stampNotice } from './site-tools';
import { NOTICE_EN } from './notice-words/catalog';
import { EN_LINES } from './notice-words/en/lines';
import { sayWhyFor } from '../../foundation/http/problem.filter';
import { EntityService } from '../../foundation/entity/entity.service';
import { EntityAdminService } from '../../foundation/entity/entity-admin.service';
import { AuthService } from '../../foundation/auth/auth.service';
import { DidService } from '../../foundation/did/did.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { EventBus } from '../../foundation/events/event-bus.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { MailService } from '../../foundation/mail/mail.service';
import { renderMail } from '../../foundation/mail/mail.templates';
import type { ParcelScan } from './pudo.types';

/**
 * 2026-12-09 — LINES THE SERVER STILL WROTE IN ENGLISH (the owner: "go ahead with the weaknesses", C). Each is kept as its phrase
 * and said where it is read, in the reader's language; its English stays word for word what the server wrote before, so an
 * older record, a program reading the API and every test written against the English read the same.
 */
describe('lines the server says in the reader’s language', () => {
  const sw = sayWhyFor({ headers: { 'x-sbg-lang': 'sw' } });

  describe('a lapsed paper, as the staff console lists it', () => {
    it('says in English exactly what the old line said, for every paper, with a date and without', () => {
      for (const kind of PAPER_KINDS) {
        for (const expiresAt of ['2026-09-03', undefined]) {
          const p: PaperStatus = { kind, state: 'lapsed', ...(expiresAt ? { expiresAt } : {}) };
          expect(sayEnglish(offRoadLineSaid(p))).toBe(offRoadLine(p));
        }
      }
    });

    it('says it in Swahili to a console that reads Swahili, never the English', () => {
      const line = sw(offRoadLineSaid({ kind: 'insurance', state: 'lapsed', expiresAt: '2026-09-03' }));
      expect(line).toMatch(/^Bima iliisha muda /);
      expect(line).not.toMatch(/lapsed/);
    });
  });

  describe("a parcel's step, as each door hands it on", () => {
    const step: ParcelScan = { at: '2026-12-09T08:00:00Z', status: 'Ready_For_Pickup', by: 'did:shop', note: 'arrived · shelf A1', noteSaid: said('scanNote.arrivedShelf', { shelf: 'A1' }) };

    it('says the note in the reader’s language, and the phrase itself never leaves', () => {
      expect(scanNoteOf(step, sw)).toBe('kimefika · rafu A1');
      expect(scanShown(step, sw)).toEqual({ at: step.at, status: step.status, note: 'kimefika · rafu A1' });
      expect(scanSaid(step, sw)).toEqual({ at: step.at, status: step.status, by: 'did:shop', note: 'kimefika · rafu A1' });
      expect(scanShown(step)).toEqual({ at: step.at, status: step.status, note: 'arrived · shelf A1' });
    });

    it('a step kept before, or words a person typed, shows as written', () => {
      const older: ParcelScan = { at: step.at, status: 'Ready_For_Pickup', by: 'did:shop', note: 'arrived · shelf A1' };
      expect(scanNoteOf(older, sw)).toBe('arrived · shelf A1');
      expect(scanShown(older, sw)).toEqual({ at: step.at, status: step.status, note: 'arrived · shelf A1' });
    });

    it('every line has its place in the catalogue, said in each language without a place left open', () => {
      for (const key of Object.keys(EN_LINES) as Array<keyof typeof EN_LINES>) {
        expect(NOTICE_EN[key]).toBe(EN_LINES[key]);
        for (const lang of ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const) {
          const vars = Object.fromEntries([...EN_LINES[key].matchAll(/\{(\w+)\}/g)].map((m) => [m[1], 'X']));
          const text = sayIn(lang, said(key, vars));
          expect(text).toBeDefined();
          expect(text).not.toMatch(/\{\w+\}/);
        }
      }
    });
  });

  describe('who holds a parcel, step by step, and where a lost one turned up (C2)', () => {
    // The English each line said before, written out in full: the phrase must say it word for word.
    const before: Array<[Said, string]> = [
      [said('custodyNote.takenInAtCounter'), 'taken in at the counter'],
      [said('custodyNote.handedToBus', { manifest: 'MAN-7' }), 'handed to the bus · manifest MAN-7'],
      [said('custodyNote.arrivedAtCollectionPoint'), 'arrived at the collection point'],
      [said('custodyNote.collectedInPerson'), 'collected in person'],
      [said('custodyNote.collectedByProxy', { name: 'Wanjiru' }), 'collected by Wanjiru, named by the receiver'],
      [said('custodyNote.packedAtStore'), 'packed at the store'],
      [said('custodyNote.packedBySender'), 'packed by the sender'],
      [said('custodyNote.droppedOffAtCounter'), 'dropped off at the counter'],
      [said('custodyNote.handedInAtCounter'), 'handed in at the counter'],
      [said('custodyNote.shelvedAtCollectionPoint'), 'shelved at the collection point'],
      [said('custodyNote.handedToDoorDriver', { code: 'LD-4' }), 'handed to the driver of load LD-4, for its own door'],
      [said('custodyNote.atItsDoor'), 'at its own door'],
      [said('custodyNote.atItsDoorReceivedBy', { name: 'Otieno' }), 'at its own door, received by Otieno'],
      [said('custodyNote.calledOffTurnedRound', { parcel: 'P-1' }), 'called off by the store: turned round here — the goods of P-1'],
      [said('custodyNote.withdrawnTurnedRound', { parcel: 'P-1' }), 'withdrawn here — the goods of P-1, going back to their sender'],
      [said('custodyNote.handedToLoadDriverAtHub', { code: 'LD-4', hub: 'Hub One' }), 'handed to the driver of load LD-4 at Hub One, by their pass'],
      [said('custodyNote.backAtStoreDoor'), "back at the store's door"],
      [said('custodyNote.backAtStoreDoorReceivedBy', { name: 'Otieno' }), "back at the store's door, received by Otieno"],
      [said('custodyNote.atSenderDoor'), "at its sender's own door"],
      [said('custodyNote.atSenderDoorReceivedBy', { name: 'Otieno' }), "at its sender's own door, received by Otieno"],
      [said('custodyNote.takenOverInBag', { bag: 'TOTE-9', giver: 'Juma', plate: 'KBX 123A' }), 'taken over in TOTE-9 from Juma, after KBX 123A broke down'],
      [said('custodyNote.takenOverLoose', { giver: said('scanNote.theDriver'), plate: 'KBX 123A' }), 'taken over from the driver, after KBX 123A broke down'],
    ];

    it('says in English exactly what the chain said before, and each other language its own words', () => {
      for (const [phrase, english] of before) {
        expect(sayEnglish(phrase)).toBe(english);
        for (const lang of ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const) expect(sayIn(lang, phrase)).not.toBe(english);
      }
    });

    it('a hand-over is told in the reader’s language; one kept before, or typed by a person, as written', () => {
      const noteSaid = said('custodyNote.takenOverInBag', { bag: 'TOTE-9', giver: said('scanNote.theDriver'), plate: 'KBX 123A' });
      const leg = { note: sayEnglish(noteSaid), noteSaid };
      expect(leg.note).toBe('taken over in TOTE-9 from the driver, after KBX 123A broke down');
      expect(legNoteOf(leg, sw)).toBe('kimechukuliwa ndani ya TOTE-9 kutoka kwa dereva, baada ya KBX 123A kuharibika');
      expect(legNoteOf(leg)).toBe(leg.note);
      expect(legNoteOf({ note: 'handed over at the gate' }, sw)).toBe('handed over at the gate');
    });

    it('where a lost parcel turned up is told in the reader’s language; words staff typed, as written', () => {
      const found = { foundNote: 'scanned in a bag (at a hub)', foundNoteSaid: said('scanNote.foundInBagAtHub') };
      expect(foundNoteOf(found, sw)).toBe('kimeskaniwa ndani ya mfuko (kwenye hub)');
      expect(foundNoteOf(found)).toBe('scanned in a bag (at a hub)');
      expect(foundNoteOf({ foundNote: 'Behind the counter.' }, sw)).toBe('Behind the counter.');
    });
  });

  describe('a site’s scale stamp running out (C2)', () => {
    it('says the same English as before, and the phrase says it in Swahili with the day written the Swahili way', () => {
      const lapsed = stampNotice({ state: 'lapsed', stampedUntil: '2026-09-03' });
      expect(lapsed.title).toBe('Your scale’s stamp has run out');
      expect(lapsed.body).toMatch(/^It ran to .*2026\. Until it is stamped again/);
      expect(sayIn('sw', lapsed.say.title)).toBe('Muhuri wa mizani yako umeisha');
      expect(sayIn('sw', lapsed.say.body)).toMatch(/^Ulikuwa hadi .*2026\./);
      const due = stampNotice({ state: 'due', stampedUntil: '2026-12-27', daysLeft: 18 });
      expect(due.title).toBe('Your scale’s stamp runs out in 18 days');
      expect(sayIn('nl', due.say.title)).toBe('De stempel van je weegschaal verloopt over 18 dagen');
    });
  });

  describe('a company administrator’s mail, where no name is given', () => {
    const build = async () => {
      const sent: Array<{ template: string; params: Record<string, unknown> }> = [];
      const moduleRef = await Test.createTestingModule({
        providers: [
          EntityService, EntityAdminService, AuthService, DidService, LedgerService, EventBus, OperationalStore,
          { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
          { provide: MailService, useValue: { send: async (template: string, _to: unknown, params: Record<string, unknown>) => (sent.push({ template, params }), true) } },
        ],
      }).compile();
      const entities = moduleRef.get(EntityService);
      entities.seed();
      return { admins: moduleRef.get(EntityAdminService), ke: entities.requireForJurisdiction('KE').entityId, sent };
    };

    it('says “SeeBuyGet staff” added them, in the reader’s language — never an English word typed in', async () => {
      const { admins, ke, sent } = await build();
      admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' });
      const params = sent.find((m) => m.template === 'company-admin-added')!.params;
      expect(params).toMatchObject({ byStaff: {} });
      expect(params).not.toHaveProperty('addedBy');
      const sw = renderMail('company-admin-added', params as never, undefined, { lang: 'sw' });
      expect(sw.html).toContain('lang="sw"');
      expect(sw.text).toContain('Wafanyakazi wa SeeBuyGet wamekuongeza, Ann');
      // No office given: told to write from the help — no contact line invented.
      expect(renderMail('company-admin-added', params as never).text).toContain('or write to SeeBuyGet from the help');
    });

    /*
     * 2026-12-09 (the owner, S6) — SEEBUYGET STAFF, AND THE OFFICE OF THE COUNTRY: where staff added or took away a company's
     * administrator, the mail says "SeeBuyGet staff" with that country's office as its card says it — never a staff name.
     */
    it('where SeeBuyGet staff did it: “SeeBuyGet staff” and the office of the country, in every language of the apps — never a staff name', async () => {
      const { admins, ke, sent } = await build();
      const office = { company: 'SeeBuyGet Kenya', phone: '+254 20 765 4321', email: 'office@sbg-ke.example', address: 'Mombasa Road, Nairobi', hours: 'Mon–Fri 08:00–17:00' };
      const made = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: { office } });
      admins.revoke(ke, made.adminId, { byStaff: { office } });
      const added = sent.find((m) => m.template === 'company-admin-added')!.params;
      const removed = sent.find((m) => m.template === 'access-removed')!.params;
      expect(removed).not.toHaveProperty('removedBy');
      const en = { added: renderMail('company-admin-added', added as never), removed: renderMail('access-removed', removed as never) };
      expect(en.added.text).toContain('SeeBuyGet staff added you, Ann, as an administrator of SeeBuyGet Kenya.');
      expect(en.added.text).toContain('or the SeeBuyGet office below');
      expect(en.removed.text).toContain('SeeBuyGet staff removed your administrator login for SeeBuyGet Kenya');
      for (const mail of [en.added, en.removed]) for (const line of Object.values(office)) expect(mail.text).toContain(line);
      for (const lang of ['nl', 'sw', 'am', 'bg', 'fr', 'ar']) {
        for (const [template, params] of [['company-admin-added', added], ['access-removed', removed]] as const) {
          const mail = renderMail(template, params as never, undefined, { lang });
          // Written in the reader's language — the whole of it, or the English would be sent instead.
          expect(mail.html).toContain(`lang="${lang}"`);
          expect(mail.text).toContain('+254 20 765 4321');
          expect(mail.text).not.toContain('SeeBuyGet staff');
        }
      }
    });

    it('says “an administrator of your company” removed them, in the reader’s language', async () => {
      const { admins, ke, sent } = await build();
      const made = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' });
      admins.revoke(ke, made.adminId);
      const removedBy = sent.find((m) => m.template === 'access-removed')!.params.removedBy;
      expect(sayEnglish(removedBy as never)).toBe('An administrator of your company');
      expect(sayIn('nl', removedBy as never)).toBe('Een beheerder van uw bedrijf');
    });

    it('a name given is said as it is', async () => {
      const { admins, ke, sent } = await build();
      admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, 'Amina Otieno');
      expect(sent.find((m) => m.template === 'company-admin-added')!.params.addedBy).toBe('Amina Otieno');
    });
  });
});
