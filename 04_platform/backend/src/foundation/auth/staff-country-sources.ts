/**
 * 2026-11-01 — WHERE EACH STAFF DOOR'S RECORD COMES FROM, BY COUNTRY (the owner: "everything needs to be separated by
 * country"). STAFF_AREAS says which ROLE a door is for; this says which COUNTRY its record is in, so a member of staff who
 * works in Kenya reaches Kenya's shops, parcels and papers and nothing of the Netherlands'. staff-country.interceptor.ts
 * reads it on every staff request; staff-country-sources.spec.ts fails a staff door this does not declare.
 *
 * Five answers:
 *  - `record`  — the door is about one record named in its path (a shop, a parcel, a company…): another country's answers
 *                as if it did not exist. A record touching several countries (a load across a border) is every one's.
 *  - `country` — the door names a country itself (a country's standing, by its code).
 *  - `list`    — a list or a queue: each row is shown where its country is the reader's.
 *  - `network` — not any country's record: your own staff account, reference data that is the same everywhere.
 *  - `every`   — not separated yet, or the network's as a whole (the engine underneath, figures across countries, settings
 *                that bind every country): only somebody who works in every country reaches it. Said with why, so the
 *                list of what is not yet split by country is this file, read.
 */

/** The kinds of record a country can be read off — each answered by a resolver (staff-country.registry.ts). */
export const RECORD_KINDS = [
  'agent',
  'mdp',
  'vendor',
  'fleet',
  'driver',
  'entity',
  'parcel',
  'freight',
  'import',
  'export',
  'vehicle',
  'payout',
  'funding',
  'unmatched-payment',
  'hand-credit',
  'typed-receipt',
  'held-payment',
  'operator',
  'staff-proposal',
  'interest',
  'presence-proposal',
  'id-dispute',
  'account-move',
  // 2026-11-03 — the console's daily screens (the owner: "Daily screens now").
  'tote',
  'flag-subject',
  'flag-case',
  'paper-report',
  'consignment-note',
  // 2026-12-06 — a shop or a hub by its DID, either one: where numbers typed at it are counted (id-miss-counters.ts).
  'counter',
  // 2026-12-11 — a payment asked without a receipt, reported: the country the goods are cleared in (the clearing-agent plan, part 6).
  'payment-report',
  // 2026-12-15 — a GS1 prefix dispute (the countries of the businesses in it), and an observation from the field (the country it
  // was made in): the records two of the console's picture doors are about (staff-pictures.controller.ts).
  'gs1-dispute',
  'field-observation',
  // 2026-12-15 — a unit held for tampering, by how people say it (a parcel's number, a bag's or a load's code): the countries of
  // the parcel, the bag or the load. And a road hazard: the country of the driver who first reported it (none kept before then).
  'tamper-unit',
  'route-constraint',
  // 2026-12-15 — a unit's trail, by any name it is asked by: the countries of the load, the bag or the parcel.
  'trail-unit',
  // 2026-12-16 — a return a buyer asked for: its parcel's country (the shop it was collected at), as the list of returns shows it.
  'buyer-return',
  // 2026-12-24 — a currency, by its code: the countries whose money it is, so the rate of one is read and changed by its own staff.
  'currency',
  // 2026-12-24 — a question our help did not answer: the country it was asked in, where the phone said one.
  'ask-question',
  // 2026-12-26 — a company that applied to become a partner: the country it wants to work in.
  'partner-application',
  // 2026-12-29 — a message to us: the country whose address it came to; one written from an app names none.
  'support-message',
  // 2026-12-30 — a legal question (the countries it is about: every one for a general question), an adviser (those of the questions shared
  // with them), and what was written about a question (that question's).
  'legal-question',
  'legal-adviser',
  'legal-entry',
  // 2027-01-01 — a shop, a hub, a driver or a fleet, by its kind and id in one word (the stop desk).
  'stop-subject',
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

/** How a row of a list says its country: a field (or fields) on it, a currency on it, or a record it names. */
export type RowCountry = { field: string | string[] } | { currency: string } | { of: RecordKind; id: string | string[] };

/** One list in a response: the response itself (`at` absent), one field of it, or every list field of it (`*`). */
export interface ListRule {
  at?: string;
  row: RowCountry;
  /**
   * 2026-12-28 — A ROW WITH NO COUNTRY OF ITS OWN is every country's (a general text), not a row somebody forgot to place:
   * whoever works in every country keeps it, whatever country they picked. Left out, such a row is nobody's while one is picked.
   */
  general?: true;
}

export type CountrySource =
  | { record: RecordKind; param: string }
  | { country: 'param' | 'query' | 'body'; name: string }
  | { list: ListRule[] }
  | { network: string }
  | { every: string };

const record = (kind: RecordKind, param: string): CountrySource => ({ record: kind, param });
const list = (...rules: ListRule[]): CountrySource => ({ list: rules });
const every = (why: string): CountrySource => ({ every: why });
const network = (why: string): CountrySource => ({ network: why });

const ENGINE = 'the engine underneath — the network’s, not one country’s records';
const ACROSS = 'figures across every country — not yet split by country';
const SETTING = 'a setting that binds every country';
const NOT_YET = 'not yet split by country';

/** Doors named one by one — read before the rules below. */
export const COUNTRY_SOURCES: Readonly<Record<string, CountrySource>> = {
  // your own staff account, and asking for a colleague (the service gives only countries the asker works in)
  'GET sbg/operators/me': network('your own staff account'),
  'POST sbg/operators/me/promise': network('your own staff account'),
  'POST sbg/operators/me/two-step': network('your own staff account'),
  'POST sbg/operators/me/two-step/confirm': network('your own staff account'),
  // 2026-12-05 — your own notices: what waits is worked out by the server, each thing told only to staff of its countries
  'GET sbg/operators/me/notices': network('your own staff account'),
  'POST sbg/operators/me/notices/:id/read': network('your own staff account'),
  'POST sbg/operators/me/notices/read-all': network('your own staff account'),
  'POST sbg/operators/me/notices/subscribe': network('your own staff account'),
  'DELETE sbg/operators/me/notices/subscribe': network('your own staff account'),
  'POST sbg/operators/me/notices/test': network('your own staff account'),
  'GET sbg/operators/me/notices/settings': network('your own staff account'),
  'PUT sbg/operators/me/notices/settings': network('your own staff account'),
  'POST sbg/operators/me/notices/seen': network('your own staff account'),
  'POST sbg/operators/proposals': network('asking for a colleague: only countries you work in can be given'),
  'POST sbg/operators/proposals/:proposalId/approve': record('staff-proposal', 'proposalId'),
  'POST sbg/operators/proposals/:proposalId/decline': record('staff-proposal', 'proposalId'),
  'GET sbg/operators': list({ at: '*', row: { field: 'countries' } }),
  'POST sbg/operators': every('the first staff account, made with the setup key'),
  'GET sbg/module-info': network('what this server runs'),
  // reference data, the same in every country
  'GET sbg/rail/railways': network('the railways that exist — the same for everybody'),
  'POST sbg/rail/check': network('the law of a lane, worked out — no record of anybody’s'),
  // 2026-12-24 — each currency's rate to the staff of the countries that pay with it (the owner, 2026-12-23: "need not see a currency that
  // isn't theirs").
  'GET sbg/fx': list({ at: 'items', row: { currency: 'currency' } }),
  'GET sbg/border-rules': network('the rules of crossing — the same for everybody'),
  'POST sbg/routing/plan-journey': network('a journey worked out — no record of anybody’s'),
  'GET sbg/imports/known-papers': network('the papers an import can need — the same for everybody'),
  'GET sbg/imports/air/agencies': network('the air cargo agencies that exist — the same for everybody'),

  // the early sign-ups, by country (the owner's first example)
  'GET sbg/interest': list({ at: 'items', row: { field: 'country' } }),
  'DELETE sbg/interest/:noteId': record('interest', 'noteId'),

  // registrations and papers waiting on staff
  'GET sbg/agents': list({ row: { field: 'country' } }),
  'GET sbg/agents/kyc-queue': list({ row: { field: 'country' } }),
  // 2026-12-14 — one paper a joining shop sent, an ID photo among them: staff of the shop's own country, as its row in the queue.
  'GET sbg/agents/:did/papers/:mediaId': record('agent', 'did'),
  // 2026-12-14 — and each other picture staff decide on, through its own record's door (staff-papers.controller.ts): that record's country.
  'GET sbg/mdps/:id/papers/:mediaId': record('mdp', 'id'),
  'GET sbg/fleet/drivers/:did/papers/:mediaId': record('driver', 'did'),
  'GET sbg/fleet/managers/:did/papers/:mediaId': record('fleet', 'did'),
  'GET sbg/id-disputes/:disputeId/photos/:mediaId': record('id-dispute', 'disputeId'),
  'GET sbg/disputes/:parcelId/evidence/:mediaId': record('parcel', 'parcelId'),
  'GET sbg/freight-claims/:id/evidence/:mediaId': record('freight', 'id'),
  // 2026-12-15 — the console's other pictures, each in its own record's country (staff-pictures.controller.ts): a courier's renewed
  // licence, policy and badge photo — the driver's; a shop's licence — the shop's; a fleet's papers — the fleet's; a held payment's
  // photos — the load's; a GS1 dispute's licences — its businesses'; an observation's evidence — where it was made.
  'GET sbg/fleet/drivers/:did/licence-renewal/:mediaId': record('driver', 'did'),
  'GET sbg/fleet/drivers/:did/cover/:mediaId': record('driver', 'did'),
  'GET sbg/fleet/drivers/:did/portrait/:mediaId': record('driver', 'did'),
  'GET sbg/agents/:did/licence/:mediaId': record('agent', 'did'),
  'GET sbg/fleet/managers/:did/carrier-papers/:mediaId': record('fleet', 'did'),
  'GET sbg/holds/:freightId/photos/:mediaId': record('freight', 'freightId'),
  'GET sbg/gs1-disputes/:disputeId/licences/:mediaId': record('gs1-dispute', 'disputeId'),
  'GET sbg/field-observations/:observationId/evidence/:mediaId': record('field-observation', 'observationId'),
  // …and a road hazard's: the country of the driver who first reported it, as the list of disputed hazards it is shown on and
  // clearing it. Production starts from zero, so nothing is filled in afterwards: a hazard kept before the country was (none
  // reported in production) answers no country, which only staff who work in every country reach.
  'GET sbg/route-constraints/:id/photos/:mediaId': record('route-constraint', 'id'),
  'GET sbg/route-constraints/disputed': list({ at: 'items', row: { of: 'route-constraint', id: 'constraintId' } }),
  'POST sbg/route-constraints/:id/clear': record('route-constraint', 'id'),
  // 2026-12-17 — Awaiting disposal: each row where its parcel is (its shop's country, whose rule for goods nobody collects applies), so
  // the staff who deal with a country's disposal read its rows, and its notices ("Awaiting disposal", a box waiting long) reach them.
  'GET sbg/ops/disposal-queue': list({ at: 'rows', row: { of: 'parcel', id: 'parcelId' } }),
  // …and a unit held for tampering — read, its photographs opened, released — in the country of the parcel, the bag or the load.
  'GET sbg/ops/tamper/:ref': record('tamper-unit', 'ref'),
  'GET sbg/ops/tamper/:ref/photos/:mediaId': record('tamper-unit', 'ref'),
  // 2026-12-24 — the questions our help did not answer, each in the country it was asked in; a member of staff's own question is nobody's record.
  'GET sbg/ops/questions': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-25 — the steps of a sign-up, counted per country: staff of one country read their own (the steps before a country is chosen are nobody's).
  'GET sbg/ops/join-steps': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-27 — where people stop in our apps: each row is one country's, and the service adds up the reader's countries alone.
  'GET sbg/ops/use/acts': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/ops/use/paths': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/ops/use/visits': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/ops/use/health': list({ at: 'worse', row: { field: 'country' } }, { at: 'items', row: { field: 'country' } }, { at: 'faults', row: { field: 'country' } }),
  'POST sbg/ops/questions/:id': record('ask-question', 'id'),
  'POST sbg/ops/ask': network('a question to the staff’s own help'),
  // 2026-12-15 — returns buyers asked for: each row in its parcel's country (the shop it was collected at).
  'GET sbg/buyer-returns': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-16 — …and the photos a buyer added to one, opened from that return alone: in the same country as its row.
  'GET sbg/buyer-returns/:returnId/photos/:mediaId': record('buyer-return', 'returnId'),
  'POST sbg/ops/tamper/:ref/release': record('tamper-unit', 'ref'),
  // …and a unit's trail, read under a tamper case or a support ticket, in the country of the load, the bag or the parcel.
  'GET sbg/ops/trail/:ref': record('trail-unit', 'ref'),
  'GET sbg/agents/unfinished': list({ at: 'items', row: { of: 'agent', id: 'did' } }),
  'GET sbg/mdps': list({ row: { field: 'country' } }),
  'GET sbg/gs1/ours': network('SeeBuyGet’s own GS1 prefix: one licence, the same in every country'),
  'GET sbg/hub-papers': list({ row: { field: 'country' } }),
  // 2026-12-09 — the hubs staff stopped (w-stop 1): each where it is, as on the hub list.
  'GET sbg/hub-stops': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-10 (w6-hub round 3) — the approved shops and hubs whose changed address waits for staff: each where it is.
  'GET sbg/address-changes': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-15 — shops below a shop's least hours, and the closures shops planned (E6): each where it is.
  'GET sbg/shop-hours-watch': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-16 — the shops, hubs and drivers whose declaration is missing (E5): each where it is; a driver's record checked, by its DID.
  'GET sbg/record-declarations/missing': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-17 (y6) — the nights that brought shops' take-outs in line: each row in its company's country.
  'GET sbg/shop-take-outs/brought-in-line': list({ row: { field: 'country' } }),
  // 2026-12-23 — whose invoice details are not complete: each in the country of the company that owes it.
  'GET sbg/invoice-details/missing': list({ row: { field: 'country' } }),
  'POST sbg/fleet/drivers/:did/record-checked': record('driver', 'did'),
  // 2026-12-27 — a decision about a driver's low rating, in the country they work in.
  'POST sbg/rating-reviews/:did/keep': record('driver', 'did'),
  'POST sbg/rating-reviews/:did/pause': record('driver', 'did'),
  'POST sbg/rating-reviews/:did/uphold': record('driver', 'did'),
  'POST sbg/rating-reviews/:did/lift': record('driver', 'did'),
  // 2027-01-01 — the stop desk: whoever it is, in the country they work in.
  'GET sbg/joining/:who': record('stop-subject', 'who'),
  'POST sbg/joining/:who/number': record('stop-subject', 'who'),
  'POST sbg/joining/:who/let-in': record('stop-subject', 'who'),
  'POST sbg/joining/:who/second': record('stop-subject', 'who'),
  'POST sbg/joining/:who/back': record('stop-subject', 'who'),
  'GET sbg/stopped/:who': record('stop-subject', 'who'),
  'GET sbg/stopped/:who/reach': record('stop-subject', 'who'),
  'GET sbg/stopped/:who/photos/:mediaId': record('stop-subject', 'who'),
  'POST sbg/stopped/:who/stop': record('stop-subject', 'who'),
  'POST sbg/stopped/:who/keep': record('stop-subject', 'who'),
  'POST sbg/stopped/:who/lift': record('stop-subject', 'who'),
  'POST sbg/stopped/:who/bring': record('stop-subject', 'who'),
  // 2026-12-09 — the closed fleets with money held: each in its own country; a final settlement is the fleet’s, by its DID.
  'GET sbg/closed-fleets/held': list({ at: 'items', row: { field: 'country' } }),
  'POST sbg/closed-fleets/:did/final-settlement': record('fleet', 'did'),
  'POST sbg/closed-fleets/:did/final-settlement/approve': record('fleet', 'did'),
  'POST sbg/closed-fleets/:did/final-settlement/decline': record('fleet', 'did'),
  'GET sbg/hub-fees': list({ row: { field: 'country' } }),
  'GET sbg/fleet/managers': list({ row: { of: 'fleet', id: 'did' } }),
  'GET sbg/fleet/managers/kyc-queue': list({ row: { of: 'fleet', id: 'did' } }),
  'GET sbg/fleet/managers/setting-up': list({ at: 'items', row: { field: 'jurisdiction' } }),
  'GET sbg/fleet/drivers': list({ row: { of: 'driver', id: ['did', 'driverDid'] } }),
  'GET sbg/fleet/drivers/kyc-queue': list({ row: { of: 'driver', id: ['did', 'driverDid'] } }),
  // 2026-11-21 — plates nobody answered about, each in the country of the vehicle that carries it.
  'GET sbg/plate-claims/lapsed': list({ row: { of: 'vehicle', id: 'vehicleId' } }),
  'GET sbg/fleet/drivers/id-photos': list({ at: 'items', row: { of: 'driver', id: 'did' } }),
  // 2026-12-06 — and numbers typed at counters that were not the driver's (idMisses): shown where the driver's country is the reader's.
  // 2026-12-06 — and the shops and hubs where they were not, for five or more drivers in a day (idMissCounters): where the shop or hub is.
  'GET sbg/fleet/drivers/badge-photos': list(
    { at: 'items', row: { of: 'driver', id: 'did' } },
    { at: 'disputed', row: { of: 'driver', id: 'did' } },
    { at: 'idMisses', row: { of: 'driver', id: 'did' } },
    { at: 'stopped', row: { of: 'driver', id: 'did' } },
    { at: 'idMissCounters', row: { field: 'country' } },
  ),
  'POST sbg/fleet/counters/:did/badge-id-misses/seen': record('counter', 'did'),
  // 2026-12-06 — and its number, to call it while it waits: staff of the country the shop or hub is in.
  'GET sbg/fleet/counters/:did/reach': record('counter', 'did'),
  // 2026-12-06 — and its history ("fix all as recommended", the fourth): staff of the country the shop or hub is in.
  'GET sbg/fleet/counters/:did/badge-id-misses/history': record('counter', 'did'),
  // 2026-12-07 — shops and hubs found by part of their name ("Still many weaknesses", W1): each where it is, as on the list.
  'GET sbg/fleet/counters/find': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-05 — a driver by their badge number: shown where their country is the reader's.
  'GET sbg/fleet/drivers/badge-photos/find': list({ at: 'items', row: { of: 'driver', id: 'did' } }),
  'GET sbg/fleet/papers/couriers/:did/contact': record('driver', 'did'),
  // 2026-12-09 — staff's orders on a fleet and its vehicles (w2-fleet), named so no family rule can drop them: one vehicle
  // out of service and back, and who ordered it — where the vehicle's fleet is, or the courier who owns it; a fleet's
  // vehicles and its code replaced — where the fleet is.
  'POST sbg/vehicles/:id/out-of-service': record('vehicle', 'id'),
  'POST sbg/vehicles/:id/back-in-service': record('vehicle', 'id'),
  'GET sbg/vehicles/:id/staff-history': record('vehicle', 'id'),
  'GET sbg/fleet/managers/:did/vehicles': record('fleet', 'did'),
  'POST sbg/fleet/managers/:did/code/rotate': record('fleet', 'did'),
  // 2026-12-09 — a company's logins staff took away, and its partner people: where the company is.
  'GET sbg/entities/:entityId/admins/taken-away': record('entity', 'entityId'),
  'GET sbg/entities/:entityId/partner-members': record('entity', 'entityId'),
  // 2026-12-26 — carriers that sell trips where we only match: each where it is; its permission and its weeks, its company's place.
  'GET sbg/carriers': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/entities/:entityId/carrier-permit': record('entity', 'entityId'),
  'GET sbg/entities/:entityId/carrier-accounts': record('entity', 'entityId'),
  'GET sbg/entities/:entityId/carrier-fees': record('entity', 'entityId'),
  'GET sbg/partner-applications': list({ at: 'items', row: { field: 'country' } }),
  // 2026-12-29 — messages to us: an email for staff of the country whose address it came to. One written from an app names no country,
  // and stays with whoever works in every country, whatever they picked.
  'GET sbg/ops/support': list({ at: 'items', row: { field: 'country' }, general: true }),
  'POST sbg/ops/support/:reference/answer': record('support-message', 'reference'),
  'POST sbg/ops/support/:reference/close': record('support-message', 'reference'),
  'POST sbg/partner-applications/:reference/decision': record('partner-application', 'reference'),
  // 2026-12-29 — a partner's contact, and its app opened to read: where the partner is. Where each stands: its own country.
  'GET sbg/entities/:entityId/partner-contact': record('entity', 'entityId'),
  'PUT sbg/entities/:entityId/partner-contact': record('entity', 'entityId'),
  'POST sbg/entities/:entityId/partner-look': record('entity', 'entityId'),
  'GET sbg/partners/standing': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/partner-accounts': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/entities/:entityId/partner-bank': record('entity', 'entityId'),
  'GET sbg/entities/:entityId/partner-bank/:accountId/letter': record('entity', 'entityId'),
  'POST sbg/entities/:entityId/partner-bank/decision': record('entity', 'entityId'),
  'POST sbg/entities/:entityId/partner-bank/lines/:lineId/question': record('entity', 'entityId'),
  'GET sbg/clearing/desk/:entityId': record('entity', 'entityId'),
  'GET sbg/clearing/mandates/:entityId': record('entity', 'entityId'),
  // 2026-12-11 — licences: each row, and each act, for staff of the licence's own country (part 3).
  'GET sbg/clearing/licences': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/clearing/licences/:entityId': record('entity', 'entityId'),
  'POST sbg/clearing/licences/:entityId/:country/check': { country: 'param', name: 'country' },
  'POST sbg/clearing/licences/:entityId/:country/suspend': { country: 'param', name: 'country' },
  'POST sbg/clearing/licences/:entityId/:country/lift': { country: 'param', name: 'country' },
  // 2026-12-11 — payment reports: each row, and each note, for staff of the country the goods are cleared in (part 6).
  'GET sbg/clearing/reports': list({ at: 'items', row: { field: 'country' } }),
  'POST sbg/clearing/reports/:reportId/note': record('payment-report', 'reportId'),
  // 2026-12-28 — clearing work: each row for staff of the country it is cleared in.
  'GET sbg/clearing/jobs': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/clearing/reports/:reportId/file': record('payment-report', 'reportId'),
  'GET sbg/businesses': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/vendors': list({ row: { field: 'country' } }),
  'GET sbg/entities': list({ row: { field: 'jurisdiction' } }),
  'GET sbg/companies/expiring': list({ at: 'items', row: { of: 'entity', id: 'entityId' } }),
  'GET sbg/presence': list({ at: 'items', row: { field: 'jurisdiction' } }),
  'GET sbg/presence/proposals': list({ at: '*', row: { field: 'jurisdiction' } }),
  'POST sbg/presence/proposals/:proposalId/approve': record('presence-proposal', 'proposalId'),
  'POST sbg/presence/proposals/:proposalId/decline': record('presence-proposal', 'proposalId'),
  'GET sbg/id-disputes': list({ at: '*', row: { of: 'id-dispute', id: 'disputeId' } }),
  'GET sbg/rating-reviews': list({ at: 'items', row: { of: 'driver', id: 'did' } }),
  'GET sbg/joining': list({ at: 'items', row: { of: 'stop-subject', id: 'who' } }),
  'GET sbg/stopped': list({ at: 'items', row: { of: 'stop-subject', id: 'who' } }),
  'GET sbg/stopped/find': list({ at: 'items', row: { of: 'stop-subject', id: 'who' } }),
  // 2026-12-30 — the legal questions: each to the staff of the countries it is about, one about every country to everybody.
  'GET sbg/legal': list({ at: 'questions', row: { field: 'countries' } }, { at: 'advisers', row: { field: 'countries' } }),
  'GET sbg/legal/questions/:questionId': record('legal-question', 'questionId'),
  'GET sbg/legal/files/:entryId': record('legal-entry', 'entryId'),
  'POST sbg/legal/questions': network('a new question: only for countries the writer works in (legal.service.ts mayWriteFor)'),
  'PUT sbg/legal/questions/:questionId': record('legal-question', 'questionId'),
  'POST sbg/legal/questions/:questionId/words': record('legal-question', 'questionId'),
  'POST sbg/legal/questions/:questionId/read/:adviserId': record('legal-question', 'questionId'),
  'POST sbg/legal/questions/:questionId/answers': record('legal-question', 'questionId'),
  'POST sbg/legal/questions/:questionId/answers/:answerId/take-back': record('legal-question', 'questionId'),
  'POST sbg/legal/questions/:questionId/proposals/:proposalId/decline': record('legal-question', 'questionId'),
  'POST sbg/legal/advisers': network('a new link: only questions its maker may read (legal.service.ts shareable)'),
  'PUT sbg/legal/advisers/:adviserId': record('legal-adviser', 'adviserId'),
  'POST sbg/legal/advisers/:adviserId/withdraw': record('legal-adviser', 'adviserId'),
  'POST sbg/legal/advisers/:adviserId/mail': record('legal-adviser', 'adviserId'),
  // 2026-12-30 — selling in a chat: a seller's ID where the seller is; an order whose seller does not answer where its parcel is.
  'GET sbg/sellers/to-check': list({ at: 'items', row: { of: 'vendor', id: 'vendorId' } }),
  'GET sbg/sellers/:vendorId/id-photo': record('vendor', 'vendorId'),
  'POST sbg/sellers/:vendorId/id-photo-decision': record('vendor', 'vendorId'),
  'POST sbg/sellers/:vendorId/account-decision': record('vendor', 'vendorId'),
  'GET sbg/sellers/things': list({ at: 'items', row: { of: 'vendor', id: 'vendorId' } }),
  'GET sbg/sellers/:vendorId/things/:linkId/photo': record('vendor', 'vendorId'),
  'POST sbg/sellers/:vendorId/things/:linkId/look': record('vendor', 'vendorId'),
  'POST sbg/sellers/:vendorId/things/:linkId/down': record('vendor', 'vendorId'),
  'POST sbg/sales/:parcelId/buyer-orders-again': record('parcel', 'parcelId'),
  'GET sbg/sellers/:vendorId': record('vendor', 'vendorId'),
  'POST sbg/sellers/:vendorId/stop': record('vendor', 'vendorId'),
  'GET sbg/sales/:parcelId': record('parcel', 'parcelId'),
  'POST sbg/sales/:parcelId/decision': record('parcel', 'parcelId'),
  'GET sbg/account-moves': list({ at: '*', row: { of: 'account-move', id: 'moveId' } }),

  // parcels, loads and the papers of the road
  'GET sbg/parcels': list({ row: { of: 'parcel', id: 'parcelId' } }),
  'GET sbg/disputes': list({ at: 'disputes', row: { of: 'parcel', id: 'parcelId' } }),
  'POST sbg/disputes/:parcelId/resolve': record('parcel', 'parcelId'),
  'GET sbg/damage-reports': list({ at: 'items', row: { of: 'parcel', id: 'parcelId' } }),
  'GET sbg/lost-parcels': list({ row: { of: 'parcel', id: 'parcelId' } }),
  'GET sbg/dispatch/freight': list({ row: { of: 'freight', id: 'freightId' } }),
  'GET sbg/dispatch/freight/pay-ways': network('when a person may pay for a load at a pin: the same rule for everybody'),
  'GET sbg/freight-claims': list({ at: 'claims', row: { of: 'freight', id: 'freightId' } }),
  'POST sbg/freight-claims/:id/resolve': record('freight', 'id'),
  'GET sbg/imports': list({ at: 'items', row: { field: ['originCountry', 'destCountry'] } }),
  'GET sbg/exports': list({ at: 'items', row: { of: 'export', id: 'exportId' } }),

  // money coming in: a request is its company's; a payment with no name on it is the countries of its money
  'GET rails/funding': list({ at: 'items', row: { of: 'entity', id: 'entityId' } }, { at: 'unmatched', row: { currency: 'currency' } }, { at: 'held', row: { currency: 'payment.currency' } }),
  'POST rails/funding/unmatched/:id/apply': record('unmatched-payment', 'id'),
  // 2027-01-01 — credited on our word, step by step: whoever is credited, or the countries of the money where nobody is named yet.
  'GET sbg/hand-credits': list({ at: 'items', row: { currency: 'currency' } }, { at: 'waits', row: { of: 'hand-credit', id: 'id' } }, { at: 'past', row: { of: 'hand-credit', id: 'id' } }, { at: 'typed', row: { of: 'typed-receipt', id: 'who' } }),
  'GET sbg/typed-receipts/:who/pictures/:mediaId': record('typed-receipt', 'who'),
  'POST sbg/typed-receipts/:who/not-found': record('typed-receipt', 'who'),
  // 2027-01-02 — what one of us said of a payment we made, waiting for a second person: of the country that pays.
  'GET sbg/payout-answers': list({ at: 'waits', row: { of: 'payout', id: 'payoutId' } }),
  'GET sbg/hand-credits/:id': record('hand-credit', 'id'),
  'GET sbg/hand-credits/:id/find': record('hand-credit', 'id'),
  'GET sbg/hand-credits/:id/reach': record('hand-credit', 'id'),
  'POST sbg/hand-credits/:id/receipt': record('hand-credit', 'id'),
  'POST sbg/hand-credits/:id/credit': record('hand-credit', 'id'),
  'POST sbg/hand-credits/:id/return': record('hand-credit', 'id'),
  'POST sbg/hand-credits/:id/statement': record('hand-credit', 'id'),
  'POST sbg/hand-credits/:id/held': record('hand-credit', 'id'),
  'POST sbg/hand-credits/:id/second': record('hand-credit', 'id'),
  'POST sbg/hand-credits/:id/not': record('hand-credit', 'id'),
  'POST sbg/hand-credits/:id/back': record('hand-credit', 'id'),
  'POST rails/funding/held/:id/release': record('held-payment', 'id'),
  'POST rails/funding/held/:id/refuse': record('held-payment', 'id'),

  // 2026-12-23 — the Overview's figures, the money ledger, the map of shops and the lanes (the owner: "always specific per country. Staff
  // of other countries need not see a currency that isn't theirs"): each worked out over the reader's countries, or the one picked.
  'GET sbg/dashboard': network('worked out over the reader’s own countries only (pudo.controller.ts, readerScope)'),
  'GET sbg/finance': network('worked out over the reader’s own countries only (pudo.controller.ts, readerScope)'),
  'GET sbg/heatmap': network('worked out over the reader’s own countries only (pudo.controller.ts, readerScope)'),
  'GET sbg/network/plan-vs-actual': network('worked out over the reader’s own countries only (pudo.controller.ts, readerScope)'),
  // figures across countries, the live stream, and the audit of reads: the network's as a whole for now
  'GET sbg/pilot': every(ACROSS),
  'GET sbg/market-pulse': every(ACROSS),
  'POST sbg/market-pulse/recompute': every(ACROSS),
  // 2026-11-13 — staff are on no test list: they read the public map, what anybody may see.
  'GET sbg/network/points/mine': network('the public map: what anybody may see'),
  // 2026-11-15 — the held loads with a problem reported: each row in its pickup country; one load by its id.
  'GET sbg/holds': list({ at: 'items', row: { field: 'country' } }),
  'POST sbg/holds/:freightId/apply': record('freight', 'freightId'),
  'POST sbg/holds/:freightId/override': record('freight', 'freightId'),
  'POST sbg/holds/:freightId/override/approve': record('freight', 'freightId'),
  'GET sbg/offers/response': every(ACROSS),
  'GET sbg/reputation/review': every(ACROSS),
  'GET sbg/border-waits': every(ACROSS),
  'GET sbg/live': every('the live stream carries every country’s events — not yet split by country'),
  'GET sbg/staff-reads': every('what staff opened, in every country'),
  // settings that bind every country
  'POST sbg/fx/:currency/daily': record('currency', 'currency'),
  'POST sbg/fx/:currency/hand': record('currency', 'currency'),
  'POST sbg/fx/:currency/hand/approve': record('currency', 'currency'),
  'POST sbg/fx/:currency/hand/decline': record('currency', 'currency'),
  'POST sbg/border-rules': every(SETTING),
  'GET sbg/connections': every('the server’s connections — email, texts, storage — serve every country'),
  // 2026-11-16 — the routes a sign-in code goes by: the providers serve every country; each country's order is its own.
  // 2026-11-30 — national rules: each is one country's own; a list by the country on each row, a change by the country in the path.
  'GET sbg/national-rules': list({ at: 'rules', row: { field: 'country' } }),
  'POST sbg/national-rules/:country/:rule/hold': { country: 'param', name: 'country' },
  'POST sbg/national-rules/:country/:rule/confirm': { country: 'param', name: 'country' },
  'POST sbg/national-rules/:country/:rule/enforce': { country: 'param', name: 'country' },
  'POST sbg/national-rules/:country/:rule/number': { country: 'param', name: 'country' },
  // 2026-12-15 — a country's tick list: a list by the country on each row, one country's and a change by the country in the path.
  'GET sbg/country-checklists': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/country-checklists/:country': { country: 'param', name: 'country' },
  'GET sbg/country-checklists/:country/waiting-limits/impact': { country: 'param', name: 'country' },
  'GET sbg/country-checklists/:country/driver-hours/impact': { country: 'param', name: 'country' },
  'POST sbg/country-checklists/:country/:item/tick': { country: 'param', name: 'country' },
  'POST sbg/country-checklists/:country/:item/confirm': { country: 'param', name: 'country' },
  'POST sbg/country-checklists/:country/:item/decline': { country: 'param', name: 'country' },
  // 2026-12-20 — the console's figures. A definition is no country's record (the same list for everybody); an answer is worked out by
  // the service over the reader's countries only (pickedScope: theirs, or the one picked), so it never holds another country's counts.
  'GET sbg/figures': network('the list of figure definitions — the same for everybody, no country’s record'),
  'GET sbg/figures/:figureId/answer': network('worked out over the reader’s own countries only (figures.controller.ts, pickedScope)'),
  'GET sbg/figures/changes': network('worked out over the reader’s own countries only (figures.controller.ts, pickedScope)'),
  'POST sbg/figures/ask': network('a question about the figures, answered with which figure to open — no country’s record; the figure is then counted over the reader’s own'),
  'POST sbg/figures': network('a figure definition — no country’s record'),
  'POST sbg/figures/:figureId/approve': network('a figure definition — no country’s record'),
  'POST sbg/figures/:figureId/decline': network('a figure definition — no country’s record'),
  'POST sbg/figures/:figureId/withdraw': network('a figure definition — no country’s record'),
  // 2026-12-13 — the staff library: each file and each shelf says its country (`*`, every country's, is everybody's to read);
  // the service keeps the lists to the reader's countries before it counts and pages them, and this keeps them again.
  'GET sbg/staff-files': list({ at: 'items', row: { field: 'country' } }),
  'GET sbg/staff-files/shelves': list({ at: 'shelves', row: { field: 'country' } }),
  // 2026-12-14 — training: a person’s own modules and tests; the board names the country it is for; a module is the same
  // in every country, so reading it through and releasing it is for staff who work in every country.
  'GET sbg/training/modules': network('your own training'),
  'GET sbg/training/modules/:moduleId': network('your own training'),
  'POST sbg/training/modules/:moduleId/tests': network('your own training'),
  'POST sbg/training/modules/:moduleId/tests/:attemptId/answers': network('your own training'),
  'GET sbg/training/board': { country: 'query', name: 'country' },
  'GET sbg/training/check': every('a training module is the same in every country'),
  'GET sbg/training/check/:moduleId': every('a training module is the same in every country'),
  'POST sbg/training/check/:moduleId/release': every('a training module is the same in every country'),
  'POST sbg/training/check/:moduleId/withdraw': every('a training module is the same in every country'),
  // 2026-12-14 — more time for a member of staff: an administrator of a country they work in.
  'POST sbg/training/staff/:operatorId/time': record('operator', 'operatorId'),
  'GET sbg/country-payments': list({ at: 'countries', row: { field: 'country' } }),
  'PUT sbg/country-payments/:country': { country: 'param', name: 'country' },
  'PUT sbg/country-payments/:country/ways/:wayId': { country: 'param', name: 'country' },
  'DELETE sbg/country-payments/:country/ways/:wayId': { country: 'param', name: 'country' },
  'POST sbg/country-payments/:country/ways/:wayId/choice': { country: 'param', name: 'country' },
  'GET sbg/code-routes': list({ at: 'countries', row: { field: 'country' } }),
  'POST sbg/code-routes/:country/order': { country: 'param', name: 'country' },
  'POST sbg/code-routes/:country/routes/:route': { country: 'param', name: 'country' },
  'POST sbg/code-routes/:country/apps/:route': { country: 'param', name: 'country' },
  // 2026-11-18 — parcels across a border: a route joins two countries, so it is changed by network-wide staff only; an
  // arrival country's own setup is that country's; the list shows a scoped reader what touches their country.
  'GET sbg/border-routes': list({ at: 'routes', row: { field: ['from', 'to'] } }, { at: 'arrivals', row: { field: 'country' } }, { at: 'changes', row: { field: ['country', 'to'] } }),
  'POST sbg/border-routes/:from/:to/propose': every('a route joins two countries'),
  'POST sbg/border-routes/:from/:to/approve': every('a route joins two countries'),
  'POST sbg/border-routes/:from/:to/decline': every('a route joins two countries'),
  'POST sbg/border-routes/:from/:to/off': every('a route joins two countries'),
  // 2026-11-18 — step 2a: where a route leaves, who carries it and what it costs are the sending country's to set.
  'POST sbg/border-routes/:from/:to': { country: 'param', name: 'from' },
  'POST sbg/border-routes/:from/:to/departure': { country: 'param', name: 'from' },
  'POST sbg/border-routes/:from/:to/carrier': { country: 'param', name: 'from' },
  'POST sbg/border-routes/:from/:to/fleet': { country: 'param', name: 'from' },
  'POST sbg/border-routes/:from/:to/hub': { country: 'param', name: 'from' },
  'POST sbg/border-routes/:from/:to/arrival': { country: 'param', name: 'from' },
  'POST sbg/border-routes/:from/:to/prices': { country: 'param', name: 'from' },
  'POST sbg/border-routes/:from/:to/ends': { country: 'param', name: 'from' },
  'POST sbg/border-arrivals/:country/airports/:airport': { country: 'param', name: 'country' },
  'POST sbg/border-arrivals/:country/airports/:airport/warehouse': { country: 'param', name: 'country' },
  'POST sbg/border-arrivals/:country/clearer': { country: 'param', name: 'country' },
  'POST sbg/border-arrivals/:country/fee': { country: 'param', name: 'country' },
  'POST sbg/border-arrivals/:country/readdress': { country: 'param', name: 'country' },
  'POST sbg/connections/router/check': every('the server’s connections — email, texts, storage — serve every country'),
  'POST sbg/connections/copy/now': every('the server’s connections — email, texts, storage — serve every country'),
  'GET sbg/connections/country-mail': list({ at: 'items', row: { field: 'country' } }),
  'POST sbg/connections/country-mail/:country/test': { country: 'param', name: 'country' },
  'POST sbg/connections/country-mail/:country': { country: 'param', name: 'country' },
  'PUT sbg/help/:topic/:key/image': every('help pictures are read in every country'),
  'DELETE sbg/help/:topic/:key/image': every('help pictures are read in every country'),
  'POST sbg/fleet/papers/sweep': every('the papers check runs for every country at once'),
  'GET sbg/fleet/papers': every(NOT_YET),
  // 2026-11-03 — THE CONSOLE'S DAILY SCREENS, SPLIT (the owner: "Daily screens now"): the bags, the flags and their cases
  // (counted within the reader's countries too: FlagCaseController), the paper reports, the consignment notes, the
  // country texts, the shifts list. Each row by the record it is about.
  'GET sbg/totes': list({ row: { of: 'tote', id: 'code' } }),
  // 2026-12-21 — the console's one search: each kind of thing found is a list, kept to the reader's countries by its own record.
  'GET sbg/console/search': list(
    { at: 'parcels', row: { of: 'parcel', id: 'id' } },
    { at: 'loads', row: { of: 'freight', id: 'id' } },
    { at: 'bags', row: { of: 'tote', id: 'id' } },
    { at: 'vehicles', row: { of: 'vehicle', id: 'id' } },
    { at: 'shops', row: { of: 'counter', id: 'id' } },
    { at: 'hubs', row: { of: 'mdp', id: 'id' } },
    { at: 'cases', row: { of: 'flag-case', id: 'id' } },
    { at: 'companies', row: { of: 'entity', id: 'id' } },
    { at: 'drivers', row: { of: 'driver', id: 'id' } },
    { at: 'customers', row: { of: 'parcel', id: 'id' } },
  ),
  'GET sbg/flags': list({ row: { of: 'flag-subject', id: 'subject' } }),
  'GET sbg/flag-cases': list({ at: 'items', row: { of: 'flag-subject', id: 'subject' } }),
  'GET sbg/paper-reports': list({ at: 'items', row: { of: 'entity', id: 'entityId' } }),
  'GET sbg/consignment-notes': list({ at: 'items', row: { of: 'consignment-note', id: 'docId' } }),
  'GET sbg/consignment-notes/export': every('a file of every country’s notes — not yet split by country'),
  'GET sbg/consignment-notes/bundle.zip': every('a file of every country’s notes — not yet split by country'),
  // 2026-12-28 — the general texts name no country: with one picked at the top of the console, none of them was listed (the owner's
  // screenshot, Netherlands picked), so none could be read, changed or published.
  'GET sbg/documents': list({ at: 'items', row: { field: 'country' }, general: true }),
  'GET sbg/documents/terms/draft': { country: 'query', name: 'country' },
  'POST sbg/documents/:kind/system': every('the general text is everybody’s, in every country'),
  'POST sbg/documents/:kind/versions': { country: 'body', name: 'country' },
  'POST sbg/documents/versions/:versionId/publish': every('publishing a text: not yet split by country'),
  'POST sbg/documents/versions/:versionId/decline': every('publishing a text: not yet split by country'),
  'GET sbg/fleet/assignments': list({ row: { of: 'driver', id: 'driverDid' } }),
  // A country's review of a language: that country's company's.
  'GET sbg/words/:locale/:country/reviews': { country: 'param', name: 'country' },
  'GET sbg/words/:locale/notices': network('the notice phrases as written — the same for every country'),
  'PUT sbg/words/:locale/:country/:key': { country: 'param', name: 'country' },
  'POST sbg/words/:locale/:country/kept': { country: 'param', name: 'country' },
};

/**
 * Doors by family, in order: the first that matches answers. A route key is "METHOD path" with the path as the
 * controllers write it (`sbg/agents/:did/ledger`).
 */
export const COUNTRY_RULES: ReadonlyArray<readonly [RegExp, CountrySource]> = [
  // the engine underneath
  [/^[A-Z]+ (control-tower|did|gateway|identity|matching|reputation|settlement|shipments|tracking)(\/|$)/, every(ENGINE)],
  // one record named in the path
  [/^[A-Z]+ sbg\/agents\/:did(\/|$)/, record('agent', 'did')],
  [/^[A-Z]+ sbg\/mdps\/:id(\/|$)/, record('mdp', 'id')],
  [/^[A-Z]+ sbg\/vendors\/:id(\/|$)/, record('vendor', 'id')],
  [/^[A-Z]+ sbg\/fleet\/managers\/:did(\/|$)/, record('fleet', 'did')],
  [/^[A-Z]+ sbg\/fleet\/drivers\/:did(\/|$)/, record('driver', 'did')],
  [/^[A-Z]+ sbg\/drivers\/:did(\/|$)/, record('driver', 'did')],
  [/^[A-Z]+ sbg\/entities\/:entityId(\/|$)/, record('entity', 'entityId')],
  [/^[A-Z]+ sbg\/businesses\/:entityId(\/|$)/, record('entity', 'entityId')],
  [/^[A-Z]+ sbg\/depots\/:entityId(\/|$)/, record('entity', 'entityId')],
  [/^[A-Z]+ sbg\/parcels\/:id(\/|$)/, record('parcel', 'id')],
  [/^[A-Z]+ sbg\/dispatch\/freight\/:id(\/|$)/, record('freight', 'id')],
  [/^[A-Z]+ sbg\/imports\/:importId(\/|$)/, record('import', 'importId')],
  [/^[A-Z]+ sbg\/exports\/:exportId(\/|$)/, record('export', 'exportId')],
  [/^[A-Z]+ sbg\/vehicles\/:id(\/|$)/, record('vehicle', 'id')],
  [/^[A-Z]+ sbg\/payouts\/:payoutId(\/|$)/, record('payout', 'payoutId')],
  [/^[A-Z]+ rails\/funding\/:fundingId(\/|$)/, record('funding', 'fundingId')],
  [/^[A-Z]+ sbg\/operators\/:operatorId(\/|$)/, record('operator', 'operatorId')],
  [/^[A-Z]+ sbg\/id-disputes\/:disputeId(\/|$)/, record('id-dispute', 'disputeId')],
  [/^[A-Z]+ sbg\/account-moves\/:moveId(\/|$)/, record('account-move', 'moveId')],
  // 2026-11-03 — the daily screens' own records.
  [/^[A-Z]+ sbg\/totes\/:code(\/|$)/, record('tote', 'code')],
  [/^[A-Z]+ sbg\/flag-cases\/:caseId(\/|$)/, record('flag-case', 'caseId')],
  [/^[A-Z]+ sbg\/paper-reports\/:caseId(\/|$)/, record('paper-report', 'caseId')],
  [/^[A-Z]+ sbg\/consignment-notes\/:docId(\/|$)/, record('consignment-note', 'docId')],
  // a country named in the path
  [/^[A-Z]+ sbg\/presence\/:jurisdiction(\/|$)/, { country: 'param', name: 'jurisdiction' }],
  // 2026-12-13 — a shelf of the staff library, named in the path: a country's, or every country's (`*`), which every member
  // of staff reads and only staff who work in every country keep (refused inside: staff-files.service.ts).
  [/^[A-Z]+ sbg\/staff-files\/:country(\/|$)/, { country: 'param', name: 'country' }],
  // families not yet split by country
  [
    /^[A-Z]+ sbg\/(ops|market|pricing|corridors|line-zones|consignment-notes|conversations|documents|field-observations|fiscal-invoices|flag-cases|paper-reports|gs1-disputes|totes|departures|consignments|media|carriers|route-constraints|risk-register|routing|directory|scan|evidence|flags|declarations|boxes)(\/|$)/,
    every(NOT_YET),
  ],
  [/^[A-Z]+ sbg\/dispatch\/(board|posted|find-load|offers|proposals|publish-ready)(\/|$)/, every(NOT_YET)],
  [/^POST sbg\/dispatch\/freight$/, every(NOT_YET)],
  [/^GET sbg\/(vehicles|drivers)$/, every(NOT_YET)],
  // 2026-12-13 — a bus driver's card given again: the list of bus drivers it is on is not yet split by country either.
  [/^POST sbg\/drivers\/:badgeId\/new-card$/, every(NOT_YET)],
  // making a record from the console: the country it will be in is in the body, not yet read here
  [/^POST sbg\/(agents|mdps|entities|imports|depots|vehicles|drivers|drivers\/onboard|fleet\/managers)$/, every(NOT_YET)],
  [/^[A-Z]+ sbg\/(parcels\/(accept|book-freight|collect|handover|handover\/manifest))$/, every(NOT_YET)],
  // 2026-12-04 — who a badge is, read at a counter: the driver it names is in the body, as at the hand-over it comes before.
  // 2026-12-06 — and the number on that driver's card, checked there when no badge photo is shown.
  [/^POST sbg\/fleet\/badges\/(read|check-id)$/, every(NOT_YET)],
  [/^GET sbg\/(depots)$/, every(NOT_YET)],
  // 2026-12-02 — a haulier's own announced visits: read and called off under the company staff name, like the yard finder.
  [/^[A-Z]+ sbg\/depot-arrivals(\/|$)/, every(NOT_YET)],
  [/^[A-Z]+ sbg\/(fleet\/(assignments|dashboard|movers))$/, every(NOT_YET)],
];

/** The source declared for a route key, or undefined when nothing declares it (the spec refuses that). */
export function countrySourceOf(routeKey: string): CountrySource | undefined {
  const named = COUNTRY_SOURCES[routeKey];
  if (named) return named;
  for (const [pattern, source] of COUNTRY_RULES) if (pattern.test(routeKey)) return source;
  return undefined;
}

/** The record kinds the declaration uses — each must have a resolver at boot. */
export function kindsInUse(): RecordKind[] {
  const kinds = new Set<RecordKind>();
  const take = (s: CountrySource) => {
    if ('record' in s) kinds.add(s.record);
    if ('list' in s) for (const r of s.list) if ('of' in r.row) kinds.add(r.row.of);
  };
  Object.values(COUNTRY_SOURCES).forEach(take);
  COUNTRY_RULES.forEach(([, s]) => take(s));
  return [...kinds];
}
