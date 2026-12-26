import type { components } from '../../lib/sbg/schema';
import type { SettlementRow } from '../../shared/carrierPay';

/**
 * 2026-12-26 — PARTNERS, AS OUR STAFF KEEP THEM (the owner: "I recommend that staff can put the partner activities on hold"): on hold and
 * let go on, the proof of a payment seen, and the companies that applied from seebuyget.com/partner.
 */
export type PartnerApplication = components['schemas']['PartnerApplicationView'];
export type PartnerApplicationList = components['schemas']['PartnerApplications'];

/** A reason somebody outside reads says something: ten characters at the least, as the server asks (partner-hold.types.ts, partner-application.types.ts). */
export const REASON_LEAST = 10;
export const reasonReady = (typed: string): boolean => typed.trim().length >= REASON_LEAST;

/** Those nobody answered yet, the oldest first: it waits longest. */
export const applicationsOpen = (list: Pick<PartnerApplicationList, 'items'> | null | undefined): PartnerApplication[] => (list?.items ?? []).filter((a) => a.state === 'open').sort((a, b) => a.at.localeCompare(b.at));
export const applicationsAnswered = (list: Pick<PartnerApplicationList, 'items'> | null | undefined): PartnerApplication[] => (list?.items ?? []).filter((a) => a.state !== 'open').sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''));

/** A payment whose proof our staff can put on record: its hand said it never came, or it was said a third time and still waits. The server asks the same. */
export const provable = (s: Pick<SettlementRow, 'from' | 'state' | 'again'> | null | undefined): boolean => Boolean(s && s.from === 'carrier' && (s.state === 'not_received' || (s.state === 'said' && (s.again ?? 0) >= 2)));
