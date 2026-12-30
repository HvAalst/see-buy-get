import type { MessageKey } from '../../shared/i18n';
import { LOCALES, LOCALE_ENDONYMS, type Locale } from '../../shared/i18n/locales';
import { countryNameIn } from '../../shared/documents/documents';
import type { CtagTone } from '../../shared/ui/ctag';

/**
 * 2026-12-13 — THE STAFF LIBRARY, as the console reads it (backend modules/pudo/staff-files; the owner: "we have a folder
 * structure in the console for staff per country and I can store these files in the marketing folder").
 *
 * A SHELF is a country, or every country (`*`). Each shelf has the same folders, so everybody knows where to look; inside
 * one, staff make their own. A file is a PDF, a PNG or a JPEG with a title, a language and a kind; replacing it keeps its
 * earlier versions. It goes outside — by a link, or to the shops in their app — only once a second member of staff
 * approved it. What is drawn here is what the server sent: it has already taken out what the reader may not see.
 */
export const EVERY_SHELF = '*';

/** The server's own lists (staff-files.types.ts), in its order; staffFiles.test.ts reads that file and compares. */
export const FILE_FOLDERS = ['marketing', 'training', 'forms', 'operations', 'company'] as const;
export type FileFolder = (typeof FILE_FOLDERS)[number];
/** Folders whose approved files a shop is shown in its app. */
export const SHOP_FOLDERS: readonly FileFolder[] = ['marketing', 'training'];
/** Folders never shared outside. */
export const ADMIN_FOLDERS: readonly FileFolder[] = ['company'];
export const FILE_KINDS = ['poster', 'flyer', 'guide', 'form', 'picture', 'report', 'other'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const FILE_LANGUAGES = ['en', 'sw', 'am', 'nl', 'bg', 'fr', 'ar', 'other', 'none'] as const;
export type FileLanguage = (typeof FILE_LANGUAGES)[number];

export const FILE_TITLE_MAX = 120;
export const FILE_NOTE_MAX = 500;
export const FILE_WHY_MAX = 300;
export const SUBFOLDER_NAME_MAX = 60;
/** Folders inside a folder go this deep. */
export const SUBFOLDER_DEPTH = 2;

export interface FileVersionView {
  n: number;
  contentType: string;
  bytes: number;
  originalName?: string;
  at: string;
  by: string;
  why?: string;
}
export interface FileAskView {
  version: number;
  shops: boolean;
  askedBy: string;
  askedAt: string;
  /** The reader asked it: somebody else approves. */
  mine: boolean;
}
export interface FileSharedView {
  version: number;
  shops: boolean;
  askedBy: string;
  approvedBy: string;
  approvedAt: string;
}
export interface FileRow {
  fileId: string;
  country: string;
  folder: FileFolder;
  subfolderId?: string;
  path: string[];
  title: string;
  language: FileLanguage;
  kind: FileKind;
  note?: string;
  version: number;
  contentType: string;
  bytes: number;
  fileName: string;
  versions: FileVersionView[];
  addedAt: string;
  addedBy: string;
  changedAt: string;
  removedAt?: string;
  removedBy?: string;
  goesAt?: string;
  shared?: FileSharedView;
  ask?: FileAskView;
  links: number;
}
export interface SubfolderView {
  subfolderId: string;
  country: string;
  folder: FileFolder;
  parentId?: string;
  name: string;
  files: number;
}
export interface FolderCount {
  folder: FileFolder;
  files: number;
  adminOnly: boolean;
}
export interface ShelfView {
  country: string;
  usedBytes: number;
  quotaBytes: number;
  mayWrite: boolean;
  waiting: number;
  inBin: number;
  folders: FolderCount[];
  subfolders: SubfolderView[];
}
export interface ShelvesView {
  shelves: ShelfView[];
  fileBytes: number;
  binDays: number;
  linkDays: number;
}
export type FileAct =
  | 'added'
  | 'replaced'
  | 'edited'
  | 'moved'
  | 'removed'
  | 'restored'
  | 'deleted'
  | 'deleted_now'
  | 'version_dropped'
  | 'asked'
  | 'approved'
  | 'declined'
  | 'stopped'
  | 'link_made'
  | 'link_stopped'
  | 'folder_made'
  | 'folder_renamed'
  | 'folder_removed';
export interface FileChangeView {
  changeId: string;
  country: string;
  folder: FileFolder;
  fileId?: string;
  title: string;
  act: FileAct;
  by: string;
  at: string;
  why?: string;
  version?: number;
}
export type FileLinkState = 'ready' | 'expired' | 'stopped' | 'not_shared';
export interface FileLinkRow {
  linkId: string;
  madeBy: string;
  madeAt: string;
  expiresAt: string;
  opened: number;
  lastOpenedAt?: string;
  state: FileLinkState;
}
export interface FileLinkMade {
  url?: string;
  path: string;
  link: FileLinkRow;
}
export interface FileDetail {
  file: FileRow;
  changes: FileChangeView[];
  links: FileLinkRow[];
}

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export const FOLDER_WORDS: Record<FileFolder, { name: MessageKey; holds: MessageKey }> = {
  marketing: { name: 'tower.files.folder.marketing', holds: 'tower.files.holds.marketing' },
  training: { name: 'tower.files.folder.training', holds: 'tower.files.holds.training' },
  forms: { name: 'tower.files.folder.forms', holds: 'tower.files.holds.forms' },
  operations: { name: 'tower.files.folder.operations', holds: 'tower.files.holds.operations' },
  company: { name: 'tower.files.folder.company', holds: 'tower.files.holds.company' },
};

export const KIND_WORDS: Record<FileKind, MessageKey> = {
  poster: 'tower.files.kind.poster',
  flyer: 'tower.files.kind.flyer',
  guide: 'tower.files.kind.guide',
  form: 'tower.files.kind.form',
  picture: 'tower.files.kind.picture',
  report: 'tower.files.kind.report',
  other: 'tower.files.kind.other',
};

const ACT_WORDS: Record<FileAct, MessageKey> = {
  added: 'tower.files.act.added',
  replaced: 'tower.files.act.replaced',
  edited: 'tower.files.act.edited',
  moved: 'tower.files.act.moved',
  removed: 'tower.files.act.removed',
  restored: 'tower.files.act.restored',
  deleted: 'tower.files.act.deleted',
  deleted_now: 'tower.files.act.deletedNow',
  version_dropped: 'tower.files.act.versionDropped',
  asked: 'tower.files.act.asked',
  approved: 'tower.files.act.approved',
  declined: 'tower.files.act.declined',
  stopped: 'tower.files.act.stopped',
  link_made: 'tower.files.act.linkMade',
  link_stopped: 'tower.files.act.linkStopped',
  folder_made: 'tower.files.act.folderMade',
  folder_renamed: 'tower.files.act.folderRenamed',
  folder_removed: 'tower.files.act.folderRemoved',
};

const LINK_WORDS: Record<FileLinkState, { tone: CtagTone; words: MessageKey }> = {
  ready: { tone: 'ok', words: 'tower.files.link.ready' },
  expired: { tone: 'quiet', words: 'tower.files.link.expired' },
  stopped: { tone: 'quiet', words: 'tower.files.link.stopped' },
  not_shared: { tone: 'warn', words: 'tower.files.link.notShared' },
};

/** A shelf by name: the country's, or "Every country". */
export function shelfName(country: string, locale: string, t: Translate): string {
  return country === EVERY_SHELF ? t('tower.files.everyCountry') : countryNameIn(country, locale);
}

/** The shelves as they are offered: the countries by name, every country's last (it is the one nobody works in). */
export function shelvesInOrder(shelves: readonly ShelfView[], locale: string, t: Translate): ShelfView[] {
  const named = shelves.filter((s) => s.country !== EVERY_SHELF).sort((a, b) => shelfName(a.country, locale, t).localeCompare(shelfName(b.country, locale, t), locale));
  return [...named, ...shelves.filter((s) => s.country === EVERY_SHELF)];
}

/**
 * The shelf a reader is shown first: the one open before while it is still theirs, else the country picked at the top of
 * the console, else their first country, else every country's.
 */
export function shelfToOpen(shelves: readonly ShelfView[], picked: string | null, before: string | null): string | null {
  const has = (code: string | null) => Boolean(code) && shelves.some((s) => s.country === code);
  if (has(before)) return before;
  if (has(picked)) return picked;
  return shelves.find((s) => s.country !== EVERY_SHELF)?.country ?? shelves[0]?.country ?? null;
}

/** How full a shelf is: a whole percentage, and whether it is nearly full (nine tenths) or full. */
export function shelfUse(shelf: Pick<ShelfView, 'usedBytes' | 'quotaBytes'>): { percent: number; near: boolean; full: boolean } {
  const percent = shelf.quotaBytes > 0 ? Math.min(100, Math.floor((shelf.usedBytes / shelf.quotaBytes) * 100)) : 100;
  return { percent, near: percent >= 90, full: shelf.usedBytes >= shelf.quotaBytes };
}

/** How many files a shelf holds, of what the reader is shown. */
export function shelfFiles(shelf: Pick<ShelfView, 'folders'>): number {
  return shelf.folders.reduce((sum, f) => sum + f.files, 0);
}

/** The folders directly inside a folder (or inside one of its own), by name. */
export function foldersIn(shelf: Pick<ShelfView, 'subfolders'>, folder: FileFolder, parentId?: string): SubfolderView[] {
  return shelf.subfolders.filter((s) => s.folder === folder && (s.parentId ?? '') === (parentId ?? ''));
}

/** From the folder down to this one: outermost first. Empty for an id the shelf does not know. */
export function trailOf(shelf: Pick<ShelfView, 'subfolders'>, subfolderId: string | undefined): SubfolderView[] {
  const trail: SubfolderView[] = [];
  let at = subfolderId;
  // A shelf's folders go two deep; the count keeps a record that points at itself from turning for ever.
  for (let i = 0; at && i <= SUBFOLDER_DEPTH; i += 1) {
    const here = shelf.subfolders.find((s) => s.subfolderId === at);
    if (!here) return [];
    trail.unshift(here);
    at = here.parentId;
  }
  return trail;
}

/** Whether another folder may be made inside this one: not deeper than the server keeps. */
export function mayNest(shelf: Pick<ShelfView, 'subfolders'>, subfolderId: string | undefined): boolean {
  return trailOf(shelf, subfolderId).length < SUBFOLDER_DEPTH;
}

/** Whether a folder holds anything: files, or folders of its own. Only an empty one is removed. */
export function folderIsEmpty(shelf: Pick<ShelfView, 'subfolders'>, sub: SubfolderView): boolean {
  return sub.files === 0 && !shelf.subfolders.some((s) => s.parentId === sub.subfolderId);
}

/** Every place of a folder a file can be moved to: the folder itself (''), then each folder inside it by its whole path. */
export function placesIn(shelf: Pick<ShelfView, 'subfolders'>, folder: FileFolder, itself: string): Array<{ value: string; label: string }> {
  const inside = shelf.subfolders
    .filter((s) => s.folder === folder)
    .map((s) => ({ value: s.subfolderId, label: trailOf(shelf, s.subfolderId).map((x) => x.name).join(' › ') }))
    .filter((p) => p.label)
    .sort((a, b) => a.label.localeCompare(b.label));
  return [{ value: '', label: itself }, ...inside];
}

/** A file's language by name: the language's own name, "Another language", or "No words". */
export function languageWords(language: FileLanguage | string, t: Translate): string {
  if (language === 'other') return t('tower.files.language.other');
  if (language === 'none') return t('tower.files.language.none');
  return LOCALE_ENDONYMS[language as Locale] ?? language;
}

export interface OutsideTag {
  tone: CtagTone;
  words: string;
}

/**
 * Where a file stands outside, as tags a row carries: shared (and with the shops), an older version shared while a newer
 * one is here, and waiting for a second member of staff. No tag is a file only staff read.
 */
export function outsideTags(file: Pick<FileRow, 'version' | 'shared' | 'ask' | 'removedAt'>, t: Translate): OutsideTag[] {
  if (file.removedAt) return [];
  const tags: OutsideTag[] = [];
  if (file.shared) {
    const older = file.shared.version < file.version;
    tags.push({ tone: older ? 'warn' : 'ok', words: older ? t('tower.files.tag.sharedOlder', { n: file.shared.version }) : t('tower.files.tag.shared') });
    if (file.shared.shops) tags.push({ tone: 'info', words: t('tower.files.tag.shops') });
  }
  if (file.ask) tags.push({ tone: 'warn', words: t('tower.files.tag.waiting') });
  return tags;
}

/** What the reader may do about sharing a file outside, from where it stands. */
export function outsideActs(file: Pick<FileRow, 'folder' | 'version' | 'shared' | 'ask' | 'removedAt'>, mayWrite: boolean): { ask: boolean; approve: boolean; takeBack: boolean; decline: boolean; stop: boolean; link: boolean } {
  const none = { ask: false, approve: false, takeBack: false, decline: false, stop: false, link: false };
  if (!mayWrite || file.removedAt || ADMIN_FOLDERS.includes(file.folder)) return none;
  return {
    // Asked again while one waits only by answering the one that waits first.
    ask: !file.ask,
    approve: Boolean(file.ask) && !file.ask!.mine,
    decline: Boolean(file.ask) && !file.ask!.mine,
    takeBack: Boolean(file.ask) && file.ask!.mine,
    stop: Boolean(file.shared),
    link: Boolean(file.shared),
  };
}

/** Whether a file of this folder can also be shown to shops. */
export function shopsMaySee(folder: FileFolder): boolean {
  return SHOP_FOLDERS.includes(folder);
}

/** One line of a file's history: what was done, of which version, and why where it was said. */
export function changeLine(change: Pick<FileChangeView, 'act' | 'version' | 'why'>, t: Translate): string {
  const said = t(ACT_WORDS[change.act] ?? 'tower.files.act.edited', { n: change.version ?? 0 });
  return change.why ? `${said} — ${change.why}` : said;
}

export function linkWords(state: FileLinkState): { tone: CtagTone; words: MessageKey } {
  return LINK_WORDS[state] ?? LINK_WORDS.stopped;
}

/** A link's whole address: the server's own where it said it, else the path after the address the console talks to. */
export function linkAddress(made: Pick<FileLinkMade, 'url' | 'path'>, apiBase: string, pageOrigin: string): string {
  if (made.url) return made.url;
  const base = /^https?:\/\//.test(apiBase) ? apiBase : pageOrigin;
  return `${base.replace(/\/+$/, '')}${made.path}`;
}

/** A title offered from a file's name on the computer: no extension, separators read as spaces, never longer than kept. */
export function titleFrom(fileName: string): string {
  return fileName
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, FILE_TITLE_MAX);
}

