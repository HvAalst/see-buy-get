import { useCallback, useEffect, useState } from 'preact/hooks';
import { narrow } from '../../lib/sbg';
import type { ConversationsApi } from '../../lib/sbg/personas/conversations';
import { totalUnread, type ChatThread } from './logic';
import { useLiveTick } from '../useLiveTick';

/** How often the count is read again while the app is on screen. */
export const UNREAD_EVERY_MS = 60_000;
const CHATS_LIVE = ['conversations'] as const;

/**
 * 2026-12-22 — HOW MANY MESSAGES WAIT, FOR A TAB'S COUNT (the owner: "add the count", on the Send app's Messages tab).
 *
 * Read when the app opens, when it comes back on screen, once a minute while it is on screen (never while it is hidden:
 * no data spent on a phone in a pocket), when an app with a live view says chats changed, and when the screen asks
 * (`again`, after a chat is closed and so read). With no signal the last count stays.
 */
export function useUnreadChats(api: ConversationsApi | null | undefined): { unread: number; again: () => void } {
  const [unread, setUnread] = useState(0);
  const live = useLiveTick(CHATS_LIVE);
  const again = useCallback(() => {
    if (!api) return;
    void api.mine().then(
      (r) => {
        if (r.error) return;
        setUnread(totalUnread(narrow<ChatThread[]>(r.data) ?? []));
      },
      () => undefined,
    );
  }, [api]);

  useEffect(() => {
    if (!api) {
      setUnread(0);
      return undefined;
    }
    again();
    const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const every = setInterval(() => visible() && again(), UNREAD_EVERY_MS);
    const back = () => visible() && again();
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(every);
      document.removeEventListener('visibilitychange', back);
    };
  }, [api, again]);

  useEffect(() => {
    if (live) again();
  }, [live, again]);

  return { unread, again };
}
