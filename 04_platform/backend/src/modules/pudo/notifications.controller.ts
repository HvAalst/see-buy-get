import { Body, Controller, Delete, Get, Optional, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ListQueryDto } from './pudo.dto';
import { ApiHeader } from '@nestjs/swagger';
import { noticeOf, said } from './notice-words/say';
import { PartnerMemberService } from './partner-member.service';
import { LANG_HEADER, WORDS_COUNTRY_HEADER, langOf, wordsCountryOf, type AskedIn } from './reader-language.service';
import { Public } from '../../foundation/auth/public.decorator';
import { Scopes } from '../../foundation/auth/scopes.decorator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { actingDid } from '../../foundation/auth/acting';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { AnyMember, BusinessMemberGuard } from './business-member.guard';
import { NotificationService } from './notification.service';
import { PartyScreensService } from './party-screens.service';
import { ScreenShownView } from './tv.types';
import { welcomeAppOf } from './welcome';
import { SubscribeDto, UnsubscribeDto } from './notification.dto';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import { ToLookAlong, isLookingAlong } from '../../foundation/auth/looking-along';
import { refused } from './notice-words/refuse';

/** 2026-11-26 — the language an app speaks, on every call it makes (reader-language.service.ts). */
const LANG_DOC = { name: LANG_HEADER, required: false, description: 'The language the app speaks (en, sw, nl, am, bg): notices are said in it, where they are written in it; anything else is English.' };

/**
 * 2026-11-27 — the country whose review of its language the app reads its words in: that country's own words for a notice's
 * phrases are laid over version 1.
 */
const WORDS_COUNTRY_DOC = { name: WORDS_COUNTRY_HEADER, required: false, description: 'The country whose review of the language the app reads its words in (two letters, like KE): its own words for a notice’s phrases are used.' };

/**
 * The push spine (N1). Three authenticated routes let any signed-in human enrol / drop / test the
 * devices that receive Web Push, plus one public route that hands out the VAPID public key a browser
 * needs before it can subscribe.
 *
 * Ownership binds to the VERIFIED token DID (actingDid) — a caller can only ever manage its OWN
 * subscriptions, never assert another owner from the body. Every human role carries the
 * `notification:manage:self` scope (see actor-scopes.ts), so the routes are labelled for STRICT authz.
 * The VAPID public key is @Public by design: it is the `applicationServerKey`, not a secret, and the
 * browser must read it before it holds any token at all.
 *
 * A BUSINESS SIGN-IN READS ITS BUSINESS'S INBOX. The token acts as the business, so the inbox is the business's and
 * its people share it: what one of them has read is read. Two things follow, and both are decided here rather than on
 * a screen. Whether the person is still in the business is asked on every request (the member guard), so somebody
 * taken out reads nothing more; and a viewer, who changes nothing, cannot mark a notice read for the others.
 *
 * 2026-12-02 — A BUSINESS'S NOTICES REACH A PHONE: THE PERSON'S. The device is enrolled under the business with the
 * person it belongs to on it; it is pushed to only while they are in the business (asked as each push leaves) and
 * dropped when they are taken out or leave. Turning it on or off changes only their own place, so a viewer may.
 * A partner company’s people the same, from the same day: whether they are still in it is asked here on the act
 * (`stillIn`), since the business’s guard has no opinion about them.
 */
