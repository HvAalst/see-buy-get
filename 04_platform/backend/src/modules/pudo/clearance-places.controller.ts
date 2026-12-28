import { Controller, Get, Header, Optional, UseGuards } from '@nestjs/common';
import { Public } from '../../foundation/auth/public.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { placesWithAgents } from './agent-finder';
import { CLEARANCE_LINES, ClearancePlaceActivityList, ClearancePlaceList } from './clearance-places';
import { ClearingConductService } from './clearing-conduct.service';
import { ClearingJobService } from './clearing-job.service';
import { ClearingLicenceService } from './clearing-licence.service';
import { DirectoryService } from './directory.service';
import { ImportService } from './import.service';

/**
 * 2026-12-28 — THE MAP TO PICK A PORT, AN AIRPORT OR A BORDER POST FROM (the owner). Two reads anybody may make, as the finder itself:
 * the list of places, which hardly changes and is kept a day, and how many clearing agents work at which of them, which does.
 */
@Controller('sbg/clearance-places')
export class ClearancePlacesController {
  constructor(
    private readonly imports: ImportService,
    @Optional() private readonly directory?: DirectoryService,
    @Optional() private readonly licences?: ClearingLicenceService,
    @Optional() private readonly conduct?: ClearingConductService,
    @Optional() private readonly jobs?: ClearingJobService,
  ) {}

  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Header('Cache-Control', 'public, max-age=86400')
  @Get()
  list(): ClearancePlaceList {
    return { lines: CLEARANCE_LINES };
  }

  /** Where clearing agents work who may be found there, and where clearing work is open — counts beside a place, never an order. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 15 * 60)
  @Header('Cache-Control', 'public, max-age=60')
  @Get('activity')
  activity(): ClearancePlaceActivityList {
    return { items: placesWithAgents({ imports: this.imports, directory: this.directory, licences: this.licences, conduct: this.conduct }, this.jobs?.jobsByPlace()) };
  }
}
