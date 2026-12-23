import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { BusinessParcelController } from './business-parcel.controller';
import type { BusinessParcelService } from './business-parcel.service';
import type { BusinessService } from './business.service';
import type { ParcelInvoiceService } from './parcel-invoice.service';
import type { ParcelService } from './parcel.service';
import { StorePapersController } from './store-papers.controller';
import type { StoreInvoiceService } from './store-invoice.service';
import type { VendorService } from './vendor.service';

/*
 * 2026-12-22 — WHO READS A MONTHLY INVOICE AND A STATEMENT (store-invoice.ts). The store itself, and nobody standing in:
 * staff are refused by name, as they are at its ledger, and another store is refused; a business's people read their own
 * parcel account's, found from the business they act for, never from a number they give.
 */
const STORE = { vendorId: 'v_store', did: 'did:glos:store' };

function storeDoors() {
  const calls: string[] = [];
  const vendors = { get: (id: string) => (id === 'v_store' ? STORE : (() => { throw new Error('404'); })()) } as unknown as VendorService;
  const invoices = {
    listFor: (v: string) => (calls.push(`list:${v}`), { items: [] }),
    html: (i: string, v: string) => (calls.push(`html:${i}:${v}`), '<p>'),
    statement: (v: string, m?: string) => (calls.push(`statement:${v}:${m ?? ''}`), '<p>'),
  } as unknown as StoreInvoiceService;
  const ctl = new StorePapersController(vendors, {} as ParcelService, {} as ParcelInvoiceService, invoices);
  return { ctl, calls };
}

const as = (a: { did?: string; role?: string }) => a as unknown as IntrospectionResult;

describe('a store’s invoices and statements: who may read them', () => {
  it('the store itself reads its list, an invoice and a month’s statement', () => {
    const { ctl, calls } = storeDoors();
    const me = as({ did: 'did:glos:store', role: 'vendor' });
    expect(ctl.monthlyInvoices('v_store', me)).toEqual({ items: [] });
    ctl.monthlyInvoicePage('v_store', 'si_1', me);
    ctl.statement('v_store', '2026-10', me);
    expect(calls).toEqual(['list:v_store', 'html:si_1:v_store', 'statement:v_store:2026-10']);
  });

  it('staff are refused by name, as at the store’s ledger; another store is refused; nothing is read', () => {
    const { ctl, calls } = storeDoors();
    const staff = as({ did: 'did:glos:staff', role: 'operator' });
    const other = as({ did: 'did:glos:other', role: 'vendor' });
    for (const who of [staff, other]) {
      expect(() => ctl.monthlyInvoices('v_store', who)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
      expect(() => ctl.monthlyInvoicePage('v_store', 'si_1', who)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
      expect(() => ctl.statement('v_store', undefined, who)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    }
    expect(() => ctl.monthlyInvoices('v_store', as({ role: 'vendor' }))).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(calls).toEqual([]);
  });

  it('a business reads its own parcel account’s, found from the business it acts for', () => {
    const calls: string[] = [];
    const businesses = { requireMember: () => ({ entity: { entityId: 'ent_biz' }, member: { name: 'Sanne' } }) } as unknown as BusinessService;
    const parcels = { requireAccount: (who: { entity: { entityId: string } }) => (calls.push(`account:${who.entity.entityId}`), { vendorId: 'v_biz' }) } as unknown as BusinessParcelService;
    const invoices = {
      listFor: (v: string) => (calls.push(`list:${v}`), { items: [] }),
      html: (i: string, v: string) => (calls.push(`html:${i}:${v}`), '<p>'),
      statement: (v: string, m?: string) => (calls.push(`statement:${v}:${m ?? ''}`), '<p>'),
    } as unknown as StoreInvoiceService;
    const ctl = new BusinessParcelController(businesses, parcels, invoices);
    const me = as({ did: 'did:glos:sanne', role: 'business' });
    ctl.invoices(me);
    ctl.invoicePage('si_2', me);
    ctl.statement(undefined, me);
    expect(calls).toEqual(['account:ent_biz', 'list:v_biz', 'account:ent_biz', 'html:si_2:v_biz', 'account:ent_biz', 'statement:v_biz:']);
  });

  it('2026-12-23 — a business pays nothing in before its address: refused before anything is asked, and its account says so', async () => {
    let needed = true;
    const asked: number[] = [];
    const businesses = { requireMember: () => ({ entity: { entityId: 'ent_biz' }, member: { name: 'Sanne' } }) } as unknown as BusinessService;
    const parcels = {
      requireAccount: () => ({ vendorId: 'v_biz' }),
      account: () => ({ open: true, canOpen: true, sent: 0, unpaid: 0, moving: 0 }),
      topUp: async (_: unknown, amount: number) => (asked.push(amount), { open: true }),
    } as unknown as BusinessParcelService;
    const invoices = {
      addressNeeded: () => needed,
      assertAddress: (v: string) => {
        if (needed) throw Object.assign(new Error(v), { code: 'INVOICE_DETAILS_NEEDED' });
      },
    } as unknown as StoreInvoiceService;
    const ctl = new BusinessParcelController(businesses, parcels, invoices);
    const me = as({ did: 'did:glos:sanne', role: 'business' });
    expect(ctl.account(me)).toMatchObject({ open: true, addressNeeded: true });
    expect(() => ctl.topUp({ amount: 50 }, me)).toThrow(expect.objectContaining({ code: 'INVOICE_DETAILS_NEEDED', message: 'v_biz' }));
    expect(asked).toEqual([]);
    needed = false;
    expect(ctl.account(me)).not.toHaveProperty('addressNeeded');
    await ctl.topUp({ amount: 50 }, me);
    expect(asked).toEqual([50]);
  });
});
