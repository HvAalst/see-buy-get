import { gs1CheckDigit, gs1_128SvgGroup, gs1_128Width, gsinOf, isGsin, isSscc, ssccOf } from '../../foundation/gs1/gs1';
import { Entity } from '../../foundation/entity/entity.types';
import { CommercialInvoiceService, InvoiceInput, carrierReadsInvoice, cleanHsCode, crossesBorder, crossesCustomsBorder, hsDisplay } from './commercial-invoice.service';
import { Freight } from './dispatch.types';
import { packageLabelsHtml, packageLabelsZpl } from './package-labels';
import { ShipperCodesService, vendorCoder, vendorOfCoder, whereGs1IsSet } from './shipper-codes.service';

const business = (over: Partial<Entity> = {}): Entity => ({ entityId: 'biz-jenga', did: 'did:glos:biz-jenga', kind: 'business', name: 'Jenga Bricks Ltd', jurisdiction: 'KE', business: { activities: ['shipper'], registrationNo: 'PVT-1', taxNo: 'P051234567X', createdBy: 'Achieng', createdByPersonDid: 'did:p', verification: { state: 'verified' } }, createdAt: '2026-10-01T00:00:00Z', ...over }) as unknown as Entity;

const load = (over: Partial<Freight> = {}): Freight =>
  ({ freightId: 'frt_1', code: 'FRT-101', description: 'Clay bricks', pickupLabel: 'Jenga yard, Athi River', destLabel: 'Kampala depot', weightKg: 1200, packages: 4, status: 'available', postedByDid: 'did:glos:biz-jenga', pickupCountry: 'KE', destCountry: 'UG', incoterm: 'DAP', namedPlace: 'Kampala', ...over }) as unknown as Freight;

const input = (over: Partial<InvoiceInput> = {}): InvoiceInput => ({
  number: 'INV-2026-0042',
  issuedOn: '2026-10-18',
  importer: { name: 'Kampala Build Co', address: 'Plot 4, Industrial Area', country: 'ug', taxNo: 'TIN-77' },
  currency: 'usd',
  reason: 'sale',
  lines: [
    { description: 'Clay bricks, fired', quantity: 4000, netKg: 900, unitValue: 0.12, originCountry: 'KE', hsCode: '6904.10' },
    { description: 'Pallets, wooden', quantity: 4, netKg: 80, unitValue: 9.5, originCountry: 'ke', hsCode: '4415 20 00' },
  ],
  declare: true,
  ...over,
});

