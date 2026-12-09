import { unionBetween } from '../../foundation/countries/customs-union';
import { ruleMarksOf, ruleNumber, ruleState, type NationalRuleId, type RuleMark } from '../../foundation/national-rules/national-rules';
import { countryName, day as dayShown, listOf, number, orList, said, sayEnglish, type Said, type SayValue } from './notice-words/say';
import { refused } from './notice-words/refuse';

/**
 * 2026-11-23 — THE CODES ROMANIA AND BULGARIA FOLLOW GOODS BY (the owner, from a driver's point of view: "include dedicated fields
 * for both Romanian UIT and Bulgarian UTN codes"; "a mandatory field … forces the sender to enter the code before you accept or load
 * the freight"; "ideally with a checkbox for 'Sender declares goods exempt'").
 *
 * As the rules read when this was built (what is the lawyer's is in legal.html, L71–L73):
 * - ROMANIA, RO e-Transport (OUG 41/2022; ANAF's guide of 2025): a road vehicle of 2.5 t or more carrying a consignment of more than
 *   500 kg gross, or worth more than RON 10,000. It is declared by a party IN Romania (the buyer of goods arriving, the supplier of
 *   goods leaving, the importer or exporter, a warehouse unloading goods in transit), who passes the UIT code to the carrier before
 *   the vehicle reaches the Romanian border or sets off. The code lasts 5 calendar days from the declared start, 15 for goods a
 *   Romanian buyer acquires from another EU country. Goods only passing through Romania name nobody to declare: a load is asked a UIT
 *   only where it is taken over or delivered in Romania. Excise goods moving under an e-AD are outside it.
 * - BULGARIA, goods with high fiscal risk (Tax and Social Insurance Procedure Code art. 127i; Ordinance H-5/2023): goods on the
 *   Minister of Finance's list carried by a vehicle over 3.5 t, declared in advance by the Bulgarian buyer (goods arriving) or the
 *   seller (goods leaving, or moving within Bulgaria), who gets a unique transport number (UTN), valid 14 days, for the driver to show.
 *
 * So a load taken over or delivered in either country carries its code, or the sender's word, kept with its time, that none is
 * needed and why. Either way it is on the consignment note (box 13) and the driver's card; a code past its last day stops the
 * taking over until the sender gives a new one. Neither code's form is published, so a code is letters and digits, nothing more.
 */
export type FiscalCountry = 'RO' | 'BG';
export const FISCAL_COUNTRIES: readonly FiscalCountry[] = ['RO', 'BG'];
/** Romania: no consignment over 500 kg gross or RON 10,000; or excise goods moving under an e-AD (EMCS). */
export const RO_EXEMPTIONS = ['thresholds', 'excise'] as const;
/** Bulgaria: none of the goods is on the Minister of Finance's list of goods with high fiscal risk. */
export const BG_EXEMPTIONS = ['not-listed'] as const;
export type FiscalExemption = (typeof RO_EXEMPTIONS)[number] | (typeof BG_EXEMPTIONS)[number];
export const FISCAL_EXEMPTIONS: readonly FiscalExemption[] = [...RO_EXEMPTIONS, ...BG_EXEMPTIONS];

/** What each country's code is called, in which system, how many days it lasts, and in which time zone its days are counted. */
export const FISCAL_RULES: Record<FiscalCountry, { kind: 'UIT' | 'UTN'; country: string; system: string; days: number; acquisitionDays?: number; timeZone: string; exemptions: readonly FiscalExemption[] }> = {
  RO: { kind: 'UIT', country: 'Romania', system: 'RO e-Transport', days: 5, acquisitionDays: 15, timeZone: 'Europe/Bucharest', exemptions: RO_EXEMPTIONS },
  BG: { kind: 'UTN', country: 'Bulgaria', system: 'goods with high fiscal risk', days: 14, timeZone: 'Europe/Sofia', exemptions: BG_EXEMPTIONS },
};

