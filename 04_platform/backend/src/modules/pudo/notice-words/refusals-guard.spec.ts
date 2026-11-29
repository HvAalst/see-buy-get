import { readFileSync } from 'fs';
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
