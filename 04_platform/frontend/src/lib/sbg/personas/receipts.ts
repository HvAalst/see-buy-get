import type { SbgClient } from '../client';
import type { components } from '../schema';

/** 2027-01-01 — a number they typed from their receipt, and what became of that payment (own-receipt.types.ts on the server). */
export type OwnReceipt = components['schemas']['OwnReceipt'];

/** Whose receipt: a shop, which pays into its wallet, or a store (2027-01-02), which pays into its balance. */
export interface ReceiptPayer {
  kind: 'agent' | 'vendor';
  id: string;
}

/** What a shop and a store can do with the number on their receipt, for the sheet they share (shared/ReceiptSheet.tsx). */
export function receiptsApi(sbg: SbgClient, { kind, id }: ReceiptPayer) {
  const shop = { params: { path: { did: id } } };
  const store = { params: { path: { id } } };
  const ours = kind === 'agent';
  return {
    /** The number on it: it finds the payment. */
    say: (receipt: string) =>
      sbg.request((c) => (ours ? c.POST('/v1/sbg/agents/{did}/receipts', { ...shop, body: { receipt } }) : c.POST('/v1/sbg/vendors/{id}/receipts', { ...store, body: { receipt } }))),
    /** One they typed wrong, taken off. */
    forget: (receipt: string) =>
      sbg.request((c) => (ours ? c.POST('/v1/sbg/agents/{did}/receipts/forget', { ...shop, body: { receipt } }) : c.POST('/v1/sbg/vendors/{id}/receipts/forget', { ...store, body: { receipt } }))),
    /** A picture of it, beside the number; without one, the picture that stands there comes off. */
    show: (receipt: string, photoRef?: string) =>
      sbg.request((c) =>
        ours
          ? c.POST('/v1/sbg/agents/{did}/receipts/picture', { ...shop, body: { receipt, ...(photoRef ? { photoRef } : {}) } })
          : c.POST('/v1/sbg/vendors/{id}/receipts/picture', { ...store, body: { receipt, ...(photoRef ? { photoRef } : {}) } }),
      ),
  };
}
