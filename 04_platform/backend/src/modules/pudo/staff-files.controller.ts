import { Body, Controller, Delete, Get, Header, Param, Post, Query, Req, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { isStaffAccount } from '../../foundation/auth/setup-key';
import { COUNTRY_PICKED_HEADER } from '../../foundation/auth/staff-country.interceptor';
import { staffMay } from '../../foundation/auth/staff-roles';
import { GlosError } from '../../foundation/http/glos-error';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { AgentService } from './agent.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { staffOf } from './staff-of';
import { StaffFilesService, type FileReader, type FileStaff } from './staff-files.service';
import {
  AddStaffFileDto,
  AskOutsideDto,
  EditStaffFileDto,
  FileStaffDto,
  RenameSubfolderDto,
  ReplaceStaffFileDto,
  ShopMaterialList,
  StaffFileChangeList,
  StaffFileDetail,
  StaffFileLinkMade,
  StaffFileLinkRow,
  StaffFileList,
  StaffFileRow,
  StaffShelvesView,
  StaffSubfolderView,
  SubfolderDto,
  WhyStaffFileDto,
} from './staff-files.types';

type Asked = { header(name: string): string | undefined };
type FileOut = { bytes: Buffer; contentType: string; fileName: string; fingerprint: string };

/** Who reads: the countries on their sign-in, the country picked at the top of the console, and whether they hold administration. */
function readerOf(actor: IntrospectionResult | undefined, req?: Asked): FileReader {
  const named = isStaffAccount(actor);
  return {
    // The setup key on a laptop is nobody in particular: every country, every folder, as everywhere else in the console.
    ...(named && actor?.staffCountries ? { held: actor.staffCountries } : {}),
    ...(req?.header(COUNTRY_PICKED_HEADER) ? { picked: req.header(COUNTRY_PICKED_HEADER) } : {}),
    admin: !named || staffMay(actor?.staffRoles, 'admin'),
    ...(actor?.actorName && actor.revocationKey ? { key: actor.revocationKey } : {}),
  };
}

/** Who writes: a named sign-in outside a sandbox, because the library keeps who added and changed each file. */
function writerOf(actor: IntrospectionResult | undefined, typed?: string): FileStaff {
  if (!isSandbox() && !actor?.actorName) throw new GlosError('FORBIDDEN', 'The library keeps who added and changed each file: sign in with your own staff account');
  return staffOf(actor, typed);
}

function numberOf(raw: string | undefined): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** A file handed over: its type as it was checked, a name to save it under, never guessed by the browser. */
function fileOut(file: FileOut, res: Response, how: 'inline' | 'attachment' = 'inline'): StreamableFile {
  res.setHeader('X-Fingerprint', file.fingerprint);
  res.setHeader('Access-Control-Expose-Headers', 'X-Fingerprint, Content-Disposition');
  return new StreamableFile(file.bytes, { type: file.contentType, disposition: `${how}; filename="${file.fileName.replace(/[^A-Za-z0-9._-]/g, '')}"` });
}

/**
 * 2026-12-13 — THE STAFF LIBRARY ON THE CONSOLE (Setup › Files), its links for outside, and what a shop is shown of it
 * (staff-files.service.ts). Every staff door is for any working role, in the countries of the reader; the folder that is
 * administration's alone is kept inside (the service), since one door serves every folder.
 */
@Controller('sbg')
export class StaffFilesController {
  constructor(
    private readonly library: StaffFilesService,
    private readonly agents: AgentService,
  ) {}

  /* ---------------------------------------------------------------- outside -- */

  /**
   * The file behind a link somebody was sent: the version a second member of staff approved, while the link opens. Public,
   * as the link is the key; one answer for every link that opens nothing.
   */
  @Public()
  @Get('staff-files/shared/:token')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('X-Robots-Tag', 'noindex, nofollow')
  @Header('Referrer-Policy', 'no-referrer')
  shared(@Param('token') token: string, @Res({ passthrough: true }) res: Response): StreamableFile {
    return fileOut(this.library.openLink(token), res);
  }

  /* ------------------------------------------------------------------ staff -- */

  @Roles('operator')
  @Get('staff-files/shelves')
  shelves(@Actor() actor: IntrospectionResult, @Req() req: Asked): StaffShelvesView {
    return this.library.shelves(readerOf(actor, req));
  }

  @Roles('operator')
  @Get('staff-files')
  list(
    @Actor() actor: IntrospectionResult,
    @Req() req: Asked,
    @Query('country') country?: string,
    @Query('folder') folder?: string,
    @Query('subfolderId') subfolderId?: string,
    @Query('q') q?: string,
    @Query('language') language?: string,
    @Query('kind') kind?: string,
    @Query('show') show?: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
  ): StaffFileList {
    return this.library.list(readerOf(actor, req), { country, folder, subfolderId, q, language, kind, show, offset: numberOf(offset), limit: numberOf(limit) });
  }

  @Roles('operator')
  @Get('staff-files/:country/changes')
  changes(@Param('country') country: string, @Actor() actor: IntrospectionResult, @Query('fileId') fileId?: string, @Query('q') q?: string, @Query('offset') offset?: string, @Query('limit') limit?: string): StaffFileChangeList {
    // Asked with the shelf in the address: the reader's pick at the top does not narrow what they named themselves.
    return this.library.changesFor(country, readerOf(actor), { fileId, q, offset: numberOf(offset), limit: numberOf(limit) });
  }

  @Roles('operator')
  @Post('staff-files/:country/files')
  add(@Param('country') country: string, @Body() dto: AddStaffFileDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.add(country, dto, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Get('staff-files/:country/files/:fileId')
  detail(@Param('country') country: string, @Param('fileId') fileId: string, @Actor() actor: IntrospectionResult): StaffFileDetail {
    return this.library.detail(country, fileId, readerOf(actor));
  }

  @Roles('operator')
  @Get('staff-files/:country/files/:fileId/content')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  content(@Param('country') country: string, @Param('fileId') fileId: string, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response, @Query('version') version?: string): StreamableFile {
    return fileOut(this.library.content(country, fileId, readerOf(actor), numberOf(version)), res);
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId')
  edit(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: EditStaffFileDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.edit(country, fileId, dto, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/versions')
  replace(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: ReplaceStaffFileDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.replace(country, fileId, dto, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/remove')
  remove(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: FileStaffDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.remove(country, fileId, writerOf(actor, dto?.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/restore')
  restore(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: FileStaffDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.restore(country, fileId, writerOf(actor, dto?.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/delete-now')
  deleteNow(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: WhyStaffFileDto, @Actor() actor: IntrospectionResult): { deleted: true } {
    return this.library.deleteNow(country, fileId, dto.why, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/outside/ask')
  askOutside(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: AskOutsideDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.askOutside(country, fileId, dto, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/outside/approve')
  approveOutside(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: FileStaffDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.approveOutside(country, fileId, writerOf(actor, dto?.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/outside/decline')
  declineOutside(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: WhyStaffFileDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.declineOutside(country, fileId, dto.why, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/outside/stop')
  stopOutside(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: WhyStaffFileDto, @Actor() actor: IntrospectionResult): StaffFileRow {
    return this.library.stopOutside(country, fileId, dto.why, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/links')
  makeLink(@Param('country') country: string, @Param('fileId') fileId: string, @Body() dto: FileStaffDto, @Actor() actor: IntrospectionResult): StaffFileLinkMade {
    return this.library.makeLink(country, fileId, writerOf(actor, dto?.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/files/:fileId/links/:linkId/stop')
  stopLink(@Param('country') country: string, @Param('fileId') fileId: string, @Param('linkId') linkId: string, @Body() dto: FileStaffDto, @Actor() actor: IntrospectionResult): StaffFileLinkRow {
    return this.library.stopLink(country, fileId, linkId, writerOf(actor, dto?.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/subfolders')
  makeSubfolder(@Param('country') country: string, @Body() dto: SubfolderDto, @Actor() actor: IntrospectionResult): StaffSubfolderView {
    return this.library.makeSubfolder(country, dto, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Post('staff-files/:country/subfolders/:subfolderId')
  renameSubfolder(@Param('country') country: string, @Param('subfolderId') subfolderId: string, @Body() dto: RenameSubfolderDto, @Actor() actor: IntrospectionResult): StaffSubfolderView {
    return this.library.renameSubfolder(country, subfolderId, dto.name, writerOf(actor, dto.by), readerOf(actor));
  }

  @Roles('operator')
  @Delete('staff-files/:country/subfolders/:subfolderId')
  removeSubfolder(@Param('country') country: string, @Param('subfolderId') subfolderId: string, @Actor() actor: IntrospectionResult, @Query('by') by?: string): { removed: true } {
    return this.library.removeSubfolder(country, subfolderId, writerOf(actor, by), readerOf(actor));
  }

  /* -------------------------------------------------------------- for a shop -- */

  /** What SeeBuyGet made for this shop to use: posters and hand-outs approved for shops of its country. The shop's own read. */
  @Roles('agent', 'operator')
  @Get('agents/:did/materials')
  @AtTheCounter()
  materials(@Param('did') did: string, @Actor() actor: IntrospectionResult): ShopMaterialList {
    return { items: this.library.materialsFor(this.shopCountry(did, actor)) };
  }

  @Roles('agent', 'operator')
  @Get('agents/:did/materials/:fileId/content')
  @AtTheCounter()
  @Header('Cache-Control', 'private, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  material(@Param('did') did: string, @Param('fileId') fileId: string, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response): StreamableFile {
    const file = this.library.materialContent(this.shopCountry(did, actor), fileId);
    if (!file) throw refused('NOT_FOUND', said('refuse.materials.noSuchFile'));
    return fileOut(file, res);
  }

  /** The shop's country, for the shop itself (or staff reading what it is shown). */
  private shopCountry(did: string, actor: IntrospectionResult): string {
    const shop = this.agents.get(did); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== did)) throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'));
    return this.agents.countryOf(shop);
  }
}
