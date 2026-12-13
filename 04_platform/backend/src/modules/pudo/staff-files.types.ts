import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { APP_WORD_LANGUAGES } from '../../foundation/countries/app-languages';

/**
 * 2026-12-13 — THE STAFF LIBRARY: FILES PER COUNTRY, IN FOLDERS (the owner: "we have a folder structure in the console for
 * staff per country and I can store these files in the marketing folder"; then, on who adds, who approves and what shops
 * see: "All 3 as recommended").
 *
 * - A SHELF is a country, or every country (`*`): staff see the shelves of the countries they work in, and every country's.
 * - Each shelf has THE SAME FIVE FOLDERS, so everybody knows where to look; inside one, staff make their own folders.
 * - A FILE is a PDF, a PNG or a JPEG with a title, a language and a kind; replacing it keeps the earlier versions.
 * - NO PERSONAL DATA: no ID, no list of customers, no company's sign-up papers. Those have their own protected places.
 * - OUTSIDE: a file is shared outside (a link, the Shop app) only once a second member of staff approved it.
 */

/** Every country's shelf: brand files, read by all staff, kept by staff who work in every country. */
export const EVERY_SHELF = '*';

export const FILE_FOLDERS = ['marketing', 'training', 'forms', 'operations', 'company'] as const;
export type FileFolder = (typeof FILE_FOLDERS)[number];
/** Folders for the administration role alone: contracts, registrations, the company's own papers. Never shared outside. */
export const ADMIN_FOLDERS: readonly FileFolder[] = ['company'];
/** Folders whose approved files a shop is shown in its app. */
export const SHOP_FOLDERS: readonly FileFolder[] = ['marketing', 'training'];

