import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { join } from 'path';
import { pickedScope } from '../../foundation/auth/staff-country.interceptor';
import { holdsEvery } from '../../foundation/auth/staff-countries';
import { isCatalogued } from '../../foundation/countries/catalogue';
import { GlosError } from '../../foundation/http/glos-error';
import { type BlobStore, FsBlobStore } from '../../foundation/media/blob-store';
import { decodeDocument } from '../../foundation/media/decode-document';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { UPLOAD_LIMITS } from '../../foundation/media/upload-limits';
import { DATA_DIR, PersistentMap, ifNotKept } from '../../foundation/store/persistent-map';
import {
  ADMIN_FOLDERS,
  EVERY_SHELF,
  FILE_BIN_DAYS,
  FILE_CHANGES_KEPT,
  FILE_FOLDERS,
  FILE_KINDS,
  FILE_LANGUAGES,
  FILE_LINK_DAYS,
  FILE_LINKS_LIVE,
  FILE_NOTE_MAX,
  FILE_TITLE_MAX,
  FILE_VERSIONS_KEPT,
  FILE_WHY_MAX,
  SHOP_FOLDERS,
  SUBFOLDER_DEPTH,
  SUBFOLDER_NAME_MAX,
  type FileFolder,
  type FileKind,
  type FileLanguage,
  type ShopMaterial,
  type StaffFile,
  type StaffFileAct,
  type StaffFileChange,
  type StaffFileChangeList,
  type StaffFileDetail,
  type StaffFileLink,
  type StaffFileLinkMade,
  type StaffFileLinkRow,
  type StaffFileList,
  type StaffFileRow,
  type StaffFileVersion,
  type StaffFilesAsk,
  type StaffShelfView,
  type StaffShelvesView,
  type StaffSubfolder,
  type StaffSubfolderView,
} from './staff-files.types';

const DAY_MS = 86_400_000;
const MB = 1024 * 1024;
/** How many files a list hands over at a time, and at most. */
export const FILES_PAGE = 20;
export const FILES_PAGE_MAX = 100;

/** Who is reading or writing: the countries their sign-in holds, the one picked at the top of the console, their role. */
export interface FileReader {
  /** The countries held; absent, every country (the setup key on a laptop, an account from before countries). */
  held?: readonly string[];
  /** The console's country picker, when one is picked. */
  picked?: string;
  /** Holds the administration role: reads and keeps the folders that are administration's alone. */
  admin: boolean;
  /** The key their sign-in answers to: what "asked by you" is told by. */
  key?: string;
}

/** Who did it: a name for the record, a key to tell two people apart. */
export interface FileStaff {
  name: string;
  key: string;
}

/** What one shelf may hold. `SBG_STAFF_FILES_QUOTA_MB` on the server; 1 GB where it says nothing. */
export function shelfQuotaBytes(env: NodeJS.ProcessEnv = process.env): number {
  const asked = Number(env.SBG_STAFF_FILES_QUOTA_MB);
  return (Number.isFinite(asked) && asked >= 1 ? Math.floor(asked) : 1024) * MB;
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };

/** The name a file is downloaded under, made from what is known of it: nobody has to follow a naming rule. */
export function downloadName(file: Pick<StaffFile, 'title' | 'language' | 'kind'>, version: Pick<StaffFileVersion, 'n' | 'contentType'>): string {
  const slug = file.title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  const language = file.language === 'none' || file.language === 'other' ? '' : `-${file.language}`;
  return `seebuyget-${slug || file.kind}${language}-v${version.n}.${EXT[version.contentType] ?? 'bin'}`;
}

/**
 * 2026-12-13 — THE STAFF LIBRARY (staff-files.types.ts says what it is).
 *
 * - WHO: any member of staff with a working role reads and keeps the shelves of the countries they work in; every country's
 *   shelf is read by all and kept by staff who work in every country; "Company and legal" is the administration role's.
 * - THE BYTES are checked by what they are (a PDF, a PNG, a JPEG; never by the name) and kept apart from people's photos
 *   and papers, under their own folder on the server's disk. A shelf holds at most its quota, said on the screen.
 * - REPLACED, NEVER OVERWRITTEN: a new version is added beside the old ones, with who, when and why.
 * - REMOVED goes to the bin for 30 days; an administrator deletes one at once (somebody's personal data, put there by mistake).
 * - OUTSIDE only by two: one asks, another approves that version; a newer version is asked again while the approved one
 *   stays shared. A link opens the approved version for 30 days and can be stopped; the Shop app shows what was approved
 *   for shops.
 * - EVERY ACT IS KEPT in the shelf's changes, read after the file itself is gone.
 */
