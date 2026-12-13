import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

/*
 * 2026-11-27 — THE REFUSALS PEOPLE MEET MOST ARE PHRASES (the owner: "continue the weak spots", then "continue"). Signing in, a
 * PIN, a password, a code, a payout, a payment; the driver's board and loads; parcels at the counter; shops, drivers and their
 * shifts; hubs; and the doors of the main controller: every refusal these files write is `refused(code, said(…))`, so the app
 * says it in its language. A refusal written here as English text — a quoted sentence or a template — fails this. One that
 * passes on words made elsewhere (another service's refusal, a provider's own words) is not written here, and is not judged.
 */
const SRC = join(__dirname, '..', '..', '..');
const FILES = [
  'modules/pudo/account.service.ts',
  'modules/pudo/person.service.ts',
  'modules/pudo/otp.service.ts',
  'modules/pudo/email-code.service.ts',
  'modules/pudo/truecaller.service.ts',
  'modules/pudo/account-recovery.service.ts',
  'modules/pudo/identity.controller.ts',
  'modules/pudo/passkey.service.ts',
  'modules/pudo/account-move.service.ts',
  'modules/pudo/payout-number.service.ts',
  'foundation/payouts/payout.service.ts',
  'foundation/funding/funding.service.ts',
  'modules/pudo/funding-payers.ts',
  'modules/pudo/wallet-gate.service.ts',
  'foundation/payment-hub/payment-hub.service.ts',
  'foundation/mollie/mollie-connect.service.ts',
  'modules/pudo/person-load-pay.service.ts',
  'modules/pudo/direct-pay.service.ts',
  'modules/pudo/booking-pay.service.ts',
  // 2026-11-27 — the next areas people meet most.
  'modules/pudo/dispatch.service.ts',
  'modules/pudo/parcel.service.ts',
  'modules/pudo/pudo.controller.ts',
  'modules/pudo/agent.service.ts',
  'modules/pudo/driver.service.ts',
  'modules/pudo/fleet.service.ts',
  'modules/pudo/mdp.service.ts',
  'modules/pudo/hub-arrival.service.ts',
  // 2026-11-29 — what businesses and fleets meet (the owner: "go ahead"): imports and exports, a road route between two
  // countries, a commercial invoice, a fleet's departures, its record and its drivers moving, vehicles, a business, its parcels,
  // conversations, an ID dispute, call-offs, carriage contracts, a business's door and clients.
  'modules/pudo/import.service.ts',
  'modules/pudo/export.service.ts',
  'modules/pudo/border-route.service.ts',
  'modules/pudo/commercial-invoice.service.ts',
  'modules/pudo/departure.service.ts',
  'modules/pudo/fleet-manager.service.ts',
  'modules/pudo/fleet-move.service.ts',
  'modules/pudo/vehicle.service.ts',
  'modules/pudo/vehicle-care.service.ts',
  'modules/pudo/vehicle-breakdown.service.ts',
  'modules/pudo/fleet-site.service.ts',
  'modules/pudo/business.service.ts',
  'modules/pudo/business-parcel.service.ts',
  'modules/pudo/conversation.service.ts',
  'modules/pudo/id-dispute.service.ts',
  'modules/pudo/call-off.service.ts',
  'modules/pudo/carriage-contract.service.ts',
  'modules/pudo/business-door.service.ts',
  'modules/pudo/business-client.service.ts',
  'modules/pudo/load-posting.service.ts',
  'modules/pudo/load-work.ts',
  'modules/pudo/consignment.service.ts',
];

