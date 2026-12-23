import { useState } from 'preact/hooks';
import { useT } from '../i18n';
import { Icon } from '../ui';

/**
 * 2026-12-23 — WHAT STAYS AT THE TOP OF A CHAT (the owner: "make the title and details sticky, but make the warning foldable for in case
 * the text messages get extended"). Under the title: what it is about and with whom, and who can read it, as one line that opens.
 *
 * The line is a promise, so it is true at every moment: once the driver has let their manager read along it says that instead, to
 * both sides. It stands open while nothing has been written yet, and folds by itself with the first message; a tap opens or folds
 * it at any time. The driver's own choice of who may read is in the same place.
 */
export function ChatHead({
  about,
  who,
  started,
  shared,
  readOnly,
  share,
}: {
  about: string;
  /** Whom it is with. Not said to a manager reading along: it is with neither of the two. */
  who: string | null;
  /** Something has been written. */
  started: boolean;
  /** The driver lets their fleet manager read it. */
  shared: boolean;
  readOnly: boolean;
  /** CV3 — the driver's own choice, and theirs alone: widen who may READ this, never who may write. */
  share: { on: boolean; busy: boolean; onChange: (on: boolean) => void } | null;
}) {
  const t = useT();
  // null: nobody has touched it, so it follows whether anything has been written.
  const [touched, setTouched] = useState<boolean | null>(null);
  const open = touched ?? !started;
  return (
    <>
      <p class="chathead__about">
        {about}
        {who ? ` · ${t('common.chat.withWho', { who })}` : null}
      </p>
      <div class="chathead__who">
        <button type="button" class="chathead__fold" aria-expanded={open} aria-controls="chat-who-reads" onClick={() => setTouched(!open)}>
          <Icon name={readOnly || shared ? 'info' : 'lock'} size={18} />
          <span>{t(readOnly ? 'common.chat.share.readOnlyTitle' : shared ? 'common.chat.privacyShared' : 'common.chat.privacyTitle')}</span>
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={18} />
        </button>
        <div id="chat-who-reads" class="chathead__more" hidden={!open}>
          <p>{t(readOnly ? 'common.chat.share.readOnly' : 'common.chat.privacy')}</p>
          {share ? (
            <>
              {/* A labelled tick box, not the register kit's Checkbox: that one carries its words only for a screen
                  reader, and found in the browser pass a driver saw a bare square beside nothing. */}
              <label class="checkline">
                <input type="checkbox" checked={share.on} disabled={share.busy} onChange={(e) => share.onChange(e.currentTarget.checked)} />
                <span>{t('common.chat.share.toggle')}</span>
              </label>
              <p class="hint">{t('common.chat.share.hint')}</p>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
