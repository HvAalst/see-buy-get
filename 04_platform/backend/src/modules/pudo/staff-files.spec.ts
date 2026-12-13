import { failNextCommitForTests, together } from '../../foundation/store/persistent-map';
import type { BlobStore } from '../../foundation/media/blob-store';
import { UPLOAD_LIMITS } from '../../foundation/media/upload-limits';
import { StaffFilesService, downloadName, shelfQuotaBytes, type FileReader, type FileStaff } from './staff-files.service';
import { FILE_BIN_DAYS, FILE_LINK_DAYS, FILE_LINKS_LIVE, FILE_VERSIONS_KEPT } from './staff-files.types';

/**
 * 2026-12-13 — THE STAFF LIBRARY (the owner: "a folder structure in the console for staff per country and I can store these
 * files in the marketing folder"; "All 3 as recommended"): files per country in the same five folders, checked by what they
 * are, replaced never overwritten, a bin, a quota; kept to the countries of the reader, one folder to administration; outside
 * only once a second member of staff approved; a link that ends; and what a shop is shown, with nobody's name on it.
 */
describe('the staff library', () => {
  const NOW = Date.parse('2026-12-13T09:00:00Z');
  const DAY = 86_400_000;
  const pdf = (words: string) => `data:application/pdf;base64,${Buffer.from(`%PDF-1.4\n${words}`).toString('base64')}`;
  const png = (words: string) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(words)]).toString('base64')}`;

  const hana: FileStaff = { name: 'Hana T.', key: 'staff:hana' };
  const dawit: FileStaff = { name: 'Dawit M.', key: 'staff:dawit' };
  /** Works in Ethiopia, no administration role. */
  const inEt: FileReader = { held: ['ET'], admin: false, key: 'staff:hana' };
  const adminEt: FileReader = { held: ['ET'], admin: true, key: 'staff:dawit' };
  const inKe: FileReader = { held: ['KE'], admin: true, key: 'staff:wanjiru' };
  /** Works in every country, with administration. */
  const everywhere: FileReader = { held: ['*'], admin: true, key: 'staff:owner' };

  let library: StaffFilesService;
  let kept: Map<string, Buffer>;

  beforeEach(() => {
    delete process.env.SBG_STAFF_FILES_QUOTA_MB;
    delete process.env.SBG_PUBLIC_URL;
    library = new StaffFilesService();
    kept = new Map();
    const blobs: BlobStore = { put: (k, b) => void kept.set(k, b), get: (k) => kept.get(k), delete: (k) => void kept.delete(k), has: (k) => kept.has(k) };
    library.useBlobsForTests(blobs);
  });

  afterEach(() => {
    failNextCommitForTests(false);
    library.onModuleDestroy();
  });

  const poster = (over: Partial<{ folder: string; subfolderId: string; title: string; language: string; kind: string; note: string; dataUrl: string; originalName: string; noPersonalData: boolean }> = {}) => ({
    folder: 'marketing',
    title: 'Shop poster A3',
    language: 'am',
    kind: 'poster',
    dataUrl: pdf('the Amharic poster'),
    originalName: 'seebuyget-shop-poster-a3-am.pdf',
    noPersonalData: true,
    ...over,
  });
  const add = (country = 'ET', over: Parameters<typeof poster>[0] = {}, staff = hana, reader = inEt) => library.add(country, poster(over), staff, reader, NOW);
  const refusal = (fn: () => unknown): { code?: string; message?: string; params?: Record<string, unknown> } => {
    try {
      fn();
    } catch (err) {
      return err as { code?: string; message?: string };
    }
    return {};
  };

  /* ------------------------------------------------------------------- adding -- */

  it('keeps a file in its country’s folder with who added it, and names the download from its title, language and version', () => {
    const row = add();
    expect(row).toMatchObject({ country: 'ET', folder: 'marketing', title: 'Shop poster A3', language: 'am', kind: 'poster', version: 1, contentType: 'application/pdf', addedBy: 'Hana T.', path: [], links: 0 });
    expect(row.fileName).toBe('seebuyget-shop-poster-a3-am-v1.pdf');
    expect(row.versions).toEqual([expect.objectContaining({ n: 1, by: 'Hana T.', originalName: 'seebuyget-shop-poster-a3-am.pdf' })]);
    // The bytes are there, and nothing of where they are kept is sent to a screen.
    expect(kept.size).toBe(1);
    expect(JSON.stringify(row)).not.toContain('blob');
    expect(JSON.stringify(row)).not.toContain('staff:hana');
    expect(library.content('ET', row.fileId, inEt).bytes.toString()).toContain('the Amharic poster');
    expect(library.changesFor('ET', inEt).items).toEqual([expect.objectContaining({ act: 'added', by: 'Hana T.', title: 'Shop poster A3', version: 1 })]);
  });

  it('a download name is plain letters whatever the title is written in; a title with none takes the kind', () => {
    expect(downloadName({ title: 'Affiche — Café Été', language: 'other', kind: 'poster' }, { n: 3, contentType: 'image/png' })).toBe('seebuyget-affiche-cafe-ete-v3.png');
    expect(downloadName({ title: 'የሱቅ ፖስተር', language: 'am', kind: 'poster' }, { n: 1, contentType: 'image/jpeg' })).toBe('seebuyget-poster-am-v1.jpg');
  });

  it('refuses a file before anything is written: no word on personal data, not what it says it is, empty title, unknown folder', () => {
    expect(refusal(() => add('ET', { noPersonalData: false }))).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'noPersonalData' } });
    // A text file named a PDF: read by its bytes, never its label.
    expect(refusal(() => add('ET', { dataUrl: `data:application/pdf;base64,${Buffer.from('just words, no PDF').toString('base64')}` })).code).toBe('UNSUPPORTED_MEDIA');
    expect(refusal(() => add('ET', { dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+' })).code).toBe('UNSUPPORTED_MEDIA');
    expect(refusal(() => add('ET', { title: ' a ' }))).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'title' } });
    expect(refusal(() => add('ET', { folder: 'secrets' }))).toMatchObject({ code: 'VALIDATION_FAILED', params: { field: 'folder' } });
    expect(refusal(() => add('ET', { language: 'xx' }))).toMatchObject({ code: 'VALIDATION_FAILED', params: { field: 'language' } });
    expect(refusal(() => add('ET', { kind: 'virus' }))).toMatchObject({ code: 'VALIDATION_FAILED', params: { field: 'kind' } });
    expect(refusal(() => add('XX')).code).toBe('NOT_FOUND');
    expect(kept.size).toBe(0);
    expect(library.list(inEt, {}).total).toBe(0);
  });

  it('refuses a file over the most one may be, and one the shelf has no room for', () => {
    const big = `data:application/pdf;base64,${Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(UPLOAD_LIMITS.staffFile)]).toString('base64')}`;
    expect(refusal(() => add('ET', { dataUrl: big })).code).toBe('MEDIA_TOO_LARGE');
    process.env.SBG_STAFF_FILES_QUOTA_MB = '1';
    expect(shelfQuotaBytes()).toBe(1024 * 1024);
    add('ET', { dataUrl: pdf('a'.repeat(700_000)) });
    const full = refusal(() => add('ET', { title: 'Another poster', dataUrl: pdf('b'.repeat(700_000)) }));
    expect(full.code).toBe('NO_ROOM');
    expect(full.params).toMatchObject({ quotaBytes: 1024 * 1024 });
    // Another country's shelf has its own room.
    expect(add('KE', { title: 'Another poster', dataUrl: pdf('b'.repeat(700_000)) }, hana, inKe).country).toBe('KE');
    expect(library.shelves(inEt).shelves.find((s) => s.country === 'ET')).toMatchObject({ quotaBytes: 1024 * 1024, usedBytes: 700_000 + 9 });
  });

  it('one file with versions, never two beside each other: the same bytes, or the same title and language in one place, are refused', () => {
    const first = add();
    expect(refusal(() => add('ET', { title: 'The same file again' }))).toMatchObject({ code: 'DUPLICATE', params: { fileId: first.fileId, title: 'Shop poster A3' } });
    expect(refusal(() => add('ET', { title: 'shop POSTER a3', dataUrl: pdf('other bytes') }))).toMatchObject({ code: 'DUPLICATE', params: { field: 'title' } });
    // Another language is another file; so is the same title in another folder.
    expect(add('ET', { language: 'en', dataUrl: pdf('the English poster') }).language).toBe('en');
    expect(add('ET', { folder: 'training', dataUrl: pdf('a hand-out') }).folder).toBe('training');
  });

  it('nothing of a file is kept where its record could not be written', () => {
    failNextCommitForTests();
    expect(() => together(() => add())).toThrow();
    expect(kept.size).toBe(0);
    expect(library.list(inEt, {}).total).toBe(0);
  });

  /* ------------------------------------------------------- who reads, who keeps -- */

  it('staff read the shelves of their countries and every country’s; another country’s file is one that does not exist', () => {
    const et = add();
    const ke = add('KE', { title: 'Kenya flyer', language: 'sw', kind: 'flyer', dataUrl: pdf('kenya') }, hana, inKe);
    const brand = add('*', { title: 'Logo', language: 'none', kind: 'picture', dataUrl: png('logo') }, hana, everywhere);

    expect(library.list(inEt, {}).items.map((f) => f.title)).toEqual(['Logo', 'Shop poster A3']);
    expect(library.list(inKe, {}).items.map((f) => f.title)).toEqual(['Kenya flyer', 'Logo']);
    expect(library.list(everywhere, {}).total).toBe(3);
    // Asked for by its country's name, another country's shelf is empty; opened by its id, it is not there.
    expect(library.list(inEt, { country: 'KE' }).total).toBe(0);
    expect(refusal(() => library.detail('KE', ke.fileId, inEt)).code).toBe('NOT_FOUND');
    expect(refusal(() => library.content('KE', ke.fileId, inEt)).code).toBe('NOT_FOUND');
    expect(refusal(() => library.changesFor('KE', inEt)).code).toBe('NOT_FOUND');
    // A file asked for under another shelf than its own is not found either.
    expect(refusal(() => library.detail('*', et.fileId, inEt)).code).toBe('NOT_FOUND');
    expect(library.content('*', brand.fileId, inEt).contentType).toBe('image/png');

    expect(library.shelves(inEt).shelves.map((s) => [s.country, s.mayWrite])).toEqual([
      ['*', false],
      ['ET', true],
    ]);
    // Somebody who works everywhere sees every shelf in use — and the one they picked at the top, alone with every country's.
    expect(library.shelves(everywhere).shelves.map((s) => s.country)).toEqual(['*', 'ET', 'KE']);
    expect(library.shelves({ ...everywhere, picked: 'KE' }).shelves.map((s) => s.country)).toEqual(['*', 'KE']);
    expect(library.list({ ...everywhere, picked: 'KE' }, {}).items.map((f) => f.title)).toEqual(['Kenya flyer', 'Logo']);
  });

  it('a country’s shelf is kept by staff who work there; every country’s by staff who work in every country', () => {
    expect(refusal(() => add('KE')).code).toBe('NOT_FOUND');
    expect(refusal(() => add('*'))).toMatchObject({ code: 'FORBIDDEN' });
    const brand = add('*', { title: 'Brand guide', language: 'en', kind: 'guide' }, hana, everywhere);
    expect(refusal(() => library.remove('*', brand.fileId, hana, inEt)).code).toBe('FORBIDDEN');
    expect(refusal(() => library.edit('*', brand.fileId, { title: 'Mine now' }, hana, inEt)).code).toBe('FORBIDDEN');
    expect(refusal(() => library.makeSubfolder('*', { folder: 'marketing', name: 'Logos' }, hana, inEt)).code).toBe('FORBIDDEN');
    expect(library.list(inEt, {}).items[0].title).toBe('Brand guide');
  });

  it('"Company and legal" is the administration role’s alone: not listed, not counted, not opened, not written by anybody else', () => {
    const paper = add('ET', { folder: 'company', title: 'Registration certificate', language: 'am', kind: 'other' }, dawit, adminEt);
    expect(library.list(adminEt, {}).items.map((f) => f.title)).toEqual(['Registration certificate']);
    expect(library.list(inEt, {}).total).toBe(0);
    expect(library.list(inEt, { folder: 'company' }).total).toBe(0);
    expect(refusal(() => library.detail('ET', paper.fileId, inEt)).code).toBe('NOT_FOUND');
    expect(refusal(() => library.content('ET', paper.fileId, inEt)).code).toBe('NOT_FOUND');
    expect(refusal(() => add('ET', { folder: 'company', title: 'Slipped in', dataUrl: pdf('x') })).code).toBe('FORBIDDEN');
    expect(library.changesFor('ET', inEt).total).toBe(0);
    expect(library.changesFor('ET', adminEt).total).toBe(1);
    const shelf = library.shelves(inEt).shelves.find((s) => s.country === 'ET')!;
    expect(shelf.folders.map((f) => f.folder)).toEqual(['marketing', 'training', 'forms', 'operations']);
    expect(library.shelves(adminEt).shelves.find((s) => s.country === 'ET')!.folders.find((f) => f.folder === 'company')).toEqual({ folder: 'company', files: 1, adminOnly: true });
    // Never shared outside, and nothing shared outside is moved into it.
    expect(refusal(() => library.askOutside('ET', paper.fileId, {}, dawit, adminEt)).code).toBe('INVALID_STATE');
    const open = add('ET', { dataUrl: pdf('open') });
    library.askOutside('ET', open.fileId, {}, hana, inEt, NOW);
    expect(refusal(() => library.edit('ET', open.fileId, { folder: 'company' }, dawit, adminEt)).code).toBe('INVALID_STATE');
  });

  /* ------------------------------------------------------- finding and paging -- */

  it('is searched by title, note, name, kind, language and folder, and handed over a page at a time', () => {
    for (let i = 1; i <= 23; i++) add('ET', { title: `Flyer ${String(i).padStart(2, '0')}`, kind: 'flyer', language: i % 2 ? 'am' : 'en', dataUrl: pdf(`flyer ${i}`), originalName: `flyer-${i}.pdf`, note: i === 7 ? 'For the Merkato market' : '' });
    add('ET', { folder: 'training', title: 'Counter hand-out', kind: 'guide', language: 'am', dataUrl: pdf('hand-out') });

    const first = library.list(inEt, {});
    expect(first).toMatchObject({ total: 24, offset: 0, limit: 20 });
    expect(first.items).toHaveLength(20);
    expect(library.list(inEt, { offset: 20 }).items.map((f) => f.title)).toEqual(['Flyer 20', 'Flyer 21', 'Flyer 22', 'Flyer 23']);
    expect(library.list(inEt, { limit: 5000 }).limit).toBe(100);

    expect(library.list(inEt, { q: 'merkato' }).items.map((f) => f.title)).toEqual(['Flyer 07']);
    expect(library.list(inEt, { q: 'flyer-12.pdf' }).items.map((f) => f.title)).toEqual(['Flyer 12']);
    expect(library.list(inEt, { q: 'hand-out counter' }).items.map((f) => f.title)).toEqual(['Counter hand-out']);
    expect(library.list(inEt, { folder: 'training' }).total).toBe(1);
    expect(library.list(inEt, { kind: 'flyer', language: 'en' }).total).toBe(11);
    expect(library.list(inEt, { q: 'nothing like it' }).total).toBe(0);
  });

  /* ------------------------------------------------------------------ folders -- */

  it('folders inside a folder: two deep, one name once, removed only when empty; a search reads past them', () => {
    const posters = library.makeSubfolder('ET', { folder: 'marketing', name: 'Posters' }, hana, inEt, NOW);
    const windows = library.makeSubfolder('ET', { folder: 'marketing', parentId: posters.subfolderId, name: 'Shop window' }, hana, inEt, NOW);
    expect(refusal(() => library.makeSubfolder('ET', { folder: 'marketing', parentId: windows.subfolderId, name: 'Too deep' }, hana, inEt)).code).toBe('INVALID_STATE');
    expect(refusal(() => library.makeSubfolder('ET', { folder: 'marketing', name: 'posters' }, hana, inEt))).toMatchObject({ code: 'DUPLICATE', params: { field: 'name' } });
    // A folder of another folder, or of another country, is not a place to put it in.
    expect(refusal(() => library.makeSubfolder('ET', { folder: 'training', parentId: posters.subfolderId, name: 'Elsewhere' }, hana, inEt)).code).toBe('NOT_FOUND');

    const file = add('ET', { subfolderId: windows.subfolderId });
    expect(file.path).toEqual(['Posters', 'Shop window']);
    expect(library.list(inEt, { folder: 'marketing', subfolderId: '' }).total).toBe(0);
    expect(library.list(inEt, { folder: 'marketing', subfolderId: windows.subfolderId }).total).toBe(1);
    expect(library.list(inEt, { folder: 'marketing', subfolderId: '', q: 'shop window' }).total).toBe(1);
    const shelf = library.shelves(inEt).shelves.find((s) => s.country === 'ET')!;
    expect(shelf.subfolders.map((s) => [s.name, s.files])).toEqual([
      ['Posters', 0],
      ['Shop window', 1],
    ]);
    expect(shelf.folders.find((f) => f.folder === 'marketing')!.files).toBe(1);

    expect(refusal(() => library.removeSubfolder('ET', windows.subfolderId, hana, inEt)).code).toBe('INVALID_STATE');
    expect(refusal(() => library.removeSubfolder('ET', posters.subfolderId, hana, inEt)).code).toBe('INVALID_STATE');
    expect(library.renameSubfolder('ET', windows.subfolderId, 'Windows', hana, inEt, NOW)).toMatchObject({ name: 'Windows', files: 1 });
    // Moved out, the folder is empty and goes; the file is in the folder itself.
    expect(library.edit('ET', file.fileId, { subfolderId: '' }, hana, inEt, NOW).path).toEqual([]);
    expect(library.removeSubfolder('ET', windows.subfolderId, hana, inEt, NOW)).toEqual({ removed: true });
    expect(refusal(() => library.removeSubfolder('KE', posters.subfolderId, hana, inKe)).code).toBe('NOT_FOUND');
  });

  /* ----------------------------------------------------------------- versions -- */

  it('a replaced file keeps its earlier versions, with who, when and why; each is still opened', () => {
    const file = add();
    expect(refusal(() => library.replace('ET', file.fileId, { dataUrl: pdf('new price'), why: '', noPersonalData: true }, dawit, adminEt))).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'why' } });
    expect(refusal(() => library.replace('ET', file.fileId, { dataUrl: pdf('the Amharic poster'), why: 'The same again', noPersonalData: true }, dawit, adminEt)).code).toBe('DUPLICATE');
    expect(refusal(() => library.replace('ET', file.fileId, { dataUrl: pdf('new price'), why: 'New price', noPersonalData: false }, dawit, adminEt)).code).toBe('FIELD_REQUIRED');
    const next = library.replace('ET', file.fileId, { dataUrl: pdf('new price'), why: 'New price on step one', noPersonalData: true }, dawit, adminEt, NOW + DAY);
    expect(next).toMatchObject({ version: 2, fileName: 'seebuyget-shop-poster-a3-am-v2.pdf', addedBy: 'Hana T.' });
    expect(next.versions.map((v) => [v.n, v.by, v.why])).toEqual([
      [2, 'Dawit M.', 'New price on step one'],
      [1, 'Hana T.', undefined],
    ]);
    expect(library.content('ET', file.fileId, inEt).bytes.toString()).toContain('new price');
    expect(library.content('ET', file.fileId, inEt, 1).bytes.toString()).toContain('the Amharic poster');
    expect(refusal(() => library.content('ET', file.fileId, inEt, 9)).code).toBe('NOT_FOUND');
  });

  it('keeps a handful of versions: the oldest goes, bytes and all — never the one shared outside', () => {
    const file = add();
    library.askOutside('ET', file.fileId, {}, hana, inEt, NOW);
    library.approveOutside('ET', file.fileId, dawit, adminEt, NOW);
    for (let n = 2; n <= FILE_VERSIONS_KEPT + 2; n++) library.replace('ET', file.fileId, { dataUrl: pdf(`version ${n}`), why: `Change ${n}`, noPersonalData: true }, hana, inEt, NOW + n);
    const row = library.detail('ET', file.fileId, inEt).file;
    expect(row.versions).toHaveLength(FILE_VERSIONS_KEPT);
    // Version 1 is what outside gets, so it stayed; versions 2 and 3 went.
    expect(row.versions.map((v) => v.n)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 1]);
    expect(kept.size).toBe(FILE_VERSIONS_KEPT);
    expect(library.changesFor('ET', inEt, { fileId: file.fileId, limit: 100 }).items.filter((c) => c.act === 'version_dropped').map((c) => c.version)).toEqual([3, 2]);
  });

  /* ---------------------------------------------------------------------- bin -- */

  it('a removed file is in the bin for 30 days, put back within them, and gone after — its bytes too; the changes stay', () => {
    const file = add();
    const gone = library.remove('ET', file.fileId, dawit, adminEt, NOW);
    expect(gone).toMatchObject({ removedBy: 'Dawit M.', goesAt: new Date(NOW + FILE_BIN_DAYS * DAY).toISOString() });
    expect(library.list(inEt, {}).total).toBe(0);
    expect(library.list(inEt, { show: 'bin' }).items.map((f) => f.title)).toEqual(['Shop poster A3']);
    expect(library.shelves(inEt).shelves.find((s) => s.country === 'ET')).toMatchObject({ inBin: 1 });
    // In the bin nothing is changed, and its place is free for another.
    expect(refusal(() => library.edit('ET', file.fileId, { title: 'Changed in the bin' }, hana, inEt)).code).toBe('INVALID_STATE');
    expect(refusal(() => library.replace('ET', file.fileId, { dataUrl: pdf('x'), why: 'In the bin', noPersonalData: true }, hana, inEt)).code).toBe('INVALID_STATE');

    expect(library.restore('ET', file.fileId, hana, inEt, NOW + DAY).removedAt).toBeUndefined();
    expect(library.list(inEt, {}).total).toBe(1);

    library.remove('ET', file.fileId, hana, inEt, NOW + 2 * DAY);
    expect(library.sweep(NOW + 2 * DAY + FILE_BIN_DAYS * DAY - 1)).toEqual({ deleted: 0 });
    expect(kept.size).toBe(1);
    expect(library.sweep(NOW + 2 * DAY + FILE_BIN_DAYS * DAY)).toEqual({ deleted: 1 });
    expect(kept.size).toBe(0);
    expect(library.list(inEt, { show: 'bin' }).total).toBe(0);
    expect(refusal(() => library.restore('ET', file.fileId, hana, inEt)).code).toBe('NOT_FOUND');
    expect(library.changesFor('ET', inEt).items.map((c) => c.act)).toEqual(['deleted', 'removed', 'restored', 'removed', 'added']);
    // searched, like every staff list: by what was done, by whom, by the title
    expect(library.changesFor('ET', inEt, { q: 'restored' }).items.map((c) => c.act)).toEqual(['restored']);
    expect(library.changesFor('ET', inEt, { q: 'nothing like this' }).total).toBe(0);
  });

  it('a file put back whose title was taken meanwhile is refused, and one whose folder is gone goes back to the folder itself', () => {
    const sub = library.makeSubfolder('ET', { folder: 'marketing', name: 'Old campaign' }, hana, inEt, NOW);
    const file = add('ET', { subfolderId: sub.subfolderId });
    library.remove('ET', file.fileId, hana, inEt, NOW);
    library.removeSubfolder('ET', sub.subfolderId, hana, inEt, NOW);
    add('ET', { dataUrl: pdf('its successor') });
    expect(refusal(() => library.restore('ET', file.fileId, hana, inEt)).code).toBe('DUPLICATE');
    library.edit('ET', library.list(inEt, {}).items[0].fileId, { title: 'Shop poster A3 (new)' }, hana, inEt, NOW);
    expect(library.restore('ET', file.fileId, hana, inEt, NOW)).toMatchObject({ path: [], folder: 'marketing' });
  });

  it('an administrator deletes a file at once, with why — personal data put there by mistake does not wait 30 days', () => {
    const file = add();
    expect(refusal(() => library.deleteNow('ET', file.fileId, 'A customer list was in it', hana, inEt)).code).toBe('FORBIDDEN');
    expect(refusal(() => library.deleteNow('ET', file.fileId, ' ', dawit, adminEt))).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'why' } });
    expect(refusal(() => library.deleteNow('ET', file.fileId, 'A customer list was in it', dawit, inKe)).code).toBe('NOT_FOUND');
    expect(library.deleteNow('ET', file.fileId, 'A customer list was in it', dawit, adminEt, NOW)).toEqual({ deleted: true });
    expect(kept.size).toBe(0);
    expect(library.list(adminEt, {}).total + library.list(adminEt, { show: 'bin' }).total).toBe(0);
    expect(library.changesFor('ET', adminEt).items[0]).toMatchObject({ act: 'deleted_now', by: 'Dawit M.', why: 'A customer list was in it', title: 'Shop poster A3' });
  });

  /* ------------------------------------------------------------------ outside -- */

  it('goes outside only by two: one asks, another approves; the one who asked cannot approve', () => {
    const file = add();
    expect(refusal(() => library.approveOutside('ET', file.fileId, dawit, adminEt)).code).toBe('INVALID_STATE');
    expect(refusal(() => library.makeLink('ET', file.fileId, hana, inEt)).code).toBe('INVALID_STATE');
    const asked = library.askOutside('ET', file.fileId, { shops: true }, hana, inEt, NOW);
    expect(asked.ask).toEqual({ version: 1, shops: true, askedBy: 'Hana T.', askedAt: new Date(NOW).toISOString(), mine: true });
    expect(asked.shared).toBeUndefined();
    // Still nothing outside while it waits.
    expect(library.materialsFor('ET')).toEqual([]);
    expect(library.list(inEt, { show: 'waiting' }).total).toBe(1);
    expect(library.shelves(adminEt).shelves.find((s) => s.country === 'ET')).toMatchObject({ waiting: 1 });
    expect(library.detail('ET', file.fileId, adminEt).file.ask).toMatchObject({ mine: false });
    // What the staff notices read: the file, its shelf, the version asked, and who asked (who is not the one told).
    expect(library.waitingForSecond()).toEqual([{ fileId: file.fileId, country: 'ET', version: 1, asker: { name: 'Hana T.', key: 'staff:hana' } }]);

    expect(refusal(() => library.approveOutside('ET', file.fileId, hana, inEt))).toMatchObject({ code: 'FORBIDDEN' });
    expect(refusal(() => library.approveOutside('ET', file.fileId, { name: 'Somebody of Kenya', key: 'staff:wanjiru' }, inKe)).code).toBe('NOT_FOUND');
    const approved = library.approveOutside('ET', file.fileId, dawit, adminEt, NOW + 60_000);
    expect(approved.ask).toBeUndefined();
    expect(approved.shared).toEqual({ version: 1, shops: true, askedBy: 'Hana T.', approvedBy: 'Dawit M.', approvedAt: new Date(NOW + 60_000).toISOString() });
    expect(library.list(inEt, { show: 'waiting' }).total).toBe(0);
    expect(library.waitingForSecond()).toEqual([]);
    expect(refusal(() => library.askOutside('ET', file.fileId, { shops: true }, hana, inEt)).code).toBe('INVALID_STATE');
  });

  it('a declined ask leaves what is shared as it was, with why; shops are shown Marketing and Training only', () => {
    const file = add();
    library.askOutside('ET', file.fileId, {}, hana, inEt, NOW);
    expect(refusal(() => library.declineOutside('ET', file.fileId, '', dawit, adminEt))).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'why' } });
    const declined = library.declineOutside('ET', file.fileId, 'The price on step one is last year’s', dawit, adminEt, NOW);
    expect(declined.ask).toBeUndefined();
    expect(declined.shared).toBeUndefined();
    expect(library.changesFor('ET', inEt).items[0]).toMatchObject({ act: 'declined', why: 'The price on step one is last year’s', by: 'Dawit M.' });
    expect(library.changesFor('ET', inEt, { q: 'last year dawit' }).items.map((c) => c.act)).toEqual(['declined']);
    expect(refusal(() => library.declineOutside('ET', file.fileId, 'Again', dawit, adminEt)).code).toBe('INVALID_STATE');
    const form = add('ET', { folder: 'forms', title: 'Order form', kind: 'form', dataUrl: pdf('a form') });
    expect(refusal(() => library.askOutside('ET', form.fileId, { shops: true }, hana, inEt))).toMatchObject({ code: 'INVALID_STATE', params: { field: 'shops' } });
    expect(library.askOutside('ET', form.fileId, {}, hana, inEt, NOW).ask).toMatchObject({ shops: false });
  });

  it('a newer version waits for its own approval while the approved one stays what outside gets', () => {
    const file = add();
    library.askOutside('ET', file.fileId, { shops: true }, hana, inEt, NOW);
    library.approveOutside('ET', file.fileId, dawit, adminEt, NOW);
    const made = library.makeLink('ET', file.fileId, hana, inEt, NOW);

    const v2 = library.replace('ET', file.fileId, { dataUrl: pdf('new price'), why: 'New price', noPersonalData: true }, hana, inEt, NOW + DAY);
    expect(v2).toMatchObject({ version: 2, shared: { version: 1 } });
    expect(library.openLink(made.path.split('/').pop()!, NOW + DAY).bytes.toString()).toContain('the Amharic poster');
    expect(library.materialsFor('ET')).toEqual([expect.objectContaining({ fileName: 'seebuyget-shop-poster-a3-am-v1.pdf' })]);
    expect(library.materialContent('ET', file.fileId)!.bytes.toString()).toContain('the Amharic poster');

    // A version asked for and then replaced is asked again: the ask was for the old one.
    library.askOutside('ET', file.fileId, { shops: true }, hana, inEt, NOW + DAY);
    const v3 = library.replace('ET', file.fileId, { dataUrl: pdf('newer price'), why: 'Newer price', noPersonalData: true }, hana, inEt, NOW + 2 * DAY);
    expect(v3.ask).toBeUndefined();
    library.askOutside('ET', file.fileId, { shops: true }, hana, inEt, NOW + 2 * DAY);
    expect(library.approveOutside('ET', file.fileId, dawit, adminEt, NOW + 2 * DAY).shared).toMatchObject({ version: 3 });
    expect(library.openLink(made.path.split('/').pop()!, NOW + 2 * DAY).bytes.toString()).toContain('newer price');
    expect(library.materialsFor('ET')).toEqual([expect.objectContaining({ fileName: 'seebuyget-shop-poster-a3-am-v3.pdf' })]);
  });

  /* -------------------------------------------------------------------- links -- */

  it('a link opens the approved file for 30 days, is counted, and is stopped by one member of staff; its key is never kept', () => {
    const file = add();
    library.askOutside('ET', file.fileId, {}, hana, inEt, NOW);
    library.approveOutside('ET', file.fileId, dawit, adminEt, NOW);
    process.env.SBG_PUBLIC_URL = 'https://seebuyget.com/';
    const made = library.makeLink('ET', file.fileId, hana, inEt, NOW);
    const token = made.path.split('/').pop()!;
    expect(made.url).toBe(`https://seebuyget.com/v1/sbg/staff-files/shared/${token}`);
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(made.link).toMatchObject({ madeBy: 'Hana T.', state: 'ready', opened: 0, expiresAt: new Date(NOW + FILE_LINK_DAYS * DAY).toISOString() });
    expect(JSON.stringify(library.detail('ET', file.fileId, inEt))).not.toContain(token);

    const opened = library.openLink(token, NOW + DAY);
    expect(opened).toMatchObject({ contentType: 'application/pdf', fileName: 'seebuyget-shop-poster-a3-am-v1.pdf' });
    expect(library.detail('ET', file.fileId, inEt, NOW + DAY)).toMatchObject({ file: { links: 1 }, links: [{ opened: 1, state: 'ready', lastOpenedAt: new Date(NOW + DAY).toISOString() }] });

    // One answer for a key that never was, one that ended and one that was stopped.
    const never = refusal(() => library.openLink('x'.repeat(43), NOW));
    expect(never.code).toBe('LINK_EXPIRED');
    expect(refusal(() => library.openLink('', NOW)).message).toBe(never.message);
    expect(refusal(() => library.openLink(token, NOW + FILE_LINK_DAYS * DAY)).message).toBe(never.message);
    expect(library.detail('ET', file.fileId, inEt, NOW + FILE_LINK_DAYS * DAY).links[0].state).toBe('expired');

    const second = library.makeLink('ET', file.fileId, hana, inEt, NOW);
    expect(library.stopLink('ET', file.fileId, second.link.linkId, dawit, adminEt, NOW)).toMatchObject({ state: 'stopped' });
    expect(refusal(() => library.openLink(second.path.split('/').pop()!, NOW)).message).toBe(never.message);
    expect(refusal(() => library.stopLink('ET', file.fileId, 'sfl_none', dawit, adminEt)).code).toBe('NOT_FOUND');
  });

  it('a file stopped, removed or deleted opens nothing outside from that moment; a handful of links at most', () => {
    const file = add();
    library.askOutside('ET', file.fileId, { shops: true }, hana, inEt, NOW);
    library.approveOutside('ET', file.fileId, dawit, adminEt, NOW);
    const tokens = Array.from({ length: FILE_LINKS_LIVE }, () => library.makeLink('ET', file.fileId, hana, inEt, NOW).path.split('/').pop()!);
    expect(refusal(() => library.makeLink('ET', file.fileId, hana, inEt, NOW)).code).toBe('INVALID_STATE');

    expect(refusal(() => library.stopOutside('ET', file.fileId, '', hana, inEt))).toMatchObject({ code: 'FIELD_REQUIRED' });
    // Stopping waits for nobody: the one who asked may stop it too.
    expect(library.stopOutside('ET', file.fileId, 'The address on it changed', hana, inEt, NOW).shared).toBeUndefined();
    expect(refusal(() => library.openLink(tokens[0], NOW)).code).toBe('LINK_EXPIRED');
    expect(library.materialsFor('ET')).toEqual([]);
    expect(library.materialContent('ET', file.fileId)).toBeUndefined();
    expect(library.detail('ET', file.fileId, inEt, NOW).links.every((l) => l.state === 'not_shared')).toBe(true);

    // Approved again, the same links open again — and a file in the bin opens nothing.
    library.askOutside('ET', file.fileId, { shops: true }, hana, inEt, NOW);
    library.approveOutside('ET', file.fileId, dawit, adminEt, NOW);
    expect(library.openLink(tokens[0], NOW).bytes.length).toBeGreaterThan(0);
    library.remove('ET', file.fileId, hana, inEt, NOW);
    expect(refusal(() => library.openLink(tokens[0], NOW)).code).toBe('LINK_EXPIRED');
    expect(library.materialsFor('ET')).toEqual([]);
    // Put back, it is not shared: removing it ended that.
    expect(library.restore('ET', file.fileId, hana, inEt, NOW).shared).toBeUndefined();
  });

  /* -------------------------------------------------------------- for a shop -- */

  it('a shop is shown what was approved for shops in its country and for every country — with nobody’s name on it', () => {
    const share = (country: string, over: Parameters<typeof poster>[0], shops: boolean, reader: FileReader) => {
      const f = library.add(country, poster(over), hana, reader, NOW);
      library.askOutside(country, f.fileId, { shops }, hana, reader, NOW);
      library.approveOutside(country, f.fileId, dawit, { ...reader, key: 'staff:dawit' }, NOW);
      return f;
    };
    const et = share('ET', {}, true, inEt);
    share('ET', { folder: 'training', title: 'Counter hand-out', kind: 'guide', dataUrl: pdf('hand-out'), note: 'Print it on A4' }, true, inEt);
    const linkOnly = share('ET', { title: 'For partners only', dataUrl: pdf('partners') }, false, inEt);
    const ke = share('KE', { title: 'Kenya flyer', language: 'sw', dataUrl: pdf('kenya') }, true, inKe);
    share('*', { title: 'Brand poster', language: 'en', dataUrl: pdf('brand') }, true, everywhere);
    add('ET', { title: 'Not approved yet', dataUrl: pdf('draft') });

    const shown = library.materialsFor('et');
    expect(shown.map((m) => [m.folder, m.title])).toEqual([
      ['marketing', 'Brand poster'],
      ['marketing', 'Shop poster A3'],
      ['training', 'Counter hand-out'],
    ]);
    expect(shown[2]).toEqual({ fileId: expect.any(String), folder: 'training', title: 'Counter hand-out', language: 'am', kind: 'guide', note: 'Print it on A4', contentType: 'application/pdf', bytes: expect.any(Number), fileName: 'seebuyget-counter-hand-out-am-v1.pdf', at: new Date(NOW).toISOString() });
    expect(JSON.stringify(shown)).not.toMatch(/Hana|Dawit|staff:/);
    expect(library.materialContent('ET', et.fileId)!.fileName).toBe('seebuyget-shop-poster-a3-am-v1.pdf');
    // Another country's, and one approved for a link only, are files that do not exist for this shop.
    expect(library.materialContent('ET', ke.fileId)).toBeUndefined();
    expect(library.materialContent('ET', linkOnly.fileId)).toBeUndefined();
    expect(library.materialsFor('KE').map((m) => m.title)).toEqual(['Brand poster', 'Kenya flyer']);
    expect(library.materialsFor('NL').map((m) => m.title)).toEqual(['Brand poster']);
  });

  it('bytes the disk no longer holds: staff are told so plainly, a link is one more that opens nothing, a shop has no such file', () => {
    const file = add();
    library.askOutside('ET', file.fileId, { shops: true }, hana, inEt, NOW);
    library.approveOutside('ET', file.fileId, dawit, adminEt, NOW);
    const token = library.makeLink('ET', file.fileId, hana, inEt, NOW).path.split('/').pop()!;
    const never = refusal(() => library.openLink('x'.repeat(43), NOW));
    kept.clear();

    expect(refusal(() => library.content('ET', file.fileId, inEt))).toMatchObject({ code: 'MEDIA_EXPIRED' });
    // Whoever holds a link is not staff: the one answer every link that opens nothing gives, and it is not counted as opened.
    const gone = refusal(() => library.openLink(token, NOW));
    expect(gone.code).toBe('LINK_EXPIRED');
    expect(gone.message).toBe(never.message);
    expect(library.detail('ET', file.fileId, inEt, NOW).links[0].opened).toBe(0);
    expect(library.materialContent('ET', file.fileId)).toBeUndefined();
  });
});
