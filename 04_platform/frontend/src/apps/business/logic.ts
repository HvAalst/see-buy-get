import type { BusinessActivity, BusinessView, CarriageContract, CheckState, Membership, MemberRole, NewBusiness, PostedLoad } from './api';
import type { MessageKey, Translate } from '../../shared/i18n';
import { arrivalWords, crossingWords, passageWords, type When } from '../../shared/passages';
import type { LoadAbout } from '../../shared/launch';

/** Where somebody is in the Business app. */
export type Section = 'home' | 'desk' | 'loads' | 'runs' | 'parcels' | 'contracts' | 'clients' | 'trade' | 'clearing' | 'yard' | 'inbound' | 'people' | 'screens' | 'details';

/**
 * WHICH SECTIONS A BUSINESS IS SHOWN — from what it says it does, never from what it is allowed.
 *
 * The server decides access; this decides attention. An importer who never clears and never runs a yard should not
 * have to look past a yard register to find their containers, and a section whose every answer is "nothing here"
 * teaches somebody that the app is empty. Import & export for anybody whose goods or clients cross a border: whoever sends,
 * imports or arranges, and the clearing agent.
 */
export function sectionsFor(activities: BusinessActivity[], clears = false, appointedOn: ReadonlyArray<'imports' | 'exports' | 'freight'> = []): Section[] {
  const has = (a: BusinessActivity) => activities.includes(a);
  // 2026-12-11 — appointed as clearing agent on an import or an export, whatever it said it does: it must be able to read the
  // papers and act (the clearing-agent plan, part 0), as a business named to clear parcels already could.
  const appointed = (on: 'imports' | 'exports') => appointedOn.includes(on);
  return [
    'home',
    // 2026-12-11 — THE CLEARING DESK (the clearing-agent plan, part 1; the owner, D3: one desk, the sections stay as views of it):
    // every file a clearing agent holds, what waits on it first — for whoever clears, is appointed to, or is named to clear parcels.
    ...(has('clearing_agent') || clears || appointedOn.length ? (['desk'] as Section[]) : []),
    // B2 — whoever sends goods, or arranges sending them for clients: post a load, or take space on a carrier's run.
    ...(has('shipper') || has('expeditor') ? (['loads', 'runs'] as Section[]) : []),
    // Parcels (2026-10-29): whoever sends goods sends parcels too — shop to shop, paid from the business's own balance.
    ...(has('shipper') || has('expeditor') ? (['parcels'] as Section[]) : []),
    // P1 — the carriers it has a standing contract with, whose queue its orders go straight into.
    ...(has('shipper') || has('expeditor') ? (['contracts'] as Section[]) : []),
    // B4 — an expeditor's own book of the clients it sends for, as their agent.
    ...(has('expeditor') ? (['clients'] as Section[]) : []),
    // 2026-12-25 — IMPORT & EXPORT, one page (the owner: "About business export, how about imports?"). They were two, and Imports was
    // shown only to a business that had said it imports or clears, so one that only said it sends never learnt it was there. A
    // clearing agent reads there what it was appointed on.
    ...(has('shipper') || has('importer') || has('expeditor') || has('clearing_agent') || appointed('exports') || appointed('imports') ? (['trade'] as Section[]) : []),
    // 2026-11-19 — a clearing agent: the parcels abroad it clears at the arrival end (parcels across a border, step 4).
    // …and any business staff named to clear in a country, whatever it said it does: it must be able to accept and to act.
    ...(has('clearing_agent') || clears ? (['clearing'] as Section[]) : []),
    ...(has('depot') ? (['yard'] as Section[]) : []),
    // Inbound, reading A — a business receiving goods at its own places: what is coming in, and the codes its suppliers write.
    ...(has('receiver') ? (['inbound'] as Section[]) : []),
    'people',
    // 2026-12-24 — its screens: a television at the dock or in the office that shows its loads, for whoever sends or receives them.
    ...(has('shipper') || has('expeditor') || has('receiver') ? (['screens'] as Section[]) : []),
    'details',
  ];
}

