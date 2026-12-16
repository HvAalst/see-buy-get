import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { AgentService } from './agent.service';
import { BuyerReturnService } from './buyer-return.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { FieldObservationService } from './field-observation.service';
import { FleetManagerService } from './fleet-manager.service';
import { Gs1DisputeService } from './gs1-dispute.service';
import { MediaService } from './media.service';
import { RouteConstraintService } from './route-constraint.service';
import { TamperService } from './tamper.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** The pictures named, without the blanks. */
const named = (...refs: Array<string | undefined | null>): string[] => refs.filter((x): x is string => Boolean(x));

/**
 * 2026-12-15 — THE OTHER PICTURES THE CONSOLE SHOWS, EACH THROUGH THE DOOR OF ITS OWN RECORD (least privilege), as the papers staff
 * decide on already are (staff-papers.controller.ts). Until today these still came through the general media door, so they opened
 * only for staff who work in every country, of any role: a courier's renewed licence or policy, a shop's renewed licence, a fleet's
 * own papers, a driver's badge photo found by its number, the photos of a held payment, of a road hazard, of a GS1 licence, and the
 * evidence of an observation from the field.
 *
 * Each door serves only the pictures its record shows, to the role that decides on them, in the record's own country
 * (staff-areas.table.ts, staff-country-sources.ts); never kept by the browser; every look is in "What staff opened". Anything else is
 * answered as a picture that does not exist. Two kinds of picture, two rules:
 *  - FOR A DECISION — a renewed licence or policy sent, a held payment's photos, a disputed hazard's, a GS1 dispute's licences: only
 *    while the decision waits. Once staff have decided, nothing is served.
 *  - A LASTING RECORD — the badge photo counters show now, the licence a shop's or a fleet's date was read from, an observation's
 *    evidence, the photographs of goods held for tampering, a buyer's photos of a return they asked for: while it is still the
 *    record's own. Replaced, taken off, removed or deleted with its proof, it is not served.
 * Since the same day the general media door opens no picture to staff at all (MediaController.fetch): each opens from its record.
 */
@Controller('sbg')
export class StaffPicturesController {
  constructor(
    private readonly media: MediaService,
    private readonly drivers: DriverService,
    private readonly agents: AgentService,
    private readonly fleets: FleetManagerService,
    private readonly dispatch: DispatchService,
    private readonly constraints: RouteConstraintService,
    private readonly gs1: Gs1DisputeService,
    private readonly observations: FieldObservationService,
    private readonly tamper: TamperService,
    private readonly buyerReturns: BuyerReturnService,
  ) {}

