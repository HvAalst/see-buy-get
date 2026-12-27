import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import {
  ADMIN_FOLDERS,
  EVERY_SHELF,
  FILE_FOLDERS,
  FILE_KINDS,
  FILE_LANGUAGES,
  FILE_NOTE_MAX,
  FILE_TITLE_MAX,
  FILE_WHY_MAX,
  SHOP_FOLDERS,
  SUBFOLDER_DEPTH,
  SUBFOLDER_NAME_MAX,
  addLacks,
  changeLine,
  daysUntil,
  folderIsEmpty,
  foldersIn,
  languageWords,
  linkAddress,
  linkWords,
  mayNest,
  offeredFrom,
  outsideActs,
  outsideTags,
  placesIn,
  shelfFiles,
  shelfName,
  shelfToOpen,
  shelfUse,
  shelvesInOrder,
  shopsMaySee,
  titleFrom,
  trailOf,
  type AddDraft,
  type FileRow,
  type ShelfView,
  type SubfolderView,
} from './staffFiles';

/*
 * 2026-12-13 — THE STAFF LIBRARY, as the console reads it (the owner: "a folder structure in the console for staff per
 * country"). The console's own lists are the server's; the shelf first shown follows the country picked at the top; a
 * folder's place is read from the shelf; and what is offered about sharing outside follows where the file stands — the one
 * who asked is never offered Approve.
 */
const shelf = (over: Partial<ShelfView> = {}): ShelfView => ({
  country: 'ET',
  usedBytes: 0,
  quotaBytes: 1024 * 1024 * 1024,
  mayWrite: true,
  waiting: 0,
  inBin: 0,
  folders: FILE_FOLDERS.map((folder) => ({ folder, files: 0, adminOnly: folder === 'company' })),
  subfolders: [],
  ...over,
});
const sub = (subfolderId: string, name: string, over: Partial<SubfolderView> = {}): SubfolderView => ({ subfolderId, country: 'ET', folder: 'marketing', name, files: 0, ...over });
const file = (over: Partial<FileRow> = {}): FileRow => ({
  fileId: 'sf_1',
  country: 'ET',
  folder: 'marketing',
  path: [],
  title: 'Shop poster',
  language: 'am',
  kind: 'poster',
  version: 2,
  contentType: 'application/pdf',
  bytes: 2_000_000,
  fileName: 'seebuyget-shop-poster-am-v2.pdf',
  versions: [
    { n: 2, contentType: 'application/pdf', bytes: 2_000_000, at: '2026-12-13T09:00:00.000Z', by: 'Hana T.', why: 'New price' },
    { n: 1, contentType: 'application/pdf', bytes: 1_900_000, at: '2026-12-12T09:00:00.000Z', by: 'Hana T.' },
  ],
  addedAt: '2026-12-12T09:00:00.000Z',
  addedBy: 'Hana T.',
  changedAt: '2026-12-13T09:00:00.000Z',
  links: 0,
  ...over,
});