/**
 * THE MENU, IN GROUPS (the user, 2026-10-29: "Since we are growing, we must make careful decisions regarding the
 * navigation" — and the choices: by direction with the mode inside, a menu grouped with headings). Shipments by the way
 * the goods go — in the country, or across a border (out and in, one page since 2026-12-25) — with road, rail, sea and air
 * as legs inside each record, never sections of their own; then who it works with, its places, and the company. A group shows only the sections the business's work
 * needs, and a group left empty is not shown. Space on runs is not in the menu: it is a tab of Domestic.
 */
export type NavGroupKey = 'shipments' | 'partners' | 'places' | 'company';
export interface NavGroup {
  key: NavGroupKey;
  label: MessageKey;
  sections: Section[];
}

const NAV_GROUPS: NavGroup[] = [
  { key: 'shipments', label: 'business.group.shipments', sections: ['home', 'desk', 'loads', 'parcels', 'trade', 'clearing'] },
  { key: 'partners', label: 'business.group.partners', sections: ['contracts', 'clients'] },
  { key: 'places', label: 'business.group.places', sections: ['inbound', 'yard'] },
  { key: 'company', label: 'business.group.company', sections: ['people', 'screens', 'details'] },
];

export function navGroupsFor(activities: BusinessActivity[], clears = false, appointedOn: ReadonlyArray<'imports' | 'exports' | 'freight'> = []): NavGroup[] {
  const shown = sectionsFor(activities, clears, appointedOn);
  return NAV_GROUPS.map((g) => ({ ...g, sections: g.sections.filter((s) => shown.includes(s)) })).filter((g) => g.sections.length > 0);
}

/** The menu item that stands for where somebody is: Space on runs is a tab of Domestic. */
export function navSectionOf(section: Section): Section {
  return section === 'runs' ? 'loads' : section;
}

/**
 * WHAT THE CHECK NEEDS FROM THEM NEXT, as one step. The overview leads with it until the business is verified.
 *
 * `papers` add the two papers · `ask` ask for the check · `waiting` staff have it · `refused` put right what they
 * said, then ask again · `done` verified.
 */
export type CheckStep = 'papers' | 'ask' | 'waiting' | 'refused' | 'done';

export function checkStep(check: BusinessView['check']): CheckStep {
  if (check.state === 'verified') return 'done';
  if (check.state === 'asked' || check.state === 'checking') return 'waiting';
  if (check.missing.length) return 'papers';
  return check.state === 'refused' ? 'refused' : 'ask';
}

/** Only an owner changes who is in the business and what it says about itself. Mirrors the server; never replaces it. */
export function mayManage(role: MemberRole | undefined): boolean {
  return role === 'owner';
}

/** A viewer reads. Everybody else works. */
export function mayAct(role: MemberRole | undefined): boolean {
  return Boolean(role) && role !== 'viewer';
}

/**
 * WHICH BUSINESS TO OPEN WITHOUT ASKING, after signing in — or none, and show the list.
 *
 * An invitation always shows the list: somebody has asked them to join something, and opening a different business
 * over the top of that question is how it goes unanswered. Otherwise the one they last used, if they are still in it;
 * otherwise the only one they have. Two or more and no memory: ask.
 */
export function openOnArrival(items: Membership[], last: string | null): string | null {
  if (items.some((m) => m.state === 'invited')) return null;
  const joined = items.filter((m) => m.state === 'joined');
  if (last && joined.some((m) => m.entityId === last)) return last;
  return joined.length === 1 ? joined[0].entityId : null;
}

/**
 * IS THIS THE ONLY OWNER WHO HAS JOINED? Then they can neither leave nor become something else — the server refuses
 * both, because a business always has an owner — so the screen does not offer either. An owner who is only invited is
 * nobody's owner yet.
 */
export function isLastOwner(rows: Array<{ memberId: string; role: MemberRole; state: 'invited' | 'joined' }>, memberId: string): boolean {
  const owners = rows.filter((m) => m.role === 'owner' && m.state === 'joined');
  return owners.length === 1 && owners[0].memberId === memberId;
}

/** The tag a check state wears in a list. */
export function checkTone(state: CheckState): 'ok' | 'warn' | 'info' | 'quiet' {
  if (state === 'verified') return 'ok';
  if (state === 'refused') return 'warn';
  if (state === 'asked' || state === 'checking') return 'info';
  return 'quiet';
}