/**
 * 2026-11-30 — each country's code is a NATIONAL RULE of the register (foundation/national-rules): staff of that country
 * may set it to warn only (asked, never refused) or on hold (not asked), and its days follow the law without a release.
 * Everything below asks the register at these three points and nowhere else.
 */
export const FISCAL_RULE_OF: Record<FiscalCountry, NationalRuleId> = { RO: 'ro-uit', BG: 'bg-utn' };
/** Refused without it: the rule is enforced. */
const strict = (c: FiscalCountry, now: number): boolean => ruleState(FISCAL_RULE_OF[c], now) === 'enforced';
/** Asked at all: enforced, or asked without refusing. */
const askedNow = (c: FiscalCountry, now: number): boolean => ruleState(FISCAL_RULE_OF[c], now) !== 'hold';

/** The marks a load keeps of the codes' rules that were not enforced when it was accepted — on its note, so nobody reads a slip into a missing code. */
export function fiscalRuleMarks(pickupCountry: string | undefined, destCountry: string | undefined, now: number): RuleMark[] {
  const ends = new Set([pickupCountry?.trim().toUpperCase(), destCountry?.trim().toUpperCase()]);
  return ruleMarksOf(FISCAL_COUNTRIES.filter((c) => ends.has(c)).map((c) => FISCAL_RULE_OF[c]), now);
}

/** A mark as box 13 of the consignment note says it. */
export function ruleMarkLines(marks: readonly RuleMark[] | undefined, when: (iso: string) => string): string[] {
  return (marks ?? []).flatMap((m) => {
    const country = FISCAL_COUNTRIES.find((c) => FISCAL_RULE_OF[c] === m.rule);
    if (!country) return [];
    const rule = FISCAL_RULES[country];
    return [
      m.state === 'hold'
        ? `${rule.country}, ${rule.system}: SeeBuyGet had this rule on hold when the load was accepted (${when(m.at)}); no ${rule.kind} code was asked`
        : `${rule.country}, ${rule.system}: SeeBuyGet only warned for this rule when the load was accepted (${when(m.at)}); a missing or unreadable ${rule.kind} code was let through`,
    ];
  });
}

/** Romania's weight above which a consignment is declared (gross), whatever it is worth: a number of the rule (2026-11-30). */
export const roThresholdKg = (): number => ruleNumber('ro-uit', 'weightKg');
/** …and its value, in lei, above which it is declared whatever it weighs (2026-11-24). */
export const roThresholdRon = (): number => ruleNumber('ro-uit', 'valueRon');

/** What a sender gives for one country: the code and the day it counts from, or why none is needed. */
export interface FiscalCodeInput {
  code?: string;
  /** Romania: the day the transport was declared to start; Bulgaria: the day the UTN was issued. YYYY-MM-DD. */
  from?: string;
  exempt?: string;
}
/** `indemnity`: the sender certifies its codes, or its reasons for none, are accurate (CMR art. 7 and 11; 2026-11-24). */
export type FiscalCodesInput = Partial<Record<'ro' | 'bg', FiscalCodeInput>> & { indemnity?: boolean };

/** The sender's certification, kept with when and by whom it was given. */
export interface FiscalIndemnity {
  at: string;
  by?: string;
}

/** Whether a load went with codes only, or with any reason for none the sender gave (the owner's brief, 2026-11-24). */
export type FiscalCompliance = 'declared_with_codes' | 'exempt_declared_by_sender';

/** One country's code on a load, or the sender's word that none is needed: kept with when it was said and by whom. */
export interface FiscalCode {
  country: FiscalCountry;
  kind: 'UIT' | 'UTN';
  code?: string;
  from?: string;
  /** The last calendar day the code may be used, in that country's time. */
  validThrough?: string;
  exempt?: FiscalExemption;
  saidAt: string;
  saidBy?: string;
}

const keyOf = (c: FiscalCountry): 'ro' | 'bg' => (c === 'RO' ? 'ro' : 'bg');
const DAY = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The countries whose code a load is asked NOW: where it is taken over or delivered, never where it only passes — and not a
 * country whose rule staff put on hold (2026-11-30).
 */
