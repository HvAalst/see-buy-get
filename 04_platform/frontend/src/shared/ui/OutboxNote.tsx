import { useEffect, useState } from 'preact/hooks';
import { discard, onOutboxChange, outboxActor, outboxItems, retry, sendAsMine, waitingForOthers, type OutboxItem } from '../outbox';
import { stepSaid, whyStuck } from '../outboxWhy';
import { useT } from '../i18n';
import { Icon } from './Icon';

/**
 * What has been recorded here but not yet reached the network.
 *
 * The stale banner beside this one says a READ may be old. This says a WRITE has not left — a different
 * and more consequential thing, because the person did it, walked away, and is entitled to know it is
 * still in their pocket rather than on the record.
 *
 * Two states, and they deserve different voices. Work that is merely waiting needs no action and is
 * reported calmly; work that has been REFUSED will never send itself, so it names what the server said
 * and offers the only two honest choices — try it again, or let it go.
 *
 * 2026-12-17 (round 6) — A THIRD, WHERE THE APP CAN FIX IT: a step refused for something the person can give (a shift ended with no
 * signal and bags aboard, sent later without why) is said in the app's words, and its first act opens the app's own form on it, in
 * one tap (the practice: a deferred write that fails is surfaced to its author with the way to fix it). Sending it again as it was
 * would be refused the same way, so that choice gives way to the fix; letting it go stays.
 */
export interface OutboxFix {
  /** What the person reads instead of the step's name: what did not happen. */
  title: string;
  /** The way to fix it, on its button. */
  label: string;
  onClick: () => void;
}

export function OutboxNote({ fix }: { fix?: (item: OutboxItem) => OutboxFix | null } = {}) {
  const t = useT();
  const [items, setItems] = useState<OutboxItem[]>(() => outboxItems());
  const [others, setOthers] = useState(() => waitingForOthers());
  useEffect(
    () =>
      onOutboxChange(() => {
        setItems(outboxItems());
        setOthers(waitingForOthers());
      }),
    [],
  );

  if (items.length === 0) return null;
  const blocked = items.filter((i) => i.state === 'blocked');
  const theirs = others.reduce((n, g) => n + g.items.length, 0);
  const waiting = items.length - blocked.length - theirs;

  return (
    <div class="outbox">
      {waiting > 0 ? (
        <p class="stale">
          <Icon name="offline" size={20} />
          <span>{waiting === 1 ? t('common.outbox.waitingOne') : t('common.outbox.waitingMany', { count: waiting })}</span>
        </p>
      ) : null}

      {/* Somebody else's acts, made on this phone (a shop's counter): they go under that person's own sign-in. Whoever
          is signed in now may send them as their own — said plainly, because then the record says they did it. */}
      {others.map((g) => (
        <div key={g.by.key} class="outbox__stuck">
          <div class="outbox__body">
            <span class="outbox__what">{t('common.outbox.othersTitle', { name: g.by.name, count: g.items.length })}</span>
            <span class="outbox__why">{g.items.map(stepSaid).join(' · ')}</span>
          </div>
          {outboxActor() ? (
            <div class="outbox__acts">
              <button type="button" class="btn btn--link" onClick={() => sendAsMine(g.by.key)}>
                <Icon name="send" size={20} class="btn__ic" />
                <span>{t('common.outbox.sendAsMine')}</span>
              </button>
            </div>
          ) : null}
        </div>
      ))}

      {blocked.map((item) => {
        const fixed = fix?.(item) ?? null;
        return (
          <div key={item.id} class="outbox__stuck" data-outbox-fix={fixed ? '' : undefined}>
            <div class="outbox__body">
              <span class="outbox__what">{fixed ? fixed.title : stepSaid(item)}</span>
              {/* The server's own words. A generic "something went wrong" would leave a shopkeeper with a
                  parcel in their hand and no idea whether to hand it over. */}
              <span class="outbox__why">{whyStuck(item)}</span>
            </div>
            {/* Both are past the second choice on this screen, so both are text links — the design
                contract's ladder, not an invention. Letting a custody record go is the destructive one
                and says so in red. */}
            <div class="outbox__acts">
              {fixed ? (
                <button type="button" class="btn btn--link" onClick={fixed.onClick}>
                  <Icon name="edit" size={20} class="btn__ic" />
                  <span>{fixed.label}</span>
                </button>
              ) : (
                <button type="button" class="btn btn--link" onClick={() => retry(item.id)}>
                  <Icon name="refresh" size={20} class="btn__ic" />
                  <span>{t('common.outbox.retry')}</span>
                </button>
              )}
              <button type="button" class="btn btn--link btn--danger-link" onClick={() => discard(item.id)}>
                <Icon name="trash" size={20} class="btn__ic" />
                <span>{t('common.outbox.discard')}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
