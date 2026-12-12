import { Body, Controller, Get, Header, Optional, Param, Post, UseGuards } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles, SignedIn } from '../../foundation/auth/scopes.decorator';
import { BorderManifestService } from './border-manifest.service';
import { BorderManifestStatus, ManifestReferences, ManifestReferencesDto, ManifestVersionRow } from './border-manifest.types';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessService } from './business.service';
import { carrierReadsInvoice } from './commercial-invoice.service';
import { ConsignmentNoteService } from './consignment-note.service';
import type { Freight } from './dispatch.types';
import { FreightClearingService } from './freight-clearing.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** What anybody but the shipper is told at the door that gives the customs numbers. */
const SHIPPER_ONLY = said('refuse.borderManifestDoor.theCustomsNumbersOnA');
const NOT_YOURS_TO_READ = said('refuse.borderManifestDoor.theBorderManifestNamesThe');

/**
 * 2026-11-10 — THE BORDER MANIFEST OF A LOAD BETWEEN KENYA AND ETHIOPIA (border-manifest.types.ts). Read as the commercial
 * invoice is — it carries the invoice's lines and values: the sender and staff always, on the carrier's side the driver
 * carrying the load, from pickup on; anybody else on the load is told whether it is complete, and no more. Its customs
 * numbers are written by the business that posted the load, and by nobody else.
 */
@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class BorderManifestController {
  constructor(
    private readonly manifests: BorderManifestService,
    private readonly notes: ConsignmentNoteService,
    private readonly businesses: BusinessService,
    // 2026-12-12 — the clearing agents on the load give their side's numbers (part 7).
    @Optional() private readonly clearing?: FreightClearingService,
  ) {}

  /** Whether the load needs one, what it still lacks and whose that is, its customs numbers and its frozen copies. */
  @SignedIn()
  @Get('dispatch/freight/:id/border-manifest')
  status(@Param('id') id: string, @Actor() actor: IntrospectionResult): BorderManifestStatus {
    const f = this.notes.requireReader(id, actor);
    const keys = this.writableKeys(f, actor);
    return this.manifests.status(f, { mayWrite: keys.length > 0, mayWriteKeys: keys, withheld: !this.reads(f, actor) });
  }

  /** The copies frozen so far, each with its fingerprint. */
  @SignedIn()
  @Get('dispatch/freight/:id/border-manifest/versions')
  versions(@Param('id') id: string, @Actor() actor: IntrospectionResult): ManifestVersionRow[] {
    const f = this.notes.requireReader(id, actor);
    if (!this.reads(f, actor)) throw refused('FORBIDDEN', NOT_YOURS_TO_READ);
    return this.manifests.versionRows(f.freightId);
  }

  /** The manifest as a printable page: the latest frozen copy, or before pickup a preview that says it is one. */
  @SignedIn()
  @Get('dispatch/freight/:id/border-manifest.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  page(@Param('id') id: string, @Actor() actor: IntrospectionResult): string {
    const f = this.notes.requireReader(id, actor);
    if (!this.reads(f, actor)) throw refused('FORBIDDEN', NOT_YOURS_TO_READ);
    const current = this.manifests.current(f.freightId);
    if (!current) throw refused('NOT_FOUND', said('refuse.borderManifestDoor.onlyALoadBetweenKenya'));
    return this.manifests.htmlFor(current.doc, current.fingerprint);
  }

  /**
   * The customs numbers the sender or its clearing agent was given: the export side's before pickup, the import side's
   * before the post. The business that posted the load, by a member who may act; staff are refused by name, because a
   * staff sign-in passes every role check.
   */
  @Roles('business')
  @Post('dispatch/freight/:id/border-manifest/references')
  references(@Param('id') id: string, @Body() dto: ManifestReferencesDto, @Actor() actor: IntrospectionResult): ManifestReferences {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', SHIPPER_ONLY);
    const f = this.notes.requireReader(id, actor);
    const acting = this.businesses.requireMember(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', SHIPPER_ONLY);
    if (this.notes.isShipper(f, acting.entity.did)) return this.manifests.setReferences(f, `${acting.member.name}, for ${acting.entity.name}`, dto);
    // 2026-12-12 — a clearing agent on the load gives its own side's numbers, and only those (part 7).
    const own = this.clearing?.referenceKeysOf(f.freightId, acting.entity.entityId) ?? [];
    if (!own.length) throw refused('FORBIDDEN', SHIPPER_ONLY);
    const other = (['exportEntry', 'importDeclaration', 'etimsInvoice'] as const).find((k) => dto[k] !== undefined && !own.includes(k));
    if (other) throw refused('FORBIDDEN', said('refuse.borderManifestDoor.notYourSide'), { field: other });
    return this.manifests.setReferences(f, `${acting.member.name}, for ${acting.entity.name}`, dto, Date.now(), { agent: true });
  }

  private reads(f: Freight, actor: IntrospectionResult | undefined): boolean {
    if (actor?.role === 'operator') return true;
    if (actor?.did && this.notes.isShipper(f, actor.did)) return true;
    // 2026-12-12 — its clearing agents read it in full: they declare from it (part 7).
    if (actor?.did && this.notes.isAgent(f, actor.did)) return true;
    return carrierReadsInvoice(f, actor?.did);
  }

  /** The numbers the reader may give now: all for the sender, its own side's for an agent, none for anybody else. */
  private writableKeys(f: Freight, actor: IntrospectionResult | undefined): Array<'exportEntry' | 'importDeclaration' | 'etimsInvoice'> {
    if (actor?.role !== 'business' || f.status === 'delivered' || f.status === 'cancelled') return [];
    try {
      const acting = this.businesses.requireMember(actor);
      if (!this.businesses.mayAct(acting)) return [];
      if (this.notes.isShipper(f, acting.entity.did)) return ['exportEntry', 'importDeclaration', 'etimsInvoice'];
      return this.clearing?.referenceKeysOf(f.freightId, acting.entity.entityId) ?? [];
    } catch {
      return [];
    }
  }
}
