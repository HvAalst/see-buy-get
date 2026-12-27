import { Body, CallHandler, Controller, ExecutionContext, Get, Header, Injectable, NestInterceptor, Optional, Param, Post, Query, Req } from '@nestjs/common';
import { langOf, type AskedIn } from './reader-language.service';
import { TRAINING_LANGS, type TrainingLang } from './training.types';
import { ApiProperty, ApiPropertyOptional, ApiQuery } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { HubHand } from './hub-people';
import { hubMay } from './hub-people';
import { day as dayShown, noticeOf, said } from './notice-words/say';
import { AccountService } from './account.service';
import { NotificationService } from './notification.service';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { COUNTER_ACTS, ShopStaffService } from './shop-staff.service';
import { ShopCashUpService } from './shop-cash-up.service';
import { CashUpView } from './shop-cash-up';
import { CounterAct, HUB_ROLES, HubMeView, HubSeesEarningsDto, type HubRole, ShopInvitationView, ShopStaffSession, ShopStaffView, STAFF_KEY_PREFIX } from './shop-staff.types';
import { refused } from './notice-words/refuse';
import { sayWhyFor } from '../../foundation/http/problem.filter';

export class ShopStaffInviteDto {
  @ApiProperty({ description: 'The number they sign in with.' })
  @IsString()
  @MaxLength(40)
  phone: string;

  @ApiProperty({ description: 'What the shop calls them; every act of theirs is recorded under it.' })
  @IsString()
  @MaxLength(60)
  name: string;

  /** 2026-12-08 — at a hub: their role on its floor (hub plan part 7, D6); a clerk where not said. A shop's people have none. */
  @ApiPropertyOptional({ enum: HUB_ROLES })
  @IsOptional()
  @IsIn(HUB_ROLES)
  role?: HubRole;
}

/** 2026-12-08 — a hub person's role, said by the hub's owner (hub plan part 7, D6). */
export class HubRoleDto {
  @ApiProperty({ enum: HUB_ROLES })
  @IsIn(HUB_ROLES)
  role: HubRole;
}

/**
 * 2026-11-02 — opening a session at a counter (or on a hub's floor): the keys this browser holds for the shops and hubs
 * whose own sign-in was used on it. The one that is this place's own phone is noted as a phone colleagues use, and the
 * place's fingerprint-or-face unlock is never kept there (the owner: "a 1 person shop could use fingerprint to unlock as
 * you said"). A key alone opens nothing; the others are compared and dropped.
 */
