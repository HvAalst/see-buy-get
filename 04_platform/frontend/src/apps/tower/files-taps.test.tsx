// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { FilesScreen } from './screens/FilesScreen';
import { FILES_AT_ONCE, FILE_FOLDERS, type FileDetail, type FileRow, type ShelfView, type ShelvesView } from './staffFiles';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-13 — THE STAFF LIBRARY, TAPPED THROUGH (the owner: "a folder structure in the console for staff per country and I
 * can store these files in the marketing folder"). The shelf first shown is the country picked at the top; a folder shows
 * what is directly in it; a file is added only with its kind, its language and the tick that it holds no personal data;
 * the one who asked for a file to go outside is never offered Approve; a link's address is shown when it is made; and a
 * reader who does not keep a shelf is offered nothing that writes.
 */
const shelf = (country: string, over: Partial<ShelfView> = {}): ShelfView => ({
  country,
  usedBytes: 5 * 1024 * 1024,
  quotaBytes: 1024 * 1024 * 1024,
  mayWrite: true,
  waiting: 1,
  inBin: 1,
  folders: FILE_FOLDERS.map((folder) => ({ folder, files: folder === 'marketing' ? 2 : 0, adminOnly: folder === 'company' })),
  subfolders: [{ subfolderId: 'sub_posters', country, folder: 'marketing', name: 'Posters', files: 0 }],
  ...over,
});
const file = (over: Partial<FileRow> = {}): FileRow => ({
  fileId: 'sf_1',
  country: 'ET',
  folder: 'marketing',
  path: [],
  title: 'Shop poster',
  language: 'am',
  kind: 'poster',
  version: 1,
  contentType: 'application/pdf',
  bytes: 2 * 1024 * 1024,
  fileName: 'seebuyget-shop-poster-am-v1.pdf',
  versions: [{ n: 1, contentType: 'application/pdf', bytes: 2 * 1024 * 1024, at: '2026-12-13T09:00:00.000Z', by: 'Hana T.' }],
  addedAt: '2026-12-13T09:00:00.000Z',
  addedBy: 'Hana T.',
  changedAt: '2026-12-13T09:00:00.000Z',
  links: 0,
  ...over,
});
const ok = (data: unknown) => ({ data, error: null, status: 200 });
const refused = (code: string, detail: string) => ({ data: null, error: { code, status: 403, title: code, detail, retryable: false }, status: 403 });

describe('the staff library on the console', () => {
  let host: HTMLElement;
  let view: ShelvesView;
  let rows: FileRow[];
  let detail: FileDetail;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    view = { shelves: [shelf('*', { mayWrite: false, waiting: 0, inBin: 0 }), shelf('ET'), shelf('KE')], fileBytes: 20 * 1024 * 1024, binDays: 30, linkDays: 30 };
    rows = [file(), file({ fileId: 'sf_2', title: 'Counter guide', kind: 'guide', language: 'en' })];
    detail = { file: file(), changes: [{ changeId: 'c1', country: 'ET', folder: 'marketing', fileId: 'sf_1', title: 'Shop poster', act: 'added', by: 'Hana T.', at: '2026-12-13T09:00:00.000Z', version: 1 }], links: [] };
    api = {
      fileShelves: vi.fn(async () => ok(view)),
      staffFiles: vi.fn(async (ask: { limit: number; offset: number }) => ok({ items: rows.slice(ask.offset, ask.offset + ask.limit), total: rows.length })),
      staffFile: vi.fn(async () => ok(detail)),
      staffFileContent: vi.fn(async () => ok(new Blob(['%PDF-1.4'], { type: 'application/pdf' }))),
      addStaffFile: vi.fn(async () => ok(file())),
      replaceStaffFile: vi.fn(async () => ok(file())),
      editStaffFile: vi.fn(async () => ok(file())),
      staffFileAct: vi.fn(async () => ok(file())),
      makeStaffFileLink: vi.fn(async () => ok({ path: '/v1/sbg/staff-files/shared/key-said-once', link: { linkId: 'sfl_1', madeBy: 'Dawit M.', madeAt: '2026-12-13T10:00:00.000Z', expiresAt: '2027-01-12T10:00:00.000Z', opened: 0, state: 'ready' } })),
      stopStaffFileLink: vi.fn(async () => ok({})),
      makeFileFolder: vi.fn(async () => ok({})),
      renameFileFolder: vi.fn(async () => ok({})),
      removeFileFolder: vi.fn(async () => ok({ removed: true })),
      staffFileChanges: vi.fn(async () => ok({ items: detail.changes, total: detail.changes.length })),
    };
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });

  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
  const show = async (over: { picked?: string | null; roles?: string[]; name?: string } = {}) => {
    const state = { who: { mode: 'operator', name: over.name ?? 'Dawit M.', named: true, roles: over.roles ?? ['support', 'admin'], countries: ['ET', 'KE'] }, picked: over.picked === undefined ? 'ET' : over.picked } as unknown as TowerState;
    const actions = { client: () => ({ api }) } as unknown as TowerActions;
    await act(async () => render(<FilesScreen state={state} actions={actions} />, host));
    // Two reads, one after the other: the shelves, and then the files of the folder the screen opened on. Waited for by
    // what the screen says, not by a counted number of ticks.
    await settle();
    for (let i = 0; i < 40 && text().includes(t('tower.imports.loading')); i += 1) await settle();
  };
  const page = () => document.body;
  const text = () => page().textContent ?? '';
  const button = (label: string) => withText(page(), 'button', label) as HTMLButtonElement | undefined;
  const sister = (name: string) => [...page().querySelectorAll('button.twr-sister')].find((b) => b.querySelector('.twr-sister__n')?.textContent === name) as HTMLButtonElement | undefined;
  const type = async (field: Element | null | undefined, value: string) => {
    if (!field) throw new Error('no field to type into');
    await act(async () => {
      (field as HTMLInputElement).value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const fieldOf = (label: string) => [...page().querySelectorAll('label.cfield')].find((l) => l.querySelector('.cfield__label')?.textContent === label)?.querySelector('input, textarea');
  /** One choice taken in a pick's own sheet: its button, then the row. */
  const pick = async (label: string, choice: string) => {
    const field = [...page().querySelectorAll('.cfield, .cselect')].find((f) => f.querySelector('.cfield__label')?.textContent === label);
    await tap(field?.querySelector('button.cselect__btn') ?? page().querySelector(`button.cselect__btn[aria-label^="${label}"]`));
    await tap([...page().querySelectorAll('button.crow')].find((r) => r.querySelector('.crow__name')?.textContent === choice));
  };
  /** Several files chosen in one go, each a PDF with its own name. */
  const chooseAll = async (names: string[]) => {
    const input = page().querySelector('input[type="file"]') as HTMLInputElement | null;
    if (!input) throw new Error('no file picker on the page');
    Object.defineProperty(input, 'files', { configurable: true, value: names.map((name) => new File([`%PDF-1.4 ${name}`], name, { type: 'application/pdf' })) });
    await act(async () => void input.dispatchEvent(new Event('change', { bubbles: true })));
  };
  const chosen = () => [...page().querySelectorAll('.twr-addfiles .cdoc')];
  const chosenRow = (name: string) => chosen().find((r) => (r.textContent ?? '').includes(`${name} · `));
  /** The language of one chosen file, taken in its own pick. */
  const pickLanguage = async (name: string, choice: string) => {
    await tap(chosenRow(name)?.querySelector('button.cselect__btn'));
    await tap([...page().querySelectorAll('button.crow')].find((r) => r.querySelector('.crow__name')?.textContent === choice));
  };
  /** A tick by its words, set as a person would. */
  const tickOf = (words: string) => withText(page(), 'label span', words)?.parentElement?.querySelector('input') as HTMLInputElement | undefined;
  const setTick = async (box: HTMLInputElement | null | undefined, on = true) => {
    if (!box) throw new Error('no tick to set');
    await act(async () => {
      box.checked = on;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  /** Until something is true: a file is read off the disk in its own time. */
  const until = async (seen: () => boolean) => {
    for (let i = 0; i < 80 && !seen(); i += 1) await settle();
    if (!seen()) throw new Error('waited, and it never came');
  };
  const choose = async (name: string, mime: string, body = '%PDF-1.4 a poster') => {
    const input = page().querySelector('input[type="file"]') as HTMLInputElement | null;
    if (!input) throw new Error('no file picker on the page');
    Object.defineProperty(input, 'files', { configurable: true, value: [new File([body], name, { type: mime })] });
    await act(async () => void input.dispatchEvent(new Event('change', { bubbles: true })));
    // A file is read off the disk in its own time: wait for what the read brings, its name beside the picker, or the
    // refusal of a kind the library does not take.
    const taken = ['application/pdf', 'image/png', 'image/jpeg'].includes(mime);
    const seen = () => (taken ? text().includes(`${name} · `) : Boolean(page().querySelector('.cerr')));
    for (let i = 0; i < 60 && !seen(); i += 1) await settle();
    if (!seen()) throw new Error(`the file ${name} was chosen, and the form never answered`);
  };
  const lastAsk = () => api.staffFiles.mock.calls[api.staffFiles.mock.calls.length - 1]?.[0] as Record<string, unknown>;

  it('opens on the country picked at the top, its folders counted, and reads what is directly in the folder', async () => {
    await show();
    expect(sister('Ethiopia')?.getAttribute('aria-pressed')).toBe('true');
    expect(sister('Kenya')?.getAttribute('aria-pressed')).toBe('false');
    // Every country's shelf is offered last, by name.
    const shelves = [...page().querySelectorAll('nav.twr-sisters')][0];
    expect([...shelves.querySelectorAll('.twr-sister__n')].map((n) => n.textContent)).toEqual(['Ethiopia', 'Kenya', t('tower.files.everyCountry')]);
    expect(sister(t('tower.files.folder.marketing'))?.getAttribute('aria-pressed')).toBe('true');
    expect(sister(t('tower.files.folder.marketing'))?.textContent).toContain(t('tower.files.count', { n: 2 }));
    expect(sister(t('tower.files.folder.company'))?.textContent).toContain(t('tower.files.adminOnly'));
    expect(lastAsk()).toMatchObject({ country: 'ET', folder: 'marketing', subfolderId: '', offset: 0 });
    expect(text()).toContain('Shop poster');
    expect(text()).toContain('Counter guide');
    expect(text()).toContain(t('tower.files.used', { used: '5 MB', quota: '1024 MB', percent: 0 }));
  });

  it('opens on Kenya’s shelf for a reader who picked Kenya at the top, though Ethiopia stands first', async () => {
    await show({ picked: 'KE' });
    expect(sister('Kenya')?.getAttribute('aria-pressed')).toBe('true');
    expect(sister('Ethiopia')?.getAttribute('aria-pressed')).toBe('false');
    expect(lastAsk()).toMatchObject({ country: 'KE', folder: 'marketing', subfolderId: '' });
    // Nothing picked at the top: the first country by name.
    await act(async () => render(null, host));
    await show({ picked: null });
    expect(sister('Ethiopia')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('follows a tap to another shelf, another folder and a folder inside it; back goes up', async () => {
    await show();
    await tap(sister('Kenya'));
    await settle();
    expect(lastAsk()).toMatchObject({ country: 'KE', folder: 'marketing', subfolderId: '' });
    await tap(sister(t('tower.files.folder.training')));
    await settle();
    expect(lastAsk()).toMatchObject({ country: 'KE', folder: 'training', subfolderId: '' });
    await tap(sister(t('tower.files.folder.marketing')));
    await settle();
    const postersRow = [...page().querySelectorAll('.cdoc')].find((r) => r.querySelector('.cdoc__name')?.textContent === 'Posters');
    await tap(withText(postersRow!, 'button', t('tower.imports.paper.open')));
    await settle();
    expect(lastAsk()).toMatchObject({ country: 'KE', folder: 'marketing', subfolderId: 'sub_posters' });
    await tap(button(t('tower.files.upTo', { name: t('tower.files.folder.marketing') })));
    await settle();
    expect(lastAsk()).toMatchObject({ subfolderId: '' });
  });

  it('shows what waits, the bin and the history of the shelf, each asked of the server', async () => {
    await show();
    await tap(button(t('tower.files.show.waiting', { n: 1 })));
    await settle();
    expect(lastAsk()).toMatchObject({ country: 'ET', show: 'waiting' });
    expect(lastAsk().folder).toBeUndefined();
    rows = [file({ removedAt: '2026-12-13T11:00:00.000Z', removedBy: 'Hana T.', goesAt: '2099-01-12T11:00:00.000Z' })];
    await tap(button(t('tower.files.show.bin', { n: 1 })));
    await settle();
    expect(lastAsk()).toMatchObject({ country: 'ET', show: 'bin' });
    await tap(button(t('tower.files.restore')));
    await settle();
    expect(api.staffFileAct).toHaveBeenCalledWith('ET', 'sf_1', 'restore', { by: 'Dawit M.' });
    await tap(button(t('tower.files.show.history')));
    await settle();
    expect(api.staffFileChanges).toHaveBeenCalledWith('ET', expect.objectContaining({ offset: 0 }));
    const line = [...page().querySelectorAll('tbody tr')].find((r) => (r.textContent ?? '').includes('Shop poster'));
    expect(line?.textContent).toContain(t('tower.files.act.added'));
  });

  it('adds a file only with its file, a title, its kind, its language and the tick that it holds no personal data', async () => {
    await show();
    await tap(button(t('tower.files.add')));
    const add = () => button(t('tower.files.addCta'));
    expect(add()?.disabled).toBe(true);
    expect(text()).toContain(t('tower.files.lacks.file'));
    // A file the library does not take is refused here, before anything is sent.
    await choose('customers.txt', 'text/plain', 'a list');
    expect(page().querySelector('.cerr')).toBeTruthy();
    expect(text()).toContain(t('tower.files.lacks.file'));
    await choose('shop_poster-amharic.pdf', 'application/pdf');
    // Its name offers the title.
    expect((fieldOf(t('tower.files.f.title')) as HTMLInputElement).value).toBe('shop poster amharic');
    expect(text()).toContain(t('tower.files.lacks.language'));
    await pickLanguage('shop_poster-amharic.pdf', 'አማርኛ');
    expect(text()).toContain(t('tower.files.lacks.kind'));
    await pick(t('tower.files.f.kind'), t('tower.files.kind.poster'));
    expect(text()).toContain(t('tower.files.lacks.noPersonalData'));
    expect(add()?.disabled).toBe(true);
    await setTick(tickOf(t('tower.files.f.noPersonal')));
    expect(add()?.disabled).toBe(false);
    await tap(add());
    await until(() => api.addStaffFile.mock.calls.length > 0 && !chosen().length);
    expect(api.addStaffFile).toHaveBeenCalledTimes(1);
    // Nobody ticked it: a colleague is not asked, and the screen says what was done.
    expect(api.staffFileAct).not.toHaveBeenCalled();
    expect(text()).toContain(t('tower.files.add.done', { n: 1 }));
    const [country, body] = api.addStaffFile.mock.calls[0] as [string, Record<string, unknown>];
    expect(country).toBe('ET');
    expect(body).toMatchObject({ folder: 'marketing', title: 'shop poster amharic', kind: 'poster', language: 'am', originalName: 'shop_poster-amharic.pdf', noPersonalData: true, by: 'Dawit M.' });
    expect(String(body.dataUrl)).toMatch(/^data:application\/pdf;base64,/);
    expect(body.subfolderId).toBeUndefined();
  });

  it('keeps the form open and says the server’s refusal when a file is not taken', async () => {
    api.addStaffFile.mockResolvedValue(refused('DUPLICATE', 'This file is on the shelf already'));
    await show();
    await tap(button(t('tower.files.add')));
    await choose('poster.pdf', 'application/pdf');
    await pick(t('tower.files.f.kind'), t('tower.files.kind.poster'));
    await pickLanguage('poster.pdf', 'English');
    await setTick(tickOf(t('tower.files.f.noPersonal')));
    await tap(button(t('tower.files.addCta')));
    await until(() => text().includes('This file is on the shelf already'));
    expect(text()).toContain(t('tower.files.add.failed', { n: 1 }));
    expect(button(t('tower.files.addCta'))?.disabled).toBe(false);
    expect(text()).not.toContain(t('tower.files.add.done', { n: 1 }));
  });

  /* 2026-12-27 — the shop's poster in seven languages, "so I can push them from the console at once". */
  const POSTERS = 'en nl fr'.split(' ').map((l) => `seebuyget-shop-poster-a3-${l}.pdf`);
  const readyToAdd = async (names: string[]) => {
    await show();
    await tap(button(t('tower.files.add')));
    await chooseAll(names);
    await pick(t('tower.files.f.kind'), t('tower.files.kind.poster'));
    await setTick(tickOf(t(names.length > 1 ? 'tower.files.f.noPersonalAll' : 'tower.files.f.noPersonal')));
  };

  it('adds the same poster in several languages in one go: one title for all, each language read from its name, a colleague asked for each', async () => {
    let n = 0;
    api.addStaffFile.mockImplementation(async () => ok(file({ fileId: `sf_new${(n += 1)}` })));
    await readyToAdd(POSTERS);
    expect(chosen()).toHaveLength(3);
    // One title, said once.
    const titles = [...page().querySelectorAll('label.cfield')].filter((l) => l.querySelector('.cfield__label')?.textContent === t('tower.files.f.title'));
    expect(titles).toHaveLength(1);
    await type(titles[0].querySelector('input'), 'Shop poster A3');
    // Shops are offered only once a colleague is asked at all.
    expect(tickOf(t('tower.files.outside.shopsTick'))).toBeUndefined();
    await setTick(tickOf(t('tower.files.add.ask')));
    await setTick(tickOf(t('tower.files.outside.shopsTick')));
    await tap(button(t('tower.files.add.several', { n: 3 })));
    await until(() => !chosen().length);
    expect(api.addStaffFile.mock.calls.map(([country, b]) => [country, b.title, b.language, b.kind, b.originalName, b.folder, b.noPersonalData])).toEqual([
      ['ET', 'Shop poster A3', 'en', 'poster', POSTERS[0], 'marketing', true],
      ['ET', 'Shop poster A3', 'nl', 'poster', POSTERS[1], 'marketing', true],
      ['ET', 'Shop poster A3', 'fr', 'poster', POSTERS[2], 'marketing', true],
    ]);
    expect(api.staffFileAct.mock.calls).toEqual(['sf_new1', 'sf_new2', 'sf_new3'].map((id) => ['ET', id, 'outside/ask', { shops: true, by: 'Dawit M.' }]));
    expect(text()).toContain(t('tower.files.add.doneAsked', { n: 3 }));
  });

  it('gives files that differ a title of their own, and one left out is not sent', async () => {
    await show();
    await tap(button(t('tower.files.add')));
    await chooseAll([POSTERS[0], 'counter-guide-nl.pdf', 'flyer.pdf']);
    expect(chosen().map((r) => (r.querySelector('input') as HTMLInputElement).value)).toEqual(['seebuyget shop poster a3', 'counter guide', 'flyer']);
    expect(text()).toContain(t('tower.files.lacks.language'));
    await tap(withText(chosenRow('flyer.pdf')!, 'button', t('tower.files.add.leaveOut')));
    expect(chosen()).toHaveLength(2);
    expect(text()).toContain(t('tower.files.lacks.kind'));
    await pick(t('tower.files.f.kind'), t('tower.files.kind.other'));
    await setTick(tickOf(t('tower.files.f.noPersonalAll')));
    // One more file: the tick that there is no personal data is given again, for that one too.
    await chooseAll(['window-sticker-fr.pdf']);
    expect(tickOf(t('tower.files.f.noPersonalAll'))?.checked).toBe(false);
    await setTick(tickOf(t('tower.files.f.noPersonalAll')));
    await tap(button(t('tower.files.add.several', { n: 3 })));
    await until(() => !chosen().length);
    expect(api.addStaffFile.mock.calls.map(([, b]) => `${b.title}/${b.language}`)).toEqual(['seebuyget shop poster a3/en', 'counter guide/nl', 'window sticker/fr']);
  });

  it('keeps only what was refused, with why, and never sends a second time what was taken', async () => {
    let n = 0;
    api.addStaffFile.mockImplementation(async (_country: string, b: { language: string }) => (b.language === 'nl' && n < 3 ? refused('DUPLICATE', 'This file is on the shelf already') : ok(file({ fileId: `sf_${b.language}` }))));
    // The French one is taken, and asking a colleague for it fails the first time.
    api.staffFileAct.mockImplementation(async (_country: string, id: string) => ((n += 1), id === 'sf_fr' && n < 3 ? refused('INVALID_STATE', 'Something went wrong here') : ok(file())));
    await readyToAdd(POSTERS);
    await setTick(tickOf(t('tower.files.add.ask')));
    await tap(button(t('tower.files.add.several', { n: 3 })));
    await until(() => chosen().length === 2);
    expect(chosenRow(POSTERS[1])?.textContent).toContain('This file is on the shelf already');
    expect(chosenRow(POSTERS[2])?.textContent).toContain(t('tower.files.add.notAsked', { why: 'Something went wrong here' }));
    expect(text()).toContain(t('tower.files.add.failed', { n: 2 }));
    expect(api.addStaffFile).toHaveBeenCalledTimes(3);
    n = 3;
    await tap(button(t('tower.files.add.several', { n: 2 })));
    await until(() => !chosen().length);
    // The Dutch one is sent again; the French one only asked for.
    expect(api.addStaffFile.mock.calls.map(([, b]) => b.language).join(' ')).toBe('en nl fr nl');
    expect(api.staffFileAct.mock.calls.map(([, id, , b]) => `${id} ${b.shops}`)).toEqual(['sf_en false', 'sf_fr false', 'sf_nl false', 'sf_fr false']);
    expect(text()).toContain(t('tower.files.add.doneAsked', { n: 3 }));
  });

  it('stops after the file under way when the sheet is closed', async () => {
    let go: (() => void) | undefined;
    api.addStaffFile.mockImplementation(() => new Promise((done) => (go = () => done(ok(file())))));
    await readyToAdd(POSTERS);
    await tap(button(t('tower.files.add.several', { n: 3 })));
    await until(() => Boolean(go));
    expect(text()).toContain(t('tower.files.add.going', { n: 1, total: 3 }));
    await tap(page().querySelector('.sheet__backdrop'));
    await until(() => !page().querySelector('input[type="file"]'));
    await act(async () => go?.());
    // Long enough for a second one to have been read and sent.
    for (let i = 0; i < 8; i += 1) await settle();
    expect(api.addStaffFile).toHaveBeenCalledTimes(1);
  });

  it('takes twenty in one go and says so; the same file chosen twice is one', async () => {
    await show();
    await tap(button(t('tower.files.add')));
    const many = Array.from({ length: FILES_AT_ONCE + 2 }, (_, i) => `sheet-${String.fromCharCode(97 + i)}-poster.pdf`);
    await chooseAll(many);
    expect(chosen()).toHaveLength(FILES_AT_ONCE);
    expect(text()).toContain(t('tower.files.add.most', { n: FILES_AT_ONCE }));
    // Chosen again, the very same file is not a second one.
    await tap(withText(chosen()[0], 'button', t('tower.files.add.leaveOut')));
    const input = page().querySelector('input[type="file"]') as HTMLInputElement;
    const same = new File(['%PDF-1.4'], 'one-more.pdf', { type: 'application/pdf', lastModified: 1 });
    Object.defineProperty(input, 'files', { configurable: true, value: [same, same] });
    await act(async () => void input.dispatchEvent(new Event('change', { bubbles: true })));
    expect(chosen()).toHaveLength(FILES_AT_ONCE);
    expect(text()).not.toContain(t('tower.files.add.most', { n: FILES_AT_ONCE }));
  });

  it('offers to ask a colleague only where a file may go outside, and shops only in Marketing and Training', async () => {
    await show();
    await tap(sister(t('tower.files.folder.forms')));
    await tap(button(t('tower.files.add')));
    await setTick(tickOf(t('tower.files.add.ask')));
    expect(tickOf(t('tower.files.outside.shopsTick'))).toBeUndefined();
    await act(async () => render(null, host));
    await show();
    await tap(sister(t('tower.files.folder.company')));
    await tap(button(t('tower.files.add')));
    expect(page().querySelector('input[type="file"]')).toBeTruthy();
    expect(tickOf(t('tower.files.add.ask'))).toBeUndefined();
  });

  it('approves together what a colleague asked for: ticked one by one or all, never what the reader asked for themselves', async () => {
    const asks = (id: string, language: FileRow['language'], mine: boolean) => file({ fileId: id, language, ask: { version: 1, shops: true, askedBy: mine ? 'Dawit M.' : 'Hana T.', askedAt: '2026-12-13T09:30:00.000Z', mine } });
    rows = [asks('w_en', 'en', false), asks('w_nl', 'nl', false), asks('w_fr', 'fr', false), asks('w_mine', 'am', true)];
    await show();
    expect(page().querySelector('.cdoc__tick')).toBeNull();
    await tap(button(t('tower.files.show.waiting', { n: 1 })));
    await until(() => page().querySelectorAll('.cdoc').length === 4);
    expect(page().querySelectorAll('.cdoc__tick')).toHaveLength(3);
    expect(text()).toContain(t('tower.files.outside.waitingShops'));
    expect(text()).toContain(t('tower.files.outside.mine'));
    expect(button(t('tower.files.outside.approve'))?.disabled).toBe(true);
    await setTick(tickOf(t('tower.files.approve.all', { n: 3 })));
    expect(button(t('tower.files.approve.ticked', { n: 3 }))).toBeTruthy();
    const box = (id: number) => page().querySelectorAll<HTMLInputElement>('.cdoc__tick')[id];
    await setTick(box(1), false);
    expect(tickOf(t('tower.files.approve.all', { n: 3 }))?.checked).toBe(false);
    api.staffFileAct.mockImplementation(async (_country: string, id: string) => (id === 'w_fr' ? refused('INVALID_STATE', 'Nothing of this file waits for approval') : ok(file())));
    await tap(button(t('tower.files.approve.ticked', { n: 2 })));
    await until(() => text().includes(t('tower.files.approve.done', { n: 1 })));
    expect(api.staffFileAct.mock.calls).toEqual(['w_en', 'w_fr'].map((id) => ['ET', id, 'outside/approve', { by: 'Dawit M.' }]));
    await settle();
    // The one refused is named, in its language, with why — also after the shelf was read again.
    expect(text()).toContain('Shop poster (Français): Nothing of this file waits for approval');
  });

  it('offers no tick on a shelf the reader does not keep', async () => {
    rows = [file({ country: '*', ask: { version: 1, shops: false, askedBy: 'Hana T.', askedAt: '2026-12-13T09:30:00.000Z', mine: false } })];
    await show();
    await tap(sister(t('tower.files.everyCountry')));
    await tap(button(t('tower.files.show.waiting', { n: 0 })));
    await settle();
    expect(text()).toContain('Shop poster');
    expect(page().querySelector('.cdoc__tick')).toBeNull();
    expect(button(t('tower.files.outside.approve'))).toBeUndefined();
  });

  it('never offers Approve to the one who asked: they take the request back, with why', async () => {
    detail = { ...detail, file: file({ ask: { version: 1, shops: true, askedBy: 'Dawit M.', askedAt: '2026-12-13T09:30:00.000Z', mine: true } }) };
    await show();
    await tap(button(t('tower.files.details')));
    await settle();
    expect(text()).toContain(t('tower.files.outside.mine'));
    expect(button(t('tower.files.outside.approve'))).toBeUndefined();
    expect(button(t('tower.files.outside.ask'))).toBeUndefined();
    await tap(button(t('tower.files.outside.takeBack')));
    const confirm = () => button(t('tower.files.confirm'));
    expect(confirm()?.disabled).toBe(true);
    await type(fieldOf(t('tower.files.why')), 'Wrong price on it');
    expect(confirm()?.disabled).toBe(false);
    await tap(confirm());
    await settle();
    expect(api.staffFileAct).toHaveBeenCalledWith('ET', 'sf_1', 'outside/decline', { why: 'Wrong price on it', by: 'Dawit M.' });
  });

  it('offers somebody else Approve, and asking sends the shops tick only when it was ticked', async () => {
    detail = { ...detail, file: file({ ask: { version: 1, shops: true, askedBy: 'Hana T.', askedAt: '2026-12-13T09:30:00.000Z', mine: false } }) };
    await show();
    await tap(button(t('tower.files.details')));
    await settle();
    await tap(button(t('tower.files.outside.approve')));
    await settle();
    expect(api.staffFileAct).toHaveBeenCalledWith('ET', 'sf_1', 'outside/approve', { by: 'Dawit M.' });
    // A file nobody asked for: asked without the tick, shops are not named.
    detail = { ...detail, file: file() };
    await act(async () => render(null, host));
    await show();
    await tap(button(t('tower.files.details')));
    await settle();
    await tap(button(t('tower.files.outside.ask')));
    await settle();
    expect(api.staffFileAct).toHaveBeenLastCalledWith('ET', 'sf_1', 'outside/ask', { shops: false, by: 'Dawit M.' });
  });

  it('makes a link for a shared file and shows its address then, to copy', async () => {
    detail = { ...detail, file: file({ shared: { version: 1, shops: false, askedBy: 'Hana T.', approvedBy: 'Dawit M.', approvedAt: '2026-12-13T10:00:00.000Z' } }) };
    await show();
    await tap(button(t('tower.files.details')));
    await settle();
    expect(text()).toContain(t('tower.files.links.none'));
    await tap(button(t('tower.files.links.make')));
    await settle();
    expect(api.makeStaffFileLink).toHaveBeenCalledWith('ET', 'sf_1', { by: 'Dawit M.' });
    const shown = fieldOf(t('tower.files.links.once')) as HTMLInputElement;
    expect(shown.value).toMatch(/\/v1\/sbg\/staff-files\/shared\/key-said-once$/);
    expect(shown.readOnly).toBe(true);
  });

  it('a file not shared has no link to make, and administration’s folder is never shared', async () => {
    await show();
    await tap(button(t('tower.files.details')));
    await settle();
    expect(text()).toContain(t('tower.files.outside.none'));
    expect(button(t('tower.files.links.make'))).toBeUndefined();
    detail = { ...detail, file: file({ folder: 'company' }) };
    await act(async () => render(null, host));
    await show();
    await tap(button(t('tower.files.details')));
    await settle();
    expect(text()).toContain(t('tower.files.outside.never'));
    expect(button(t('tower.files.outside.ask'))).toBeUndefined();
  });

  it('deletes at once only for administration, and only with why', async () => {
    await show({ roles: ['support'] });
    await tap(button(t('tower.files.details')));
    await settle();
    expect(button(t('tower.files.remove'))).toBeTruthy();
    expect(button(t('tower.files.deleteNow'))).toBeUndefined();
    await act(async () => render(null, host));
    await show({ roles: ['support', 'admin'] });
    await tap(button(t('tower.files.details')));
    await settle();
    await tap(button(t('tower.files.deleteNow')));
    expect(text()).toContain(t('tower.files.deleteNowHint'));
    await type(fieldOf(t('tower.files.why')), 'A customer list was in it');
    const confirms = [...page().querySelectorAll('button')].filter((b) => b.textContent?.trim() === t('tower.files.deleteNow'));
    await tap(confirms[confirms.length - 1]);
    await settle();
    expect(api.staffFileAct).toHaveBeenCalledWith('ET', 'sf_1', 'delete-now', { why: 'A customer list was in it', by: 'Dawit M.' });
  });

  it('offers nothing that writes on a shelf the reader does not keep, and says who keeps it', async () => {
    await show();
    await tap(sister(t('tower.files.everyCountry')));
    await settle();
    expect(lastAsk()).toMatchObject({ country: '*' });
    expect(text()).toContain(t('tower.files.readOnly'));
    expect(button(t('tower.files.add'))).toBeUndefined();
    expect(button(t('tower.files.newFolder'))).toBeUndefined();
    expect(button(t('tower.files.rename'))).toBeUndefined();
    detail = { ...detail, file: file({ country: '*', shared: { version: 1, shops: false, askedBy: 'A', approvedBy: 'B', approvedAt: '2026-12-13T10:00:00.000Z' } }) };
    await tap(button(t('tower.files.details')));
    await settle();
    expect(button(t('tower.files.outside.stop'))).toBeUndefined();
    expect(button(t('tower.files.links.make'))).toBeUndefined();
    expect(button(t('tower.files.remove'))).toBeUndefined();
    expect(page().querySelector('input[type="file"]')).toBeNull();
    // Reading stays: the file opens.
    expect(button(t('tower.imports.paper.save'))).toBeTruthy();
  });

  it('makes a folder with a name, inside the folder that is open', async () => {
    await show();
    await tap(button(t('tower.files.newFolder')));
    const make = () => button(t('tower.files.makeFolder'));
    expect(make()?.disabled).toBe(true);
    await type(fieldOf(t('tower.files.folderName')), 'Shop window');
    await tap(make());
    await settle();
    expect(api.makeFileFolder).toHaveBeenCalledWith('ET', { folder: 'marketing', name: 'Shop window', by: 'Dawit M.' });
    // An empty folder is removed on one tap.
    await tap(button(t('tower.files.removeFolder')));
    await settle();
    expect(api.removeFileFolder).toHaveBeenCalledWith('ET', 'sub_posters', 'Dawit M.');
  });

  it('says so when the shelves cannot be read, and shows no shelf', async () => {
    api.fileShelves.mockResolvedValue(refused('FORBIDDEN', 'This is not for your role'));
    await show();
    expect(text()).toContain('This is not for your role');
    expect(page().querySelector('nav.twr-sisters')).toBeNull();
  });
});
