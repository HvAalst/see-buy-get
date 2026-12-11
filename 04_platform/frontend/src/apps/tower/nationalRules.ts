import type { MessageKey } from '../../shared/i18n';

/**
 * 2026-11-30 — NATIONAL RULES, as the console reads them (backend foundation/national-rules; the owner: "When regulations
 * change we should be able to 'On Hold' the regulation via the country staff console"). A rule one country's law asks for
 * is enforced unless an administrator of that country sets it aside: to warn only (asked, never refused) or on hold (not
 * asked), with a reason, a source and a review day. A second administrator confirms within the days the server says, or
 * it is enforced again by itself.
 */
export type RuleState = 'enforced' | 'warn' | 'hold';
export type HeldState = 'warn' | 'hold';

export interface RuleHoldView {
  state: HeldState;
  reason: string;
  source: string;
  since: string;
  by: string;
  reviewOn: string;
  confirmedBy?: string;
  confirmedAt?: string;
  /** While nobody confirmed: when it goes back by itself. */
  lapsesAt?: string;
  /** The reader set it aside: a second, different administrator confirms. */
  mine: boolean;
}

export interface RuleChange {
  id: string;
  rule: string;
  country: string;
  at: string;
  by: string;
  kind: 'held' | 'warned' | 'confirmed' | 'enforced' | 'lapsed_unconfirmed' | 'lapsed_review' | 'number';
  reason?: string;
  source?: string;
  reviewOn?: string;
  number?: { key: string; from: number; to: number };
}

export interface RuleNumberRow {
  key: string;
  value: number;
  written: number;
  min: number;
  max: number;
  unit: string;
}

export interface NationalRuleRow {
  id: string;
  country: string;
  authority: string;
  law: string;
  can: HeldState[];
  state: RuleState;
  hold?: RuleHoldView;
  numbers: RuleNumberRow[];
  changes: RuleChange[];
}

export interface NationalRules {
  rules: NationalRuleRow[];
  unconfirmedDays: number;
  reviewMaxDays: number;
}

type T = (key: MessageKey, params?: Record<string, string | number>) => string;

/** A rule's name and what it asks, in the reader's words; a rule this app does not know yet is shown by its id. */
export const KNOWN_RULES = ['bg-utn', 'ro-uit', 'ro-gps-watch', 'ke-etims', 'ke-buyer-tax-number', 'ke-border-manifest', 'et-border-manifest', 'ke-scale-stamp', 'ke-trailer-plate', 'nl-trailer-plate', 'nl-trailer-licence', 'ug-trailer-licence', 'nl-fee-vat', 'nl-no-bsn', 'ke-clearing-licence', 'ug-clearing-licence', 'tz-clearing-licence', 'et-clearing-licence', 'nl-customs-representative'];
const KNOWN = KNOWN_RULES;
export function ruleName(id: string, t: T): string {
  return KNOWN.includes(id) ? t(`tower.rules.name.${id}` as MessageKey) : id;
}
export function ruleAsks(id: string, t: T): string {
  return KNOWN.includes(id) ? t(`tower.rules.asks.${id}` as MessageKey) : '';
}

export const STATE_WORDS: Record<RuleState, { labelKey: MessageKey; meansKey: MessageKey; tone: 'ok' | 'warn' | 'quiet' }> = {
  enforced: { labelKey: 'tower.rules.state.enforced', meansKey: 'tower.rules.means.enforced', tone: 'ok' },
  warn: { labelKey: 'tower.rules.state.warn', meansKey: 'tower.rules.means.warn', tone: 'warn' },
  hold: { labelKey: 'tower.rules.state.hold', meansKey: 'tower.rules.means.hold', tone: 'warn' },
};

const NUMBER_WORDS: Record<string, MessageKey> = {
  days: 'tower.rules.number.days',
  acquisitionDays: 'tower.rules.number.acquisitionDays',
  silenceMinutes: 'tower.rules.number.silenceMinutes',
  weightKg: 'tower.rules.number.weightKg',
  valueRon: 'tower.rules.number.valueRon',
};
export function numberName(key: string, t: T): string {
  return NUMBER_WORDS[key] ? t(NUMBER_WORDS[key]) : key;
}

/** The rules that are not enforced now: what the overview says, so nobody forgets one. */
export function rulesAside(view: NationalRules | null): NationalRuleRow[] {
  return (view?.rules ?? []).filter((r) => r.state !== 'enforced');
}

/** The days a review day may be: from tomorrow to the furthest the server allows. YYYY-MM-DD, both. */
export function reviewBounds(now: number, maxDays: number): { min: string; max: string } {
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { min: day(now + 86_400_000), max: day(now + maxDays * 86_400_000) };
}

/** Whether a set-aside can be sent: a reason of a sentence, a source, and a review day within its bounds. */
export function holdReady(form: { reason: string; source: string; reviewOn: string }, bounds: { min: string; max: string }): boolean {
  return form.reason.trim().length >= 10 && form.source.trim().length >= 5 && /^\d{4}-\d{2}-\d{2}$/.test(form.reviewOn) && form.reviewOn >= bounds.min && form.reviewOn <= bounds.max;
}

/** Whether a new number can be sent: whole, within the rule's bounds, not what it is already, with a reason and a source. */
export function numberReady(n: RuleNumberRow, form: { value: string; reason: string; source: string }): boolean {
  const v = Number(form.value);
  return form.value.trim() !== '' && Number.isInteger(v) && v >= n.min && v <= n.max && v !== n.value && form.reason.trim().length >= 10 && form.source.trim().length >= 5;
}

/** One change, as a line of the list. */
export function ruleChangeLine(c: RuleChange, t: T): string {
  const reason = c.reason ?? '';
  switch (c.kind) {
    case 'held':
      return t('tower.rules.change.held', { by: c.by, reason });
    case 'warned':
      return t('tower.rules.change.warned', { by: c.by, reason });
    case 'confirmed':
      return t('tower.rules.change.confirmed', { by: c.by });
    case 'enforced':
      return t('tower.rules.change.enforced', { by: c.by, reason });
    case 'lapsed_unconfirmed':
      return t('tower.rules.change.lapsedUnconfirmed');
    case 'lapsed_review':
      return t('tower.rules.change.lapsedReview');
    case 'number':
      return t('tower.rules.change.number', { by: c.by, what: numberName(c.number?.key ?? '', t), from: c.number?.from ?? 0, to: c.number?.to ?? 0, reason });
    default:
      return c.by;
  }
}
