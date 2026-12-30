import { InstallBar, type InstallApp } from './InstallBar';
import type { ConversationsApi } from '../../lib/sbg';
import type { SharedIn } from '../launch';
import { LinkedChat } from '../conversation/LinkedChat';
import { SharedInLayer } from '../conversation/SharedIn';
import { receivesShares } from '../conversation/sharedInLogic';
import { PullToRefresh } from './PullToRefresh';

/**
 * 2026-11-02 — WHAT EVERY INSTALLED APP HAS, in one place (the owner: "make it as native as today can be"): first in
 * every scroll area of the shop, hub, driver, fleet, store and Send apps, signed in or not. The call to install
 * (pinned until installed) lives here; so does what reaches the app from outside it — something shared to it from
 * another app — and the app-wide gestures. One line in each app's shell, so a new layer is added once, not six times.
 */
export interface AppLayerProps {
  app: InstallApp;
  /**
   * 2026-11-02 — where something shared to the app can go (the owner: "sharing in in-chat"): this person's chats once
   * signed in; `null` while signed out, when what was shared waits an hour for the sign-in; absent while that is not
   * known yet (a session being restored). Only the five apps with chats receive shares (sharedInLogic.ts, SHARE_APPS): the hub
   * has no chats and passes nothing.
   */
  chats?: ConversationsApi | null;
  /**
   * 2026-12-30 — nobody is signed in: the guide to installing, asked for by a link, opens here (InstallBar.tsx). Read off `chats` where an
   * app has them; said by the hub, which has none, and by the store's developer, who is signed in and has none either.
   */
  signedOut?: boolean;
  /** The Send app signs in from inside it: the way there, offered beside what waits for the sign-in. */
  onSignIn?: () => void;
  /** 2026-11-02 — what pulling down at the top of a screen fetches again: the app's own refresh, once signed in. */
  onRefresh?: () => unknown;
  /**
   * 2026-12-21 — a place shared from Google Maps (the owner: "select a destination in Google maps … and then import that to
   * our app"): where the app uses it. The Driver app makes it the end of a road; an app without it offers the chats alone.
   */
  onPlace?: (shared: SharedIn) => void;
  /** 2026-12-26 — a trip shared from Google Maps, given to the driver's own office to follow (the Driver app, on a shift). */
  onTrip?: (shared: SharedIn) => void;
}

export function AppLayer({ app, chats, signedOut = chats === null, onSignIn, onRefresh, onPlace, onTrip }: AppLayerProps) {
  return (
    <>
      <InstallBar app={app} signedOut={signedOut} />
      {receivesShares(app) ? <SharedInLayer app={app} chats={chats} onSignIn={onSignIn} onPlace={onPlace} onTrip={onTrip} /> : null}
      {/* 2026-11-02 — the chat a message notice points at: a tapped notification, or Reply under it in the bell. Once
          signed in; a link that came first waits for it. */}
      {chats ? <LinkedChat api={chats} /> : null}
      <PullToRefresh onRefresh={onRefresh} />
    </>
  );
}
