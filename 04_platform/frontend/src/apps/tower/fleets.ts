import type { MessageKey, Translate } from '../../shared/i18n';

/**
 * A FLEET IS SET UP — the console's side of it.
 *
 * A fleet signs itself up on the front page with its four papers (the user, 2026-10-23), or is registered here by a
 * member of staff, whose papers somebody ELSE then approves. Either way its bond is recorded here, and only then is it
 * active. Until this screen there was nowhere to do any of it: the server took all four steps, the seeder made them for
 * the demo fleet, and a live server could have had no fleet at all.
 *
 * Pure decisions only — what the next step is and whose, what a form is still missing — so that they can be tested
 * without a screen.
 */

export type FleetStatus = 'DRAFT' | 'KYC_PENDING' | 'APPROVED' | 'ACTIVE' | 'SUSPENDED';

/** The four papers, in the order they are asked for, each with the kind of picture it is kept as. */
export const FLEET_PAPERS = [
  ['businessRegCertRef', 'kyc_registration'],
  ['operatorLicenceRef', 'kyc_licence'],
  ['ownerIdRef', 'kyc_id'],
  ['proofOfAddressRef', 'kyc_address'],
] as const;
export type FleetPaperKey = (typeof FLEET_PAPERS)[number][0];

export interface FleetSetupRow {
  did: string;
  companyName: string;
  tradingName?: string;
  status: FleetStatus;
  jurisdiction?: string;
  contactPhone: string;
  /** 2026-12-23 — it signed up with an email address: no code went to this number, so it is called before anybody relies on it. */
  contactPhoneAsTold?: boolean;
  depotAddress?: string;
  requirements: { businessRegistrationNo: string; transportOperatorLicence: string; taxId: string };
  createdAt: string;
  /** Its papers, once on record — and whether THIS reader put them there. */
  papers?: Record<FleetPaperKey, string> & { submittedAt: string; enteredBy?: string; enteredByMe: boolean };
  /** Why its papers were last sent back. */
  refused?: { reason: string; at: string; by?: string };
  /** The code its office signs in with, once it is active — until staff replace it: from then the fleet's alone (w2-fleet 2). */
  loginCode?: string;
  /** 2026-12-09 — when staff last replaced its code; set, the code is no longer sent to staff (w2-fleet 2). */
  codeRotatedAt?: string;
  /** It signed itself up on the front page: it sends its own papers, and sends them again if they come back. */
  signedUpAt?: string;
  /** 2026-12-07 — stopped by SeeBuyGet staff (W5): since when, why, and which of us — staff read the name, the fleet never does. */
  stopped?: FleetStop;
  /** 2026-12-29 — the businesses whose link it signed up with, while it is being set up: they wait for it to work. */
  invitedBy?: string[];
}

/** 2026-12-07 — a staff stop of a fleet, as staff read it (W5). */
export interface FleetStop {
  reason: string;
  at: string;
  by?: string;
}

/**
 * 2026-12-07 — one step of a fleet's staff history: stopped, or let work again — by whom, when, why. Newest first (W5).
 * 2026-12-09 — or its sign-in code replaced by staff (`codeRotated`, w2-fleet 2): who and why; the new code is never in it.
 */
export interface FleetStaffStep {
  /** 2026-12-09 — or its final settlement after it closed, paid or declined (w4-fleet): who proposed it, who approved or declined it, why. */
  act: 'stopped' | 'workAgain' | 'codeRotated' | 'finalSettlement' | 'finalSettlementDeclined';
  at: string;
  by?: string;
  reason: string;
  proposedBy?: string;
  amount?: number;
  currency?: string;
}

/**
 * WHAT IS NEXT FOR A FLEET, AND WHOSE IT IS.
 *
 * `colleague` is the one that matters: the member of staff who put the papers on record is shown that somebody else
 * approves them, and no button — a button the server will refuse is a way of finding the rule out by being told off.
 *
 * `theirs`: a fleet that signed itself up and whose papers came back. It sends them again from the front page — it was
 * emailed the reason — so it waits on the fleet, not on us, and is not counted as waiting on anybody here.
 */
export type FleetStep = 'papers' | 'theirs' | 'approve' | 'colleague' | 'bond' | 'active' | 'stopped' | 'suspended';
export function fleetStep(row: Pick<FleetSetupRow, 'status' | 'papers' | 'signedUpAt' | 'stopped'>): FleetStep {
  if (row.status === 'DRAFT') return row.signedUpAt ? 'theirs' : 'papers';
  if (row.status === 'KYC_PENDING') return row.papers?.enteredByMe ? 'colleague' : 'approve';
  if (row.status === 'APPROVED') return 'bond';
  // 2026-12-07 — stopped by staff (W5): still active — its office signs in — and taking on nothing new.
  if (row.status === 'ACTIVE') return row.stopped ? 'stopped' : 'active';
  // A closed account: since W5 the only way a fleet is SUSPENDED.
  return 'suspended';
}