@Controller('sbg/notifications')
@UseGuards(BusinessMemberGuard)
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationService,
    // 2026-11-26 — a partner's people: whether they are still in it is asked on every request, as on its other doors.
    @Optional() private readonly partnerMembers?: PartnerMemberService,
    // 2026-12-25 — the screens of whoever is signed in: a hub's, a shop's, a business's (party-screens.service.ts).
    @Optional() private readonly screens?: PartyScreensService,
  ) {}

  /** The `applicationServerKey` the browser needs to build a PushSubscription. Public, not a secret. */
  @Public()
  @Get('vapid-public-key')
  vapidPublicKey() {
    return { key: this.notifications.vapidPublicKey() };
  }

  /** Enrol this device (the browser's PushSubscription) for the authenticated owner. */
  @Scopes('notification:manage:self')
  @Post('subscribe')
  @AtTheCounter()
  @AnyMember()
  @ApiHeader(LANG_DOC)
  @ApiHeader(WORDS_COUNTRY_DOC)
  subscribe(@Body() dto: SubscribeDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.stillIn(actor);
    // 2026-11-26 — the app's language, which this device is pushed in; the app gives it again when its language changes.
    const record = this.notifications.subscribe(
      actingDid(actor),
      actor.role ?? 'anon',
      {
        endpoint: dto.endpoint,
        keys: dto.keys,
      },
      langOf(req),
      wordsCountryOf(req),
      personOf(actor),
    );
    return { subscribed: true, createdAt: record.createdAt };
  }

  /** Drop this device (the browser unsubscribed, or the user turned notifications off). */
  @Scopes('notification:manage:self')
  @Delete('subscribe')
  @AtTheCounter()
  @AnyMember()
  unsubscribe(@Body() dto: UnsubscribeDto, @Actor() actor: IntrospectionResult) {
    this.notifications.unsubscribe(actingDid(actor), dto.endpoint);
    return { unsubscribed: true };
  }

  /** Send a test push to every device the owner has enrolled — the "it works" confirmation after opt-in. */
  @Scopes('notification:manage:self')
  @Post('test')
  @AtTheCounter()
  @AnyMember()
  async test(@Actor() actor: IntrospectionResult) {
    this.stillIn(actor);
    const person = personOf(actor);
    const devices = await this.notifications.pushToOwner(
      actingDid(actor),
      {
      kind: 'test',
      // Every app shares this route — a courier hears about loads and a fleet office about its runs, so the
      // test names no particular thing it will be about. It used to promise "your parcels" to all of them.
      // 2026-11-26 — each device in its own language.
      ...noticeOf(said('bell.test.title'), said('bell.test.body')),
      link: '/',
      tag: 'sbg-test',
      },
      // A business's person tries their own phone, not the phones of everybody in the business.
      person ? { personDid: person } : undefined,
    );
    return { sent: devices };
  }

  /** The caller's notification inbox (newest first) + the unread count — the in-app notification centre (N2). */
  @Scopes('notification:manage:self')
  @Get('inbox')
  @AtTheCounter()
  // 2026-12-29 — read, never marked read, by one of our staff looking along in a partner's app.
  @ToLookAlong()
  @ApiHeader(LANG_DOC)
  @ApiHeader(WORDS_COUNTRY_DOC)
  inbox(@Actor() actor: IntrospectionResult, @Req() req?: AskedIn, @Query() q: ListQueryDto = {}) {
    this.stillIn(actor, true);
    const did = actingDid(actor);
    // 2026-11-02 — the first read of a bell in an app — right after the first sign-in there, or a business's people's
    // next — finds its welcome: what arrives here, and the way to the app's guide. Once per inbox (welcome.ts).
    const app = isLookingAlong(actor) ? undefined : welcomeAppOf(actor?.role);
    if (app) this.notifications.welcomeOnce(did, app);
    // 2026-11-26 — said in the reader's language, the app's own (x-sbg-lang): a shared inbox to each of its people in theirs.
    // 2026-11-27 — with their country's own words for the phrases (the language is kept for emails by ReaderLanguageInterceptor).
    // 2026-11-29 — by page (the newest 50 unless asked otherwise) and searched: `total` is how many there are, or match.
    const page = this.notifications.inboxPage(did, { limit: q.limit ?? 50, offset: q.offset, q: q.q }, langOf(req), wordsCountryOf(req));
    // 2026-12-25 — and how many screens the party has connected: the bell offers "Show on the screen" only where there is one.
    return { items: page.items, total: page.total, unread: this.notifications.unreadCount(did), screens: this.screens?.connectedOf(actor) ?? 0 };
  }

  /**
   * 2026-12-25 — ONE NOTICE OF THE CALLER'S BELL, SHOWN ON THEIR OWN SCREENS for ten minutes (screen-notices.ts; the owner: "I
   * like your ideas and you can build them for tv"): its title, as the bell says it to them. A hub's, a shop's or a business's
   * people only, each on their own party's screens — its people at the counter too, since the wall is where they work. A viewer of
   * a business changes nothing and is refused by the member guard, as for marking a notice read; SeeBuyGet staff are refused by name.
   */
  @Scopes('notification:manage:self')
  @Post('inbox/:id/show')
  @AtTheCounter()
  @ApiHeader(LANG_DOC)
  @ApiHeader(WORDS_COUNTRY_DOC)
  show(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): ScreenShownView {
    if (!this.screens) throw refused('FORBIDDEN', said('refuse.screens.notHere'));
    return this.screens.show(actor, id, { lang: langOf(req), wordsCountry: wordsCountryOf(req) });
  }

  /**
   * 2026-12-25 — AND TAKEN BACK OFF: whoever could show a notice takes it off their party's screens again, at once — a title shown
   * by mistake need not stand before the room for ten minutes. One that is not up is no fault.
   */
  @Scopes('notification:manage:self')
  @Delete('inbox/:id/show')
  @AtTheCounter()
  hide(@Param('id') id: string, @Actor() actor: IntrospectionResult): ScreenShownView {
    if (!this.screens) throw refused('FORBIDDEN', said('refuse.screens.notHere'));
    return this.screens.hide(actor, id);
  }

  /** Mark one of the caller's notifications read. Ownership-guarded in the service. */
  @Scopes('notification:manage:self')
  @Post('inbox/:id/read')
  @AtTheCounter()
  markRead(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.stillIn(actor);
    this.notifications.markRead(actingDid(actor), id, readerOf(actor));
    return { ok: true };
  }

  /** Mark all of the caller's notifications read (clears the bell badge). */
  @Scopes('notification:manage:self')
  @Post('inbox/read-all')
  @AtTheCounter()
  markAllRead(@Actor() actor: IntrospectionResult) {
    this.stillIn(actor);
    this.notifications.markAllRead(actingDid(actor), readerOf(actor));
    return { ok: true };
  }

  /** 2026-11-26 — a partner's inbox is read only by a person still in it: taken out, refused on the next click. */
  private stillIn(actor: IntrospectionResult, reads = false): void {
    if (actor?.role !== 'partner') return;
    if (!this.partnerMembers) throw refused('FORBIDDEN', said('refuse.notificationsDoor.thisNeedsAPartnerApp'));
    // 2026-12-29 — to read it, one of our staff looking along too; to change anything, its people alone.
    if (reads) this.partnerMembers.requireReader(actor);
    else this.partnerMembers.requireMember(actor);
  }
}

/** Whose device it is, for a sign-in several people share (a business, a partner company): the person the token says is acting. Nobody for any other sign-in. */
function personOf(actor: IntrospectionResult): string | undefined {
  return actor?.role === 'business' || actor?.role === 'partner' ? actor.personDid : undefined;
}

/** An inbox several people share says who read a notice. A person's own inbox has nobody else to name. */
function readerOf(actor: IntrospectionResult): string | undefined {
  return actor?.role === 'business' || actor?.role === 'partner' ? actor.actorName : undefined;
}
