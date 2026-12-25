// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { FilesScreen } from './screens/FilesScreen';
import { FILE_FOLDERS, type FileDetail, type FileRow, type ShelfView, type ShelvesView } from './staffFiles';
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
    expect(text()).toContain(t('tower.files.lacks.kind'));
    await pick(t('tower.files.f.kind'), t('tower.files.kind.poster'));
    expect(text()).toContain(t('tower.files.lacks.language'));
    await pick(t('tower.files.f.language'), 'አማርኛ');
    expect(text()).toContain(t('tower.files.lacks.noPersonalData'));
    expect(add()?.disabled).toBe(true);
    await tap(withText(page(), 'label.cfield--check span', t('tower.files.f.noPersonal'))?.parentElement?.querySelector('input'));
    await act(async () => {
      const tick = withText(page(), 'label.cfield--check span', t('tower.files.f.noPersonal'))?.parentElement?.querySelector('input') as HTMLInputElement;
      tick.checked = true;
      tick.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(add()?.disabled).toBe(false);
    await tap(add());
    await settle();
    expect(api.addStaffFile).toHaveBeenCalledTimes(1);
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
    await pick(t('tower.files.f.language'), 'English');
    await act(async () => {
      const tick = withText(page(), 'label.cfield--check span', t('tower.files.f.noPersonal'))?.parentElement?.querySelector('input') as HTMLInputElement;
      tick.checked = true;
      tick.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await tap(button(t('tower.files.addCta')));
    await settle();
    expect(text()).toContain('This file is on the shelf already');
    expect(button(t('tower.files.addCta'))).toBeTruthy();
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