/**
 * 2026-12-07 — a fleet's status in words, where a list shows every fleet (the second review of W5): active; its account closed (since
 * W5 the only SUSPENDED); or still joining the network, where it is set up. Never the raw code beside a translated stop.
 */
export function fleetStatusWord(status: string): MessageKey {
  if (status === 'ACTIVE') return 'tower.fleets.step.active';
  if (status === 'SUSPENDED') return 'tower.fleets.step.suspended';
  return 'tower.approvals.title';
}

/** The pictures on record, in the order they were asked for. */
export function papersOf(row: Pick<FleetSetupRow, 'papers'>): string[] {
  return row.papers ? FLEET_PAPERS.map(([key]) => row.papers![key]).filter(Boolean) : [];
}

/** Does this fleet wait on THIS reader: papers to put on record, a colleague's to look at, a bond to record? */
const waitsOnMe = (r: FleetSetupRow): boolean => ['papers', 'approve', 'bond'].includes(fleetStep(r));

/** How many fleets are waiting on THIS reader. */
export function fleetsWaitingOnMe(rows: FleetSetupRow[] | null): number | null {
  if (rows === null) return null;
  return rows.filter(waitsOnMe).length;
}

/**
 * 2026-12-29 — THE ORDER THE LIST IS WORKED IN (the owner: "Build all three"). It was the newest first, whatever it waited for. What waits
 * on this reader comes first now: a fleet that a business invited before the others, because a contract waits for it as well; and of two
 * alike the one that waits longest. The rest stands below, the newest first, as it came.
 */
export function fleetsInOrder(rows: FleetSetupRow[]): FleetSetupRow[] {
  const since = (r: FleetSetupRow) => r.papers?.submittedAt ?? r.createdAt;
  const mine = rows.filter(waitsOnMe).sort((a, b) => Number(Boolean(b.invitedBy?.length)) - Number(Boolean(a.invitedBy?.length)) || since(a).localeCompare(since(b)));
  return [...mine, ...rows.filter((r) => !waitsOnMe(r))];
}

/**
 * THE NUMBER BESIDE THE SCREEN: everything on it that waits on this reader.
 *
 * It used to be the shops alone, from when the screen held nothing else. A fleet whose papers a colleague put on
 * record waits on exactly one kind of person — anybody but that colleague — and a screen that does not count it is
 * a fleet that sits until somebody happens to look. Null only while NONE of the three has been read: a zero says
 * "you are up to date", which is another claim than "we have not looked yet".
 */
// Round 39 — and a light courier's photo of their ID, waiting for one of us to see it.
export function joiningWaiting(
  shops: unknown[] | null,
  drivers: unknown[] | null,
  fleets: FleetSetupRow[] | null,
  hubs: unknown[] | null,
  riders: unknown[] | null = null,
  badges: unknown[] | null = null,
  disputes: unknown[] | null = null,
  idMisses: unknown[] | null = null,
  idMissCounters: unknown[] | null = null,
  addressChanges: unknown[] | null = null,
  carriers: unknown[] | null = null,
  sellers: unknown[] | null = null,
  things: unknown[] | null = null,
): number | null {
  if (shops === null && drivers === null && fleets === null && hubs === null && riders === null && badges === null && disputes === null && idMisses === null && idMissCounters === null && addressChanges === null && carriers === null && sellers === null && things === null) return null;
  // 2026-12-31 — and a photo of a seller who is new to us, before it stands on our own page, or one somebody told us of.
  // 2026-12-30 — and somebody who sells in a chat, whose photo of their ID waits to be looked at.
  // 2026-12-26 — and a carrier that asked to sell trips where we only match, or was put forward by somebody else of us (carriers.ts).
  // 2026-12-10 (w6-hub round 3) — and an approved shop or hub that changed its address, until one of us has looked at it.
  // 2026-12-05 — and a badge photo waiting to be compared with the driver's ID: a driver waits on us for it too; and one a
  // driver said is not them, off every counter until one of us takes it off for good or puts it back. 2026-12-06 — and a
  // driver whose ID numbers typed at counters were not theirs, until one of us has looked into it; and a shop or hub where
  // they were not the driver's for five or more drivers in a day, likewise.
  return (
    (shops?.length ?? 0) +
    (drivers?.length ?? 0) +
    (fleetsWaitingOnMe(fleets) ?? 0) +
    (hubs?.length ?? 0) +
    (riders?.length ?? 0) +
    (badges?.length ?? 0) +
    (disputes?.length ?? 0) +
    (idMisses?.length ?? 0) +
    (idMissCounters?.length ?? 0) +
    (addressChanges?.length ?? 0) +
    (carriers?.length ?? 0) +
    (sellers?.length ?? 0) +
    (things?.length ?? 0)
  );
}

