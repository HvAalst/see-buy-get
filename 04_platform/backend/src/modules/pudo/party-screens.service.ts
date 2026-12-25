import { Injectable } from '@nestjs/common';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { isWallScreen } from '../../foundation/auth/for-the-wall';
import { BusinessScreenService } from './business-screen.service';
import { refused } from './notice-words/refuse';
import { said, type NoticeLang } from './notice-words/say';
import { ScreenNoticeService } from './screen-notice.service';
import type { ScreenParty } from './screen-notices';
import { ShopScreenService } from './shop-screen.service';
import { WallScreenService } from './wall-screen.service';

/**
 * 2026-12-25 — THE SCREENS OF WHOEVER IS SIGNED IN, for their bell (notifications.controller.ts): how many they have connected, so
 * the bell offers "Show on the screen" only where there is one, and the showing itself (screen-notices.ts).
 *
 * A hub, a shop and a business have screens, and each shows a notice of ITS OWN bell on ITS OWN screens: the sign-in is the party
 * (its people at the counter and on the floor sign in as it), so nothing here takes whose screens from what is asked. SeeBuyGet staff
 * standing in are refused: what is on a party's wall is the party's own choice. A wall screen's own sign-in shows nothing either.
 */
@Injectable()
export class PartyScreensService {
  constructor(
    private readonly walls: WallScreenService,
    private readonly businesses: BusinessScreenService,
    private readonly shops: ShopScreenService,
    private readonly through: ScreenNoticeService,
  ) {}

  /** Which kind of party the sign-in is, where that kind has screens and this sign-in may put something on them. */
  partyOf(actor: IntrospectionResult | undefined): ScreenParty | undefined {
    if (!actor?.did || isWallScreen(actor)) return undefined;
    if (actor.role === 'mdp') return 'hub';
    if (actor.role === 'agent') return 'shop';
    if (actor.role === 'business') return 'business';
    return undefined;
  }

  /** How many screens the signed-in party has connected now: none for anybody who has no screens. */
  connectedOf(actor: IntrospectionResult | undefined): number {
    const party = this.partyOf(actor);
    return party ? this.count(party, actor!.did!) : 0;
  }

  /** One notice of their own bell on their own screens, for ten minutes: refused where they have no screen connected to show it on. */
  show(actor: IntrospectionResult | undefined, notificationId: string, reader: { lang?: NoticeLang; wordsCountry?: string } = {}, now: number = Date.now()): { minutes: number; screens: number } {
    const party = this.partyOf(actor);
    if (!party) throw refused('FORBIDDEN', said('refuse.screens.notHere'));
    const did = actor!.did!;
    const screens = this.count(party, did);
    if (!screens) throw refused('INVALID_STATE', said('refuse.screens.noneConnected'));
    const { minutes } = this.through.show(did, notificationId, reader, now);
    // A hub's wall screens read again when told: the others read every few seconds by themselves.
    if (party === 'hub') this.walls.toldToRead(did, now);
    return { minutes, screens };
  }

  /**
   * TAKEN BACK OFF THE PARTY'S SCREENS, by any of the people who could have shown it. Nothing is refused for a notice that was
   * not up: the answer says no minutes are left either way.
   */
  hide(actor: IntrospectionResult | undefined, notificationId: string, now: number = Date.now()): { minutes: number; screens: number } {
    const party = this.partyOf(actor);
    if (!party) throw refused('FORBIDDEN', said('refuse.screens.notHere'));
    const did = actor!.did!;
    if (this.through.hide(did, notificationId, now) && party === 'hub') this.walls.toldToRead(did, now);
    return { minutes: 0, screens: this.count(party, did) };
  }

  private count(party: ScreenParty, did: string): number {
    if (party === 'hub') return this.walls.countOf(did);
    if (party === 'shop') return this.shops.connectedOf(did);
    return this.businesses.connectedOfDid(did);
  }
}
