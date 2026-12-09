import { Injectable, Optional } from '@nestjs/common';
import { HubAttentionService } from './hub-attention.service';
import { HubKind, LiveService } from './live.service';
import { MdpService } from './mdp.service';
import type { Mdp } from './pudo.types';
import { ToteService } from './tote.service';

/** What a hub's screens show, each kind as one line: what changed since the last sweep is what its screens are told. */
export interface HubPicture {
  floor: string;
  attention: string;
  cutoffs: string;
}

/**
 * 2026-12-09 — WHAT CHANGES AT A HUB BY THE CLOCK, TOLD TO ITS SCREENS (weakness A2, follow-up a). The hub's live view is told of
 * every act on its floor (live.interceptor.ts, HUB_LIVE_WRITES), but not of what changes with nobody acting: a bag going late, a
 * closed bag no driver came for, the cut-off sweep sending bags to drivers, bags held for room let go, a bag offered when full or a
 * day old, a hold released by operations, the next cut-off moving on, the hub going down or opening again. So after each sweep
 * (HubCutOffSweeper, every minute) every hub with a phone or a screen listening — and only those — is read as its screens read it:
 * its bags, its "Needs attention" list, its cut-offs. Where one of those changed since the sweep before, its screens are told,
 * one message a hub a sweep, with the kinds that changed. A hub just heard is read and nothing told: there is nothing to compare.
 */
@Injectable()
export class HubLiveWatch {
  private readonly seen = new Map<string, HubPicture>();

  constructor(
    private readonly live: LiveService,
    private readonly mdps: MdpService,
    private readonly totes: ToteService,
    @Optional() private readonly attention?: HubAttentionService,
  ) {}

  /** One sweep: the hubs told, by their did. */
  watch(now: number = Date.now()): string[] {
    const heard = this.live.hubsHeard();
    for (const did of [...this.seen.keys()]) if (!heard.has(did)) this.seen.delete(did);
    if (!heard.size) return [];
    const told: string[] = [];
    for (const hub of this.mdps.list()) {
      if (!heard.has(hub.did)) continue;
      let picture: HubPicture;
      try {
        picture = this.pictureOf(hub, now);
      } catch {
        continue; // a hub that cannot be read now is read again next sweep
      }
      const was = this.seen.get(hub.did);
      this.seen.set(hub.did, picture);
      if (!was) continue;
      const kinds = changedKinds(was, picture);
      if (!kinds.length) continue;
      this.live.toHub(hub.did, kinds, [], now);
      told.push(hub.did);
    }
    return told;
  }

  /** The hub as its screens show it now: its bags and whether it is open, its list, its next cut-offs. */
  pictureOf(hub: Mdp, now: number = Date.now()): HubPicture {
    const open = this.mdps.isApproved(hub) && !this.mdps.notOpenYet(hub) && !this.mdps.isDown(hub, now);
    const bags = this.totes
      .atLocation(hub.mdpId)
      .map((t) => `${t.code}:${t.status}:${t.unitsUsed}:${t.held ? 'held' : ''}:${t.waitsForRoom ? 'waits' : ''}`)
      .sort();
    const rows = this.attention?.of(hub.mdpId, (s) => (typeof s === 'string' ? s : s.key), now).items ?? [];
    // 2026-12-09 — with its act: a return load taken by a driver turns its row from waiting to "hand it over" (the owner's answer H5).
    const attention = rows.map((r) => `${r.kind}:${r.act}:${r.bag ?? ''}:${r.parcelId ?? ''}`).sort();
    const cutoffs = (this.mdps.cutOffsOf(hub.mdpId, now).stops ?? []).map((s) => `${s.nextStopId}:${s.next?.at ?? ''}:${s.next?.soon ? 'soon' : ''}`).sort();
    return { floor: `${open ? 'open' : 'closed'}|${bags.join('|')}`, attention: attention.join('|'), cutoffs: cutoffs.join('|') };
  }
}

/** The kinds whose picture changed, in the order a hub's screens name them. */
export function changedKinds(was: HubPicture, now: HubPicture): HubKind[] {
  const kinds: HubKind[] = [];
  if (was.floor !== now.floor) kinds.push('floor');
  if (was.attention !== now.attention) kinds.push('attention');
  if (was.cutoffs !== now.cutoffs) kinds.push('cutoffs');
  return kinds;
}