/** What the setup form is still missing, as field names — the screen says each in words. */
export function newBusinessGaps(form: NewBusiness): Array<keyof NewBusiness> {
  const gaps: Array<keyof NewBusiness> = [];
  if (!form.name.trim()) gaps.push('name');
  if (!/^[A-Za-z]{2}$/.test(form.country.trim())) gaps.push('country');
  if (!form.registrationNo.trim()) gaps.push('registrationNo');
  if (!form.activities.length) gaps.push('activities');
  if (!form.yourName.trim()) gaps.push('yourName');
  return gaps;
}

/**
 * SIGNING UP A BUSINESS, ONE STEP PER SCREEN (the owner, 2026-11-02, on a phone: "It says that it works right after it is
 * saved and that SBG staff checks the registration certificate, but there is no image upload … the steps of registration
 * seem to be a list still but it is not carried to another screen. Can we optimise it still for PWA?").
 *
 * The business, what it does, you — then it is SAVED, on leaving "you": the papers go to a business that exists, by the
 * same doors the start screen uses, and it works from that moment. Then its registration certificate, your ID, and the
 * ask for SeeBuyGet's check, each of which can wait for the start screen. `done` is the screen after the last step, not a
 * step of its own: the step bar names the six before it.
 */
export type SetupStep = 'business' | 'activities' | 'you' | 'certificate' | 'id' | 'ask' | 'done';
export const SETUP_STEPS: readonly SetupStep[] = ['business', 'activities', 'you', 'certificate', 'id', 'ask', 'done'];
/** The steps the bar names, in order. */
export const SETUP_BAR: readonly SetupStep[] = SETUP_STEPS.slice(0, -1);
/** Which of the form's fields each step asks for. */
const SETUP_FIELDS: Record<SetupStep, Array<keyof NewBusiness>> = {
  business: ['name', 'country', 'registrationNo', 'taxNo'],
  activities: ['activities'],
  you: ['yourName'],
  certificate: [],
  id: [],
  ask: [],
  done: [],
};
/** The paper each paper step adds. */
export const SETUP_PAPER: Partial<Record<SetupStep, 'certificate_of_incorporation' | 'representative_id'>> = {
  certificate: 'certificate_of_incorporation',
  id: 'representative_id',
};

/** What this step still needs before it moves on — only its own fields, so a step never stops on another's gap. */
export function setupGaps(step: SetupStep, form: NewBusiness): Array<keyof NewBusiness> {
  return newBusinessGaps(form).filter((g) => SETUP_FIELDS[step].includes(g));
}

/**
 * WHERE NEXT GOES, and whether the business is created on the way: leaving "you", and only while there is none yet. Back
 * from the papers to "you" and forward again moves on; it never signs up a second business.
 */
export function setupNext(step: SetupStep, created: boolean): { to: SetupStep; create: boolean } {
  const at = SETUP_STEPS.indexOf(step);
  const to = SETUP_STEPS[Math.min(at + 1, SETUP_STEPS.length - 1)];
  return { to, create: step === 'you' && !created };
}

/**
 * The widest a phone is, in CSS pixels: at or under it the sign-in and sign-up card is the whole screen and the bar
 * before signing in is pinned to its bottom. The same number as business.css's phone rules (max-width: 560px) —
 * change them together.
 */
export const PHONE_MAX = 560;

/** Where Back goes: the step before. None from the first (the screen before the wizard has its own way out) or from done. */
export function setupBack(step: SetupStep): SetupStep | null {
  const at = SETUP_STEPS.indexOf(step);
  return at <= 0 || step === 'done' ? null : SETUP_STEPS[at - 1];
}

/** What the load form still needs, as field names — the screen says each in words. */
export interface LoadForm {
  description: string;
  fromSiteId: string;
  toSiteId: string;
  weightKg: string;
  /** Inbound, reading A: delivered to another business's receiving point, by the code it found — instead of a place of its own. */
  receivingPoint?: string;
  /** The two ends are in different countries: the consignment note then needs its consignee and its packages. */
  crossing?: boolean;
  consigneeName?: string;
  consigneeAddress?: string;
  natureCode?: string;
  packaging?: string;
  packages?: string;
  unNumber?: string;
  properShippingName?: string;
  hazardClass?: string;
  declaredValue?: string;
  specialInterest?: string;
  valueCurrency?: string;
}