describe('a shipper’s own GS1 codes', () => {
  it('keeps a prefix only as GS1 gives one, with an extension digit of 0 to 9', () => {
    const codes = new ShipperCodesService();
    expect(() => codes.set('biz', { companyPrefix: '61612', extensionDigit: 0 }, 'Achieng')).toThrow(/6 to 12 digits/);
    expect(() => codes.set('biz', { companyPrefix: '6161234', extensionDigit: 12 }, 'Achieng')).toThrow(/0 to 9/);
    expect(codes.set('biz', { companyPrefix: '616 1234', extensionDigit: 3 }, 'Achieng')).toMatchObject({ companyPrefix: '6161234', extensionDigit: 3, setBy: 'Achieng' });
    expect(codes.left('biz')).toBe(1_000_000_000);
  });

  it('gives each package of a load its own SSCC, once, and never the same code twice', () => {
    const codes = new ShipperCodesService();
    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 3 }, 'Achieng');
    const first = codes.issue('frt_1', 'biz', 3)!;
    expect(first.codes).toEqual([ssccOf('6161234', 3, 0), ssccOf('6161234', 3, 1), ssccOf('6161234', 3, 2)]);
    expect(first.codes.every(isSscc)).toBe(true);
    // Asked again, the same codes: a load's labels never change.
    expect(codes.issue('frt_1', 'biz', 3)!.codes).toEqual(first.codes);
    const second = codes.issue('frt_2', 'biz', 2)!;
    expect(second.codes[0]).toBe(ssccOf('6161234', 3, 3));
    expect(codes.freightOfSscc(second.codes[1])).toBe('frt_2');
  });

  it('carries on where it left off when a business goes back to an earlier prefix or digit', () => {
    const codes = new ShipperCodesService();
    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 3 }, 'Achieng');
    codes.issue('frt_1', 'biz', 2);
    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 4 }, 'Achieng');
    expect(codes.issue('frt_2', 'biz', 1)!.codes[0]).toBe(ssccOf('6161234', 4, 0));
    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 3 }, 'Achieng');
    expect(codes.issue('frt_3', 'biz', 1)!.codes[0]).toBe(ssccOf('6161234', 3, 2));
  });

  it('refuses before a load is posted when its packages cannot all be coded, and keeps a load’s codes when the prefix is cleared', () => {
    const codes = new ShipperCodesService();
    codes.set('biz', { companyPrefix: '616123456789', extensionDigit: 0 }, 'Achieng'); // 12 digits: 10,000 serials
    codes.issue('frt_1', 'biz', 500);
    expect(codes.left('biz')).toBe(9_500);
    expect(() => codes.assertCanIssue('biz', 501)).toThrow(/Up to 500/);
    expect(() => codes.assertCanIssue(undefined, 400)).not.toThrow();
    codes.set('biz', null, 'Achieng');
    expect(codes.of('biz')).toBeUndefined();
    expect(codes.issue('frt_2', 'biz', 2)).toBeUndefined();
    expect(codes.codesFor('frt_1')!.codes).toHaveLength(500);
  });

  it('says so, before a load is posted, when the prefix and digit have no codes left — and names another digit', () => {
    const codes = new ShipperCodesService();
    codes.set('biz', { companyPrefix: '616123456789', extensionDigit: 7 }, 'Achieng'); // 12 digits: 10,000 serials
    for (let n = 0; n < 20; n++) codes.issue(`frt_${n}`, 'biz', 500);
    expect(codes.left('biz')).toBe(0);
    expect(() => codes.assertCanIssue('biz', 1)).toThrow(/Only 0 GS1 codes are left under extension digit 7/);
    expect(() => codes.issue('frt_more', 'biz', 1)).toThrow(/Choose another extension digit/);
    codes.set('biz', { companyPrefix: '616123456789', extensionDigit: 8 }, 'Achieng');
    expect(codes.issue('frt_more', 'biz', 1)!.codes[0]).toBe(ssccOf('616123456789', 8, 0));
  });

  it('gives nothing to a business without a prefix; a load without a number of packages its GSIN alone', () => {
    const codes = new ShipperCodesService();
    expect(codes.issue('frt_1', 'biz', 3)).toBeUndefined();
    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 0 }, 'Achieng');
    expect(codes.issue('frt_1', 'biz', undefined)).toMatchObject({ codes: [], gsin: gsinOf('6161234', 0, 0) });
  });

  it('gives every load under a prefix its one GSIN — the next each time, never twice, kept with the load (2026-11-09)', () => {
    const codes = new ShipperCodesService();
    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 4 }, 'Achieng');
    const first = codes.issue('frt_a', 'biz', 2)!;
    expect(first.gsin).toBe(gsinOf('6161234', 4, 0));
    expect(isGsin(first.gsin)).toBe(true);
    expect(first.codes).toHaveLength(2);
    // Asked again: the same, not a new one.
    expect(codes.issue('frt_a', 'biz', 2)!.gsin).toBe(first.gsin);
    expect(codes.issue('frt_b', 'biz', 1)!.gsin).toBe(gsinOf('6161234', 4, 1));
    expect(codes.freightOfGsin(first.gsin!)).toBe('frt_a');
    expect(codes.freightOfGsin(gsinOf('6161234', 4, 9))).toBeUndefined();
    // Under another digit of the same prefix (another business), its own run — never one of the first's.
    codes.set('other', { companyPrefix: '6161234', extensionDigit: 5 }, 'Bekele');
    expect(codes.issue('frt_c', 'other', 1)!.gsin).toBe(gsinOf('6161234', 5, 0));
    // The business goes back to digit 4 after a while: it carries on past every GSIN already given there.
    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 6 }, 'Achieng');
    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 4 }, 'Achieng');
    expect(codes.issue('frt_d', 'biz', undefined)!.gsin).toBe(gsinOf('6161234', 4, 2));
    // A store's parcel is not a shipment of loads: its SSCC alone.
    codes.set(vendorCoder('v1'), { companyPrefix: '6169999', extensionDigit: 1 }, 'Store');
    codes.issueForParcel('par_1', 'v1');
    expect(codes.codesFor('par_1')!.gsin).toBeUndefined();
  });

  it('refuses a load before it is posted when no GSIN is left under the prefix and digit (2026-11-09)', () => {
    const codes = new ShipperCodesService();
    codes.set('biz', { companyPrefix: '616123456789', extensionDigit: 2 }, 'Achieng'); // room for 1,000
    for (let i = 0; i < 1000; i += 1) codes.issue(`frt_${i}`, 'biz', undefined);
    expect(codes.codesFor('frt_999')!.gsin).toBe(gsinOf('616123456789', 2, 999));
    expect(() => codes.assertCanIssue('biz', undefined)).toThrow(/No GS1 shipment numbers \(GSIN\) are left under extension digit 2/);
    expect(() => codes.issue('frt_1000', 'biz', undefined)).toThrow(/No GS1 shipment numbers/);
  });

  it('gives a store’s parcel its one SSCC under the store’s own key — once, never a business’s digit, never a load’s package (round 29)', () => {
    const codes = new ShipperCodesService();
    expect(vendorCoder('vnd_1')).toBe('vendor:vnd_1');
    expect(vendorOfCoder('vendor:vnd_1')).toBe('vnd_1');
    expect(vendorOfCoder('biz')).toBeUndefined();
    expect(whereGs1IsSet('vendor:vnd_1')).toBe('the Store app, under My store');
    expect(whereGs1IsSet('biz')).toBe('Business details');
    expect(codes.issueForParcel('prc_0', 'vnd_1')).toBeUndefined();

    codes.set('biz', { companyPrefix: '6161234', extensionDigit: 3 }, 'Achieng');
    expect(() => codes.set(vendorCoder('vnd_1'), { companyPrefix: '6161234', extensionDigit: 3 }, 'Duka')).toThrow();
    codes.set(vendorCoder('vnd_1'), { companyPrefix: '6161234', extensionDigit: 4 }, 'Duka');
    const one = codes.issueForParcel('prc_1', 'vnd_1')!;
    expect(one).toBe(ssccOf('6161234', 4, 0));
    expect(codes.issueForParcel('prc_1', 'vnd_1')).toBe(one);
    expect(codes.issueForParcel('prc_2', 'vnd_1')).toBe(ssccOf('6161234', 4, 1));
    expect(codes.left(vendorCoder('vnd_1'))).toBe(1_000_000_000 - 2);
    // A scan of a store parcel's code is never answered with a load.
    expect(codes.freightOfSscc(one)).toBeUndefined();
    expect(codes.packageOf(one)).toBeUndefined();
    const load = codes.issue('frt_1', 'biz', 1)!;
    expect(codes.packageOf(load.codes[0])).toEqual({ freightId: 'frt_1', no: 1, of: 1 });
    // Round 32 — and the other way round: a parcel's code names its parcel; a load's package names no parcel.
    expect(codes.parcelOfSscc(one)).toBe('prc_1');
    expect(codes.parcelOfSscc(load.codes[0])).toBeUndefined();
  });
});