export const FILE_KINDS = ['poster', 'flyer', 'guide', 'form', 'picture', 'report', 'other'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

/** The language a file is written in: one of the apps' languages, another, or none (a picture with no words). */
export const FILE_LANGUAGES = [...APP_WORD_LANGUAGES, 'other', 'none'] as const;
export type FileLanguage = (typeof FILE_LANGUAGES)[number];

export const FILE_TITLE_MAX = 120;
export const FILE_NOTE_MAX = 500;
export const FILE_WHY_MAX = 300;
export const SUBFOLDER_NAME_MAX = 60;
/** Folders inside a folder go this deep: Marketing › Posters › Shop window. Deeper is a search problem. */
export const SUBFOLDER_DEPTH = 2;
/** The earlier versions kept of one file; the oldest goes when another is added (never the one shared outside). */
export const FILE_VERSIONS_KEPT = 10;
/** A removed file stays in the bin this long, then it is gone. */
export const FILE_BIN_DAYS = 30;
/** A link to a file opens this long. */
export const FILE_LINK_DAYS = 30;
/** Links to one file working at once. */
export const FILE_LINKS_LIVE = 5;
/** Changes kept per shelf; the oldest go first. */
export const FILE_CHANGES_KEPT = 2000;

export interface StaffFileVersion {
  n: number;
  /** Where its bytes are (the blob store's key). Never sent to a screen. */
  blob: string;
  contentType: string;
  bytes: number;
  sha256: string;
  /** The name the file had on the computer it came from: found by it, never downloaded under it. */
  originalName?: string;
  at: string;
  by: string;
  byKey: string;
  why?: string;
}

/** Asked to be shared outside, by one member of staff: it waits for another. Of ONE version: a newer one is asked again. */
export interface StaffFileAsk {
  version: number;
  /** Also shown to shops of the shelf's country in the Shop app. */
  shops: boolean;
  askedBy: string;
  askedByKey: string;
  askedAt: string;
}

/** What outside gets: the version a second member of staff approved. It stays that one until a newer is approved. */
export interface StaffFileShared {
  version: number;
  shops: boolean;
  askedBy: string;
  approvedBy: string;
  approvedAt: string;
}

export interface StaffFile {
  fileId: string;
  /** The shelf: a country's code, or `*`. Named `country` so every staff list is kept to the reader's countries by it. */
  country: string;
  folder: FileFolder;
  subfolderId?: string;
  title: string;
  language: FileLanguage;
  kind: FileKind;
  note?: string;
  versions: StaffFileVersion[];
  addedAt: string;
  addedBy: string;
  changedAt: string;
  removedAt?: string;
  removedBy?: string;
  /** The version shared outside now. */
  shared?: StaffFileShared;
  /** A version waiting for a second member of staff, while what is shared (if anything) stays as it is. */
  ask?: StaffFileAsk;
}

export interface StaffSubfolder {
  subfolderId: string;
  country: string;
  folder: FileFolder;
  parentId?: string;
  name: string;
  madeAt: string;
  madeBy: string;
}

export type StaffFileAct =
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

export interface StaffFileChange {
  changeId: string;
  country: string;
  folder: FileFolder;
  fileId?: string;
  /** The file's title (or the folder's name) when it happened: read after the file itself is gone. */
  title: string;
  act: StaffFileAct;
  by: string;
  at: string;
  why?: string;
  version?: number;
}

/** A link to the version shared outside. NEVER THE KEY: only its fingerprint. */
export interface StaffFileLink {
  linkId: string;
  tokenHash: string;
  fileId: string;
  country: string;
  madeBy: string;
  madeAt: string;
  expiresAt: string;
  opened: number;
  lastOpenedAt?: string;
  stoppedAt?: string;
  stoppedBy?: string;
}

/* ------------------------------------------------------------------ what a screen is sent -- */

export class StaffFileVersionView {
  n!: number;
  contentType!: string;
  bytes!: number;
  originalName?: string;
  at!: string;
  by!: string;
  why?: string;
}

export class StaffFileAskView {
  version!: number;
  shops!: boolean;
  askedBy!: string;
  askedAt!: string;
  /** Whether the reader asked it: the one who asked is not the one who approves. */
  mine!: boolean;
}

export class StaffFileSharedView {
  version!: number;
  shops!: boolean;
  askedBy!: string;
  approvedBy!: string;
  approvedAt!: string;
}

export class StaffFileRow {
  fileId!: string;
  country!: string;
  @ApiProperty({ enum: FILE_FOLDERS }) folder!: FileFolder;
  subfolderId?: string;
  /** The folders inside the folder it is in, outermost first. */
  path!: string[];
  title!: string;
  @ApiProperty({ enum: FILE_LANGUAGES }) language!: FileLanguage;
  @ApiProperty({ enum: FILE_KINDS }) kind!: FileKind;
  note?: string;
  /** The current version. */
  version!: number;
  contentType!: string;
  bytes!: number;
  /** The name it is downloaded under, made from its title, language and version. */
  fileName!: string;
  @ApiProperty({ type: [StaffFileVersionView] }) versions!: StaffFileVersionView[];
  addedAt!: string;
  addedBy!: string;
  changedAt!: string;
  /** In the bin: when it was removed, by whom, and the day it is gone for good. */
  removedAt?: string;
  removedBy?: string;
  goesAt?: string;
  @ApiPropertyOptional({ type: StaffFileSharedView }) shared?: StaffFileSharedView;
  @ApiPropertyOptional({ type: StaffFileAskView }) ask?: StaffFileAskView;
  /** Links to it that still open. */
  links!: number;
}

export class StaffFileList {
  @ApiProperty({ type: [StaffFileRow] }) items!: StaffFileRow[];
  total!: number;
  offset!: number;
  limit!: number;
}

export class StaffSubfolderView {
  subfolderId!: string;
  country!: string;
  @ApiProperty({ enum: FILE_FOLDERS }) folder!: FileFolder;
  parentId?: string;
  name!: string;
  files!: number;
}

export class StaffFolderCount {
  @ApiProperty({ enum: FILE_FOLDERS }) folder!: FileFolder;
  files!: number;
  /** For the administration role alone. */
  adminOnly!: boolean;
}

export class StaffShelfView {
  country!: string;
  usedBytes!: number;
  quotaBytes!: number;
  /** Whether the reader may add and change files on this shelf. */
  mayWrite!: boolean;
  /** Files waiting for a second member of staff to approve them for outside. */
  waiting!: number;
  inBin!: number;
  @ApiProperty({ type: [StaffFolderCount] }) folders!: StaffFolderCount[];
  @ApiProperty({ type: [StaffSubfolderView] }) subfolders!: StaffSubfolderView[];
}

export class StaffShelvesView {
  @ApiProperty({ type: [StaffShelfView] }) shelves!: StaffShelfView[];
  /** The most one file may be, in bytes. */
  fileBytes!: number;
  binDays!: number;
  linkDays!: number;
}

export class StaffFileChangeView {
  changeId!: string;
  country!: string;
  @ApiProperty({ enum: FILE_FOLDERS }) folder!: FileFolder;
  fileId?: string;
  title!: string;
  act!: StaffFileAct;
  by!: string;
  at!: string;
  why?: string;
  version?: number;
}

export class StaffFileChangeList {
  @ApiProperty({ type: [StaffFileChangeView] }) items!: StaffFileChangeView[];
  total!: number;
  offset!: number;
  limit!: number;
}

export class StaffFileLinkRow {
  linkId!: string;
  madeBy!: string;
  madeAt!: string;
  expiresAt!: string;
  opened!: number;
  lastOpenedAt?: string;
  @ApiProperty({ enum: ['ready', 'expired', 'stopped', 'not_shared'] }) state!: 'ready' | 'expired' | 'stopped' | 'not_shared';
}

export class StaffFileLinkMade {
  /** The whole address, where the server knows its public address; else `path` goes after the server's own. Said ONCE. */
  url?: string;
  path!: string;
  @ApiProperty({ type: StaffFileLinkRow }) link!: StaffFileLinkRow;
}

export class StaffFileDetail {
  @ApiProperty({ type: StaffFileRow }) file!: StaffFileRow;
  @ApiProperty({ type: [StaffFileChangeView] }) changes!: StaffFileChangeView[];
  @ApiProperty({ type: [StaffFileLinkRow] }) links!: StaffFileLinkRow[];
}

/** What a shop is shown of a file: never who added or approved it. */
export class ShopMaterial {
  fileId!: string;
  @ApiProperty({ enum: FILE_FOLDERS }) folder!: FileFolder;
  title!: string;
  @ApiProperty({ enum: FILE_LANGUAGES }) language!: FileLanguage;
  @ApiProperty({ enum: FILE_KINDS }) kind!: FileKind;
  note?: string;
  contentType!: string;
  bytes!: number;
  fileName!: string;
  /** When the version shown was approved. */
  at!: string;
}

export class ShopMaterialList {
  @ApiProperty({ type: [ShopMaterial] }) items!: ShopMaterial[];
}

/* ------------------------------------------------------------------------------- asked -- */

/** Who is at the keyboard, where the sign-in cannot say (a sandbox's shared key). */
export class FileStaffDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class AddStaffFileDto extends FileStaffDto {
  @ApiProperty({ enum: FILE_FOLDERS }) @IsIn([...FILE_FOLDERS]) folder!: FileFolder;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) subfolderId?: string;
  @IsString() @MaxLength(FILE_TITLE_MAX) title!: string;
  @ApiProperty({ enum: FILE_LANGUAGES }) @IsIn([...FILE_LANGUAGES]) language!: FileLanguage;
  @ApiProperty({ enum: FILE_KINDS }) @IsIn([...FILE_KINDS]) kind!: FileKind;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(FILE_NOTE_MAX) note?: string;
  /** The file, as `data:<type>;base64,…`: a PDF, a PNG or a JPEG. */
  @IsString() dataUrl!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) originalName?: string;
  /** The one adding it says there is no personal data in it. */
  @IsBoolean() noPersonalData!: boolean;
}

