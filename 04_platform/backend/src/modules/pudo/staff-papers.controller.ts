import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { IdDisputeService } from './id-dispute.service';
import { MdpService } from './mdp.service';
import { MediaService } from './media.service';
import { ParcelService } from './parcel.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-14 — EACH PICTURE STAFF DECIDE ON, THROUGH THE DOOR OF THE RECORD IT WAS SENT WITH (least privilege). The general media
 * door opened every picture to staff who work in every country, of any role, and to nobody else of staff: a vetter of one country
 * saw every hub's, driver's and rider's papers as missing, and anybody of staff who works everywhere could open an ID photo whose
 * id they knew. Now, as a joining shop's papers already are (SbgController.shopPaper):
 *  - a hub's papers, a driver's (or rider's) and a fleet's, and the photos of an ID dispute: for staff who check papers (vetting),
 *  - a parcel's or a load's claim evidence: for staff who work the claims (support),
 * each in the record's own country (staff-country-sources.ts), only the pictures that record's row shows, and only while it waits
 * for a decision: once staff have decided, nothing is served. Never kept by the browser; every look is in "What staff opened"
 * (StaffReadInterceptor), with who looked and the record's country. Anything else is answered as a picture that does not exist.
 */
@Controller('sbg')
export class StaffPapersController {
  constructor(
    private readonly media: MediaService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    private readonly fleets: FleetManagerService,
    private readonly idDisputes: IdDisputeService,
    private readonly parcels: ParcelService,
    private readonly dispatch: DispatchService,
  ) {}

  /** One of the pictures named, if it is among `shown`; otherwise a picture that does not exist. */
  private serve(shown: string[], mediaId: string, variant: string | undefined): StreamableFile {
    if (!shown.includes(mediaId)) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    const { bytes, contentType } = this.media.blob(mediaId, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /** One paper a hub sent (its licence, the responsible person's ID, a photo of its premises), while it waits for staff. */
  @Roles('operator')
  @Get('mdps/:id/papers/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  hubPaper(@Param('id') id: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(this.mdps.papersAwaitingDecision(id), mediaId, variant);
  }

  /**
   * One picture of a driver waiting for staff: the licence and ID sent for vetting or with an ask to ride for themselves, a rider's
   * photo of their ID, a new badge photo and the ID it is compared with.
   */
  @Roles('operator')
  @Get('fleet/drivers/:did/papers/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  driverPaper(@Param('did') did: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(this.drivers.papersAwaitingDecision(did), mediaId, variant);
  }

  /** One paper of a fleet waiting for staff: its registration, operator's licence, owner's ID or proof of address. */
  @Roles('operator')
  @Get('fleet/managers/:did/papers/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  fleetPaper(@Param('did') did: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(this.fleets.papersAwaitingDecision(did), mediaId, variant);
  }

  /** One photograph of an ID dispute (a side's face, the front or back of a card, or what the holder sent when registering), while it is not over. */
  @Roles('operator')
  @Get('id-disputes/:disputeId/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  idDisputePhoto(@Param('disputeId') disputeId: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(this.idDisputes.photosForStaff(disputeId), mediaId, variant);
  }

  /** One photograph a parcel's dispute is decided on, while it waits for staff. */
  @Roles('operator')
  @Get('disputes/:parcelId/evidence/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  disputeEvidence(@Param('parcelId') parcelId: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(this.parcels.openDisputeEvidence(parcelId), mediaId, variant);
  }

  /** One photograph a load's claim is decided on, while it waits for staff. */
  @Roles('operator')
  @Get('freight-claims/:id/evidence/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  freightClaimEvidence(@Param('id') id: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.serve(this.dispatch.openClaimEvidence(id), mediaId, variant);
  }
}
