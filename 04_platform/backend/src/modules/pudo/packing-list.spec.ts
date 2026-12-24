import { readQrSvg } from '../../../test/qr-read';
import { packingListPage, type PackingListInput } from './packing-list';

/** 2026-12-24 — the packing list: which package holds what, in the numbers of its label, and never a price. */
describe('the packing list', () => {
  const list = (over: Partial<PackingListInput> = {}): PackingListInput => ({
    code: 'FRT-0427',
    description: 'Garden furniture',
    trackingUrl: 'https://seebuyget.com/track/abc',
    reference: 'PO-77',
    sender: { name: 'Example Sender', address: '1 Example Street, Leiden', country: 'Netherlands' },
    consignee: { name: 'Example Consignee', address: '8 Example Road, Sofia', country: 'Bulgaria' },
    from: '1 Example Street, Leiden',
    to: 'Dock 4',
    lines: [
      { count: 2, kind: 'euro_pallet', weightKg: 240, lengthCm: 120, widthCm: 80, heightCm: 145, contents: 'Chairs', marks: 'P-001 to P-002' },
      { count: 1, kind: 'roll_cage', weightKg: 160 },
    ],
    grossKg: 640,
    volumeM3: 2.78,
    marking: 'labels',
    countries: ['NL', 'BG'],
    ...over,
  });
  const rows = (html: string) => [...html.split('<tbody>')[1].split('</tbody>')[0].matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => c[1].replace(/<span class="also".*?<\/span>/g, '')));

  it('one row a line: the numbers of the labels, what it is, holds, measures and weighs', () => {
    const html = packingListPage(list());
    expect(rows(html)).toEqual([
      ['1–2', '2', 'Euro pallet', 'Chairs', 'P-001 to P-002', '120 × 80 × 145 cm', '240 kg', '480 kg'],
      // Nothing said of its contents: the load's own description.
      ['3', '1', 'Roll cage', 'Garden furniture', '', '', '160 kg', '160 kg'],
    ]);
    const foot = html.split('<tfoot>')[1];
    expect(foot).toContain('<td class="n">3</td>');
    expect(foot).toContain('<td class="n">640 kg</td>');
    expect(html).toContain('Example Consignee');
    expect(html).toContain('PO-77');
    expect(readQrSvg(html)).toBe('https://seebuyget.com/track/abc');
  });

  it('leaves out the columns nobody filled, and the row under them still adds up', () => {
    const html = packingListPage(list({ lines: [{ count: 4, kind: 'box', weightKg: 12.5 }], grossKg: 50 }));
    expect(rows(html)).toEqual([['1–4', '4', 'Box', '12.5 kg', '50 kg']]);
    const heads = html.split('</thead>')[0].match(/<th[ >]/g)!.length;
    const span = Number(html.match(/colspan="(\d+)"/)![1]);
    expect(span + 3).toBe(heads);
    const full = packingListPage(list());
    expect(Number(full.match(/colspan="(\d+)"/)![1]) + 3).toBe(full.split('</thead>')[0].match(/<th[ >]/g)!.length);
  });

  it('in English, and beside it the languages of the two countries', () => {
    const html = packingListPage(list());
    expect(html).toContain('<h1>Packing list<span class="also" lang="nl">Paklijst</span><span class="also" lang="bg">');
    const home = packingListPage(list({ countries: ['NL', 'NL'] }));
    expect(home).not.toContain('lang="bg"');
    expect(packingListPage(list({ countries: ['GB'] }))).not.toContain('class="also"');
  });

  it('says how the packages are told apart, only where the sender said', () => {
    expect(packingListPage(list())).toContain('carries our label');
    expect(packingListPage(list({ marking: 'name' }))).toContain('the receiver’s name: Example Consignee');
    expect(packingListPage(list({ marking: 'own' }))).toContain('the sender’s own label');
    expect(packingListPage(list({ marking: undefined }))).not.toContain('Each package carries');
  });

  it('what a sender wrote is text, never the page’s own', () => {
    const html = packingListPage(list({ description: '<script>x</script>', reference: '<b>1</b>', lines: [{ count: 1, kind: 'box', weightKg: 1, contents: '<img src=x>', marks: '"><i>' }] }));
    expect(html).not.toMatch(/<script>|<img|<b>1<|"><i>/);
  });
});
