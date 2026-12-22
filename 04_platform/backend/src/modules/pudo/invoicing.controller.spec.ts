import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import type { EntityService } from '../../foundation/entity/entity.service';
import type { FeeInvoiceService } from './fee-invoice.service';
import { InvoicingController } from './invoicing.controller';
import type { StoreInvoiceService } from './store-invoice.service';

/*
 * 2026-12-22 — HOW A COUNTRY'S COMPANY SENDS ITS INVOICES, AS THE CONSOLE READS IT (the owner: "the VAT (BTW) number should be
 * an input field per country. Same for the trade name that sends the invoice"). Held to here: the name invoices go out
 * under, the trade name and the legal name, the VAT number its tax is charged under, and what a real invoice waits for with
 * how many wait; the VAT number is asked only where tax is charged (or our fee to carriers is invoiced); staff read every
 * company of ours, a company's administrator only its own; a company that is not ours sends none.
 */
const NL = {
  entityId: 'ent_nl',
  kind: 'sister',
  name: 'SeeBuyGet Nederland',
  jurisdiction: 'NL',
  tax: { ratePct: 0.21 },
  record: { legalName: 'SeeBuyGet Nederland B.V.', tradingName: 'SeeBuyGet', registeredAddress: { line1: 'Herengracht 1', postalCode: '1015 BA', city: 'Amsterdam', country: 'NL' }, taxRegistrations: [] },
};
const UG = { entityId: 'ent_ug', kind: 'sister', name: 'SeeBuyGet Uganda', jurisdiction: 'UG', record: { taxRegistrations: [] } };
const PARTNER = { entityId: 'ent_p', kind: 'partner', name: 'Hub Partner', jurisdiction: 'NL' };

function aDoor(nl: Record<string, unknown> = NL) {
  const all: Record<string, unknown> = { ent_nl: nl, ent_ug: UG, ent_p: PARTNER };
  const entities = {
    get: (id: string) => all[id],
    mayAdminister: (admin: string | undefined, target: string) => admin === target,
  } as unknown as EntityService;
  const store = { waitingFor: (id: string) => (id === 'ent_nl' ? 2 : 0) } as unknown as StoreInvoiceService;
  const fee = { waitingFor: (id: string) => (id === 'ent_nl' ? 1 : 0) } as unknown as FeeInvoiceService;
  return new InvoicingController(entities, store, fee);
}
const as = (a: { role?: string; tenant?: string }) => a as unknown as IntrospectionResult;
const STAFF = as({ role: 'operator' });

describe('how a country’s company sends its invoices', () => {
  it('the name they go out under, the legal name, and what a real invoice waits for, with how many wait', () => {
    expect(aDoor().invoicing('ent_nl', STAFF)).toEqual({
      applies: true,
      sentAs: 'SeeBuyGet',
      tradingName: 'SeeBuyGet',
      legalName: 'SeeBuyGet Nederland B.V.',
      address: 'Herengracht 1, 1015 BA Amsterdam, NL',
      chargesTax: true,
      missing: ['vat_number'],
      waiting: 3,
    });
  });

  it('with the VAT number in, nothing is missing', () => {
    expect(aDoor({ ...NL, taxRegistration: 'NL000000001B01' }).invoicing('ent_nl', STAFF)).toMatchObject({ vatNumber: 'NL000000001B01', missing: [] });
  });

  it('no tax charged: no VAT number asked, the address still is', () => {
    expect(aDoor().invoicing('ent_ug', STAFF)).toMatchObject({ applies: true, sentAs: 'SeeBuyGet Uganda', chargesTax: false, missing: ['address'], waiting: 0 });
  });

  it('a company that is not ours sends none', () => {
    expect(aDoor().invoicing('ent_p', STAFF)).toEqual({ applies: false, chargesTax: false, missing: [], waiting: 0 });
  });

  it('a company’s administrator reads its own; another’s is not found', () => {
    expect(aDoor().invoicing('ent_nl', as({ role: 'entity_admin', tenant: 'ent_nl' })).applies).toBe(true);
    expect(() => aDoor().invoicing('ent_nl', as({ role: 'entity_admin', tenant: 'ent_ug' }))).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(() => aDoor().invoicing('ent_nl', as({ role: 'vendor' }))).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
  });
});