/** The kinds of goods that are dangerous goods, named on the note by their UN number, name, class and packing group. */
export const DANGEROUS_NATURES = ['HAZ-CHEM', 'HAZ-BIO', 'HAZ-FLAM'] as const;
export const isDangerousNature = (code: string | undefined) => (DANGEROUS_NATURES as readonly string[]).includes(code ?? '');

/**
 * 2026-11-03 — THE KINDS OF GOODS CARRIED COLD, which are asked the temperature they are kept at: fresh or frozen food, the
 * one kind the network offers only to a refrigerated or insulated truck and whose temperature the driver logs (the
 * backend's NATURE_CAPABILITY, FOP → coldChain; post-load.test.tsx holds the two together). Medicine or aid is not among
 * them: the network does not carry it cold yet, so a range given for it would be printed and kept by nobody.
 */
export const COLD_NATURES = ['FOP'] as const;
export const isColdNature = (code: string | undefined) => (COLD_NATURES as readonly string[]).includes(code ?? '');

export function loadGaps(form: LoadForm): Array<keyof LoadForm> {
  const gaps: Array<keyof LoadForm> = [];
  if (!form.description.trim()) gaps.push('description');
  if (!form.fromSiteId) gaps.push('fromSiteId');
  if (!form.toSiteId && !form.receivingPoint) gaps.push('toSiteId');
  const kg = Number(form.weightKg);
  if (!(Number.isFinite(kg) && kg >= 1)) gaps.push('weightKg');
  // THE CMR CHECK (2026-10-28): across a border the note names who receives the goods (box 2) and counts the packages
  // (box 7) — or says the goods are in bulk. A receiving point is its own consignee.
  if (form.crossing && !form.receivingPoint) {
    if (!form.consigneeName?.trim()) gaps.push('consigneeName');
    if (!form.consigneeAddress?.trim()) gaps.push('consigneeAddress');
  }
  if (form.crossing && form.packaging !== 'loose') {
    const n = Number(form.packages);
    if (!(Number.isInteger(n) && n >= 1 && n <= 500)) gaps.push('packages');
  }
  // A value declared (CMR Art. 6(2)(d)) is in a money, or it means nothing.
  if ((Number(form.declaredValue) > 0 || Number(form.specialInterest) > 0) && !form.valueCurrency) gaps.push('valueCurrency');
  // Dangerous goods by their generally recognised description (box 9): the sender's own, as on the safety data sheet.
  if (isDangerousNature(form.natureCode)) {
    if (!/^\s*(UN)?\s*\d{4}\s*$/i.test(form.unNumber ?? '')) gaps.push('unNumber');
    if (!form.properShippingName?.trim()) gaps.push('properShippingName');
    if (!form.hazardClass?.trim()) gaps.push('hazardClass');
  }
  return gaps;
}

/**
 * 2026-11-02 — WHICH SECTION OF A LOAD A NOTICE OPENS (the owner: "wire it in"). The notice says what part of the load it
 * is about (`about` on its link, backend loadLink): a problem on the road opens On the road; a seal broken, the papers,
 * where each seal and what became of it is; a claim decided, Claim. Anything else — a refusal to answer, the driver
 * saying paid or not paid, delivered, handed back — opens the Overview, where whatever waits for the business's answer is.
 */
export function loadSectionFor(about: LoadAbout | undefined): 'overview' | 'road' | 'papers' | 'claim' {
  return about === 'road' ? 'road' : about === 'seals' || about === 'clearing' ? 'papers' : about === 'claim' ? 'claim' : 'overview';
}

/**
 * WHERE A LOAD HAS GOT, as one word for its list. `posted` waiting for a carrier · `offers` carriers have named
 * prices · `taken` a carrier has it · `moving` picked up · `delivered` · `cancelled`.
 */