describe('the refusals people meet most', () => {
  it.each(FILES)('%s writes every refusal as a phrase', (file) => {
    const src = readFileSync(join(SRC, file), 'utf8');
    const plain = [...src.matchAll(/new GlosError\(\s*'[A-Z_]+'\s*,\s*(['"`])/g)].map((m) => {
      const line = src.slice(0, m.index).split(/\r?\n/).length;
      return `${file}:${line} ${src.slice(m.index, m.index + 110).replace(/\s+/g, ' ')}`;
    });
    expect(plain).toEqual([]);
  });
});

/*
 * 2026-11-29 — AND A REFUSAL THAT PASSES ON WORDS MADE ELSEWHERE PASSES THEM AS A PHRASE (the owner: "go ahead"). Why a load may
 * not be taken (the vehicle, a cold clash, the cover asked for, the rail's or the airport's gate, secured cargo, animals, pallets,
 * the load space, the papers, a fiscal code, a seal, the law at a border), a custody cap, a code not texted, a trailer, a hub's bag
 * places, dangerous goods, a vehicle's check: each is built as a phrase where it is made, and thrown as one. A refusal handing on
 * a sentence held in a variable (`new GlosError('FORBIDDEN', road)`) fails this; another error's own message (`.message`, a
 * provider's words) is not ours and is not judged.
 */
const PASSED_ON = /new GlosError\(\s*'[A-Z_]+'\s*,\s*(?!e\.message|err\.message|error\.message|\(e as Error\)|\(err as Error\))([a-z][A-Za-z]*(?:\.words)?)\s*[,)]/g;
describe('the refusals that pass on words made elsewhere', () => {
  it.each(['modules/pudo/dispatch.service.ts', 'modules/pudo/parcel.service.ts', 'modules/pudo/pudo.controller.ts', 'modules/pudo/fleet.service.ts', 'modules/pudo/mdp.service.ts', 'modules/pudo/account.service.ts', 'modules/pudo/payout-number.service.ts', 'modules/pudo/export.service.ts', 'modules/pudo/load-posting.service.ts', 'modules/pudo/consignment.service.ts', 'modules/pudo/business.service.ts', 'modules/pudo/business-client.service.ts', 'modules/pudo/call-off.service.ts'])('%s passes them on as phrases', (file) => {
    const src = readFileSync(join(SRC, file), 'utf8');
    const passed = [...src.matchAll(PASSED_ON)].map((m) => `${file}:${src.slice(0, m.index).split(/\r?\n/).length} ${src.slice(m.index, m.index + 90).replace(/\s+/g, ' ')}`);
    expect(passed).toEqual([]);
  });
});

/*
 * 2026-11-29 — EVERY REFUSAL A PERSON MEETS IS A PHRASE (the owner: "staff fields can remain in English for as far not translated.
 * Fix the remaining weaknesses."). Not a list of files that must, any more: every file of the server, but these — each with its
 * reason. A new file is held to it from its first refusal; a file is added here only for one of these reasons.
 */
const STAYS_ENGLISH: Record<string, string> = {
  'foundation/entity/operator-account.service.ts': 'staff accounts: staff’s own',
  'modules/pudo/risk-register.service.ts': 'the risk register: staff’s own',
  'modules/pudo/risk-register.controller.ts': 'the risk register: staff’s own',
  'modules/pudo/word-review.service.ts': 'the Languages screen: staff’s own',
  'foundation/entity/entity-admin.service.ts': 'running the companies: staff’s own',
  'modules/pudo/hub-vetting.controller.ts': 'vetting a hub: staff’s own',
  'foundation/sms/code-route.service.ts': 'how codes are sent: staff’s own',
  'foundation/national-rules/national-rule.service.ts': 'setting a national rule aside: staff’s own',
  'foundation/auth/staff-country.interceptor.ts': 'staff’s countries: staff’s own',
  'modules/pudo/staff-of.ts': 'staff’s own',
  'modules/pudo/flag-case.service.ts': 'cases: staff’s own',
  'foundation/documents/documents.service.ts': 'writing the legal documents: staff’s own',
  'modules/pudo/documents.controller.ts': 'writing the legal documents: staff’s own',
  'modules/pudo/partner-checks.service.ts': 'checking a partner: staff’s own',
  'modules/pudo/trail-anchor.service.ts': 'the auditor’s address: staff’s own',
  // The staff library on the console (2026-12-13). Its three doors that are not staff's say a phrase: held to it below.
  'modules/pudo/staff-files.service.ts': 'the staff library: staff’s own',
  'modules/pudo/staff-files.controller.ts': 'the staff library: staff’s own',
  'foundation/funding/mpesa-funding-rail.adapter.ts': 'answers to M-Pesa’s own servers',
  'foundation/funding/sandbox-funding-rail.adapter.ts': 'answers to a payment provider’s servers',
  'foundation/payouts/mpesa-payout-rail.adapter.ts': 'answers to M-Pesa’s own servers',
  'foundation/entity/entity.service.ts': 'the server’s own registry: never a person’s doing',
  'foundation/books/books.service.ts': 'the books: never a person’s doing',
  'foundation/money/fx.service.ts': 'exchange rates: never a person’s doing',
  'foundation/http/idempotency.service.ts': 'a program’s retried request',
  'foundation/http/api-versions.ts': 'a program’s API version',
  'foundation/outbound/guard.ts': 'the server’s own calls out',
};

function sourcesUnder(dir: string, rel = ''): string[] {
  const out: string[] = [];
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...sourcesUnder(dir, r));
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts')) out.push(r);
  }
  return out;
}

describe('every refusal a person meets', () => {
  const files = sourcesUnder(SRC);

  it('read the whole server — a guard that saw nothing proves nothing', () => {
    expect(files.length).toBeGreaterThan(500);
    expect(files).toContain('modules/pudo/dispatch.service.ts');
  });

  it('is written as a phrase everywhere but staff’s own, the machine API’s and the server’s internals', () => {
    const plain: string[] = [];
    for (const file of files) {
      if (STAYS_ENGLISH[file]) continue;
      const src = readFileSync(join(SRC, file), 'utf8');
      for (const m of src.matchAll(/new GlosError\(\s*'[A-Z_]+'\s*,\s*(['"`])/g)) plain.push(`${file}:${src.slice(0, m.index).split(/\r?\n/).length}`);
    }
    expect(plain).toEqual([]);
  });

  it('keeps no exception for a file that is gone', () => {
    expect(Object.keys(STAYS_ENGLISH).filter((f) => !files.includes(f))).toEqual([]);
  });

  /*
   * 2026-12-13 — THE STAFF LIBRARY HAS THREE DOORS THAT ARE NOT STAFF'S: the link somebody outside was sent, and what a shop is
   * shown (its list, and one file of it). Its files are on the list above for what staff are told; whoever is not staff is told
   * in a phrase all the same, and nothing else in those files is said to them.
   */
  it('says a phrase at the staff library’s doors that are not staff’s', () => {
    const service = readFileSync(join(SRC, 'modules/pudo/staff-files.service.ts'), 'utf8');
    const controller = readFileSync(join(SRC, 'modules/pudo/staff-files.controller.ts'), 'utf8');
    // The link: one answer for every link that opens nothing, and no plain refusal inside the door that opens it.
    const openLink = service.slice(service.indexOf('  openLink('), service.indexOf('  /** Files waiting for a second member of staff'));
    expect(openLink.match(/throw refused\('LINK_EXPIRED', said\('refuse\.fileLink\.noLongerOpens'\)\)/g)).toHaveLength(2);
    expect(openLink).not.toContain('new GlosError(');
    // The shop: everything after the heading of its part of the controller.
    const forAShop = controller.slice(controller.indexOf('for a shop --'));
    expect(forAShop.length).toBeGreaterThan(500);
    expect(forAShop).toContain("throw refused('NOT_FOUND', said('refuse.materials.noSuchFile'))");
    expect(forAShop).toContain("throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'))");
    expect(forAShop).not.toContain('new GlosError(');
  });

  /*
   * 2026-11-29 — THE MACHINE API TOO (the owner: "fix the remaining weaknesses as recommended"). A program that asks in no language
   * is told the English, word for word; one that sends x-sbg-lang is told the same refusal in that language, as the apps are — so
   * the fleets', businesses' and stores' API doors are held to the rule like every other.
   */
  it('holds the machine API to it: a program that sends a language is told in it', () => {
    for (const f of ['modules/pudo/company-api.controller.ts', 'modules/pudo/shipping-api.service.ts', 'modules/pudo/shipping-api.controller.ts']) {
      expect(STAYS_ENGLISH[f]).toBeUndefined();
      expect(files).toContain(f);
    }
  });

  /*
   * 2026-11-29 — A STATUS SAID BACK IS SAID IN WORDS. A refusal that says a status ("This bag is in_transit") passes it through
   * codeSaid (notice-words/codes.ts): its English the code itself as before, another language its word for it. A status handed
   * into a phrase as it is would stay English in every language.
   */
  /*
   * 2026-11-29 — AND NOWHERE A SENTENCE HELD IN A VARIABLE. The rule above for 13 files, for the whole server: a refusal that hands on
   * words built elsewhere (`way.why`, `check.refusal`, `payee.notPayee`) hands on their phrase. Another error's own message is not
   * ours and is not judged.
   */
  it('hands on no sentence held in a variable or a property, anywhere', () => {
    const passed: string[] = [];
    for (const file of files) {
      if (STAYS_ENGLISH[file]) continue;
      const src = readFileSync(join(SRC, file), 'utf8');
      for (const m of src.matchAll(/new GlosError\(\s*'[A-Z_]+'\s*,\s*(?!\(?(?:e|err|error)\b)([a-z][A-Za-z0-9]*(?:\??\.[a-zA-Z][A-Za-z0-9]*)*)!?\s*(?:\?\?[^,)]*)?[,)]/g)) {
        if (!/\.message$/.test(m[1])) passed.push(`${file}:${src.slice(0, m.index).split(/\r?\n/).length} ${m[1]}`);
      }
    }
    expect(passed).toEqual([]);
  });

  it('says every status back through codeSaid, never as the code alone', () => {
    const raw: string[] = [];
    for (const file of files) {
      if (STAYS_ENGLISH[file]) continue;
      const src = readFileSync(join(SRC, file), 'utf8');
      for (const m of src.matchAll(/\bsaid\(\s*[^;]*?\{[^{}]*?\bstatus: (?!codeSaid\()([a-zA-Z_][\w.]*\.status|[a-zA-Z_]\w*Status)\s*[,}]/g)) {
        raw.push(`${file}:${src.slice(0, m.index).split(/\r?\n/).length} ${m[1]}`);
      }
    }
    expect(raw).toEqual([]);
  });
});
