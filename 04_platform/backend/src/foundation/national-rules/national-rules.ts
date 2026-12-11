/**
 * 2026-11-30 — THE REGISTER OF NATIONAL RULES (the owner: "all additional regulations that are country specific should not
 * interfere with the rest of the code that is general and makes our operations work. When regulations change we should be
 * able to 'On Hold' the regulation via the country staff console").
 *
 * A rule one country's law asks for is NAMED here, and the code that follows it asks this register, at one point, whether
 * the rule is in force now. The general flow never knows a regulation by name: it works with the rule and without it.
 *
 * A rule is in one of three states:
 * - `enforced` — asked, and refused without it. The state of every rule nobody touched.
 * - `warn`     — asked, never refused: what is given is kept, what is missing or wrong is let through.
 * - `hold`     — not asked at all.
 * Not every rule can be in each: a rule says which (`can`). A rule that can be in neither is changed in a release, never
 * held (a tax rate). Rules that hold in every country — dangerous goods, prohibited goods, EU cabotage — are not national
 * and are not here.
 *
 * A hold is a bridge, not the fix: it carries a reason, a source and a review day, lapses if a second person does not
 * confirm it, and ends on its review day unless said again (national-rule.service.ts). The numbers a regulator changes
 * (how many days a code lasts) are settings of the rule, changed without a release.
 *
 * This file is pure: the tables, and a reader the service gives. With no service (a unit test of a rule's own file) every
 * rule is enforced with its numbers as written here.
 */
export type RuleState = 'enforced' | 'warn' | 'hold';
export type HeldState = Exclude<RuleState, 'enforced'>;

export interface RuleNumber {
  /** As the law reads today. */
  value: number;
  min: number;
  max: number;
  unit: 'days' | 'minutes' | 'kg' | 'RON';
}

export interface NationalRule {
  id: string;
  /** The one country whose law it is (ISO code). */
  country: string;
  /** Who enforces it there, named as it is named. */
  authority: string;
  /** Where it is written, as a reader would look it up. */
  law: string;
  /** The states staff may put it in besides enforced; none = changed in a release, never held. */
  can: readonly HeldState[];
  numbers?: Readonly<Record<string, RuleNumber>>;
  /** 2026-12-11 — the authority's own public list, where it keeps one online: what staff check a record against. */
  list?: string;
}