export type LoadStage = 'ordered' | 'posted' | 'offers' | 'taken' | 'moving' | 'delivered' | 'refused' | 'cancelled';
export function loadStage(l: { status: string; openProposals: number; pickedUpAt?: string; deliveredAt?: string; cancelledAt?: string; carrier?: unknown }): LoadStage {
  if (l.cancelledAt || l.status === 'cancelled') return 'cancelled';
  // Refused at the door, and closed once the business said where the goods go (or the 48 hours did).
  if (l.status === 'refused') return 'refused';
  if (l.deliveredAt || l.status === 'delivered') return 'delivered';
  if (l.pickedUpAt || l.status === 'in_transit') return 'moving';
  if (l.carrier || l.status === 'claimed') return 'taken';
  // P1 — with the contract carrier, waiting to be put on one of its trucks. Never on the board, never offered prices.
  if (l.status === 'ordered') return 'ordered';
  return l.openProposals > 0 ? 'offers' : 'posted';
}

/** A span of minutes as somebody says it — "40 minutes", "1 hour", "2 hours 05 minutes" — in the words the notice of it uses. */
export function spanWords(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  const h = Math.floor(m / 60);
  const hours = h === 1 ? '1 hour' : `${h} hours`;
  if (h === 0) return m === 1 ? '1 minute' : `${m} minutes`;
  return m % 60 === 0 ? hours : `${hours} ${String(m % 60).padStart(2, '0')} minutes`;
}

/**
 * A PLAN THAT MISSES THE WINDOW, as the shipper reads it: a few words for the load's row, and the whole of it on the
 * load. Nothing when the carrier's plan has it inside the window, or there is no plan. Always "about": a plan's time
 * is an estimate, and the words must not make a promise of it.
 */
export function windowMiss(o: PostedLoad['outsideWindow'], t: Translate): { row: string; full: string } | null {
  const late = o?.lateMin ? true : o?.earlyMin ? false : null;
  if (!o || late === null) return null;
  const by = spanWords(o.lateMin ?? o.earlyMin ?? 0);
  const asked = o.window ? t('business.loads.win.asked', { window: o.window }) : t('business.loads.win.askedPlain');
  return {
    row: t(late ? 'business.loads.win.late' : 'business.loads.win.early', { at: o.arrive, by }),
    full: t(late ? 'business.loads.win.lateFull' : 'business.loads.win.earlyFull', { at: o.arrive, day: o.day, by, asked }),
  };
}

/**
 * WHAT THE CARRIER'S PLAN SAYS OF A LOAD, as one thing: `late` it should have arrived and has not · `left` it is on
 * no vehicle · `outside` it is planned outside the window asked for · `planned` it is planned, in time or with no
 * window to keep. The worst comes first, because a row says one thing: a day that has gone outranks everything, then
 * an order on no vehicle, then an hour that has passed. Nothing while there is no accepted plan to speak of.
 *
 * The first two are said in the colour of something to act on. The third is said quietly and never rings: an order
 * that is going to plan needs nobody — and the same few words are where a shipper looks when somebody asks "when?".
 */
export interface PlanSays {
  state: 'late' | 'left' | 'outside' | 'planned';
  /** A few words for the load's row. */
  row: string;
  /** The whole of it, on the load itself. */
  full: string;
  /** On no vehicle by the CLOCK, not by a plan: no accepted plan said anything of it, and it is not said that one did. */
  noPlan?: true;
}

/**
 * What to do about it, said after it. Whose word it is comes first: a plan's own time is an estimate and the plan can
 * be made again — but an order the clock found on no vehicle is in no plan, and is not said to be what a plan says.
 */
export function planDo(says: PlanSays, fleet: string, t: Translate): string {
  if (says.state === 'planned') return t('business.loads.plan.estimate');
  if (says.state === 'late') return t('business.loads.late.do', { fleet });
  if (says.state === 'left') return t(says.noPlan ? 'business.loads.left.doToday' : 'business.loads.left.do', { fleet });
  return t('business.loads.win.estimate', { fleet });
}