export function fiscalCountriesOf(pickupCountry?: string, destCountry?: string, now: number = Date.now()): FiscalCountry[] {
  const ends = new Set([pickupCountry?.trim().toUpperCase(), destCountry?.trim().toUpperCase()]);
  return FISCAL_COUNTRIES.filter((c) => ends.has(c) && askedNow(c, now));
}

/** The calendar day it is now in a time zone, YYYY-MM-DD. */
export function dayIn(timeZone: string, now: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}

/** `days` calendar days counted from `from`, the first included: the last of them. */
export function lastDayOf(from: string, days: number): string {
  return new Date(Date.parse(`${from}T00:00:00Z`) + (days - 1) * DAY).toISOString().slice(0, 10);
}

/** How many days a code lasts on this load: Romania's 15 for goods a Romanian buyer acquires from another EU country. */
function daysFor(country: FiscalCountry, load: { pickupCountry?: string; destCountry?: string }): number {
  const rule = FISCAL_RULES[country];
  const acquisition = country === 'RO' && load.destCountry?.toUpperCase() === 'RO' && unionBetween(load.pickupCountry, 'RO') === 'EU';
  // The days as staff set them where the law changed them, else as written (national-rules.ts).
  return acquisition && rule.acquisitionDays ? ruleNumber('ro-uit', 'acquisitionDays') : ruleNumber(FISCAL_RULE_OF[country], 'days');
}

/** A country's name, said in the reader's language. */
function countryOf(c: FiscalCountry): SayValue {
  return countryName(FISCAL_RULES[c].country, c);
}

/** The system a country's code is kept in: a name as it is, or words said in the reader's language. */
function systemOf(c: FiscalCountry): SayValue {
  return c === 'BG' ? said('refuse.fiscalCodes.system.bg') : FISCAL_RULES[c].system;
}

function asked(countries: FiscalCountry[]): Said {
  const words = countries.map((c) => said('refuse.fiscalCodes.askedCode', { country: countryOf(c), kind: FISCAL_RULES[c].kind, system: systemOf(c) }));
  return said('refuse.fiscalCodes.aLoadTakenOverOrDelivered', { countries: orList(countries.map((c) => countryOf(c))), codes: listOf(words, ' and ') });
}

/**
 * The codes a load carries, from what its sender gave: refused, in words, where a country it is taken over or delivered in is
 * missing (unless `requireAll` is false: a company's system before the rule refuses it), where a code and a "none needed" are both
 * given, where a code is not letters and digits, has no day, or has run out, and where Romania's weight threshold is passed but
 * the sender says it is not.
 */
export function fiscalCodesFor(input: FiscalCodesInput | undefined, load: FiscalLoad, stated: { now: number; by?: string }, requireAll: boolean | (() => boolean) = true): FiscalCode[] {
  const countries = fiscalCountriesOf(load.pickupCountry, load.destCountry, stated.now);
  const given = (c: FiscalCountry) => {
    const v = input?.[keyOf(c)];
    return v && (v.code?.trim() || v.exempt?.trim()) ? v : undefined;
  };
  // A rule that only warns asks, and refuses nothing: a missing code is let through, and so is one that does not read.
  const missing = countries.filter((c) => !given(c) && strict(c, stated.now));
  // Asked only when something is missing, so a company's system is warned of a rule only where it would refuse this call.
  if (missing.length && (typeof requireAll === 'function' ? requireAll() : requireAll)) throw refused('FIELD_REQUIRED', asked(missing), { field: 'fiscalCodes', countries: missing.join(',') });
  return countries
    .filter((c) => given(c))
    .flatMap((c) => {
      if (strict(c, stated.now)) return [oneCode(c, given(c)!, load, stated)];
      try {
        return [oneCode(c, given(c)!, load, stated)];
      } catch {
        return [];
      }
    });
}

/** The load a code is asked of: its two countries, its weight, and its declared value in lei where it has one. */
export interface FiscalLoad {
  pickupCountry?: string;
  destCountry?: string;
  weightKg: number;
  valueRon?: number;
}

