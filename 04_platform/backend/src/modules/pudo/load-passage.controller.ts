import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { DispatchService } from './dispatch.service';
import { LoadPassageService } from './load-passage.service';
import { BorderWaitRow, PassageRecorded, RecordPassageDto } from './load-passage.types';
import { LoadDetentionService } from './load-detention.service';
import { HeldSaid, SayHeldDto, SayLetGoDto } from './load-detention.types';
import { StillComingDto, StillComingSaid } from './load-overdue';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * A LOAD AT A BORDER OR A HUB (round 14). The driver carrying it says the step from the load in their app; staff read
 * every post's measured wait. The shipper, its system, the fleet's system and the tracking page read the steps with the
 * load (DispatchService.passageFacts), not here.
 */
@Controller('sbg')
export class LoadPassageController {
  constructor(
    private readonly dispatch: DispatchService,
    private readonly passages: LoadPassageService,
    private readonly detentions: LoadDetentionService,
  ) {}

  /**
   * At a border post, cleared it, at a hub — said by the driver carrying the load, and nobody else: it is their word
   * about where they are. Staff pass every role check, so they are refused here by name rather than allowed to say it
   * in a driver's place.
   */
  @Roles('driver')
  @Post('dispatch/freight/:id/passages')
  record(@Param('id') id: string, @Body() dto: RecordPassageDto, @Actor() actor: IntrospectionResult): PassageRecorded {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.loadPassageDoor.aBorderOrAHub'));
    if (!actor?.did) throw refused('UNAUTHORIZED', said('refuse.loadPassageDoor.signInAsTheDriver'));
    return this.dispatch.recordPassage(id, actor.did, { kind: dto.kind, post: dto.post, hub: dto.hub, location: dto.location, observedAt: dto.observedAt, seals: dto.seals });
  }

  /**
   * Held by the police, customs or another authority — and let go. Said by the driver carrying the load, and nobody else:
   * it is their word about where they are, refused to staff by name like a border.
   */
  @Roles('driver')
  @Post('dispatch/freight/:id/held')
  held(@Param('id') id: string, @Body() dto: SayHeldDto, @Actor() actor: IntrospectionResult): HeldSaid {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.loadPassageDoor.aLoadHeldOnThe'));
    if (!actor?.did) throw refused('UNAUTHORIZED', said('refuse.loadPassageDoor.signInAsTheDriver'));
    return this.detentions.sayHeld(id, actor.did, { by: dto.by, who: dto.who, note: dto.note, location: dto.location, observedAt: dto.observedAt });
  }

  @Roles('driver')
  @Post('dispatch/freight/:id/let-go')
  letGo(@Param('id') id: string, @Body() dto: SayLetGoDto, @Actor() actor: IntrospectionResult): HeldSaid {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.loadPassageDoor.aLoadLetGoOn'));
    if (!actor?.did) throw refused('UNAUTHORIZED', said('refuse.loadPassageDoor.signInAsTheDriver'));
    return this.detentions.sayLetGo(id, actor.did, { note: dto.note, observedAt: dto.observedAt });
  }

  /**
   * 2026-12-23 — WHEN IT COMES, for a load that should have arrived: within the hour, later today, tomorrow — in one tap, by the driver
   * carrying it and nobody else. Whoever sent it hears it at once (load-overdue.ts).
   */
  @Roles('driver')
  @Post('dispatch/freight/:id/still-coming')
  stillComing(@Param('id') id: string, @Body() dto: StillComingDto, @Actor() actor: IntrospectionResult): StillComingSaid {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.loadPassageDoor.whenItComes'));
    if (!actor?.did) throw refused('UNAUTHORIZED', said('refuse.loadPassageDoor.signInAsTheDriver'));
    return this.dispatch.sayStillComing(id, actor.did, { when: dto.when, observedAt: dto.observedAt });
  }

  /** Every post's measured wait over the last ninety days, with how many crossings each rests on. */
  @Roles('operator')
  @Get('border-waits')
  waits(): BorderWaitRow[] {
    return this.passages.board();
  }
}
