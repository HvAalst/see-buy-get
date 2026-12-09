import { Test } from '@nestjs/testing';
import { offRoadLine, offRoadLineSaid, PAPER_KINDS, type PaperStatus } from './papers';
import { scanNoteOf, scanSaid, scanShown } from './load-shown';
import { said, sayEnglish, sayIn } from './notice-words/say';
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
        for (const lang of ['sw', 'nl', 'am', 'bg'] as const) {
          const vars = Object.fromEntries([...EN_LINES[key].matchAll(/\{(\w+)\}/g)].map((m) => [m[1], 'X']));
          const text = sayIn(lang, said(key, vars));
          expect(text).toBeDefined();
          expect(text).not.toMatch(/\{\w+\}/);
        }
      }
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
      const addedBy = sent.find((m) => m.template === 'company-admin-added')!.params.addedBy;
      expect(addedBy).toEqual(said('dispatch2.bagClosed.staff'));
      expect(sayIn('sw', addedBy as never)).toBe('wafanyakazi wa SeeBuyGet');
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