export const NATIONAL_RULES = [
  {
    id: 'bg-utn',
    country: 'BG',
    authority: 'National Revenue Agency',
    law: 'Tax and Social Insurance Procedure Code art. 127i; Ordinance H-5/2023',
    can: ['warn', 'hold'],
    numbers: { days: { value: 14, min: 1, max: 60, unit: 'days' } },
  },
  {
    id: 'ro-uit',
    country: 'RO',
    authority: 'ANAF',
    law: 'OUG 41/2022 (RO e-Transport)',
    can: ['warn', 'hold'],
    numbers: {
      days: { value: 5, min: 1, max: 60, unit: 'days' },
      acquisitionDays: { value: 15, min: 1, max: 60, unit: 'days' },
      // A consignment heavier than this (gross), or worth more than that, is declared whatever the other says.
      weightKg: { value: 500, min: 1, max: 100_000, unit: 'kg' },
      valueRon: { value: 10_000, min: 1, max: 10_000_000, unit: 'RON' },
    },
  },
  {
    id: 'ro-gps-watch',
    country: 'RO',
    authority: 'ANAF',
    law: 'OUG 41/2022 (RO e-Transport), vehicle positions',
    can: ['hold'],
    numbers: { silenceMinutes: { value: 15, min: 2, max: 120, unit: 'minutes' } },
  },
  {
    id: 'ke-etims',
    country: 'KE',
    authority: 'Kenya Revenue Authority',
    law: 'Tax Procedures Act (eTIMS)',
    can: ['hold'],
  },
  // The number a business gives so its tax invoices carry it: asked in that country's shape.
  { id: 'ke-buyer-tax-number', country: 'KE', authority: 'Kenya Revenue Authority', law: 'The KRA PIN of a buyer on its tax invoices', can: ['warn', 'hold'] },
  // The manifest at Moyale, by the country the load leaves: each direction is asked by its own rule.
  { id: 'ke-border-manifest', country: 'KE', authority: 'Kenya Revenue Authority', law: 'Customs at the Moyale One-Stop Border Post, loads from Kenya to Ethiopia', can: ['warn', 'hold'] },
  { id: 'et-border-manifest', country: 'ET', authority: 'Ethiopian Customs Commission', law: 'Customs at the Moyale One-Stop Border Post, loads from Ethiopia to Kenya', can: ['warn', 'hold'] },
  // A scale used for trade carries the inspector's stamp with a date.
  { id: 'ke-scale-stamp', country: 'KE', authority: 'Department of Weights and Measures', law: 'Weights and Measures Act (Cap 513)', can: ['hold'] },
  // A trailer with a plate of its own shows its registration card.
  { id: 'ke-trailer-plate', country: 'KE', authority: 'National Transport and Safety Authority', law: 'A trailer carries its own registration', can: ['hold'] },
  { id: 'nl-trailer-plate', country: 'NL', authority: 'RDW', law: 'A trailer over 750 kg carries its own registration', can: ['hold'] },
  // Which driving licence covers a van and its trailer: road safety, never set aside.
  { id: 'nl-trailer-licence', country: 'NL', authority: 'RDW', law: 'Driving licence B, B with code 96, or BE for a trailer over 750 kg', can: [] },
  { id: 'ug-trailer-licence', country: 'UG', authority: 'Ministry of Works and Transport', law: 'Driving licence BE for a trailer over 750 kg', can: [] },
  {
    id: 'nl-fee-vat',
    country: 'NL',
    authority: 'Belastingdienst',
    law: 'Wet op de omzetbelasting 1968',
    can: [],
  },
  // 2026-12-05 — a company uses the citizen service number only where a law prescribes it: never typed, read or kept
  // here, and never set aside (holding it would let a BSN in). The rule's own file: modules/pudo/id-numbers.ts.
  { id: 'nl-no-bsn', country: 'NL', authority: 'Autoriteit Persoonsgegevens', law: 'UAVG art. 46: the citizen service number (BSN) only where a law prescribes it', can: [] },
  // 2026-12-11 — only a licensed or admitted party clears goods for another: a new appointment of a clearing agent there needs
  // its licence checked against the authority's list (the clearing-agent plan, part 3; the rule's own file:
  // modules/pudo/clearing-licence.service.ts). Bulgaria and Romania have none until the lawyer answers L87.
  {
    id: 'ke-clearing-licence',
    country: 'KE',
    authority: 'Kenya Revenue Authority',
    law: 'EAC Customs Management Act 2004: customs agents licensed yearly by the Commissioner',
    can: ['warn', 'hold'],
    list: 'https://www.kra.go.ke/tax-experts/about-tax-experts/about-tax-experts/customs-tax-agents',
  },
  { id: 'ug-clearing-licence', country: 'UG', authority: 'Uganda Revenue Authority', law: 'EAC Customs Management Act 2004: customs agents licensed yearly by the Commissioner', can: ['warn', 'hold'], list: 'https://ura.go.ug/en/choose-agents/licensed-import-export-tax-agents/' },
  {
    id: 'tz-clearing-licence',
    country: 'TZ',
    authority: 'Tanzania Revenue Authority',
    law: 'EAC Customs Management Act 2004: customs agents licensed yearly by the Commissioner',
    can: ['warn', 'hold'],
    list: 'https://www.tra.go.tz/index.php/clearing-forwading-agents',
  },
  // Ethiopia publishes no list online: the Commission gives it on request, and a check names the letter or reference.
  { id: 'et-clearing-licence', country: 'ET', authority: 'Ethiopian Customs Commission', law: 'Customs Proclamation 859/2014: customs agents licensed by the Commission', can: ['warn', 'hold'] },
  {
    id: 'nl-customs-representative',
    country: 'NL',
    authority: 'Douane',
    law: 'Union Customs Code art. 18–19: a customs representative established in the EU and registered for customs (EORI)',
    can: ['warn', 'hold'],
    list: 'https://ec.europa.eu/taxation_customs/dds2/eos/eori_validation.jsp',
  },
] as const satisfies readonly NationalRule[];

export type NationalRuleId = (typeof NATIONAL_RULES)[number]['id'];

export function nationalRule(id: string): NationalRule {
  const rule = (NATIONAL_RULES as readonly NationalRule[]).find((r) => r.id === id);
  // A rule's own code names its rule: a name nobody wrote here is a slip in the code, said at once.
  if (!rule) throw new Error(`No national rule is named "${id}" (national-rules.ts)`);
  return rule;
}

/** What the register is asked: given by the service that keeps the states (national-rule.service.ts). */
export interface RuleBook {
  stateOf(id: string, now: number): RuleState;
  numberOf(id: string, key: string): number | undefined;
}

let book: RuleBook | undefined;

/** The service gives its reader when it starts; `undefined` takes it away (a test). */
export function useRuleBook(next: RuleBook | undefined): void {
  book = next;
}

/** The state a national rule is in now. */
export function ruleState(id: NationalRuleId, now: number = Date.now()): RuleState {
  nationalRule(id);
  return book?.stateOf(id, now) ?? 'enforced';
}

/** Whether the rule is asked at all: enforced, or asked without refusing. */
export function ruleAsked(id: NationalRuleId, now: number = Date.now()): boolean {
  return ruleState(id, now) !== 'hold';
}

/** One of a rule's numbers: as staff set it, else as the law reads here. */
export function ruleNumber(id: NationalRuleId, key: string): number {
  const written = nationalRule(id).numbers?.[key];
  if (!written) throw new Error(`The national rule "${id}" has no number "${key}" (national-rules.ts)`);
  const set = book?.numberOf(id, key);
  return set !== undefined && set >= written.min && set <= written.max ? set : written.value;
}

/** A load, an invoice or a watch accepted while a rule was not enforced: kept on it, so nobody later reads a slip into it. */
export interface RuleMark {
  rule: string;
  country: string;
  state: HeldState;
  at: string;
}

/** The marks of the rules, among these, that are not enforced now. */
export function ruleMarksOf(ids: readonly NationalRuleId[], now: number): RuleMark[] {
  return ids.flatMap((id) => {
    const state = ruleState(id, now);
    return state === 'enforced' ? [] : [{ rule: id, country: nationalRule(id).country, state, at: new Date(now).toISOString() }];
  });
}