export class StaffSessionDto {
  @ApiPropertyOptional({ type: [String], description: 'The shop and hub phone keys this browser holds.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  devices?: string[];
}

/**
 * THE PEOPLE AT A SHOP'S COUNTER (shop-staff.types.ts). The owner — the shop's own sign-in — adds and takes out; a person
 * answers their invitation and opens a session from their own phone + PIN sign-in. SeeBuyGet's staff pass every role
 * check and are refused by name: a shop's people are the shop's own.
 */
@Controller('sbg')
export class ShopStaffController {
  constructor(
    private readonly staff: ShopStaffService,
    private readonly cashUps: ShopCashUpService,
    // 2026-11-02 — the place's own phones, and its bell: a colleague's session on one of them takes its fingerprint off.
    @Optional() private readonly accounts?: AccountService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  @Roles('agent')
  @Get('shop/staff')
  list(@Actor() actor: IntrospectionResult, @Req() req: AskedIn): ShopStaffView[] {
    return this.staff.list(ownerShopOf(actor), trainingLangOf(req));
  }

  @Roles('agent')
  @Post('shop/staff')
  invite(@Body() dto: ShopStaffInviteDto, @Actor() actor: IntrospectionResult): ShopStaffView {
    return this.staff.invite(ownerShopOf(actor), dto, 'the owner');
  }

  @Roles('agent')
  @Post('shop/staff/:memberId/remove')
  remove(@Param('memberId') memberId: string, @Actor() actor: IntrospectionResult): ShopStaffView {
    return this.staff.remove(ownerShopOf(actor), memberId, 'the owner');
  }

  /** Who did what at the counter, newest first: the owner's own record, never on a parcel. */
  @Roles('agent')
  @Get('shop/counter-log')
  counterLog(@Actor() actor: IntrospectionResult, @Req() req?: AskedIn): CounterAct[] {
    // 2026-12-16 — each act said in the language the app asks in (its x-sbg-lang).
    return this.staff.counterLog(ownerShopOf(actor), sayWhyFor(req));
  }

  /**
   * 2026-12-22 — THE DAY'S CASH AT THE COUNTER (shop-cash-up.ts): what the till should hold from the day, per person — cash parcels
   * taken, cash handed back, extra days paid. The shop's own sign-in reads everybody's; a person at its counter their own lines
   * (inside). SeeBuyGet's staff are refused by name, as for the counter's record.
   */
  @Roles('agent')
  @Get('shop/cash-up')
  @AtTheCounter()
  @ApiQuery({ name: 'day', required: false, description: 'YYYY-MM-DD on the shop’s clock; today where absent.' })
  cashUp(@Actor() actor: IntrospectionResult, @Query('day') day?: string): CashUpView {
    return this.cashUps.cashUp(actor, day);
  }

  /**
   * 2026-12-27 — A MONTH OF THE COUNTER FOR THE SHOP'S BOOKKEEPER (shop-cash-sheet.ts): each day's cash and whose it was. The shop's own
   * sign-in alone: refused by name to a person at its counter, and to SeeBuyGet's staff.
   */
  @Roles('agent')
  @Get('shop/cash-sheet.html')
  @ApiQuery({ name: 'month', required: false, description: 'YYYY-MM, up to this month; this month where absent.' })
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  cashSheetPage(@Actor() actor: IntrospectionResult, @Query('month') month?: string): string {
    return this.cashUps.sheetPage(actor, month);
  }

  /** The same as a file for a bookkeeper's program: a line for each day. */
  @Roles('agent')
  @Get('shop/cash-sheet.csv')
  @ApiQuery({ name: 'month', required: false, description: 'YYYY-MM, up to this month; this month where absent.' })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="counter-money.csv"')
  @Header('Cache-Control', 'private, no-store')
  cashSheetFile(@Actor() actor: IntrospectionResult, @Query('month') month?: string): string {
    return this.cashUps.sheetFile(actor, month);
  }

  /**
   * A HUB'S PEOPLE (the ISO 28000 check: "a hub's own people by name"): the hub's owner — its own sign-in — the same way.
   * 2026-12-08 — and its supervisors (hub plan part 7, D6): they add and take out clerks. A clerk is refused here by name.
   */
  @Roles('mdp')
  @Get('hub/staff')
  @AtTheCounter()
  hubList(@Actor() actor: IntrospectionResult, @Req() req: AskedIn): ShopStaffView[] {
    return this.staff.list(this.peopleHubOf(actor).hubDid, trainingLangOf(req));
  }

  @Roles('mdp')
  @Post('hub/staff')
  @AtTheCounter()
  hubInvite(@Body() dto: ShopStaffInviteDto, @Actor() actor: IntrospectionResult): ShopStaffView {
    const { hubDid, hand } = this.peopleHubOf(actor);
    return this.staff.invite(hubDid, dto, hand === 'owner' ? 'the owner' : (actor.actorName ?? 'a supervisor'), Date.now(), 'hub', hand);
  }

  @Roles('mdp')
  @Post('hub/staff/:memberId/remove')
  @AtTheCounter()
  hubRemove(@Param('memberId') memberId: string, @Actor() actor: IntrospectionResult): ShopStaffView {
    const { hubDid, hand } = this.peopleHubOf(actor);
    return this.staff.remove(hubDid, memberId, hand === 'owner' ? 'the owner' : (actor.actorName ?? 'a supervisor'), Date.now(), hand);
  }

  /** 2026-12-08 — a hub person made a supervisor, or a clerk again: the hub's owner alone (hub plan part 7, D6). */
  @Roles('mdp')
  @Post('hub/staff/:memberId/role')
  hubRole(@Param('memberId') memberId: string, @Body() dto: HubRoleDto, @Actor() actor: IntrospectionResult): ShopStaffView {
    return this.staff.setRole(ownerHubOf(actor), memberId, dto.role);
  }

  /**
   * 2026-12-15 — a supervisor let in to "What you earned and were paid", or that taken back (E9): the hub's owner alone — its people
   * never reach a route without `@AtTheCounter`, SeeBuyGet staff are refused by name. Kept in "Who did what" by the service.
   */
  @Roles('mdp')
  @Post('hub/staff/:memberId/earnings')
  hubSeesEarnings(@Param('memberId') memberId: string, @Body() dto: HubSeesEarningsDto, @Actor() actor: IntrospectionResult): ShopStaffView {
    return this.staff.setSeesEarnings(ownerHubOf(actor), memberId, dto.see, actor);
  }

  /**
   * 2026-12-09 — WHO IS SIGNED IN ON THIS HUB'S PHONE, AS IT STANDS NOW (weakness A): its owner, or one of its people in their role
   * as the owner last said it — read again by the phone the moment the hub's live view names them, so a role changed reaches the
   * screens at once. Somebody taken out is refused (their sign-in ended with it); SeeBuyGet staff are refused by name.
   */
  @Roles('mdp')
  @Get('hub/me')
  @AtTheCounter()
  hubMe(@Actor() actor: IntrospectionResult): HubMeView {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.shopStaffDoor.aHubSPeopleAre'));
    const hand = this.staff.hubHandOf(actor);
    if (!hand || !actor?.did) throw refused('FORBIDDEN', said('refuse.shopStaff.youAreNotOneOf'));
    const memberId = hand === 'owner' ? undefined : actor.revocationKey?.slice(STAFF_KEY_PREFIX.length);
    return { hubDid: actor.did, hand, ...(memberId ? { memberId } : {}) };
  }

  /** The hub a sign-in manages people for: its owner's, or a supervisor's — never a clerk's, never SeeBuyGet staff. */
  private peopleHubOf(actor: IntrospectionResult | undefined): { hubDid: string; hand: HubHand } {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.shopStaffDoor.aHubSPeopleAre'));
    if (actor?.role !== 'mdp' || !actor.did) throw refused('FORBIDDEN', said('refuse.shopStaffDoor.signInAsTheHub'));
    const hand = this.staff.hubHandOf(actor);
    if (!hand || !hubMay(hand, 'managePeople')) throw refused('FORBIDDEN', said('refuse.shopStaffDoor.ownerOrSupervisor'));
    return { hubDid: actor.did, hand };
  }

  /**
   * Who did what on the hub's floor, newest first: the owner's own record. 2026-12-09 — and its supervisors read the clerks' lines
   * of it (the owner's answer H4); a clerk is refused by name inside, SeeBuyGet staff here as before.
   */
  @Roles('mdp')
  @Get('hub/floor-log')
  @AtTheCounter()
  floorLog(@Actor() actor: IntrospectionResult, @Req() req?: AskedIn): CounterAct[] {
    ownerHubOf(actor); // SeeBuyGet staff, and any sign-in not a hub's, refused by name
    return this.staff.floorLog(actor, sayWhyFor(req));
  }

  /** The shops — and hubs — I was added to, from my own sign-in, by phone and PIN. */
  @Roles('consumer')
  @Get('shop-invitations')
  mine(@Actor() actor: IntrospectionResult): ShopInvitationView[] {
    return this.staff.mine(personOf(actor));
  }

  @Roles('consumer')
  @Post('shop-invitations/:memberId/accept')
  accept(@Param('memberId') memberId: string, @Actor() actor: IntrospectionResult): ShopInvitationView {
    return this.staff.accept(personOf(actor), memberId);
  }

  @Roles('consumer')
  @Post('shop-invitations/:memberId/decline')
  decline(@Param('memberId') memberId: string, @Actor() actor: IntrospectionResult): { declined: true } {
    return this.staff.decline(personOf(actor), memberId);
  }

  /** A session at this shop's counter, under my name. */
  @Roles('consumer')
  @Post('shops/:shopDid/staff-session')
  session(@Param('shopDid') shopDid: string, @Body() dto: StaffSessionDto, @Actor() actor: IntrospectionResult): ShopStaffSession {
    const session = this.staff.session(byPin(actor), shopDid, actor.computer);
    this.colleagueOn(shopDid, dto?.devices);
    return session;
  }

  /** A session on this hub's floor, under my name. */
  @Roles('consumer')
  @Post('hubs/:hubDid/staff-session')
  hubSession(@Param('hubDid') hubDid: string, @Body() dto: StaffSessionDto, @Actor() actor: IntrospectionResult): ShopStaffSession {
    const session = this.staff.session(byPin(actor), hubDid, actor.computer);
    this.colleagueOn(hubDid, dto?.devices);
    return session;
  }

  /**
   * A COLLEAGUE'S SESSION WAS OPENED ON THIS BROWSER (the owner, 2026-11-02: "a 1 person shop could use fingerprint to
   * unlock as you said"). Asked only once the session was granted. Where the browser is one of the place's own phones, it
   * is noted as one colleagues use; a fingerprint-or-face unlock on it goes at once, and the place is told in its bell —
   * never by text: texts carry only codes.
   */
  private colleagueOn(placeDid: string, devices: string[] | undefined): void {
    const seen = this.accounts?.counterSessionOn(placeDid, devices);
    if (!seen) return;
    const hub = seen.role === 'mdp';
    for (const addedAt of seen.dropped) {
      const day = new Date(addedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      void this.notifications
        ?.notify(placeDid, {
          kind: 'security',
          ...noticeOf(
            said('shopStaff.fingerprintOff.title'),
            said('shopStaff.fingerprintOff.body', {
              day: dayShown(day, new Date(addedAt).toISOString().slice(0, 10)),
              where: said(hub ? 'shopStaff.where.hub' : 'shopStaff.where.shop'),
              as: said(hub ? 'shopStaff.as.hub' : 'shopStaff.as.shop'),
            }),
          ),
          link: '/',
          tag: `passkey:${placeDid}:counter:${addedAt}`,
        })
        .catch(() => undefined);
    }
  }
}

/**
 * EVERY ACT AT A COUNTER, UNDER WHO DID IT — written once the act succeeded, for the routes `COUNTER_ACTS` names, so no
 * route can forget to. The shop's owner reads it; nothing of it goes on the parcel, which other shops can read.
 */
@Injectable()
export class CounterLogInterceptor implements NestInterceptor {
  constructor(private readonly staff: ShopStaffService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const handler = ctx.getHandler().name;
    if (!(handler in COUNTER_ACTS)) return next.handle();
    const req = ctx.switchToHttp().getRequest<Request & { auth?: IntrospectionResult }>();
    // 2026-12-08 — the answer too: what a hub counts per person reads the parcels the act moved from it (hub plan part 7, D8).
    return next.handle().pipe(tap((answer) => this.staff.note(req.auth, handler, refOf(req, answer), (req.body ?? {}) as Record<string, unknown>, Date.now(), answer)));
  }
}

/** What an act was about: the parcel or bag in the address, the parcels in the body, or what the answer names. */
function refOf(req: Request, answer: unknown): string | undefined {
  const params = (req.params ?? {}) as Record<string, string | undefined>;
  // A hub's floor routes name the hub in the address (`mdps/:id/…`): the place, never what the act was about.
  const placeInPath = String((req as Request & { route?: { path?: string } }).route?.path ?? '').includes('/mdps/:id');
  if (params.parcelId) return params.parcelId;
  if (params.id && !placeInPath) return params.id;
  if (params.code) return params.code;
  const body = (req.body ?? {}) as { parcelId?: unknown; parcelIds?: unknown };
  if (typeof body.parcelId === 'string') return body.parcelId;
  if (Array.isArray(body.parcelIds)) {
    const ids = body.parcelIds.filter((x): x is string => typeof x === 'string');
    return ids.length > 3 ? `${ids.slice(0, 3).join(', ')} +${ids.length - 3}` : ids.join(', ') || undefined;
  }
  const a = (answer ?? {}) as { parcelId?: unknown; code?: unknown; freightId?: unknown };
  for (const v of [a.parcelId, a.code, a.freightId]) if (typeof v === 'string') return v;
  // A store's arrival at a hub, taken in or finished: the arrival itself.
  if (params.arrivalId) return params.arrivalId;
  return undefined;
}

/** The shop an OWNER's sign-in speaks for. SeeBuyGet's staff are refused by name; the shop's own never reach here (the guard, at-the-counter.ts). */
export function ownerShopOf(actor: IntrospectionResult | undefined): string {
  if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.shopStaffDoor.aShopSPeopleAre'));
  if (actor?.role !== 'agent' || !actor.did) throw refused('FORBIDDEN', said('refuse.shopStaffDoor.signInAsTheShop'));
  return actor.did;
}

/** The hub an OWNER's sign-in speaks for. SeeBuyGet's staff are refused by name; the hub's own people never reach here. */
function ownerHubOf(actor: IntrospectionResult | undefined): string {
  if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.shopStaffDoor.aHubSPeopleAre'));
  if (actor?.role !== 'mdp' || !actor.did) throw refused('FORBIDDEN', said('refuse.shopStaffDoor.signInAsTheHub'));
  return actor.did;
}

function personOf(actor: IntrospectionResult | undefined): string {
  const did = actor?.personDid ?? actor?.did;
  if (!did) throw refused('FORBIDDEN', said('refuse.shopStaffDoor.signInFirst'));
  return did;
}

/**
 * A SESSION AT A COUNTER IS OPENED WITH THE PIN — never with a fingerprint or face (2026-11-02). The counter's phone is the
 * shop's or the hub's, not the person's: it unlocks for whoever can unlock it — their finger, a colleague's, the phone's own
 * PIN — and what is done there is kept under one person's name. A sign-in a passkey opened says so (`openedBy`), and is
 * turned away here, refused before anything is minted.
 */
function byPin(actor: IntrospectionResult | undefined): string {
  if (actor?.openedBy === 'passkey') {
    throw refused('FORBIDDEN', said('refuse.shopStaffDoor.atACounterSignIn'));
  }
  return personOf(actor);
}

/** The language the people sheet is read in, where a lesson may be written in it (training.types.ts); else none (English). */
function trainingLangOf(req: AskedIn): TrainingLang | undefined {
  const lang = langOf(req);
  return lang && (TRAINING_LANGS as readonly string[]).includes(lang) ? (lang as TrainingLang) : undefined;
}