  /** One of the pictures named, if it is among `shown`; otherwise a picture that does not exist. */
  private serve(shown: string[], mediaId: string, variant: string | undefined): StreamableFile {
    if (!mediaId || !shown.includes(mediaId)) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    const { bytes, contentType } = this.media.blob(mediaId, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /**
   * A COURIER'S RENEWED DRIVING LICENCE, sent from the Driver app and waiting for staff to read the date off it (the console's Papers
   * screen). Only that photograph, and only while it waits: recorded or refused, it is deleted and nothing is served.
   */
  @Roles('operator')
  @Get('fleet/drivers/:did/licence-renewal/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  licenceRenewalPhoto(@Param('did') did: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(named(this.drivers.get(did).licenceRenewal?.copyRef), mediaId, variant);
  }

  /** A courier's own insurance policy, sent and waiting for staff to read it. Recorded or refused, nothing is served. */
  @Roles('operator')
  @Get('fleet/drivers/:did/cover/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  coverPhoto(@Param('did') did: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(named(this.drivers.get(did).cover?.sent?.copyRef), mediaId, variant);
  }

  /**
   * THE BADGE PHOTO COUNTERS SHOW NOW, of one driver (a lasting record): for staff who take one off by the badge number, and the face on
   * the Papers screen. Only the photo shown today: one taken off, or replaced, is not served.
   */
  @Roles('operator')
  @Get('fleet/drivers/:did/portrait/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  portraitPhoto(@Param('did') did: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(named(this.drivers.get(did).portrait?.photoRef), mediaId, variant);
  }

  /**
   * A SHOP'S TRADING LICENCE: a renewed one it sent, while it waits for staff; and the photograph the date on record was read from (a
   * lasting record), while it is the one on record.
   */
  @Roles('operator')
  @Get('agents/:did/licence/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  shopLicencePhoto(@Param('did') did: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    const shop = this.agents.get(did);
    return this.serve(named(shop.licenceRenewal?.copyRef, shop.licence?.copyRef ?? shop.kyc?.tradingLicenceRef), mediaId, variant);
  }

  /**
   * A FLEET OPERATOR'S OWN PAPERS — its operator's licence and its carrier's insurance: one it sent, while it waits for staff; and the
   * copy a date on record was read from (a lasting record), while it is the one on record.
   */
  @Roles('operator')
  @Get('fleet/managers/:did/carrier-papers/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  carrierPaperPhoto(@Param('did') did: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    const papers = this.fleets.get(did).papers;
    const sent = Object.values(papers?.sent ?? {}).map((s) => s?.copyRef);
    return this.serve(named(...sent, papers?.licenceCopyRef, papers?.insuranceCopyRef), mediaId, variant);
  }

  /**
   * THE PHOTOS OF A LOAD WHOSE PAY IS HELD, a problem reported: at pickup, at the door, with the report, with the driver's answer. For
   * staff who work the claims (support), only while it waits on them: decided, nothing is served.
   */
  @Roles('operator')
  @Get('holds/:freightId/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  heldPayPhoto(@Param('freightId') freightId: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    const row = this.dispatch.holdQueue().find((h) => h.freightId === freightId);
    return this.serve(row ? named(row.pickupPhotoRef, row.doorPhotoRef, row.problem.photoRef, ...(row.answer?.photoRefs ?? [])) : [], mediaId, variant);
  }

  /**
   * THE PHOTOS DRIVERS TOOK OF A ROAD HAZARD somebody says is gone (or a border said to be closed), while it waits for staff to clear it
   * — support, who clear it, in the country of the driver who first reported it (RouteConstraint.country). Cleared, nothing is
   * served here.
   */
  @Roles('operator')
  @Get('route-constraints/:id/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  hazardPhoto(@Param('id') id: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    const row = this.constraints.disputed().find((c) => c.constraintId === id);
    return this.serve(row ? named(...(row.accounts ?? []).map((a) => a.photoRef)) : [], mediaId, variant);
  }

  /** THE GS1 LICENCES the businesses in a prefix dispute sent (and those they sent before), while it waits for staff to decide. */
  @Roles('operator')
  @Get('gs1-disputes/:disputeId/licences/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  gs1LicencePhoto(@Param('disputeId') disputeId: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    const row = this.gs1.list().find((d) => d.disputeId === disputeId);
    const waiting = row && (row.state === 'open' || row.state === 'proposed');
    const parties = waiting ? [row.claimant, ...row.holders] : [];
    return this.serve(named(...parties.flatMap((p) => [p.licenceRef, ...(p.earlier ?? [])])), mediaId, variant);
  }

  /**
   * THE PHOTOGRAPH OF AN OFFICIAL DOCUMENT an observation from the field was evidenced with (a lasting record), while the observation
   * keeps it — for staff who keep or take that evidence off (admin). Taken off, nothing is served.
   */
  @Roles('operator')
  @Get('field-observations/:observationId/evidence/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  fieldEvidencePhoto(@Param('observationId') observationId: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    const row = this.observations.list().find((o) => o.observationId === observationId);
    return this.serve(named(row?.evidenceMediaId), mediaId, variant);
  }

  /**
   * 2026-12-15 — THE PHOTOGRAPHS OF GOODS HELD FOR TAMPERING (a cut wrap, a broken seal, a seal not as written), of one parcel, bag
   * or load by how people say it — for staff who read the unit and release it (support), in the country of the parcel, the bag or
   * the load. While it is held, and after: a release judges nothing and the exception stays as a lasting record, so its photographs
   * are served while the unit's record keeps them (TamperService.photosOfUnit).
   */
  @Roles('operator')
  @Get('ops/tamper/:ref/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  tamperPhoto(@Param('ref') ref: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(this.tamper.photosOfUnit(ref), mediaId, variant);
  }

  /**
   * 2026-12-16 — THE PHOTOS A BUYER ADDED TO A RETURN THEY ASKED FOR, of one return — for staff who answer the buyer and the store about
   * it (support), in the parcel's country. A lasting record of what the buyer said: served while the return keeps them (deleted 90
   * days after it was asked for), whatever the store decided (BuyerReturnService.staffPhotos). Staff decide nothing on them.
   */
  @Roles('operator')
  @Get('buyer-returns/:returnId/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  buyerReturnPhoto(@Param('returnId') returnId: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(this.buyerReturns.staffPhotos(returnId), mediaId, variant);
  }
}