export class ReplaceStaffFileDto extends FileStaffDto {
  @IsString() dataUrl!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) originalName?: string;
  /** What changed, in a few words: kept with the version. */
  @IsString() @MaxLength(FILE_WHY_MAX) why!: string;
  @IsBoolean() noPersonalData!: boolean;
}

export class EditStaffFileDto extends FileStaffDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(FILE_TITLE_MAX) title?: string;
  @ApiPropertyOptional({ enum: FILE_LANGUAGES }) @IsOptional() @IsIn([...FILE_LANGUAGES]) language?: FileLanguage;
  @ApiPropertyOptional({ enum: FILE_KINDS }) @IsOptional() @IsIn([...FILE_KINDS]) kind?: FileKind;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(FILE_NOTE_MAX) note?: string;
  /** Moved to another folder of the same shelf; with `subfolderId` empty, to the folder itself. */
  @ApiPropertyOptional({ enum: FILE_FOLDERS }) @IsOptional() @IsIn([...FILE_FOLDERS]) folder?: FileFolder;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) subfolderId?: string;
}

export class WhyStaffFileDto extends FileStaffDto {
  @IsString() @MaxLength(FILE_WHY_MAX) why!: string;
}

export class AskOutsideDto extends FileStaffDto {
  /** Also show it to the shops of this country in the Shop app (Marketing and Training only). */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() shops?: boolean;
}

export class SubfolderDto extends FileStaffDto {
  @ApiProperty({ enum: FILE_FOLDERS }) @IsIn([...FILE_FOLDERS]) folder!: FileFolder;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) parentId?: string;
  @IsString() @MaxLength(SUBFOLDER_NAME_MAX) name!: string;
}

export class RenameSubfolderDto extends FileStaffDto {
  @IsString() @MaxLength(SUBFOLDER_NAME_MAX) name!: string;
}

/** What a list of files is asked for. `show`: `bin` what was removed, `waiting` what waits for approval; left out, what is there. */
export interface StaffFilesAsk {
  country?: string;
  folder?: string;
  subfolderId?: string;
  q?: string;
  language?: string;
  kind?: string;
  show?: string;
  offset?: number;
  limit?: number;
}