function oneCode(country: FiscalCountry, v: FiscalCodeInput, load: FiscalLoad, stated: { now: number; by?: string }): FiscalCode {
  const rule = FISCAL_RULES[country];
  const field = `fiscalCodes.${keyOf(country)}`;
  const code = (v.code ?? '').replace(/[\s.-]/g, '').toUpperCase();
  const exempt = v.exempt?.trim();
  const base = { country, kind: rule.kind, saidAt: new Date(stated.now).toISOString(), ...(stated.by ? { saidBy: stated.by.slice(0, 80) } : {}) };
  if (code && exempt) throw refused('VALIDATION_FAILED', said('refuse.fiscalCodes.giveTheCodeOrSay', { country: countryOf(country), kind: rule.kind }), { field });
  if (exempt) {
    if (!(rule.exemptions as readonly string[]).includes(exempt)) throw refused('VALIDATION_FAILED', said('refuse.fiscalCodes.whyNoCodeIsNeededIs', { country: countryOf(country), kind: rule.kind, exemptions: listOf(rule.exemptions) }), { field });
    if (exempt === 'thresholds' && load.weightKg > roThresholdKg()) {
      throw refused('VALIDATION_FAILED', said('refuse.fiscalCodes.thisLoadWeighsKgOver', { weightKg: load.weightKg, RO_THRESHOLD_KG: roThresholdKg() }), { field });
    }
    if (exempt === 'thresholds' && load.valueRon !== undefined && load.valueRon > roThresholdRon()) {
      throw refused('VALIDATION_FAILED', said('refuse.fiscalCodes.thisLoadIsWorthAboutRon', { ron: number(Math.round(load.valueRon).toLocaleString('en-GB'), Math.round(load.valueRon)), limit: number(roThresholdRon().toLocaleString('en-GB'), roThresholdRon()) }), { field });
    }
    return { ...base, exempt: exempt as FiscalExemption };
  }
  if (!/^[\p{L}\p{N}]{6,40}$/u.test(code)) throw refused('VALIDATION_FAILED', said('refuse.fiscalCodes.aCodeIs6To', { country: countryOf(country), kind: rule.kind }), { field });
  const from = v.from?.trim() ?? '';
  // A day that is in the calendar: 31 November is not read as 1 December.
  const real = DATE.test(from) && !Number.isNaN(Date.parse(`${from}T00:00:00Z`)) && new Date(`${from}T00:00:00Z`).toISOString().slice(0, 10) === from;
  if (!real) {
    throw refused('FIELD_REQUIRED', said(country === 'RO' ? 'refuse.fiscalCodes.giveTheDayTheTransportWas' : 'refuse.fiscalCodes.giveTheDayTheUtnWas'), { field });
  }
  const validThrough = lastDayOf(from, daysFor(country, load));
  if (dayIn(rule.timeZone, stated.now) > validThrough) throw refused('VALIDATION_FAILED', said('refuse.fiscalCodes.thisCodeRanOutOn', { kind: rule.kind, validThrough: dayShown(validThrough, validThrough) }), { field });
  return { ...base, code, from, validThrough };
}

/** Whose turn it is with a code that has run out: why the goods are not taken over, in words; nothing where every code holds. */
export function fiscalPickupRefusal(codes: readonly FiscalCode[] | undefined, now: number): string | undefined {
  const s = fiscalPickupRefusalSaid(codes, now);
  return s ? sayEnglish(s) : undefined;
}

/** 2026-11-29 — the same, as a phrase: the app is told it in its language, the day written its way. */
export function fiscalPickupRefusalSaid(codes: readonly FiscalCode[] | undefined, now: number): Said | undefined {
  for (const c of codes ?? []) {
    // A code past its day stops the taking over only while its rule is enforced.
    if (!c.validThrough || !strict(c.country, now)) continue;
    const rule = FISCAL_RULES[c.country];
    if (dayIn(rule.timeZone, now) > c.validThrough) return said('refuse.load.fiscalCodeRanOut', { kind: rule.kind, code: c.code, country: countryOf(c.country), system: systemOf(c.country), validThrough: dayShown(c.validThrough, c.validThrough) });
  }
  return undefined;
}