@Injectable()
export class StaffFilesService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(StaffFilesService.name);
  private readonly files = new PersistentMap<string, StaffFile>('staff-files');
  private readonly filesOf = this.files.indexBy('country', (f) => f.country);
  private readonly folders = new PersistentMap<string, StaffSubfolder>('staff-file-folders');
  private readonly foldersOf = this.folders.indexBy('country', (f) => f.country);
  private readonly changes = new PersistentMap<string, StaffFileChange>('staff-file-changes');
  private readonly changesOf = this.changes.indexBy('country', (c) => c.country);
  private readonly links = new PersistentMap<string, StaffFileLink>('staff-file-links');
  private readonly linksOf = this.links.indexBy('file', (l) => l.fileId);
  // Apart from people's photos and papers (data/media): nothing in here is anybody's personal data.
  private blobs: BlobStore = new FsBlobStore(join(DATA_DIR, 'staff-files'));
  private timer?: ReturnType<typeof setInterval>;

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.sweep();
      } catch (err) {
        this.logger.warn(`the staff library's sweep did not run: ${(err as Error).message}`);
      }
    }, 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** For the tests: bytes kept where a test can make them fail. */
  useBlobsForTests(blobs: BlobStore): void {
    this.blobs = blobs;
  }

  /* ------------------------------------------------------------------ who may -- */

  /** The shelves a list is kept to: null, every one. */
  private scopeOf(reader: FileReader): readonly string[] | null {
    return pickedScope(reader.picked, reader.held);
  }

  private reads(reader: FileReader, country: string): boolean {
    if (country === EVERY_SHELF) return true;
    const scope = this.scopeOf(reader);
    return scope === null || scope.includes(country);
  }

  /** Every country's shelf is kept by staff who work in every country; a country's by staff who work there. */
  private writes(reader: FileReader, country: string): boolean {
    if (holdsEvery(reader.held)) return true;
    return country !== EVERY_SHELF && reader.held!.includes(country);
  }

  private sees(reader: FileReader, file: Pick<StaffFile, 'country' | 'folder'>): boolean {
    return this.reads(reader, file.country) && (reader.admin || !ADMIN_FOLDERS.includes(file.folder));
  }

  private shelf(raw: string): string {
    const country = (raw ?? '').trim().toUpperCase();
    if (country !== EVERY_SHELF && !isCatalogued(country)) throw new GlosError('NOT_FOUND', 'Not found');
    return country;
  }

  /** The shelf to write on, or the refusal: another country's answers as one that does not exist. */
  private shelfToWrite(raw: string, reader: FileReader): string {
    const country = this.shelf(raw);
    if (!this.writes(reader, country)) {
      if (country === EVERY_SHELF) throw new GlosError('FORBIDDEN', 'The files of every country are kept by staff who work in every country');
      throw new GlosError('NOT_FOUND', 'Not found');
    }
    return country;
  }

  private folderOf(raw: unknown, reader: FileReader): FileFolder {
    const folder = FILE_FOLDERS.find((f) => f === raw);
    if (!folder) throw new GlosError('VALIDATION_FAILED', `A file goes in one of: ${FILE_FOLDERS.join(', ')}`, { field: 'folder' });
    if (ADMIN_FOLDERS.includes(folder) && !reader.admin) throw new GlosError('FORBIDDEN', 'This folder is for the administration role');
    return folder;
  }

  /** A file of this shelf the reader may see — in the bin or not. */
  private mine(countryRaw: string, fileId: string, reader: FileReader): StaffFile {
    const country = this.shelf(countryRaw);
    const file = this.files.get(fileId);
    if (!file || file.country !== country || !this.sees(reader, file)) throw new GlosError('NOT_FOUND', 'There is no such file');
    return file;
  }

  /** A file the reader may change: theirs to see, on a shelf they keep, and not in the bin. */
  private toChange(countryRaw: string, fileId: string, reader: FileReader): StaffFile {
    const file = this.mine(countryRaw, fileId, reader);
    this.shelfToWrite(file.country, reader);
    if (file.removedAt) throw new GlosError('INVALID_STATE', 'This file is in the bin: put it back first');
    return file;
  }

  /* --------------------------------------------------------------------- read -- */

  usedBytes(country: string): number {
    return this.filesOf.of(country).reduce((sum, f) => sum + f.versions.reduce((s, v) => s + v.bytes, 0), 0);
  }

  /** The shelves the reader sees: every country's first, then theirs (somebody who works everywhere: every shelf in use). */
  shelves(reader: FileReader): StaffShelvesView {
    const scope = this.scopeOf(reader);
    const inUse = () => [...new Set([...this.files.values()].map((f) => f.country).concat([...this.folders.values()].map((f) => f.country)))];
    const countries = [...new Set([EVERY_SHELF, ...(scope ?? inUse())])].sort((a, b) => (a === EVERY_SHELF ? -1 : b === EVERY_SHELF ? 1 : a.localeCompare(b)));
    return {
      shelves: countries.map((country) => this.shelfView(country, reader)),
      fileBytes: UPLOAD_LIMITS.staffFile,
      binDays: FILE_BIN_DAYS,
      linkDays: FILE_LINK_DAYS,
    };
  }

  private shelfView(country: string, reader: FileReader): StaffShelfView {
    const seen = this.filesOf.of(country).filter((f) => this.sees(reader, f));
    const there = seen.filter((f) => !f.removedAt);
    const subfolders: StaffSubfolderView[] = this.foldersOf
      .of(country)
      .filter((s) => this.sees(reader, s))
      .map((s) => ({ subfolderId: s.subfolderId, country: s.country, folder: s.folder, ...(s.parentId ? { parentId: s.parentId } : {}), name: s.name, files: there.filter((f) => f.subfolderId === s.subfolderId).length }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      country,
      usedBytes: this.usedBytes(country),
      quotaBytes: shelfQuotaBytes(),
      mayWrite: this.writes(reader, country),
      waiting: there.filter((f) => f.ask).length,
      inBin: seen.length - there.length,
      folders: FILE_FOLDERS.filter((folder) => reader.admin || !ADMIN_FOLDERS.includes(folder)).map((folder) => ({ folder, files: there.filter((f) => f.folder === folder).length, adminOnly: ADMIN_FOLDERS.includes(folder) })),
      subfolders,
    };
  }

  /** The files found, a page of them: searched by title, note, name, kind, language, folder and who added them. */
  list(reader: FileReader, ask: StaffFilesAsk, now: number = Date.now()): StaffFileList {
    const scope = this.scopeOf(reader);
    const one = ask.country ? ask.country.trim().toUpperCase() : undefined;
    const pool = one ? (this.reads(reader, one) ? this.filesOf.of(one) : []) : scope === null ? [...this.files.values()] : [EVERY_SHELF, ...scope].flatMap((c) => this.filesOf.of(c));
    const words = text(ask.q, 80).toLowerCase().split(' ').filter(Boolean);
    const found = pool
      .filter((f) => this.sees(reader, f))
      .filter((f) => (ask.show === 'bin' ? Boolean(f.removedAt) : !f.removedAt))
      .filter((f) => ask.show !== 'waiting' || Boolean(f.ask))
      .filter((f) => !ask.folder || f.folder === ask.folder)
      // Inside one folder only when nothing is searched for: a search reads the whole of what was asked.
      .filter((f) => ask.subfolderId === undefined || words.length > 0 || (f.subfolderId ?? '') === ask.subfolderId)
      .filter((f) => !ask.language || f.language === ask.language)
      .filter((f) => !ask.kind || f.kind === ask.kind)
      .filter((f) => {
        if (!words.length) return true;
        const own = [f.title, f.note, f.kind, f.language, f.folder, f.addedBy, ...this.pathOf(f), ...f.versions.map((v) => v.originalName)].filter(Boolean).map((w) => String(w).toLowerCase());
        return words.every((w) => own.some((o) => o.includes(w)));
      })
      .sort((a, b) => a.title.localeCompare(b.title) || a.language.localeCompare(b.language) || a.fileId.localeCompare(b.fileId));
    const limit = Math.min(FILES_PAGE_MAX, Math.max(1, Math.floor(ask.limit ?? FILES_PAGE) || FILES_PAGE));
    const offset = Math.max(0, Math.floor(ask.offset ?? 0) || 0);
    return { items: found.slice(offset, offset + limit).map((f) => this.row(f, reader, now)), total: found.length, offset, limit };
  }

  detail(country: string, fileId: string, reader: FileReader, now: number = Date.now()): StaffFileDetail {
    const file = this.mine(country, fileId, reader);
    return {
      file: this.row(file, reader, now),
      changes: newestFirst(this.changesOf.of(file.country).filter((c) => c.fileId === fileId))
        .slice(0, 50)
        .map(changeView),
      links: this.linksOf
        .of(fileId)
        .sort((a, b) => (a.madeAt < b.madeAt ? 1 : -1))
        .map((l) => this.linkRow(l, file, now)),
    };
  }

  /** What was done on a shelf, newest first — of one file, when one is named; searched by title, who, what was done and why. */
  changesFor(countryRaw: string, reader: FileReader, ask: { fileId?: string; q?: string; offset?: number; limit?: number } = {}): StaffFileChangeList {
    const country = this.shelf(countryRaw);
    if (!this.reads(reader, country)) throw new GlosError('NOT_FOUND', 'Not found');
    const words = text(ask.q, 80).toLowerCase().split(' ').filter(Boolean);
    const found = newestFirst(
      this.changesOf
        .of(country)
        .filter((c) => reader.admin || !ADMIN_FOLDERS.includes(c.folder))
        .filter((c) => !ask.fileId || c.fileId === ask.fileId)
        .filter((c) => {
          if (!words.length) return true;
          const own = [c.title, c.by, c.act.replace(/_/g, ' '), c.folder, c.why].filter(Boolean).map((w) => String(w).toLowerCase());
          return words.every((w) => own.some((o) => o.includes(w)));
        }),
    );
    const limit = Math.min(FILES_PAGE_MAX, Math.max(1, Math.floor(ask.limit ?? FILES_PAGE) || FILES_PAGE));
    const offset = Math.max(0, Math.floor(ask.offset ?? 0) || 0);
    return { items: found.slice(offset, offset + limit).map(changeView), total: found.length, offset, limit };
  }

  /** The bytes of a version (the current one when none is named), for staff who may see the file. */
  content(country: string, fileId: string, reader: FileReader, versionRaw?: number): { bytes: Buffer; contentType: string; fileName: string; fingerprint: string } {
    const file = this.mine(country, fileId, reader);
    const version = versionRaw === undefined ? file.versions[file.versions.length - 1] : file.versions.find((v) => v.n === versionRaw);
    if (!version) throw new GlosError('NOT_FOUND', 'There is no such version of this file');
    return this.bytesOf(file, version);
  }

  /** A version's bytes, or undefined when the disk no longer holds them: each door then says so in its own way. */
  private bytesIfThere(file: StaffFile, version: StaffFileVersion): { bytes: Buffer; contentType: string; fileName: string; fingerprint: string } | undefined {
    const bytes = this.blobs.get(version.blob);
    return bytes ? { bytes, contentType: version.contentType, fileName: downloadName(file, version), fingerprint: version.sha256 } : undefined;
  }

  /** For staff: told plainly that the bytes are gone. */
  private bytesOf(file: StaffFile, version: StaffFileVersion): { bytes: Buffer; contentType: string; fileName: string; fingerprint: string } {
    const out = this.bytesIfThere(file, version);
    if (!out) throw new GlosError('MEDIA_EXPIRED', 'This file is no longer on the server');
    return out;
  }

  /* -------------------------------------------------------------------- write -- */

  /** Checked before anything is written: what the file is, its size, the shelf's room, and that it is not there already. */
  private take(country: string, dataUrl: string, noPersonalData: unknown): { contentType: string; bytes: Buffer; sha256: string } {
    if (noPersonalData !== true) throw new GlosError('FIELD_REQUIRED', 'Say that there is no personal data in this file: no ID, no list of customers, no company’s sign-up papers', { field: 'noPersonalData' });
    const { contentType, bytes } = decodeDocument(dataUrl, UPLOAD_LIMITS.staffFile);
    const left = shelfQuotaBytes() - this.usedBytes(country);
    if (bytes.length > left) {
      throw new GlosError('NO_ROOM', 'There is no room left for this file on this shelf: empty the bin, or remove files nobody uses', { bytes: bytes.length, leftBytes: Math.max(0, left), quotaBytes: shelfQuotaBytes() });
    }
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const same = this.filesOf.of(country).find((f) => !f.removedAt && f.versions.some((v) => v.sha256 === sha256));
    if (same) throw new GlosError('DUPLICATE', `This file is already on this shelf, as “${same.title}”`, { fileId: same.fileId, title: same.title, folder: same.folder });
    return { contentType, bytes, sha256 };
  }

  /** The bytes put down, and taken away again where the record beside them is not kept. */
  private put(blob: string, bytes: Buffer): void {
    this.blobs.put(blob, bytes);
    ifNotKept(() => this.blobs.delete(blob));
  }

  private subfolderIn(country: string, folder: FileFolder, subfolderId: string | undefined): StaffSubfolder | undefined {
    if (!subfolderId) return undefined;
    const sub = this.folders.get(subfolderId);
    if (!sub || sub.country !== country || sub.folder !== folder) throw new GlosError('NOT_FOUND', 'There is no such folder in this folder', { field: 'subfolderId' });
    return sub;
  }

  /** The same title in the same language, in the same place: one file with versions, never two beside each other. */
  private refuseTwin(file: Pick<StaffFile, 'country' | 'folder' | 'subfolderId' | 'title' | 'language'>, but?: string): void {
    const twin = this.filesOf
      .of(file.country)
      .find((f) => f.fileId !== but && !f.removedAt && f.folder === file.folder && (f.subfolderId ?? '') === (file.subfolderId ?? '') && f.language === file.language && f.title.toLowerCase() === file.title.toLowerCase());
    if (twin) throw new GlosError('DUPLICATE', 'There is already a file with this title and language here: replace that one, so its versions stay together', { fileId: twin.fileId, field: 'title' });
  }

  add(
    countryRaw: string,
    dto: { folder: string; subfolderId?: string; title: string; language: string; kind: string; note?: string; dataUrl: string; originalName?: string; noPersonalData: boolean },
    staff: FileStaff,
    reader: FileReader,
    now: number = Date.now(),
  ): StaffFileRow {
    const country = this.shelfToWrite(countryRaw, reader);
    const folder = this.folderOf(dto.folder, reader);
    const sub = this.subfolderIn(country, folder, dto.subfolderId);
    const title = text(dto.title, FILE_TITLE_MAX);
    if (title.length < 3) throw new GlosError('FIELD_REQUIRED', 'Give the file a title of a few words: it is found and downloaded by it', { field: 'title' });
    const language = languageOf(dto.language);
    const kind = kindOf(dto.kind);
    const note = text(dto.note, FILE_NOTE_MAX);
    this.refuseTwin({ country, folder, ...(sub ? { subfolderId: sub.subfolderId } : {}), title, language });
    const taken = this.take(country, dto.dataUrl, dto.noPersonalData);

    const fileId = `sf_${randomBytes(10).toString('hex')}`;
    const at = new Date(now).toISOString();
    const originalName = text(dto.originalName, 200);
    const version: StaffFileVersion = { n: 1, blob: `${fileId}.v1`, contentType: taken.contentType, bytes: taken.bytes.length, sha256: taken.sha256, ...(originalName ? { originalName } : {}), at, by: staff.name, byKey: staff.key };
    const file: StaffFile = { fileId, country, folder, ...(sub ? { subfolderId: sub.subfolderId } : {}), title, language, kind, ...(note ? { note } : {}), versions: [version], addedAt: at, addedBy: staff.name, changedAt: at };
    this.put(version.blob, taken.bytes);
    try {
      this.files.set(fileId, file);
    } catch (err) {
      this.blobs.delete(version.blob);
      throw err;
    }
    this.note(file, 'added', staff, now, { version: 1 });
    return this.row(file, reader, now);
  }

  /** A new version beside the old ones. What is shared outside stays the approved version; a waiting ask is for the old one, and goes. */
  replace(countryRaw: string, fileId: string, dto: { dataUrl: string; originalName?: string; why: string; noPersonalData: boolean }, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileRow {
    const file = this.toChange(countryRaw, fileId, reader);
    const why = text(dto.why, FILE_WHY_MAX);
    if (why.length < 3) throw new GlosError('FIELD_REQUIRED', 'Say what changed, in a few words: it is kept with the version', { field: 'why' });
    const taken = this.take(file.country, dto.dataUrl, dto.noPersonalData);
    const n = file.versions[file.versions.length - 1].n + 1;
    const at = new Date(now).toISOString();
    const originalName = text(dto.originalName, 200);
    const version: StaffFileVersion = { n, blob: `${file.fileId}.v${n}`, contentType: taken.contentType, bytes: taken.bytes.length, sha256: taken.sha256, ...(originalName ? { originalName } : {}), at, by: staff.name, byKey: staff.key, why };
    // The oldest go once more than a handful are kept: never the one shared outside.
    const kept = [...file.versions, version];
    const dropped: StaffFileVersion[] = [];
    while (kept.length > FILE_VERSIONS_KEPT) {
      const at0 = kept.findIndex((v) => v.n !== file.shared?.version && v.n !== n);
      if (at0 < 0) break;
      dropped.push(...kept.splice(at0, 1));
    }
    const { ask: _asked, ...rest } = file;
    const next: StaffFile = { ...rest, versions: kept, changedAt: at };
    this.put(version.blob, taken.bytes);
    try {
      this.files.set(file.fileId, next);
    } catch (err) {
      this.blobs.delete(version.blob);
      throw err;
    }
    for (const old of dropped) {
      this.blobs.delete(old.blob);
      this.note(next, 'version_dropped', staff, now, { version: old.n });
    }
    this.note(next, 'replaced', staff, now, { version: n, why });
    return this.row(next, reader, now);
  }

  /** Its title, language, kind and note; and where it is, on the same shelf. */
  edit(countryRaw: string, fileId: string, dto: { title?: string; language?: string; kind?: string; note?: string; folder?: string; subfolderId?: string }, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileRow {
    const file = this.toChange(countryRaw, fileId, reader);
    const moving = dto.folder !== undefined || dto.subfolderId !== undefined;
    const folder = dto.folder !== undefined ? this.folderOf(dto.folder, reader) : file.folder;
    // Moved to another folder with no folder inside it named: to that folder itself.
    const subfolderId = dto.subfolderId !== undefined ? dto.subfolderId || undefined : dto.folder !== undefined && dto.folder !== file.folder ? undefined : file.subfolderId;
    const sub = this.subfolderIn(file.country, folder, subfolderId);
    if (ADMIN_FOLDERS.includes(folder) && (file.shared || file.ask)) throw new GlosError('INVALID_STATE', 'A file shared outside, or waiting to be, does not go in this folder: stop sharing it first', { field: 'folder' });
    const title = dto.title !== undefined ? text(dto.title, FILE_TITLE_MAX) : file.title;
    if (title.length < 3) throw new GlosError('FIELD_REQUIRED', 'Give the file a title of a few words: it is found and downloaded by it', { field: 'title' });
    const language = dto.language !== undefined ? languageOf(dto.language) : file.language;
    const kind = dto.kind !== undefined ? kindOf(dto.kind) : file.kind;
    const note = dto.note !== undefined ? text(dto.note, FILE_NOTE_MAX) : (file.note ?? '');
    const { subfolderId: _was, note: _note, ...rest } = file;
    const next: StaffFile = { ...rest, folder, ...(sub ? { subfolderId: sub.subfolderId } : {}), title, language, kind, ...(note ? { note } : {}), changedAt: new Date(now).toISOString() };
    this.refuseTwin(next, file.fileId);
    const moved = moving && (next.folder !== file.folder || (next.subfolderId ?? '') !== (file.subfolderId ?? ''));
    const edited = next.title !== file.title || next.language !== file.language || next.kind !== file.kind || (next.note ?? '') !== (file.note ?? '');
    if (!moved && !edited) return this.row(file, reader, now);
    this.files.set(file.fileId, next);
    if (edited) this.note(next, 'edited', staff, now);
    if (moved) this.note(next, 'moved', staff, now);
    return this.row(next, reader, now);
  }

  /** To the bin: nothing of it goes outside from now; back within 30 days, gone after. */
  remove(countryRaw: string, fileId: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileRow {
    const file = this.toChange(countryRaw, fileId, reader);
    const { shared: _shared, ask: _ask, ...rest } = file;
    const at = new Date(now).toISOString();
    const next: StaffFile = { ...rest, removedAt: at, removedBy: staff.name, changedAt: at };
    this.files.set(file.fileId, next);
    this.note(next, 'removed', staff, now);
    return this.row(next, reader, now);
  }

  restore(countryRaw: string, fileId: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileRow {
    const file = this.mine(countryRaw, fileId, reader);
    this.shelfToWrite(file.country, reader);
    if (!file.removedAt) return this.row(file, reader, now);
    // Its folder inside may be gone meanwhile: back to the folder itself then.
    const sub = file.subfolderId ? this.folders.get(file.subfolderId) : undefined;
    const { removedAt: _at, removedBy: _by, subfolderId: _sub, ...rest } = file;
    const next: StaffFile = { ...rest, ...(sub ? { subfolderId: sub.subfolderId } : {}), changedAt: new Date(now).toISOString() };
    this.refuseTwin(next, file.fileId);
    this.files.set(file.fileId, next);
    this.note(next, 'restored', staff, now);
    return this.row(next, reader, now);
  }

  /** Deleted at once, bytes and all — an administrator's, with why: personal data put here by mistake does not wait 30 days. */
  deleteNow(countryRaw: string, fileId: string, whyRaw: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): { deleted: true } {
    const file = this.mine(countryRaw, fileId, reader);
    this.shelfToWrite(file.country, reader);
    if (!reader.admin) throw new GlosError('FORBIDDEN', 'Deleting a file at once is for the administration role: otherwise it leaves the bin by itself after 30 days');
    const why = text(whyRaw, FILE_WHY_MAX);
    if (why.length < 3) throw new GlosError('FIELD_REQUIRED', 'Say why it is deleted at once: it is kept in the changes', { field: 'why' });
    this.gone(file);
    this.note(file, 'deleted_now', staff, now, { why });
    return { deleted: true };
  }

  /** A file's record, its links and its bytes, gone. */
  private gone(file: StaffFile): void {
    for (const link of this.linksOf.of(file.fileId)) this.links.delete(link.tokenHash);
    this.files.delete(file.fileId);
    for (const v of file.versions) this.blobs.delete(v.blob);
  }

  /* ------------------------------------------------------------------ folders -- */

  private depthOf(sub: StaffSubfolder | undefined): number {
    let depth = 0;
    for (let at = sub; at; at = at.parentId ? this.folders.get(at.parentId) : undefined) depth += 1;
    return depth;
  }

  /** The folders a file is inside, outermost first. */
  private pathOf(file: Pick<StaffFile, 'subfolderId'>): string[] {
    const names: string[] = [];
    for (let at = file.subfolderId ? this.folders.get(file.subfolderId) : undefined; at; at = at.parentId ? this.folders.get(at.parentId) : undefined) names.unshift(at.name);
    return names;
  }

  private folderName(raw: string, country: string, folder: FileFolder, parentId: string | undefined, but?: string): string {
    const name = text(raw, SUBFOLDER_NAME_MAX);
    if (name.length < 2) throw new GlosError('FIELD_REQUIRED', 'Give the folder a name', { field: 'name' });
    const taken = this.foldersOf.of(country).some((s) => s.subfolderId !== but && s.folder === folder && (s.parentId ?? '') === (parentId ?? '') && s.name.toLowerCase() === name.toLowerCase());
    if (taken) throw new GlosError('DUPLICATE', 'There is already a folder with this name here', { field: 'name' });
    return name;
  }

  makeSubfolder(countryRaw: string, dto: { folder: string; parentId?: string; name: string }, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffSubfolderView {
    const country = this.shelfToWrite(countryRaw, reader);
    const folder = this.folderOf(dto.folder, reader);
    const parent = this.subfolderIn(country, folder, dto.parentId);
    if (this.depthOf(parent) >= SUBFOLDER_DEPTH) throw new GlosError('INVALID_STATE', `Folders go ${SUBFOLDER_DEPTH} deep inside a folder: find a file by its title, language and kind instead`, { field: 'parentId' });
    const name = this.folderName(dto.name, country, folder, parent?.subfolderId);
    const sub: StaffSubfolder = { subfolderId: `sfd_${randomBytes(8).toString('hex')}`, country, folder, ...(parent ? { parentId: parent.subfolderId } : {}), name, madeAt: new Date(now).toISOString(), madeBy: staff.name };
    this.folders.set(sub.subfolderId, sub);
    this.noteFolder(sub, 'folder_made', staff, now);
    return { subfolderId: sub.subfolderId, country, folder, ...(sub.parentId ? { parentId: sub.parentId } : {}), name, files: 0 };
  }

  private subfolderToChange(countryRaw: string, subfolderId: string, reader: FileReader): StaffSubfolder {
    const country = this.shelfToWrite(countryRaw, reader);
    const sub = this.folders.get(subfolderId);
    if (!sub || sub.country !== country || !this.sees(reader, sub)) throw new GlosError('NOT_FOUND', 'There is no such folder');
    return sub;
  }

  renameSubfolder(countryRaw: string, subfolderId: string, nameRaw: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffSubfolderView {
    const sub = this.subfolderToChange(countryRaw, subfolderId, reader);
    const name = this.folderName(nameRaw, sub.country, sub.folder, sub.parentId, sub.subfolderId);
    const next: StaffSubfolder = { ...sub, name };
    this.folders.set(sub.subfolderId, next);
    this.noteFolder(next, 'folder_renamed', staff, now);
    const files = this.filesOf.of(sub.country).filter((f) => !f.removedAt && f.subfolderId === sub.subfolderId).length;
    return { subfolderId: sub.subfolderId, country: sub.country, folder: sub.folder, ...(sub.parentId ? { parentId: sub.parentId } : {}), name, files };
  }

  /** An empty folder only: its files are moved or removed first, so nothing disappears with it. */
  removeSubfolder(countryRaw: string, subfolderId: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): { removed: true } {
    const sub = this.subfolderToChange(countryRaw, subfolderId, reader);
    const holds = this.filesOf.of(sub.country).some((f) => !f.removedAt && f.subfolderId === sub.subfolderId) || this.foldersOf.of(sub.country).some((s) => s.parentId === sub.subfolderId);
    if (holds) throw new GlosError('INVALID_STATE', 'This folder is not empty: move or remove what is in it first');
    this.folders.delete(sub.subfolderId);
    this.noteFolder(sub, 'folder_removed', staff, now);
    return { removed: true };
  }

  /* ------------------------------------------------------------------ outside -- */

  /** One member of staff asks for the current version to be shared outside; it waits for another. */
  askOutside(countryRaw: string, fileId: string, dto: { shops?: boolean }, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileRow {
    const file = this.toChange(countryRaw, fileId, reader);
    if (ADMIN_FOLDERS.includes(file.folder)) throw new GlosError('INVALID_STATE', 'A file in this folder is never shared outside');
    const shops = dto.shops === true;
    if (shops && !SHOP_FOLDERS.includes(file.folder)) throw new GlosError('INVALID_STATE', 'Shops are shown files from Marketing and Training only', { field: 'shops' });
    const version = file.versions[file.versions.length - 1].n;
    if (file.shared && file.shared.version === version && file.shared.shops === shops) throw new GlosError('INVALID_STATE', 'This version is shared outside already');
    const next: StaffFile = { ...file, ask: { version, shops, askedBy: staff.name, askedByKey: staff.key, askedAt: new Date(now).toISOString() } };
    this.files.set(file.fileId, next);
    this.note(next, 'asked', staff, now, { version });
    return this.row(next, reader, now);
  }

  /** A second, different member of staff approves: that version is what outside gets from now. */
  approveOutside(countryRaw: string, fileId: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileRow {
    const file = this.toChange(countryRaw, fileId, reader);
    if (!file.ask) throw new GlosError('INVALID_STATE', 'Nothing of this file waits for approval');
    if (file.ask.askedByKey === staff.key) throw new GlosError('FORBIDDEN', 'Somebody else approves this: you asked for it');
    const { ask, ...rest } = file;
    const next: StaffFile = { ...rest, shared: { version: ask.version, shops: ask.shops, askedBy: ask.askedBy, approvedBy: staff.name, approvedAt: new Date(now).toISOString() } };
    this.files.set(file.fileId, next);
    this.note(next, 'approved', staff, now, { version: ask.version });
    return this.row(next, reader, now);
  }

  /** Not approved, with why — said by a colleague, or taken back by the one who asked. What is shared stays as it was. */
  declineOutside(countryRaw: string, fileId: string, whyRaw: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileRow {
    const file = this.toChange(countryRaw, fileId, reader);
    if (!file.ask) throw new GlosError('INVALID_STATE', 'Nothing of this file waits for approval');
    const why = text(whyRaw, FILE_WHY_MAX);
    if (why.length < 3) throw new GlosError('FIELD_REQUIRED', 'Say why, in a few words: the one who asked reads it', { field: 'why' });
    const { ask, ...rest } = file;
    this.files.set(file.fileId, rest);
    this.note(rest, 'declined', staff, now, { version: ask.version, why });
    return this.row(rest, reader, now);
  }

  /** One member of staff stops it at once: its links open nothing and shops no longer see it. Going back to safe waits for nobody. */
  stopOutside(countryRaw: string, fileId: string, whyRaw: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileRow {
    const file = this.toChange(countryRaw, fileId, reader);
    if (!file.shared) throw new GlosError('INVALID_STATE', 'This file is not shared outside');
    const why = text(whyRaw, FILE_WHY_MAX);
    if (why.length < 3) throw new GlosError('FIELD_REQUIRED', 'Say why it is stopped, in a few words', { field: 'why' });
    const { shared, ...rest } = file;
    this.files.set(file.fileId, rest);
    this.note(rest, 'stopped', staff, now, { version: shared.version, why });
    return this.row(rest, reader, now);
  }

  /* -------------------------------------------------------------------- links -- */

  private linkState(link: StaffFileLink, file: StaffFile | undefined, now: number): StaffFileLinkRow['state'] {
    if (link.stoppedAt) return 'stopped';
    if (Date.parse(link.expiresAt) <= now) return 'expired';
    if (!file || file.removedAt || !file.shared) return 'not_shared';
    return 'ready';
  }

  private linkRow(link: StaffFileLink, file: StaffFile | undefined, now: number): StaffFileLinkRow {
    return { linkId: link.linkId, madeBy: link.madeBy, madeAt: link.madeAt, expiresAt: link.expiresAt, opened: link.opened, ...(link.lastOpenedAt ? { lastOpenedAt: link.lastOpenedAt } : {}), state: this.linkState(link, file, now) };
  }

  /**
   * A link to the version shared outside, to pass on (files go by link, never as an attachment). The key is 256 random bits,
   * said once and never kept: the store holds its fingerprint. It opens for 30 days, until it is stopped, and only while the
   * file is shared.
   */
  makeLink(countryRaw: string, fileId: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileLinkMade {
    const file = this.toChange(countryRaw, fileId, reader);
    if (!file.shared) throw new GlosError('INVALID_STATE', 'A link is made once a second member of staff approved the file for outside');
    const live = this.linksOf.of(fileId).filter((l) => this.linkState(l, file, now) === 'ready').length;
    if (live >= FILE_LINKS_LIVE) throw new GlosError('INVALID_STATE', `This file has ${FILE_LINKS_LIVE} links that open already: stop one first`);
    const token = randomBytes(32).toString('base64url');
    const link: StaffFileLink = { linkId: `sfl_${randomBytes(8).toString('hex')}`, tokenHash: hashOf(token), fileId, country: file.country, madeBy: staff.name, madeAt: new Date(now).toISOString(), expiresAt: new Date(now + FILE_LINK_DAYS * DAY_MS).toISOString(), opened: 0 };
    this.links.set(link.tokenHash, link);
    this.note(file, 'link_made', staff, now);
    const path = `/v1/sbg/staff-files/shared/${token}`;
    const base = process.env.SBG_PUBLIC_URL?.trim().replace(/\/+$/, '');
    return { ...(base ? { url: `${base}${path}` } : {}), path, link: this.linkRow(link, file, now) };
  }

  stopLink(countryRaw: string, fileId: string, linkId: string, staff: FileStaff, reader: FileReader, now: number = Date.now()): StaffFileLinkRow {
    const file = this.mine(countryRaw, fileId, reader);
    this.shelfToWrite(file.country, reader);
    const link = this.linksOf.of(fileId).find((l) => l.linkId === linkId);
    if (!link) throw new GlosError('NOT_FOUND', 'There is no such link to this file');
    if (link.stoppedAt) return this.linkRow(link, file, now);
    const next: StaffFileLink = { ...link, stoppedAt: new Date(now).toISOString(), stoppedBy: staff.name };
    this.links.set(link.tokenHash, next);
    this.note(file, 'link_stopped', staff, now);
    return this.linkRow(next, file, now);
  }

  /** The file behind a link, for whoever holds it — or the one answer for every link that opens nothing. */
  openLink(token: string, now: number = Date.now()): { bytes: Buffer; contentType: string; fileName: string; fingerprint: string } {
    const link = typeof token === 'string' && token.length >= 20 && token.length <= 100 ? this.links.get(hashOf(token)) : undefined;
    const file = link ? this.files.get(link.fileId) : undefined;
    // One answer whatever stopped it: a key that never was says no more than one that ended. Said in the reader's language:
    // whoever holds a link is not staff.
    if (!link || this.linkState(link, file, now) !== 'ready') throw refused('LINK_EXPIRED', said('refuse.fileLink.noLongerOpens'));
    const version = file!.versions.find((v) => v.n === file!.shared!.version);
    // Bytes the disk no longer holds are one more link that opens nothing: the same answer, never staff's English.
    const out = version ? this.bytesIfThere(file!, version) : undefined;
    if (!out) throw refused('LINK_EXPIRED', said('refuse.fileLink.noLongerOpens'));
    // Counted once the bytes are there: an opening that failed is not an opening.
    this.links.set(link.tokenHash, { ...link, opened: link.opened + 1, lastOpenedAt: new Date(now).toISOString() });
    return out;
  }

  /** Files waiting for a second member of staff, for the staff notices: each with who asked, who is not the one told. */
  waitingForSecond(): Array<{ fileId: string; country: string; version: number; asker: { name: string; key: string } }> {
    return [...this.files.values()].filter((f) => f.ask && !f.removedAt).map((f) => ({ fileId: f.fileId, country: f.country, version: f.ask!.version, asker: { name: f.ask!.askedBy, key: f.ask!.askedByKey } }));
  }

  /* -------------------------------------------------------------- for a shop -- */

  private forShops(country: string): StaffFile[] {
    return [EVERY_SHELF, country.toUpperCase()].flatMap((c) => this.filesOf.of(c)).filter((f) => !f.removedAt && f.shared?.shops === true && SHOP_FOLDERS.includes(f.folder));
  }

  /** What a shop of this country is shown: the approved versions of what was approved for shops. Never who did what. */
  materialsFor(country: string): ShopMaterial[] {
    return this.forShops(country)
      .flatMap((f) => {
        const v = f.versions.find((x) => x.n === f.shared!.version);
        return v ? [{ fileId: f.fileId, folder: f.folder, title: f.title, language: f.language, kind: f.kind, ...(f.note ? { note: f.note } : {}), contentType: v.contentType, bytes: v.bytes, fileName: downloadName(f, v), at: f.shared!.approvedAt }] : [];
      })
      .sort((a, b) => a.folder.localeCompare(b.folder) || a.title.localeCompare(b.title) || a.language.localeCompare(b.language));
  }

  /** The bytes of one of them, or undefined: a file not approved for shops of this country is one that does not exist. */
  materialContent(country: string, fileId: string): { bytes: Buffer; contentType: string; fileName: string; fingerprint: string } | undefined {
    const file = this.forShops(country).find((f) => f.fileId === fileId);
    const version = file?.versions.find((v) => v.n === file.shared!.version);
    // Bytes the disk no longer holds: the shop is told there is no such file, in its language.
    return file && version ? this.bytesIfThere(file, version) : undefined;
  }

  /* -------------------------------------------------------------------- kept -- */

  /** Files past their time in the bin are gone for good; links long ended are forgotten; each shelf keeps its newest changes. */
  sweep(now: number = Date.now()): { deleted: number } {
    let deleted = 0;
    for (const file of [...this.files.values()]) {
      if (!file.removedAt || Date.parse(file.removedAt) + FILE_BIN_DAYS * DAY_MS > now) continue;
      this.gone(file);
      this.note(file, 'deleted', { name: 'the bin', key: 'system' }, now);
      deleted += 1;
    }
    for (const link of [...this.links.values()]) if (Date.parse(link.expiresAt) + 90 * DAY_MS <= now) this.links.delete(link.tokenHash);
    for (const country of new Set([...this.changes.values()].map((c) => c.country))) {
      const all = this.changesOf.of(country);
      if (all.length <= FILE_CHANGES_KEPT) continue;
      for (const old of [...all].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(0, all.length - FILE_CHANGES_KEPT)) this.changes.delete(old.changeId);
    }
    return { deleted };
  }

  private note(file: Pick<StaffFile, 'country' | 'folder' | 'fileId' | 'title'>, act: StaffFileAct, staff: FileStaff, now: number, more: { why?: string; version?: number } = {}): void {
    const change: StaffFileChange = { changeId: `sfc_${randomBytes(8).toString('hex')}`, country: file.country, folder: file.folder, fileId: file.fileId, title: file.title, act, by: staff.name, at: new Date(now).toISOString(), ...(more.why ? { why: more.why } : {}), ...(more.version ? { version: more.version } : {}) };
    this.changes.set(change.changeId, change);
  }

  private noteFolder(sub: StaffSubfolder, act: StaffFileAct, staff: FileStaff, now: number): void {
    const change: StaffFileChange = { changeId: `sfc_${randomBytes(8).toString('hex')}`, country: sub.country, folder: sub.folder, title: sub.name, act, by: staff.name, at: new Date(now).toISOString() };
    this.changes.set(change.changeId, change);
  }

  private row(file: StaffFile, reader: FileReader, now: number): StaffFileRow {
    const current = file.versions[file.versions.length - 1];
    return {
      fileId: file.fileId,
      country: file.country,
      folder: file.folder,
      ...(file.subfolderId ? { subfolderId: file.subfolderId } : {}),
      path: this.pathOf(file),
      title: file.title,
      language: file.language,
      kind: file.kind,
      ...(file.note ? { note: file.note } : {}),
      version: current.n,
      contentType: current.contentType,
      bytes: current.bytes,
      fileName: downloadName(file, current),
      versions: [...file.versions].reverse().map((v) => ({ n: v.n, contentType: v.contentType, bytes: v.bytes, ...(v.originalName ? { originalName: v.originalName } : {}), at: v.at, by: v.by, ...(v.why ? { why: v.why } : {}) })),
      addedAt: file.addedAt,
      addedBy: file.addedBy,
      changedAt: file.changedAt,
      ...(file.removedAt ? { removedAt: file.removedAt, removedBy: file.removedBy ?? '', goesAt: new Date(Date.parse(file.removedAt) + FILE_BIN_DAYS * DAY_MS).toISOString() } : {}),
      ...(file.shared ? { shared: { ...file.shared } } : {}),
      ...(file.ask ? { ask: { version: file.ask.version, shops: file.ask.shops, askedBy: file.ask.askedBy, askedAt: file.ask.askedAt, mine: Boolean(reader.key) && file.ask.askedByKey === reader.key } } : {}),
      links: this.linksOf.of(file.fileId).filter((l) => this.linkState(l, file, now) === 'ready').length,
    };
  }
}

/** Newest first; of two written in the same moment, the one written last. */
function newestFirst(changes: StaffFileChange[]): StaffFileChange[] {
  return [...changes].reverse().sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

function changeView(c: StaffFileChange): StaffFileChange {
  return { ...c };
}

function languageOf(raw: unknown): FileLanguage {
  const language = FILE_LANGUAGES.find((l) => l === raw);
  if (!language) throw new GlosError('VALIDATION_FAILED', `Its language is one of: ${FILE_LANGUAGES.join(', ')}`, { field: 'language' });
  return language;
}

function kindOf(raw: unknown): FileKind {
  const kind = FILE_KINDS.find((k) => k === raw);
  if (!kind) throw new GlosError('VALIDATION_FAILED', `Its kind is one of: ${FILE_KINDS.join(', ')}`, { field: 'kind' });
  return kind;
}
