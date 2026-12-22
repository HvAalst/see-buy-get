import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { CompanyLike, FeeInvoiceParty } from './fee-invoice.service';

/**
 * 2026-12-22 — WHO SENDS AN INVOICE, PER COUNTRY (the owner: "the VAT (BTW) number should be an input field per country. Same
 * for the trade name that sends the invoice"). Each country's company of ours sends its own invoices, under its trade name,
 * with its legal name, registration, address and VAT number beside it. The VAT number is the one its tax is charged under
 * (console › the company › Invoices, the same number as Rates › Tax): one number per company, never two that can disagree;
 * a company record that lists a VAT number only among its tax numbers is read as a fallback.
 *
 * A REAL INVOICE WAITS until it can be a valid one: without the VAT number where it carries tax, or without the registered
 * address, it is not made and not numbered; staff see what it waits for. A test invoice is made regardless: it says it is one.
 */

export const SENDER_MISSING = ['vat_number', 'address'] as const;
export type SenderMissing = (typeof SENDER_MISSING)[number];

export interface SenderEntity extends CompanyLike {
  name: string;
  taxRegistration?: string;
  record?: CompanyLike['record'] & { tradingName?: string };
}

export interface InvoiceSender {
  party: FeeInvoiceParty;
  /** What a real invoice would lack, whether or not it carries tax (see `heldFor`). */
  missing: SenderMissing[];
}

const clean = (s: string | undefined): string | undefined => (s && s.trim() ? s.trim() : undefined);

/** The company as its invoices name it: the trade name first, the legal name under it where they differ. */
export function senderOf(entity: SenderEntity): InvoiceSender {
  const r = entity.record;
  const legal = clean(r?.legalName);
  const trade = clean(r?.tradingName);
  const name = trade ?? legal ?? entity.name;
  const vat = clean(entity.taxRegistration) ?? clean(r?.taxRegistrations?.find((t) => t.kind === 'vat')?.number);
  const a = r?.registeredAddress;
  const address = a && clean(a.line1) && clean(a.city) ? [a.line1, a.line2, [a.postalCode, a.city].filter(Boolean).join(' '), a.country].filter((p) => p && String(p).trim()).join(', ') : undefined;
  const party: FeeInvoiceParty = {
    name,
    ...(legal && legal !== name ? { legalName: legal } : {}),
    ...(clean(r?.registrationNumber) ? { registrationNumber: clean(r?.registrationNumber) } : {}),
    ...(vat ? { vatNumber: vat } : {}),
    ...(address ? { address } : {}),
  };
  const missing: SenderMissing[] = [...(vat ? [] : ['vat_number' as const]), ...(address ? [] : ['address' as const])];
  return { party, missing };
}

/** What holds back a real invoice: the VAT number only where it carries tax, the address always. */
export function heldFor(sender: InvoiceSender, carriesTax: boolean): SenderMissing[] {
  return sender.missing.filter((m) => m !== 'vat_number' || carriesTax);
}

/** For the console: how this company's invoices go out, or what they wait for, and how many wait. */
export class InvoicingView {
  @ApiProperty({ description: 'Only a company of ours sends invoices.' }) applies: boolean;
  @ApiPropertyOptional({ description: 'Where the tax authority invoices every sale itself (Kenya: eTIMS): no monthly invoice to stores.' }) perSale?: boolean;
  @ApiPropertyOptional({ description: 'The name invoices go out under: the trade name, else the legal name.' }) sentAs?: string;
  @ApiPropertyOptional() tradingName?: string;
  @ApiPropertyOptional() legalName?: string;
  @ApiPropertyOptional({ description: 'The VAT number on its invoices: the one its tax is charged under.' }) vatNumber?: string;
  @ApiPropertyOptional() address?: string;
  @ApiProperty({ description: 'Whether it charges tax: then a real invoice needs the VAT number.' }) chargesTax: boolean;
  @ApiProperty({ enum: SENDER_MISSING, isArray: true, description: 'What a real invoice waits for.' }) missing: SenderMissing[];
  @ApiProperty({ description: 'Real invoices waiting for it now: stores’, businesses’ and carriers’, one per month each.' }) waiting: number;
}