/**
 * The sender's certification that its codes, or its reasons for none, are accurate (the owner, 2026-11-24: "a required tick";
 * CMR art. 7 and 11, the sender answers for its particulars). Asked wherever a load carries a code or a reason; refused without
 * it unless `require` is false (a company's system before the rule refuses it).
 */
export function fiscalIndemnityFor(input: FiscalCodesInput | undefined, codes: readonly FiscalCode[], stated: { now: number; by?: string }, require: boolean | (() => boolean) = true): FiscalIndemnity | undefined {
  if (!codes.length) return undefined;
  if (input?.indemnity === true) return { at: new Date(stated.now).toISOString(), ...(stated.by ? { by: stated.by.slice(0, 80) } : {}) };
  if (typeof require === 'function' ? require() : require) throw refused('FIELD_REQUIRED', said('refuse.fiscalCodes.certifyThatTheCodesOr'), { field: 'fiscalCodes.indemnity' });
  return undefined;
}

/**
 * 2026-12-09 — S7, ONLY THE SENDER GIVES ITS WORD (the owner: "refuse staff as recommended. Only a sender can declare what's on
 * their CMR with a driver carrying the note"; CMR art. 7 and 11: the sender answers for the particulars it gives). Its
 * certification, and a reason it gives why no code is needed, are the sender's own, from its own sign-in: SeeBuyGet staff giving
 * either are refused, by name, before anything is worked out or written. A code staff type is a reference, kept; a load staff make
 * with one goes without the word and waits for it (`fiscalWordAwaited`, asked at the taking over).
 */
export function refuseStaffWord(input: FiscalCodesInput | undefined, actor: { role?: string } | undefined, goodsWord?: boolean): void {
  if (actor?.role !== 'operator') return;
  // 2026-12-09 — and the word that a load to another EU country holds no alcohol, tobacco, medicines or weapons (BG-2): said either way.
  if (goodsWord !== undefined) throw refused('FORBIDDEN', said('refuse.fiscalCodes.theSenderGivesItsOwnWord'), { field: 'noGoodsWithOwnRules' });
  if (!input) return;
  const reason = FISCAL_COUNTRIES.some((c) => Boolean(input[keyOf(c)]?.exempt?.trim()));
  if (input.indemnity === true || reason) throw refused('FORBIDDEN', said('refuse.fiscalCodes.theSenderGivesItsOwnWord'), { field: input.indemnity === true ? 'fiscalCodes.indemnity' : 'fiscalCodes' });
}

/** S7 — a load made without its sender's word, and not given it since: not taken over until the sender gives it. */
export function fiscalWordPending(f: { fiscalWordAwaited?: boolean; fiscalIndemnity?: FiscalIndemnity; fiscalCodes?: readonly FiscalCode[] }): boolean {
  return Boolean(f.fiscalWordAwaited && f.fiscalCodes?.length && !f.fiscalIndemnity);
}

/** Codes only, or any reason for none the sender gave; nothing for a load asked none. */
export function fiscalComplianceOf(codes: readonly FiscalCode[] | undefined): FiscalCompliance | undefined {
  if (!codes?.length) return undefined;
  return codes.every((c) => c.code) ? 'declared_with_codes' : 'exempt_declared_by_sender';
}

/** The minutes a time zone is ahead of UTC at a moment. */
function offsetMinutes(timeZone: string, at: number): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(at / 1000) * 1000) / 60_000);
}