describe('the console’s lists are the server’s', () => {
  const server = readFileSync('../backend/src/modules/pudo/staff-files.types.ts', 'utf8');
  const list = (name: string): string[] => {
    const body = new RegExp(`export const ${name}(?::[^=]+)? = \\[([^\\]]*)\\]`).exec(server)?.[1];
    if (body === undefined) throw new Error(`${name} was not found in the server's file`);
    return [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  };
  const number = (name: string): number => Number(new RegExp(`export const ${name} = (\\d+);`).exec(server)?.[1]);

  it('names the same folders, kinds and languages, in the same order', () => {
    expect([...FILE_FOLDERS]).toEqual(list('FILE_FOLDERS'));
    expect([...FILE_KINDS]).toEqual(list('FILE_KINDS'));
    expect([...SHOP_FOLDERS]).toEqual(list('SHOP_FOLDERS'));
    expect([...ADMIN_FOLDERS]).toEqual(list('ADMIN_FOLDERS'));
    const appLanguages = /export const APP_WORD_LANGUAGES = \[([^\]]*)\]/.exec(readFileSync('../backend/src/foundation/countries/app-languages.ts', 'utf8'))?.[1] ?? '';
    expect([...FILE_LANGUAGES]).toEqual([...[...appLanguages.matchAll(/'([^']+)'/g)].map((m) => m[1]), 'other', 'none']);
    expect(/export const EVERY_SHELF = '\*';/.test(server)).toBe(true);
    expect(EVERY_SHELF).toBe('*');
  });

  it('holds a title, a note, a reason and a folder’s name to the same lengths, and folders to the same depth', () => {
    expect(FILE_TITLE_MAX).toBe(number('FILE_TITLE_MAX'));
    expect(FILE_NOTE_MAX).toBe(number('FILE_NOTE_MAX'));
    expect(FILE_WHY_MAX).toBe(number('FILE_WHY_MAX'));
    expect(SUBFOLDER_NAME_MAX).toBe(number('SUBFOLDER_NAME_MAX'));
    expect(SUBFOLDER_DEPTH).toBe(number('SUBFOLDER_DEPTH'));
  });
});

describe('the shelves', () => {
  const shelves = [shelf({ country: EVERY_SHELF }), shelf({ country: 'NL' }), shelf({ country: 'ET' })];

  it('are offered by name, every country’s last', () => {
    expect(shelfName('*', 'en', t)).toBe(t('tower.files.everyCountry'));
    expect(shelfName('ET', 'en', t)).toBe('Ethiopia');
    expect(shelvesInOrder(shelves, 'en', t).map((s) => s.country)).toEqual(['ET', 'NL', '*']);
  });

  it('open on the one open before, else the country picked at the top, else the first country, else every country’s', () => {
    expect(shelfToOpen(shelves, 'NL', 'ET')).toBe('ET');
    expect(shelfToOpen(shelves, 'NL', null)).toBe('NL');
    // The country picked, though another stands first.
    expect(shelfToOpen(shelves, 'ET', null)).toBe('ET');
    expect(shelfToOpen(shelves, 'ET', 'KE')).toBe('ET');
    // A shelf that is no longer the reader's is not kept open.
    expect(shelfToOpen(shelves, 'NL', 'KE')).toBe('NL');
    expect(shelfToOpen(shelves, null, null)).toBe('NL');
    expect(shelfToOpen([shelf({ country: EVERY_SHELF })], 'KE', null)).toBe('*');
    expect(shelfToOpen([], 'KE', null)).toBeNull();
  });

  it('say how full they are: nearly full at nine tenths, full at the whole', () => {
    expect(shelfUse({ usedBytes: 0, quotaBytes: 1000 })).toEqual({ percent: 0, near: false, full: false });
    expect(shelfUse({ usedBytes: 899, quotaBytes: 1000 })).toEqual({ percent: 89, near: false, full: false });
    expect(shelfUse({ usedBytes: 900, quotaBytes: 1000 })).toEqual({ percent: 90, near: true, full: false });
    expect(shelfUse({ usedBytes: 1000, quotaBytes: 1000 })).toEqual({ percent: 100, near: true, full: true });
    expect(shelfUse({ usedBytes: 5000, quotaBytes: 1000 }).percent).toBe(100);
    expect(shelfUse({ usedBytes: 0, quotaBytes: 0 })).toEqual({ percent: 100, near: true, full: true });
  });

  it('count the files the reader is shown', () => {
    expect(shelfFiles(shelf({ folders: [{ folder: 'marketing', files: 3, adminOnly: false }, { folder: 'training', files: 2, adminOnly: false }] }))).toBe(5);
  });
});

describe('folders inside a folder', () => {
  const posters = sub('f1', 'Posters', { files: 2 });
  const windows = sub('f2', 'Shop window', { parentId: 'f1' });
  const forms = sub('f3', 'Blank', { folder: 'forms' });
  const s = shelf({ subfolders: [posters, windows, forms] });

  it('are read from the shelf: directly inside a folder, or inside one of its own', () => {
    expect(foldersIn(s, 'marketing').map((x) => x.name)).toEqual(['Posters']);
    expect(foldersIn(s, 'marketing', 'f1').map((x) => x.name)).toEqual(['Shop window']);
    expect(foldersIn(s, 'forms').map((x) => x.name)).toEqual(['Blank']);
    expect(foldersIn(s, 'training')).toEqual([]);
  });

  it('have a trail from the folder down, and go no deeper than the server keeps', () => {
    expect(trailOf(s, 'f2').map((x) => x.name)).toEqual(['Posters', 'Shop window']);
    expect(trailOf(s, undefined)).toEqual([]);
    expect(trailOf(s, 'gone')).toEqual([]);
    expect(mayNest(s, undefined)).toBe(true);
    expect(mayNest(s, 'f1')).toBe(true);
    expect(mayNest(s, 'f2')).toBe(false);
    // A record that points at itself does not turn for ever.
    expect(trailOf(shelf({ subfolders: [sub('x', 'Loop', { parentId: 'x' })] }), 'x').length).toBeLessThanOrEqual(SUBFOLDER_DEPTH + 1);
  });

  it('are removed only when empty: no file, and no folder of their own', () => {
    expect(folderIsEmpty(s, posters)).toBe(false);
    expect(folderIsEmpty(s, windows)).toBe(true);
    expect(folderIsEmpty(shelf({ subfolders: [sub('f1', 'Posters'), windows] }), sub('f1', 'Posters'))).toBe(false);
  });

  it('are the places a file can be moved to: the folder itself first, then each by its whole path', () => {
    expect(placesIn(s, 'marketing', 'The folder itself')).toEqual([
      { value: '', label: 'The folder itself' },
      { value: 'f1', label: 'Posters' },
      { value: 'f2', label: 'Posters › Shop window' },
    ]);
    expect(placesIn(s, 'training', 'The folder itself')).toEqual([{ value: '', label: 'The folder itself' }]);
  });
});

describe('where a file stands outside', () => {
  const shared = { version: 2, shops: true, askedBy: 'Hana T.', approvedBy: 'Dawit M.', approvedAt: '2026-12-13T10:00:00.000Z' };
  const ask = (mine: boolean) => ({ version: 2, shops: false, askedBy: 'Hana T.', askedAt: '2026-12-13T09:30:00.000Z', mine });

  it('is said in tags: shared, shown to shops, an older version shared, waiting; a file only staff read has none', () => {
    expect(outsideTags(file(), t)).toEqual([]);
    expect(outsideTags(file({ shared }), t).map((x) => x.words)).toEqual([t('tower.files.tag.shared'), t('tower.files.tag.shops')]);
    expect(outsideTags(file({ shared: { ...shared, version: 1, shops: false } }), t)).toEqual([{ tone: 'warn', words: t('tower.files.tag.sharedOlder', { n: 1 }) }]);
    expect(outsideTags(file({ ask: ask(false) }), t)).toEqual([{ tone: 'warn', words: t('tower.files.tag.waiting') }]);
    expect(outsideTags(file({ shared, removedAt: '2026-12-13T11:00:00.000Z' }), t)).toEqual([]);
  });

  it('offers the one who asked to take it back, and somebody else to approve or not: never Approve to the one who asked', () => {
    expect(outsideActs(file(), true)).toEqual({ ask: true, approve: false, takeBack: false, decline: false, stop: false, link: false });
    expect(outsideActs(file({ ask: ask(true) }), true)).toMatchObject({ ask: false, approve: false, decline: false, takeBack: true });
    expect(outsideActs(file({ ask: ask(false) }), true)).toMatchObject({ ask: false, approve: true, decline: true, takeBack: false });
    expect(outsideActs(file({ shared }), true)).toMatchObject({ ask: true, stop: true, link: true });
  });

  it('offers nothing to a reader who does not keep the shelf, for a file in the bin, or in administration’s folder', () => {
    const none = { ask: false, approve: false, takeBack: false, decline: false, stop: false, link: false };
    expect(outsideActs(file({ ask: ask(false), shared }), false)).toEqual(none);
    expect(outsideActs(file({ removedAt: '2026-12-13T11:00:00.000Z' }), true)).toEqual(none);
    expect(outsideActs(file({ folder: 'company' }), true)).toEqual(none);
  });

  it('shows shops files from Marketing and Training only', () => {
    expect(FILE_FOLDERS.filter(shopsMaySee)).toEqual(['marketing', 'training']);
  });
});

describe('the words of a file', () => {
  it('names its language in the language itself, or says it is another or has no words', () => {
    expect(languageWords('am', t)).toBe('አማርኛ');
    expect(languageWords('en', t)).toBe('English');
    expect(languageWords('other', t)).toBe(t('tower.files.language.other'));
    expect(languageWords('none', t)).toBe(t('tower.files.language.none'));
  });

  it('says what was done, of which version, and why where it was said', () => {
    expect(changeLine({ act: 'added' }, t)).toBe(t('tower.files.act.added'));
    expect(changeLine({ act: 'replaced', version: 3 }, t)).toBe(t('tower.files.act.replaced', { n: 3 }));
    expect(changeLine({ act: 'declined', version: 2, why: 'Last year’s price' }, t)).toBe(`${t('tower.files.act.declined', { n: 2 })} — Last year’s price`);
    expect(changeLine({ act: 'deleted_now', why: 'A customer list' }, t)).toContain(t('tower.files.act.deletedNow'));
  });

  it('says whether a link still opens', () => {
    expect(linkWords('ready')).toEqual({ tone: 'ok', words: 'tower.files.link.ready' });
    expect(linkWords('not_shared').tone).toBe('warn');
    expect(t(linkWords('expired').words)).toBe(t('tower.files.link.expired'));
    expect(t(linkWords('stopped').words)).toBe(t('tower.files.link.stopped'));
  });

  it('makes a link’s whole address: the server’s own, else its path after where the console talks to', () => {
    expect(linkAddress({ url: 'https://seebuyget.com/v1/sbg/staff-files/shared/abc', path: '/v1/sbg/staff-files/shared/abc' }, 'https://api.example', 'https://ops.example')).toBe('https://seebuyget.com/v1/sbg/staff-files/shared/abc');
    expect(linkAddress({ path: '/v1/sbg/staff-files/shared/abc' }, 'https://api.example/', 'https://ops.example')).toBe('https://api.example/v1/sbg/staff-files/shared/abc');
    expect(linkAddress({ path: '/v1/sbg/staff-files/shared/abc' }, '', 'https://ops.example')).toBe('https://ops.example/v1/sbg/staff-files/shared/abc');
  });

  it('offers a title from the file’s name, without its ending and never longer than is kept', () => {
    expect(titleFrom('shop_poster-a3.final.pdf')).toBe('shop poster a3 final');
    expect(titleFrom('Poster.PDF')).toBe('Poster');
    expect(titleFrom(`${'x'.repeat(200)}.png`).length).toBe(FILE_TITLE_MAX);
  });

  it('reads the language a file’s name ends on, and takes it out of the title; anywhere else in the name it is a word', () => {
    expect(offeredFrom('seebuyget-shop-poster-a3-fr.pdf')).toEqual({ title: 'seebuyget shop poster a3', language: 'fr' });
    expect(offeredFrom('Shop_poster_AR.PDF')).toEqual({ title: 'Shop poster', language: 'ar' });
    // The library's own name of a file it gave out, and a second copy of a download.
    expect(offeredFrom('seebuyget-shop-poster-am-v2.pdf')).toEqual({ title: 'seebuyget shop poster', language: 'am' });
    expect(offeredFrom('shop-poster-nl (1).pdf')).toEqual({ title: 'shop poster', language: 'nl' });
    // Dutch and French write “en”: in the middle of a name it says no language.
    expect(offeredFrom('bus-en-chauffeur.pdf')).toEqual({ title: 'bus en chauffeur', language: '' });
    expect(offeredFrom('shop_poster-amharic.pdf')).toEqual({ title: 'shop poster amharic', language: '' });
    // A name that is nothing but a code, or leaves no title, keeps its words.
    expect(offeredFrom('fr.pdf')).toEqual({ title: 'fr', language: '' });
    expect(offeredFrom('a3-fr.pdf')).toEqual({ title: 'a3 fr', language: 'fr' });
    expect(offeredFrom(`${'x'.repeat(200)}-fr.png`)).toEqual({ title: 'x'.repeat(FILE_TITLE_MAX), language: 'fr' });
  });

  it('counts whole days until a moment, never below nought', () => {
    const now = Date.parse('2026-12-13T12:00:00.000Z');
    expect(daysUntil('2026-12-14T12:00:00.000Z', now)).toBe(1);
    expect(daysUntil('2026-12-14T12:00:01.000Z', now)).toBe(2);
    expect(daysUntil('2026-12-12T12:00:00.000Z', now)).toBe(0);
    expect(daysUntil(undefined, now)).toBe(0);
    expect(daysUntil('not a day', now)).toBe(0);
  });
});

describe('files being added', () => {
  const poster = { title: 'Shop poster', language: 'am' } as const;
  const full: AddDraft = { files: [poster, { ...poster, language: 'fr' }], kind: 'poster', noPersonalData: true };

  it('says the first thing still missing, in the order the form asks; nothing when it is ready', () => {
    expect(addLacks(full)).toBeNull();
    expect(addLacks({ ...full, files: [] })).toBe('file');
    // One file of several that lacks something is enough.
    expect(addLacks({ ...full, files: [poster, { title: ' ab ', language: 'fr' }] })).toBe('title');
    expect(addLacks({ ...full, files: [poster, { title: 'Shop poster', language: '' }] })).toBe('language');
    expect(addLacks({ ...full, kind: '' })).toBe('kind');
    expect(addLacks({ ...full, noPersonalData: false })).toBe('noPersonalData');
    expect(addLacks({ ...full, files: [], noPersonalData: false })).toBe('file');
  });

  it('says that two have the same title and language, which the server keeps one of; the same title in two languages is fine', () => {
    expect(addLacks({ ...full, files: [poster, { title: ' shop POSTER ', language: 'am' }] })).toBe('twin');
    expect(addLacks({ ...full, files: [poster, { title: 'Shop poster', language: 'en' }] })).toBeNull();
    expect(addLacks({ ...full, files: [poster, { title: 'Shop window', language: 'am' }] })).toBeNull();
  });
});