/* ------------------------------------------------------------------ the form -- */

export interface FleetForm {
  companyName: string;
  jurisdiction: string;
  contactPhone: string;
  ownerFullName: string;
  ownerNationalId: string;
  depotAddress: string;
  businessRegistrationNo: string;
  transportOperatorLicence: string;
  taxId: string;
}
export const EMPTY_FLEET_FORM: FleetForm = { companyName: '', jurisdiction: '', contactPhone: '', ownerFullName: '', ownerNationalId: '', depotAddress: '', businessRegistrationNo: '', transportOperatorLicence: '', taxId: '' };

/** The first thing the form still needs, in the order it is laid out — or null when it can be sent. */
export function fleetFormBlocker(form: FleetForm): keyof FleetForm | null {
  const order: Array<keyof FleetForm> = ['companyName', 'jurisdiction', 'contactPhone', 'ownerFullName', 'ownerNationalId', 'depotAddress', 'businessRegistrationNo', 'transportOperatorLicence', 'taxId'];
  return order.find((key) => !form[key].trim()) ?? null;
}

/**
 * What the server is sent. The owner's name and ID go to the vault there; nothing here keeps them. `ownerForeignDocument`
 * (2026-12-05): the owner's number is a card's or passport's from another country, not a BSN (shared/idNumbers.ts).
 */
export function fleetBody(form: FleetForm, opts: { ownerForeignDocument?: boolean } = {}) {
  return {
    companyName: form.companyName.trim(),
    jurisdiction: form.jurisdiction.trim().toUpperCase(),
    contactPhone: form.contactPhone.replace(/\s+/g, ''),
    ownerFullName: form.ownerFullName.trim(),
    ownerNationalId: form.ownerNationalId.trim(),
    ...(opts.ownerForeignDocument ? { ownerForeignDocument: true } : {}),
    depotAddress: form.depotAddress.trim(),
    requirements: { businessRegistrationNo: form.businessRegistrationNo.trim(), transportOperatorLicence: form.transportOperatorLicence.trim(), taxId: form.taxId.trim() },
  };
}

/**
 * The countries a fleet can be registered in: the ones the network is switched on in. Read off the catalogue the
 * console already holds, never typed — the server refuses a country that is not switched on, and a list that offers
 * one is a form that can only be found wrong by sending it.
 */
export function fleetCountries(catalogue: Array<{ code: string; name: string; level: string }> | null): Array<{ code: string; name: string }> {
  return (catalogue ?? []).filter((c) => c.level !== 'observed').map((c) => ({ code: c.code, name: c.name }));
}

/** Round 11 — a fleet's own system, counted for staff. They read it; they send nothing in the fleet's name. */
export interface FleetSystemCounts {
  hasAddress: boolean;
  delivered: number;
  waiting: number;
  givenUp: number;
  /** Whether it sends where its vehicles are. */
  positions: boolean;
  /** Round 12 — its keys that work, by mode. */
  keys?: { live: number; test: number };
}

/** "No system set up", or what became of its messages — whether it is sent where its vehicles are — and its keys. */
export function fleetSystemWords(s: FleetSystemCounts, t: Translate): string {
  const keys = s.keys && s.keys.live + s.keys.test > 0 ? ` ${t('tower.keys.counts', { live: s.keys.live, test: s.keys.test })}` : '';
  if (!s.hasAddress) return t('tower.network.fleets.systemNone') + keys;
  const counts = t('tower.network.fleets.systemCounts', { delivered: s.delivered, waiting: s.waiting, givenUp: s.givenUp });
  return (s.positions ? `${counts} ${t('tower.network.fleets.systemPositions')}` : counts) + keys;
}

/**
 * 2026-12-09 — WHAT STAFF ARE TOLD ONCE THEY REPLACED A FLEET'S CODE (the coordinator's gap 1). Never the code: where it went. A fleet
 * nobody of which has signed in yet has no app to read it in, so the server texted it to the fleet's first manager or emailed it to
 * the fleet's contact address, and says which (`codeSentBy`).
 */
export function rotateDoneKey(answer: unknown): MessageKey {
  const sentBy = (answer as { codeSentBy?: unknown } | null | undefined)?.codeSentBy;
  if (sentBy === 'text') return 'tower.network.fleets.rotateDoneTexted';
  if (sentBy === 'email') return 'tower.network.fleets.rotateDoneEmailed';
  // Round 3 — neither could go: said so, with the way in the fleet still has (its phone and PIN).
  if (sentBy === 'none') return 'tower.network.fleets.rotateDoneNone';
  return 'tower.network.fleets.rotateDone';
}
