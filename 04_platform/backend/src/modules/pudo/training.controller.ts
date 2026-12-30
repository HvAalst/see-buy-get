import { Body, Controller, Get, Header, Optional, Param, Post, Query, Req } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter, staffKeyOf } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { isStaffAccount } from '../../foundation/auth/setup-key';
import { holdsEvery } from '../../foundation/auth/staff-countries';
import { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { AgentService } from './agent.service';
import { BusinessService } from './business.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { LANG_HEADER, langOf, type AskedIn } from './reader-language.service';
import { SellerService } from './seller.service';
import { namedStaff } from './staff-of';
import { TrainingService, checksLessons } from './training.service';
import {
  TRAINING_LANGS,
  TrainingAnswersDto,
  TrainingBoard,
  TrainingCheckList,
  TrainingCheckRow,
  TrainingCheckView,
  TrainingModuleList,
  TrainingModuleView,
  TrainingResult,
  TrainingStaffDto,
  TrainingStaffRow,
  TrainingTimeDto,
  TrainingTestView,
  TrainingWhyDto,
  businessLearnerKey,
  type Learner,
  type TrainingLang,
} from './training.types';

/** The language the app speaks, on the doors whose words follow it. */
const LANG_DOC = { name: LANG_HEADER, required: false, description: 'The language the app speaks (en, sw, nl, am, bg): a module is said in it, where it is written in it; anything else is English.' };

function numberOf(raw: string | undefined): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * 2026-12-14 — TRAINING'S DOORS (training.service.ts). Four are a person's own, in whichever app they are signed in to: what
 * is offered to them, one module, a test started, a test answered. The rest are administration's: the board of a country,
 * and the check every module passes before anybody is offered it.
 *
 * WHO LEARNS is read off the sign-in, never off the request: a member of staff by their own staff account; a shop's or a
 * hub's person by their own place at its counter, else the place's own sign-in; a driver or a fleet by its own; one of a
 * business's people by their place in that business; somebody who sells in a chat by the store they have.
 */
@Controller('sbg/training')
export class TrainingController {
  constructor(
    private readonly training: TrainingService,
    private readonly agents: AgentService,
    private readonly accounts: OperatorAccountService,
    // 2026-12-14 (slice 2, part 3) — the country a hub, a driver or a fleet learns in, so a country's board counts them.
    @Optional() private readonly hubs?: MdpService,
    @Optional() private readonly drivers?: DriverService,
    @Optional() private readonly fleets?: FleetManagerService,
    // 2026-12-25 — the Business app's people: each learns as a member of the business they are signed in to.
    @Optional() private readonly businesses?: BusinessService,
    // 2026-12-30 — somebody who sells in a chat: one person, and their store is what learns.
    @Optional() private readonly sellers?: SellerService,
  ) {}

  /* ------------------------------------------------------------- a person's -- */

  /** The modules of the app this person is signed in to, each as it stands for them. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager', 'business', 'genesis', 'operator')
  @Get('modules')
  @AtTheCounter()
  @ApiHeader(LANG_DOC)
  @Header('Cache-Control', 'private, no-store')
  modules(@Actor() actor: IntrospectionResult, @Req() req: AskedIn): TrainingModuleList {
    return this.training.modulesFor(this.learnerOf(actor), langOf(req));
  }

  /** One module, with its scenes. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager', 'business', 'genesis', 'operator')
  @Get('modules/:moduleId')
  @AtTheCounter()
  @ApiHeader(LANG_DOC)
  @Header('Cache-Control', 'private, no-store')
  module(@Param('moduleId') moduleId: string, @Actor() actor: IntrospectionResult, @Req() req: AskedIn): TrainingModuleView {
    return this.training.moduleFor(this.learnerOf(actor), moduleId, langOf(req));
  }

  /** A test started: its questions, without their answers. Starting another puts this one away. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager', 'business', 'genesis', 'operator')
  @Post('modules/:moduleId/tests')
  @AtTheCounter()
  @ApiHeader(LANG_DOC)
  startTest(@Param('moduleId') moduleId: string, @Actor() actor: IntrospectionResult, @Req() req: AskedIn): TrainingTestView {
    return this.training.start(this.learnerOf(actor, true), moduleId, langOf(req));
  }

  /** A test answered: marked, and kept on this person's record. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager', 'business', 'genesis', 'operator')
  @Post('modules/:moduleId/tests/:attemptId/answers')
  @AtTheCounter()
  @ApiHeader(LANG_DOC)
  answerTest(@Param('moduleId') moduleId: string, @Param('attemptId') attemptId: string, @Body() dto: TrainingAnswersDto, @Actor() actor: IntrospectionResult, @Req() req: AskedIn): TrainingResult {
    return this.training.answer(this.learnerOf(actor, true), moduleId, attemptId, dto.answers, langOf(req));
  }

  /* ---------------------------------------------------------- administration -- */

  /** Who passed what in one country: staff by name, everybody else counted. Searched by name, a page at a time. */
  @Roles('operator')
  @Get('board')
  board(@Query('country') country: string, @Actor() actor: IntrospectionResult, @Query('q') q?: string, @Query('offset') offset?: string, @Query('limit') limit?: string): TrainingBoard {
    const code = String(country ?? '').trim().toUpperCase();
    if (code !== '*' && !/^[A-Z]{2}$/.test(code)) throw refused('BAD_REQUEST', said('refuse.training.whichCountry'));
    // `*` asks for every country TOGETHER. The country check before this door reads `*` as a record every country shares,
    // and lets it through for everybody (staff-country.interceptor.ts), so the door itself keeps it to staff who work in
    // every country: a country’s own administrator reads the staff and the counts of their own countries, one at a time.
    if (code === '*' && !holdsEvery(actor?.staffCountries)) throw refused('FORBIDDEN', said('refuse.training.allCountries'));
    return this.training.board(code, { ...(q ? { q } : {}), offset: numberOf(offset), limit: numberOf(limit), ...(actor?.revocationKey ? { me: actor.revocationKey } : {}) });
  }

  /** Every module, with where its check stands. */
  @Roles('operator')
  @Get('check')
  checkList(): TrainingCheckList {
    return this.training.checkList();
  }

  /** A module as its checker reads it: every word of it, with the answers, in one of its languages. */
  @Roles('operator')
  @Get('check/:moduleId')
  checkOne(@Param('moduleId') moduleId: string, @Query('lang') lang?: string): TrainingCheckView {
    return this.training.checkOne(moduleId, TRAINING_LANGS.includes(lang as TrainingLang) ? (lang as TrainingLang) : undefined);
  }

  /** Released: the version written now opens for whom it is for. Under the checker's own name. */
  @Roles('operator')
  @Post('check/:moduleId/release')
  release(@Param('moduleId') moduleId: string, @Body() dto: TrainingStaffDto, @Actor() actor: IntrospectionResult): TrainingCheckRow {
    return this.training.release(moduleId, namedStaff(actor, dto.by, said('refuse.training.ownSignIn')));
  }

  /** Taken away, with why, until it is released again. */
  @Roles('operator')
  @Post('check/:moduleId/withdraw')
  withdraw(@Param('moduleId') moduleId: string, @Body() dto: TrainingWhyDto, @Actor() actor: IntrospectionResult): TrainingCheckRow {
    return this.training.withdraw(moduleId, namedStaff(actor, dto.by, said('refuse.training.ownSignIn')), dto.why);
  }

  /** More time for one member of staff and one lesson asked of them, so many days from today, with why. Never to oneself. */
  @Roles('operator')
  @Post('staff/:operatorId/time')
  giveTime(@Param('operatorId') operatorId: string, @Body() dto: TrainingTimeDto, @Actor() actor: IntrospectionResult): TrainingStaffRow {
    const by = namedStaff(actor, dto.by, said('refuse.training.ownSignIn'));
    return this.training.giveTime(operatorId, dto.moduleId, dto.days, dto.why, { name: by, ...(actor?.revocationKey ? { key: actor.revocationKey } : {}) });
  }

  /* ------------------------------------------------------------------ inside -- */

  /**
   * Who learns, off the sign-in. `forATest`: a test is kept on a person's record, so a sign-in that names nobody (the
   * shared staff key) cannot take one outside a test server.
   */
  private learnerOf(actor: IntrospectionResult | undefined, forATest = false): Learner {
    if (actor?.role === 'operator') {
      const named = isStaffAccount(actor) && Boolean(actor.revocationKey);
      if (!named && forATest && !isSandbox()) throw refused('FORBIDDEN', said('refuse.training.ownSignIn'));
      // The setup key on a laptop is nobody in particular: it reads everything, as everywhere else in the console.
      if (!named) return { key: 'operator:nobody', audience: 'staff', name: actor.actorName ?? 'setup key', roles: ['admin'], countries: ['*'], checker: true };
      const account = this.accounts.list().find((a) => actor.revocationKey === `operator:${a.operatorId}`);
      return {
        key: actor.revocationKey!,
        audience: 'staff',
        name: actor.actorName ?? account?.name ?? '',
        roles: actor.staffRoles ?? [],
        // No list on the sign-in is one from before countries: every country (staff-countries.ts `holdsEvery`).
        countries: actor.staffCountries ?? ['*'],
        checker: checksLessons(actor.staffRoles, actor.staffCountries),
        ...(account ? { since: account.createdAt } : {}),
      };
    }
    const did = actor?.did;
    if (!did) throw refused('FORBIDDEN', said('refuse.training.noSuchModule'));
    if (actor.role === 'agent') {
      const shop = this.agents.find(did);
      return { key: staffKeyOf(actor) ?? did, audience: 'shop', place: did, ...(shop ? { country: this.agents.countryOf(shop) } : {}) };
    }
    if (actor.role === 'mdp') {
      const hub = this.hubs?.byDid(did);
      return { key: staffKeyOf(actor) ?? did, audience: 'hub', place: did, ...countryOr(() => (hub ? this.hubs!.countryOf(hub) : undefined)) };
    }
    if (actor.role === 'driver') return { key: did, audience: 'driver', place: did, ...countryOr(() => this.drivers?.countryOfWork(did)) };
    if (actor.role === 'business') {
      // Read live, as everything of a business is: somebody taken out of it learns nothing more under its name.
      if (!this.businesses) throw refused('FORBIDDEN', said('refuse.training.noSuchModule'));
      const acting = this.businesses.requireMember(actor);
      return { key: businessLearnerKey(acting.member.memberId), audience: 'business', place: acting.entity.did, ...countryOr(() => acting.entity.jurisdiction) };
    }
    if (actor.role === 'genesis') {
      // A store of somebody who sells in a chat. Any other sign-in of this kind has no lessons, and `ofActor` says so.
      if (!this.sellers) throw refused('FORBIDDEN', said('refuse.training.noSuchModule'));
      const { vendor } = this.sellers.ofActor(did);
      return { key: did, audience: 'store', place: vendor.did, ...countryOr(() => vendor.country) };
    }
    return { key: actor.personDid ?? did, audience: 'fleet', place: did, ...countryOr(() => this.fleets?.get(did).jurisdiction) };
  }
}

/** A learner's country where it can be read; none where it cannot (a record gone, a country never set): counted only in every country's board. */
function countryOr(read: () => string | undefined): { country?: string } {
  try {
    const country = read();
    return country && /^[A-Z]{2}$/.test(country) ? { country } : {};
  } catch {
    return {};
  }
}