describe('the commercial invoice', () => {
  it('is written from the shipper’s lines: values per item and per line, net weights, origins and its own HS codes', () => {
    const invoices = new CommercialInvoiceService();
    const i = invoices.issue(load(), { entity: business(), name: 'Achieng' }, input(), Date.parse('2026-10-18T09:00:00Z'));
    expect(i).toMatchObject({ number: 'INV-2026-0042', currency: 'USD', totalValue: 518, totalNetKg: 980, grossKg: 1200, packages: 4, incoterm: 'DAP', namedPlace: 'Kampala', copies: 3, reason: 'sale' });
    expect(i.lines[0]).toMatchObject({ quantity: 4000, unitValue: 0.12, lineValue: 480, originCountry: 'KE', hsCode: '690410' });
    expect(i.lines[1]).toMatchObject({ lineValue: 38, hsCode: '44152000' });
    expect(i.exporter).toEqual({ name: 'Jenga Bricks Ltd', address: 'Jenga yard, Athi River', country: 'KE', taxNo: 'P051234567X' });
    expect(i.importer).toEqual({ name: 'Kampala Build Co', address: 'Plot 4, Industrial Area', country: 'UG', taxNo: 'TIN-77' });
    expect(i.signed).toEqual({ name: 'Achieng', for: 'Jenga Bricks Ltd', at: '2026-10-18T09:00:00.000Z' });
    expect(i.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(invoices.noteLine('frt_1')).toBe('Commercial invoice INV-2026-0042 of 2026-10-18, 3 copies');
  });

  it('refuses what customs would stop, each in words, and keeps nothing', () => {
    const invoices = new CommercialInvoiceService();
    const sign = (over: Partial<InvoiceInput>, f: Partial<Freight> = {}) => () => invoices.issue(load(f), { entity: business(), name: 'Achieng' }, input(over));
    expect(sign({ declare: false })).toThrow(/declaration/);
    expect(sign({ number: '  ' })).toThrow(/your own number/);
    expect(sign({ currency: 'dollars' })).toThrow(/three letters/);
    expect(sign({ importer: { name: 'X', country: 'ZZ' } })).toThrow(/country of the buyer/);
    expect(sign({ lines: [] })).toThrow(/at least one line/);
    expect(sign({ lines: [{ ...input().lines[0], hsCode: '69' }] })).toThrow(/Line 1: the HS code is 6 to 10 digits/);
    expect(sign({ lines: [{ ...input().lines[0], originCountry: 'XX' }] })).toThrow(/Line 1: choose the country/);
    expect(sign({ lines: [{ ...input().lines[0], quantity: 2.5 }] })).toThrow(/whole number/);
    expect(sign({ lines: [{ ...input().lines[0], netKg: 1300 }] })).toThrow(/1300 kg net on the invoice, more than the load's 1200 kg gross/);
    expect(sign({}, { status: 'delivered' })).toThrow(/delivered/);
    expect(sign({}, { status: 'cancelled' })).toThrow(/cancelled/);
    expect(sign({}, { postedByDid: 'did:glos:somebody-else' })).toThrow(/business that posted the load/);
    expect(invoices.all('frt_1')).toHaveLength(0);
  });

  it('is never changed: a new one takes its place, and the one it replaced stays on the record, marked', () => {
    const invoices = new CommercialInvoiceService();
    const first = invoices.issue(load(), { entity: business(), name: 'Achieng' }, input(), Date.parse('2026-10-18T09:00:00Z'));
    const second = invoices.issue(load(), { entity: business(), name: 'Otieno' }, input({ number: 'INV-2026-0043' }), Date.parse('2026-10-18T10:00:00Z'));
    expect(second.supersedes).toBe(first.invoiceId);
    expect(invoices.current('frt_1')!.invoiceId).toBe(second.invoiceId);
    const view = invoices.view(load(), true);
    expect(view.crossesBorder).toBe(true);
    expect(view.earlier).toEqual([{ invoiceId: first.invoiceId, number: 'INV-2026-0042', issuedOn: '2026-10-18', signedBy: 'Achieng', signedAt: '2026-10-18T09:00:00.000Z', supersededAt: '2026-10-18T10:00:00.000Z' }]);
    // The replaced one is kept as it was signed: its fingerprint is still the fingerprint of what it says.
    expect(invoices.all('frt_1').find((i) => i.invoiceId === first.invoiceId)!.fingerprint).toBe(first.fingerprint);
  });

  it('prints three copies, one a page, each saying which it is, with the shipper’s HS codes and the pouch', () => {
    const invoices = new CommercialInvoiceService();
    const html = invoices.htmlFor(invoices.issue(load(), { entity: business(), name: 'Achieng' }, input()));
    expect((html.match(/<section class="copy">/g) ?? []).length).toBe(3);
    for (const n of [1, 2, 3]) expect(html).toContain(`Copy ${n} of 3`);
    expect(html).toContain('6904.10');
    expect(html).toContain('4415.20.00');
    expect(html).toContain('USD 518.00');
    expect(html).toContain('SeeBuyGet does not classify goods');
    expect(html).toContain('All 3 copies go in a clear pouch on the outside of package 1');
    expect(html).toContain('Signed electronically</b> by Achieng for Jenga Bricks Ltd');
    expect(html).toContain('.copy + .copy { break-before: page; }');
  });

  it('holds a business’s load crossing a border until its invoice is signed, or its own paper is said to travel', () => {
    const invoices = new CommercialInvoiceService();
    expect(invoices.pickupRefusal(load(), true)).toMatch(/^This load crosses a border and the shipper has not signed its commercial invoice/);
    // Not a business’s load, or not crossing a border: nothing is asked of the papers.
    expect(invoices.pickupRefusal(load(), false)).toBeUndefined();
    expect(invoices.pickupRefusal(load({ destCountry: 'KE' }), true)).toBeUndefined();
    expect(invoices.view(load(), true).collectable).toBe(false);
    // The shipper’s word that its own paper travels: the goods may go, and box 5 says whose paper it is.
    const said = invoices.sayOwnPaper(load(), { entity: business(), name: 'Achieng' }, true, Date.parse('2026-10-18T09:00:00Z'))!;
    expect(said).toMatchObject({ by: 'Achieng', for: 'Jenga Bricks Ltd' });
    expect(invoices.pickupRefusal(load(), true)).toBeUndefined();
    expect(invoices.view(load(), true)).toMatchObject({ collectable: true, ownPaper: { by: 'Achieng' } });
    expect(invoices.noteLine('frt_1')).toBe("Commercial invoice: the shipper's own, travelling with the goods (said by Achieng for Jenga Bricks Ltd, 2026-10-18)");
    // Taken back: held again — until an invoice is signed here.
    invoices.sayOwnPaper(load(), { entity: business(), name: 'Achieng' }, false);
    expect(invoices.pickupRefusal(load(), true)).toBeDefined();
    invoices.issue(load(), { entity: business(), name: 'Achieng' }, input());
    expect(invoices.pickupRefusal(load(), true)).toBeUndefined();
    // Only the business that posted the load says so.
    expect(() => invoices.sayOwnPaper(load({ postedByDid: 'did:glos:other' }), { entity: business(), name: 'A' }, true)).toThrow(/business that posted the load/);
  });

  it('reads HS codes the way people write them, and knows a load crossing a border', () => {
    expect(cleanHsCode('8471.30.00')).toBe('84713000');
    expect(cleanHsCode('8471')).toBeUndefined();
    expect(cleanHsCode('84713000001')).toBeUndefined();
    expect(hsDisplay('847130')).toBe('8471.30');
    expect(crossesBorder({ pickupCountry: 'KE', destCountry: 'UG' })).toBe(true);
    expect(crossesBorder({ pickupCountry: 'KE', destCountry: 'KE' })).toBe(false);
    expect(crossesBorder({ pickupCountry: 'KE' })).toBe(false);
  });

  it('2026-11-22 — is not asked for a load between two EU countries, where no customs read it; the road still leaves the country (BG-2)', () => {
    const invoices = new CommercialInvoiceService();
    const eu = load({ pickupCountry: 'NL', destCountry: 'BG' });
    expect(crossesCustomsBorder(eu)).toBe(false);
    expect(crossesCustomsBorder(load())).toBe(true);
    // A company's seal rule and the seven-point inspection read the road, which still crosses.
    expect(crossesBorder(eu)).toBe(true);
    expect(invoices.pickupRefusal(eu, true)).toBeUndefined();
    expect(invoices.view(eu, true)).toMatchObject({ crossesBorder: false, withinUnion: 'EU', collectable: true });
    expect(invoices.view(load(), true).withinUnion).toBeUndefined();
    expect(carrierReadsInvoice({ ...eu, claimedBy: 'did:d', pickedUpAt: '2026-11-22T08:00:00Z' }, 'did:d')).toBe(false);
  });
});

describe('the package labels', () => {
  const base = { loadCode: 'FRT-101', description: 'Clay bricks', trackingKey: 'T-ABCDE', trackingUrl: 'https://seebuyget.com/send/?track=T-ABCDE', from: { name: 'Jenga Bricks Ltd', place: 'Athi River', country: 'Kenya' }, to: { name: 'Kampala Build Co', place: 'Kampala depot', country: 'Uganda' }, grossKg: 1200, marks: ['Fragile'] };

  it('prints one label a package, ours on top and the GS1-128 barcode with its SSCC below', () => {
    const codes = [ssccOf('6161234', 3, 0), ssccOf('6161234', 3, 1), ssccOf('6161234', 3, 2)];
    const html = packageLabelsHtml({ ...base, packages: 3, codes, companyPrefixLength: 7, papers: 'In the pouch: commercial invoice INV-1, 3 copies' });
    expect((html.match(/<svg class="label"/g) ?? []).length).toBe(3);
    expect(html).toContain('Package 2 of 3');
    for (const c of codes) expect(html).toContain(`(00) ${c}`);
    expect(html).toContain(`3 6161234 000000000 ${codes[0][17]}`);
    expect(html).toContain('@page { size: 100mm 150mm; margin: 0; }');
    // The papers are said once, on the package the pouch is on.
    expect((html.match(/In the pouch/g) ?? []).length).toBe(1);
  });

  // 2026-12-24 — two pallets and a roll cage under one consignment: each label says which of them it is on.
  it('says on each label what that package is, holds and weighs, where the sender gave a line for each kind', () => {
    const units = [
      { kind: 'Euro pallet', kg: 480, contents: 'Red bricks' },
      { kind: 'Roll cage', kg: 720 },
    ];
    const labels = packageLabelsHtml({ ...base, packages: 2, units, codes: [] }).split('<svg class="label"').slice(1);
    expect(labels[0]).toContain('Euro pallet, 480 kg of 1,200 kg');
    expect(labels[0]).toContain('Red bricks');
    expect(labels[0]).not.toContain('Roll cage');
    expect(labels[1]).toContain('Roll cage, 720 kg of 1,200 kg');
    // Nothing said of what is in it: the load's own description.
    expect(labels[1]).toContain('Clay bricks');
    const zpl = packageLabelsZpl({ ...base, packages: 2, units, codes: [] });
    for (const words of ['Euro pallet, 480 kg of 1,200 kg', 'Red bricks', 'Roll cage, 720 kg of 1,200 kg']) expect(zpl).toContain(words);
    expect(packageLabelsHtml({ ...base, packages: 2, codes: [] })).toContain('Load gross 1,200 kg');
  });

  it('carries the sender’s and receiver’s GLNs, and the ship-to as its own barcode above a shorter SSCC — both on the label (2026-11-09)', () => {
    const gln = (body: string) => `${body}${gs1CheckDigit(body)}`;
    const from = gln('871111111111');
    const to = gln('871222222222');
    const shipTo = gln('871333333333');
    const sscc = ssccOf('6161234', 3, 0);
    const html = packageLabelsHtml({ ...base, from: { ...base.from, gln: from }, to: { ...base.to, gln: to }, shipToGln: shipTo, packages: 1, codes: [sscc], companyPrefixLength: 7 });
    expect(html).toContain(`GLN ${from}`);
    expect(html).toContain(`GLN ${to}`);
    const at = (digits: string, y: number, h: number) => gs1_128SvgGroup(digits, (100 - gs1_128Width(digits, 0.5)) / 2, y, 0.5, h);
    // The ship-to's bars, 12 mm from 95 mm; the SSCC's 22 mm from 119.5 mm — ending above its line at 146 mm.
    expect(html).toContain(at(`410${shipTo}`, 95, 12));
    expect(html).toContain(at(`00${sscc}`, 119.5, 22));
    expect(html).toContain(`(410) ${shipTo}`);
    // With no SSCC, the ship-to's bars are the tall ones; with no ship-to, the label as it always was.
    expect(packageLabelsHtml({ ...base, shipToGln: shipTo, codes: [] })).toContain(at(`410${shipTo}`, 95, 36));
    const plain = packageLabelsHtml({ ...base, packages: 1, codes: [sscc], companyPrefixLength: 7 });
    expect(plain).toContain(at(`00${sscc}`, 113, 28));
    expect(plain).not.toContain('SHIP TO');
    // The thermal printer gets the same two barcodes.
    const zpl = packageLabelsZpl({ ...base, shipToGln: shipTo, packages: 1, codes: [sscc], companyPrefixLength: 7 });
    expect(zpl).toContain(`>;>8410${shipTo}`);
    expect(zpl).toContain(`>;>800${sscc}`);
  });

  it('prints the shipment’s GSIN on every label: beside the ship-to, else beside the SSCC, else on a row of its own (2026-11-09)', () => {
    const gsin = gsinOf('6161234', 3, 7);
    const sscc = ssccOf('6161234', 3, 0);
    const shipTo = `871333333333${gs1CheckDigit('871333333333')}`;
    const line = `GSIN (402) ${gsin}`;
    const both = packageLabelsHtml({ ...base, gsin, shipToGln: shipTo, packages: 2, codes: [sscc, ssccOf('6161234', 3, 1)], companyPrefixLength: 7 });
    expect(both.match(new RegExp(line.replace(/[()]/g, '\\$&'), 'g'))).toHaveLength(2);
    expect(both).toContain(`<text x="96" y="93.5" font-size="2.8" fill="#555" font-family="monospace" text-anchor="end">${line}</text>`);
    expect(packageLabelsHtml({ ...base, gsin, packages: 1, codes: [sscc], companyPrefixLength: 7 })).toContain(`<text x="96" y="104" font-size="2.8" fill="#555" font-family="monospace" text-anchor="end">${line}</text>`);
    const alone = packageLabelsHtml({ ...base, gsin, codes: [] });
    expect(alone).toContain('SHIPMENT (GSIN)');
    expect(alone).toContain(`>(402) ${gsin}<`);
    expect(packageLabelsHtml({ ...base, codes: [] })).not.toContain('GSIN');
    // The thermal printer says it too.
    expect(packageLabelsZpl({ ...base, gsin, packages: 1, codes: [sscc], companyPrefixLength: 7 })).toContain(`^FD${line}^FS`);
    expect(packageLabelsZpl({ ...base, gsin, codes: [] })).toContain(`^FD(402) ${gsin}^FS`);
  });

  it('is ours alone without a shipper’s GS1 codes, and one label for a load whose packages were not counted', () => {
    const html = packageLabelsHtml({ ...base, codes: [] });
    expect((html.match(/<svg class="label"/g) ?? []).length).toBe(1);
    expect(html).toContain('Package 1 of 1');
    expect(html).not.toContain('SSCC');
    expect(html).toContain('FRT-101');
    // Addressed to a place with no named receiver: the place once, then its country.
    const toPlace = packageLabelsHtml({ ...base, to: { name: 'Kampala depot', place: 'Kampala depot', country: 'Uganda' }, codes: [] });
    expect(toPlace.match(/Kampala depot/g)).toHaveLength(1);
    expect(toPlace).toContain('>Uganda<');
  });
});