/** The most files added in one go: a set of posters in every language, not a whole computer. */
export const FILES_AT_ONCE = 20;

/**
 * 2026-12-27 — WHAT A FILE'S NAME SAYS OF IT (the owner, on the posters in seven languages: "so I can push them from the
 * console at once"). A name that ends on a language's code ("shop-poster-fr.pdf", or the library's own "shop-poster-am-v2.pdf")
 * says the language, and the title is what stands before it. Only the END is read: "bus-en-chauffeur.pdf" is not English.
 * It is offered in the form and can be changed there; a name that says nothing leaves the language to be chosen.
 */
export function offeredFrom(fileName: string): { title: string; language: FileLanguage | '' } {
  const said = titleFrom(fileName);
  const words = fileName
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .split(/[_\-.\s]+/)
    .filter(Boolean);
  // What a computer or the library puts after the name: a version, the number of a copy.
  while (words.length > 1 && /^(v\d+|\(\d+\))$/i.test(words[words.length - 1])) words.pop();
  const last = words[words.length - 1]?.toLowerCase();
  // The console’s own languages: a poster is not made in one that only the Driver app speaks (locales.ts, DRIVER_LOCALES).
  const language = LOCALES.find((l) => l === last);
  if (words.length < 2 || !language) return { title: said, language: '' };
  const title = words.slice(0, -1).join(' ').slice(0, FILE_TITLE_MAX);
  return { title: title.length < 3 ? said : title, language };
}

export interface AddDraft {
  /** The files chosen, each with what is its own. */
  files: ReadonlyArray<{ title: string; language: FileLanguage | '' }>;
  kind: FileKind | '';
  noPersonalData: boolean;
}

/** What still stands between a draft and the Add button, in the order the form asks: the first one is said. */
export function addLacks(draft: AddDraft): 'file' | 'title' | 'language' | 'twin' | 'kind' | 'noPersonalData' | null {
  if (!draft.files.length) return 'file';
  if (draft.files.some((f) => f.title.trim().length < 3)) return 'title';
  if (draft.files.some((f) => !f.language)) return 'language';
  // The server keeps one file of a title and a language in a place: said here, before the second one is refused there.
  if (new Set(draft.files.map((f) => `${f.language}|${f.title.trim().toLowerCase()}`)).size < draft.files.length) return 'twin';
  if (!draft.kind) return 'kind';
  if (!draft.noPersonalData) return 'noPersonalData';
  return null;
}

/** Whole days until a moment, never below nought: a file in the bin, a link that still opens. */
export function daysUntil(iso: string | undefined, now: number): number {
  const at = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, Math.ceil((at - now) / 86_400_000));
}