/** The moment a code stops: the last millisecond of its last day, in its country's time; nothing for a reason without a code. */
export function expiresAtOf(c: Pick<FiscalCode, 'country' | 'validThrough'>): string | undefined {
  if (!c.validThrough) return undefined;
  const timeZone = FISCAL_RULES[c.country].timeZone;
  const midnight = Date.parse(`${c.validThrough}T00:00:00Z`) + DAY;
  // Its next midnight there, asked twice: once at the guess, once at the answer, so a change of clocks that night is counted.
  const first = midnight - offsetMinutes(timeZone, midnight) * 60_000;
  const at = midnight - offsetMinutes(timeZone, first) * 60_000;
  return new Date(at - 1).toISOString();
}

/** A code's state as a reader sees it: still good, running out within 24 hours, or run out. */
export type FiscalCodeStatus = 'valid' | 'expiring_soon' | 'expired';
export function fiscalStatusOf(c: Pick<FiscalCode, 'country' | 'validThrough'>, now: number): FiscalCodeStatus | undefined {
  const end = expiresAtOf(c);
  if (!end) return undefined;
  const left = Date.parse(end) - now;
  return left < 0 ? 'expired' : left < DAY ? 'expiring_soon' : 'valid';
}

/**
 * Each code as box 13 of the consignment note says it, and the sender's certification. `when` writes a moment as the note does.
 * 2026-12-09 — S7: the certification names only who gave it, the sender's own person; a load made without it says it waits for it.
 */
export function fiscalNoteLines(codes: readonly FiscalCode[] | undefined, when: (iso: string) => string, indemnity?: FiscalIndemnity, awaited?: boolean): string[] {
  const lines = (codes ?? []).map((c) => {
    const rule = FISCAL_RULES[c.country];
    const head = `${rule.country}, ${rule.system}`;
    if (c.code) return `${head}: ${rule.kind} ${c.code}, valid through ${c.validThrough}`;
    const why =
      c.exempt === 'thresholds' ? `no consignment weighs over ${roThresholdKg()} kg gross or is worth over RON ${roThresholdRon().toLocaleString('en-GB')}`
      : c.exempt === 'excise' ? 'the goods are excise goods moving under an electronic administrative document (e-AD)'
      : 'none of the goods is on the Minister of Finance’s list of goods with high fiscal risk';
    return `${head}: no ${rule.kind} code; the sender says ${why} (${when(c.saidAt)})`;
  });
  if (lines.length && indemnity) lines.push(`The sender certifies that these codes, or its reasons for none, are accurate, and answers for them (CMR articles 7 and 11): ${indemnity.by ?? 'the sender'}, ${when(indemnity.at)}`);
  else if (lines.length && awaited) lines.push('Waits for the sender’s word: the sender has not yet certified these codes, and the goods are not taken over until it does, in its own name (CMR articles 7 and 11)');
  return lines;
}

/** For the driver's and the sender's card: each code, when it stops, and whether it is still good, running out, or run out. */
export function fiscalCardOf(codes: readonly FiscalCode[] | undefined, now: number): Array<{ country: FiscalCountry; kind: 'UIT' | 'UTN'; code?: string; validThrough?: string; expiresAt?: string; status?: FiscalCodeStatus; exempt?: FiscalExemption }> {
  return (codes ?? []).map((c) => {
    const status = fiscalStatusOf(c, now);
    return { country: c.country, kind: c.kind, ...(c.code ? { code: c.code, validThrough: c.validThrough, expiresAt: expiresAtOf(c), status } : {}), ...(c.exempt ? { exempt: c.exempt } : {}) };
  });
}

/** The codes whose end is within a day, or already past, that their load's people have not been told of: by their key. */
export function fiscalKey(c: Pick<FiscalCode, 'country' | 'code'>): string {
  return `${c.country}:${c.code ?? ''}`;
}
export function fiscalCodesDue(codes: readonly FiscalCode[] | undefined, told: readonly string[] | undefined, now: number): FiscalCode[] {
  return (codes ?? []).filter((c) => {
    const end = expiresAtOf(c);
    // Nobody is told a code is running out while its rule is on hold.
    return askedNow(c.country, now) && end !== undefined && Date.parse(end) - now < DAY && !(told ?? []).includes(fiscalKey(c));
  });
}
