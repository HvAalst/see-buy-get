import type { SbgClient } from '../client';

/** Whose invoices: a hub by its id, a courier, a fleet and a shop by their DID, a partner by its company id. */
export type SelfBilledKind = 'hub' | 'courier' | 'fleet' | 'shop' | 'partner';

/** What a party says its invoices carry; an empty field clears it. */
export interface SelfBillingDetailsPatch {
  name?: string;
  address?: string;
  vatNumber?: string;
  registrationNumber?: string;
}

/**
 * 2026-12-22 — THE INVOICES WE MAKE FOR A PARTY (self-billing): once a month, the company of ours that owes a hub, a courier, a
 * fleet, a shop or a partner makes that party's invoice for its work, on its behalf. The party reads its own and sets what they
 * carry; nobody else does (the server refuses).
 */
export function createSelfBillingApi(sbg: SbgClient, kind: SelfBilledKind, id: string) {
  const path = { kind, id };
  return {
    /** Its invoices, newest first, what they carry, and whether its company makes them. */
    view: () => sbg.request((c) => c.GET('/v1/sbg/self-billing/{kind}/{id}', { params: { path } })),
    /** One invoice as its printable page. */
    page: (invoiceId: string) => sbg.request((c) => c.GET('/v1/sbg/self-billing/{kind}/{id}/invoices/{invoiceId}/invoice.html', { params: { path: { ...path, invoiceId } }, parseAs: 'text' })),
    /** What its invoices carry from now: a partner keeps its company record instead. */
    save: (patch: SelfBillingDetailsPatch) => sbg.request((c) => c.POST('/v1/sbg/self-billing/{kind}/{id}/details', { params: { path }, body: patch })),
  };
}

export type SelfBillingApi = ReturnType<typeof createSelfBillingApi>;
