import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useT, type MessageKey } from '../i18n';
import { Button } from '../ui';
import { canPickContact, openChannel, pickContacts, type PickedContact, type ShareChannel } from '../device';

/**
 * How a picked contact is messaged straight, by number: WhatsApp where it leads (it opens a chat with a number), a text
 * message where Telegram or WeChat lead — neither opens a chat with a number from outside.
 */
export function directChannel(channels: ShareChannel[]): 'whatsapp' | 'sms' {
  return channels[0] === 'whatsapp' ? 'whatsapp' : 'sms';
}

/**
 * THE WAYS TO SEND A LINK (out of ShareSheet.tsx, 2026-12-28, so that the invitation to a contract is sent the same way): the
 * phone's own share sheet first, somebody out of the contacts where the phone lets a site read them, then the apps people send with
 * where they live, email and copying. It is sent by the person themselves, from their own phone: nothing goes through us.
 */
export function ShareLink({ text, url, channels, linkLine, children }: { text: string; url: string; channels: ShareChannel[]; linkLine?: string; children?: ComponentChildren }) {
  const t = useT();
  const [note, setNote] = useState<string | null>(null);
  const [picked, setPicked] = useState<PickedContact[]>([]);
  // Another link: what was said of the last one is over.
  useEffect(() => setNote(null), [url]);
  const direct = directChannel(channels);
  const send = async (channel: ShareChannel, to?: PickedContact) => {
    const how = await openChannel(channel, { text, url, ...(to?.tel ? { tel: to.tel } : {}), ...(to?.email ? { email: to.email } : {}) });
    setNote(how === 'copied' ? t('account.share.copied') : how === 'failed' ? t('account.share.failed') : null);
  };
  return (
    <>
      <div class="share__acts">
        <Button chevron={false} onClick={() => void send('system')}>
          {t('account.share.share')}
        </Button>
        {canPickContact() ? (
          <Button
            variant="outline"
            chevron={false}
            onClick={async () => {
              const chosen = await pickContacts();
              setPicked((prev) => [...prev, ...chosen.filter((c) => !prev.some((p) => (p.tel || p.name) === (c.tel || c.name)))]);
            }}
          >
            {t('account.share.pick')}
          </Button>
        ) : null}
      </div>
      {picked.length ? (
        <ul class="share__people">
          {picked.map((c) => (
            <li key={c.tel || c.name} class="share__person">
              <span class="share__who">
                <b>{c.name || c.tel}</b>
                {c.tel && c.name ? <small>{c.tel}</small> : null}
              </span>
              {c.tel || c.email ? (
                <Button variant="outline" full={false} chevron={false} onClick={() => void send(c.tel ? direct : 'email', c)}>
                  {t(`account.share.channel.${c.tel ? direct : 'email'}` as MessageKey)}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p class="share__label" id="share-with">
        {t('account.share.with')}
      </p>
      <div class="share__chips" role="group" aria-labelledby="share-with">
        {channels.map((c) => (
          <button key={c} type="button" class="chip chip--tap" onClick={() => void send(c)}>
            {t(`account.share.channel.${c}` as MessageKey)}
          </button>
        ))}
      </div>
      <p class="share__link">{linkLine ?? t('account.share.yourLink', { url })}</p>
      {children}
      {note ? (
        <p class="share__said" role="status">
          {note}
        </p>
      ) : null}
    </>
  );
}