export function planSays(l: Pick<PostedLoad, 'leftOut' | 'outsideWindow' | 'plannedAbout' | 'runningLate' | 'deliverOn'>, t: Translate): PlanSays | null {
  if (l.runningLate === 'day') return { state: 'late', row: t('business.loads.late.day', { day: l.deliverOn ?? '' }), full: t('business.loads.late.dayFull', { day: l.deliverOn ?? '' }) };
  if (l.runningLate === 'hour' && l.plannedAbout) {
    const at = l.plannedAbout.arrive;
    return { state: 'late', row: t('business.loads.late.hour', { at }), full: t('business.loads.late.hourFull', { at, day: l.plannedAbout.day }) };
  }
  if (l.leftOut) {
    const why = t(`business.loads.left.${l.leftOut.why}` as MessageKey, { day: l.leftOut.day });
    return { state: 'left', row: why, full: t('business.loads.left.full', { why }) };
  }
  // The day's work has begun and it is on no vehicle — in no plan, or off the trip it was planned on: the same thing
  // to a shipper as a plan that left it out, without a why.
  if (l.runningLate === 'unplanned') return { state: 'left', noPlan: true, row: t('business.loads.left.today'), full: t('business.loads.left.todayFull', { day: l.deliverOn ?? '' }) };
  const miss = windowMiss(l.outsideWindow, t);
  if (miss) return { state: 'outside', ...miss };
  const p = l.plannedAbout;
  if (!p) return null;
  return p.window
    ? { state: 'planned', row: t('business.loads.plan.rowIn', { at: p.arrive }), full: t('business.loads.plan.fullIn', { at: p.arrive, day: p.day, window: p.window }) }
    : { state: 'planned', row: t('business.loads.plan.row', { at: p.arrive }), full: t('business.loads.plan.full', { at: p.arrive, day: p.day }) };
}

/**
 * WHERE A HANDOVER FELL AGAINST WHAT WAS ASKED, as the shipper reads it: when it was handed over on the carrier's own
 * clock, and whether that was the day and the window asked for. "Inside your window" is said too — it is the answer
 * somebody asks for. Nothing where the carrier had no clock: no time was read, and none is made up.
 */
export interface DeliverySays {
  /** `warn` — after or before the window, or after its day · `quiet` — as asked, or with nothing to hold it against. */
  tone: 'warn' | 'quiet';
  tag?: string;
  row: string;
  full: string;
}
export function deliverySays(l: Pick<PostedLoad, 'deliveryTiming' | 'deliverOn'>, t: Translate): DeliverySays | null {
  const d = l.deliveryTiming;
  if (!d) return null;
  if (d.otherDay === 'late') return { tone: 'warn', tag: t('business.loads.done.tagDay'), row: t('business.loads.done.dayLate', { day: d.day, ordered: l.deliverOn ?? '' }), full: t('business.loads.done.dayLateFull', { at: d.at, day: d.day, ordered: l.deliverOn ?? '' }) };
  if (d.otherDay === 'early') return { tone: 'quiet', row: t('business.loads.done.dayEarly', { day: d.day }), full: t('business.loads.done.dayEarlyFull', { at: d.at, day: d.day, ordered: l.deliverOn ?? '' }) };
  if (d.window && d.lateMin) return { tone: 'warn', tag: t('business.loads.done.tagAfter'), row: t('business.loads.done.after', { at: d.at, by: spanWords(d.lateMin) }), full: t('business.loads.done.afterFull', { at: d.at, by: spanWords(d.lateMin), window: d.window }) };
  if (d.window && d.earlyMin) return { tone: 'warn', tag: t('business.loads.done.tagBefore'), row: t('business.loads.done.before', { at: d.at, by: spanWords(d.earlyMin) }), full: t('business.loads.done.beforeFull', { at: d.at, by: spanWords(d.earlyMin), window: d.window }) };
  if (d.window) return { tone: 'quiet', row: t('business.loads.done.inside', { at: d.at }), full: t('business.loads.done.insideFull', { at: d.at, window: d.window }) };
  return { tone: 'quiet', row: t('business.loads.done.at', { at: d.at }), full: t('business.loads.done.atFull', { at: d.at }) };
}

/**
 * ROUND 14 — WHERE IT IS ON THE ROAD, as its driver said it: crossing a border, where it has got to and when it is
 * expected; otherwise the last place said (a hub). Nothing while it is not on the road: delivered, its steps are in the
 * detail, not the row.
 */
