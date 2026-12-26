import type { components } from '../../lib/sbg/schema';
import type { MessageKey, Translate } from '../../shared/i18n';
import { stamp } from './stamp';

/**
 * 2026-12-26 — CARRIERS THAT SELL TRIPS WHERE WE ONLY MATCH, AS OUR STAFF SEE THEM (the owner: "the partner app should handle this while
 * the permission runs via staff console"). The console gives the permission and takes it back, and reads how the weeks stand; the prices,
 * the collecting and the paying are the carrier's own, in the Partner app.
 */
export type CarrierPermit = components['schemas']['CarrierPermitView'];
export type CarrierRow = components['schemas']['CarrierRow'];
export type CarrierAccounts = components['schemas']['CarrierAccounts'];
export type CarrierFees = components['schemas']['CarrierFeeView'];
type Pause = CarrierPermit['pauses'][number];

const PAUSE_WORD: Record<Pause, MessageKey> = { hold: 'tower.sells.pause.hold', denied: 'tower.sells.pause.denied', unpaid: 'tower.sells.pause.unpaid', paper: 'tower.sells.pause.paper', country: 'tower.sells.pause.country', prices: 'tower.sells.pause.prices' };
const STEP_WORD: Record<string, MessageKey> = {
  asked: 'tower.sells.step.asked',
  put_forward: 'tower.sells.step.put_forward',
  given: 'tower.sells.step.given',
  changed: 'tower.sells.step.changed',
  not_given: 'tower.sells.step.not_given',
  ended: 'tower.sells.step.ended',
};
const OWN_READY: Record<string, MessageKey> = { carrier_people: 'tower.sells.ready.people', carrier_prices: 'tower.sells.ready.prices', carrier_agreed: 'tower.sells.ready.agreed' };

/** How a permission stands, in one tag: a word and a tone, never a tone alone. */
export function permitState(p: Pick<CarrierPermit, 'state' | 'sells'> & { waits?: 'look' | 'confirm' }): { word: MessageKey; tone: 'ok' | 'warn' | 'info' | 'quiet' } {
  if (p.waits === 'confirm') return { word: 'tower.sells.state.confirm', tone: 'info' };
  if (p.state === 'given') return p.sells ? { word: 'tower.sells.state.sells', tone: 'ok' } : { word: 'tower.sells.state.paused', tone: 'warn' };
  if (p.state === 'asked') return { word: 'tower.sells.state.asked', tone: 'info' };
  return { word: p.state === 'ended' ? 'tower.sells.state.ended' : 'tower.sells.state.none', tone: 'quiet' };
}

/** Where its senders pay it straight, on one line: its number, its code with the name in it, who set it, and a change that still waits. */
export function payWaySaid(v: CarrierPermit, t: Translate): string {
  const w = v.payWay;
  if (!w?.payTo && !w?.code) return '';
  return [
    w.payTo ?? '',
    w.code ? (w.payee ? t('tower.sells.payWay.codeFor', { name: w.payee }) : t('tower.sells.payWay.code')) : '',
    w.setAt ? t('tower.sells.payWay.by', { by: w.setBy ?? '', at: stamp(w.setAt) }) : '',
    w.pausedUntil ? t('tower.sells.payWay.waits', { at: stamp(w.pausedUntil) }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The same of one company's record, where what was put forward is said beside it. */
export const permitStateOf = (v: CarrierPermit) => permitState({ state: v.state, sells: v.sells, ...(v.pending ? { waits: 'confirm' as const } : {}) });

export const pausesSaid = (pauses: readonly Pause[], t: Translate): string => pauses.map((p) => t(PAUSE_WORD[p])).join(' ');
export const stepSaid = (what: string, t: Translate): string => (STEP_WORD[what] ? t(STEP_WORD[what]) : what);
/** What still stands between a company and its permission: the three only a carrier has, by name; its record's as a count, listed on the same page already. */
export function missingSaid(missing: CarrierPermit['missing'], t: Translate): string[] {
  const record = missing.filter((m) => !OWN_READY[m.key]).length;
  return [...missing.filter((m) => OWN_READY[m.key]).map((m) => t(OWN_READY[m.key])), ...(record ? [t('tower.sells.missingRecord', { n: record })] : [])];
}

/** Those waiting for the member of staff reading: asked, or put forward by somebody else. Null while nothing was read. */
export const carriersWaiting = (rows: readonly CarrierRow[] | null | undefined): CarrierRow[] | null => rows?.filter((r) => r.waits && !r.mine) ?? null;

/** The fold's line: what waits first, then who is late, then how many sell. */
export function carriersHint(rows: readonly CarrierRow[], t: Translate): string {
  const waits = carriersWaiting(rows)?.length ?? 0;
  const late = rows.filter((r) => r.overdueHands > 0).length;
  return [waits ? t('tower.sells.list.waits', { n: waits }) : '', late ? t('tower.sells.list.late', { n: late }) : '', t('tower.sells.list.sell', { n: rows.filter((r) => r.sells).length })].filter(Boolean).join(' · ');
}

/** The terms as typed. */
export interface TermsForm {
  feePct: string;
  feeEntityId: string;
  arrivals: boolean;
}

/** Started from what is in force, or what was put forward; empty for a first time — the fee is said by whoever agreed it, never guessed. */
export function termsForm(v: CarrierPermit): TermsForm {
  const from = v.pending ?? v.terms;
  return { feePct: from ? String(from.feePct) : '', feeEntityId: from?.feeEntityId ?? '', arrivals: from?.arrivals ?? false };
}

const pctOf = (typed: string): number => Number(typed.trim().replace(',', '.'));
export const termsReady = (f: TermsForm): boolean => f.feePct.trim() !== '' && Number.isFinite(pctOf(f.feePct)) && pctOf(f.feePct) >= 0 && pctOf(f.feePct) <= 50;
export const termsBody = (f: TermsForm): { feePct: number; arrivals: boolean; feeEntityId?: string } => ({ feePct: pctOf(f.feePct), arrivals: f.arrivals, ...(f.feeEntityId ? { feeEntityId: f.feeEntityId } : {}) });

/** Whom the weeks are about: late first, then what never came, then whoever is owed or holds something. Settled hands are left out. */
export function handsOpen(a: Pick<CarrierAccounts, 'hands'>): CarrierAccounts['hands'] {
  return a.hands
    .filter((h) => h.overdue || h.open || Math.abs(h.due.amount) > 0.005 || Math.abs(h.running.amount) > 0.005)
    .sort((x, y) => Number(y.overdue) - Number(x.overdue) || Number(y.open?.state === 'not_received') - Number(x.open?.state === 'not_received') || Math.abs(y.due.amount) - Math.abs(x.due.amount));
}