export interface RoadSays {
  row: string;
  /** The wait it is allowed at the border and what that rests on, while there is still one to wait. */
  wait?: string;
  expected?: string;
  /** Round 21 — the pace the expectation rests on. */
  drive?: string;
}
export function roadSays(l: Pick<PostedLoad, 'status' | 'passages' | 'crossing' | 'arrival'>, t: Translate, when: When): RoadSays | null {
  if (l.status !== 'in_transit') return null;
  const last = l.passages?.[l.passages.length - 1];
  if (l.crossing) {
    const c = crossingWords(l.crossing, t, when);
    // Across, a step said after the clearing (a hub on the far side) is where it is now.
    const later = l.crossing.state === 'cleared' && last && last.kind !== 'cleared_border' && l.crossing.clearedAt && last.at >= l.crossing.clearedAt;
    return { row: later ? passageWords(last, t, when) : c.where, ...(c.wait ? { wait: c.wait } : {}), ...(c.expected ? { expected: c.expected } : {}), ...(c.drive ? { drive: c.drive } : {}) };
  }
  // Round 26 — in one country: where its driver last said it is, if anywhere, and when it is expected.
  if (l.arrival) {
    const a = arrivalWords(l.arrival, t, when);
    return { row: last ? passageWords(last, t, when) : '', expected: a.expected, drive: a.drive };
  }
  return last ? { row: passageWords(last, t, when) } : null;
}

/** P1 — the day after `now`, as YYYY-MM-DD in the reader's own calendar: next-day delivery is the ordinary order. */
export function nextDay(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** P1 — the contracts a load can be ordered under: standing, and open on the day it must arrive. */
export function orderableContracts(items: CarriageContract[], deliverOn: string): CarriageContract[] {
  return items.filter((c) => c.status === 'active' && (!c.startsOn || deliverOn >= c.startsOn) && (!c.endsOn || deliverOn <= c.endsOn));
}

/** P1 — a contract's period in words. */
export function contractPeriod(c: Pick<CarriageContract, 'startsOn' | 'endsOn'>, t: Translate): string {
  if (c.startsOn && c.endsOn) return t('business.contracts.period', { from: c.startsOn, to: c.endsOn });
  if (c.startsOn) return t('business.contracts.from', { from: c.startsOn });
  if (c.endsOn) return t('business.contracts.until', { to: c.endsOn });
  return t('business.contracts.openEnded');
}

/** At least nine digits, the server's own test of a plausible number. */
export function phoneReady(phone: string): boolean {
  return phone.replace(/\D/g, '').length >= 9;
}

export function digitsReady(value: string, length: number): boolean {
  return new RegExp(`^\\d{${length}}$`).test(value);
}

export const ACTIVITIES: BusinessActivity[] = ['shipper', 'importer', 'expeditor', 'clearing_agent', 'depot', 'receiver'];
export const ROLES: MemberRole[] = ['owner', 'booker', 'finance', 'viewer'];

/**
 * WHAT A LOAD SHOWS OF ITS KEPT NOTE.
 *
 * `kept` — a copy is in the archive: the whole file can be taken, and links to it made · `not_yet` — a carrier has
 * the load but has not taken the goods over, so nothing is kept yet, and the load says so rather than showing an
 * empty place · `none` — nothing to say: no carrier yet, or it ended before any goods moved.
 *
 * From what the SERVER says is kept (`noteId`), never worked out from the stage: a stage is this screen's reading
 * of the load, and a note is kept or it is not.
 */
export type NoteKept = 'kept' | 'not_yet' | 'none';

export function noteKept(row: { noteId?: string }, stage: LoadStage): NoteKept {
  if (row.noteId) return 'kept';
  return stage === 'taken' ? 'not_yet' : 'none';
}

/** How many links to a note work right now, as the tag beside the heading says it. Quiet when none does. */
export function linksTag(live: number, t: Translate): { tone: 'info' | 'quiet'; label: string } {
  if (live <= 0) return { tone: 'quiet', label: t('business.note.liveNone') };
  return { tone: 'info', label: t('business.note.live', { n: live }) };
}
