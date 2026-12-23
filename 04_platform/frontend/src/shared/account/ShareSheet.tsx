import { useEffect, useState } from 'preact/hooks';
import { narrow } from '../../lib/sbg';
import { useT, type MessageKey } from '../i18n';
import { Button, Note, Sheet } from '../ui';
import { canPickContact, channelsFor, countryOfLocale, openChannel, pickContacts, type PickedContact, type ShareChannel } from '../device';
import type { AccountApi } from './useAccount';
import { INVITES_BY_APP, inviteUrlFor, type InviteWho, type InvitingApp } from './invites';

/** The link a shared invite carries: the front page, where every kind of sign-up starts — with the inviter's token. */
export function inviteUrl(origin: string, token: string | null): string {
  return token ? `${origin}/?invite=${encodeURIComponent(token)}` : `${origin}/`;
}

/** The person's reusable share link among their invites: the one made for sharing, if there is one. */
export function shareTokenOf(summary: { invites?: Array<{ token: string; channels?: string[] }> } | null): string | null {
  return summary?.invites?.find((i) => i.channels?.includes('share'))?.token ?? null;
}

/**
 * How a picked contact is messaged straight, by number: WhatsApp where it leads (it opens a chat with a number), a text
 * message where Telegram or WeChat lead — neither opens a chat with a number from outside.
 */
export function directChannel(channels: ShareChannel[]): 'whatsapp' | 'sms' {
  return channels[0] === 'whatsapp' ? 'whatsapp' : 'sms';
}

/**
 * 2026-11-01 — SHARE SEEBUYGET, from every app's settings (the owner: "share sbg would open the contact list on mobile,
 * and create a link and a rich card that can be shared among the popular apps used in BRICS countries").
 *
 * One link per person, made once and reused: the front page with their invite token, so whoever signs up through it is
 * counted to them. The link's card (picture, title, line) is the front page's own. "Share" opens the phone's share sheet,
 * which holds the contacts and every app on the phone; the buttons below come in the order people share where the
 * person lives (Telegram first in Ethiopia, WeChat in China…), and where the phone lets a site read the address book,
 * contacts can be picked and messaged straight. The numbers never leave the phone.
 *
 * 2026-12-01 — AND IT FITS THE PERSON INVITED (the owner's "2"): in an app that knows who its person meets (`app`), the
 * sheet asks who — a customer, a shop, a driver — and the link opens that person's own app or sign-up, with a line
 * written for them. `who` is the one a home screen's row asked for. An app that names none (Business, Partner) keeps
 * the one general link.
 */
export function ShareSheet({ open, onClose, api, app, who: asked }: { open: boolean; onClose: () => void; api: AccountApi; app?: InvitingApp; who?: InviteWho }) {
  const t = useT();
  const [token, setToken] = useState<string | null>(null);
  const [joined, setJoined] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [picked, setPicked] = useState<PickedContact[]>([]);
  const whos = app ? INVITES_BY_APP[app] : [];
  const [who, setWho] = useState<InviteWho | undefined>(asked ?? whos[0]);
  // Opened again: the person the row asked for, else the app's likeliest — never the last sheet's choice.
  useEffect(() => {
    if (open) setWho(asked && whos.includes(asked) ? asked : whos[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, asked, app]);

  useEffect(() => {
    if (!open) return;
    setNote(null);
    let live = true;
    void (async () => {
      // The link made for sharing before, or a new one — never a new token each time the sheet opens.
      const mine = narrow<{ invites?: Array<{ token: string; channels?: string[] }>; joined?: number }>((await api.myInvites()).data);
      if (!live) return;
      setJoined(mine?.joined ?? 0);
      const kept = shareTokenOf(mine);
      if (kept) return setToken(kept);
      const made = narrow<{ token?: string }>((await api.createInvite(['share'])).data);
      // No token (a sign-in with no person behind it, or the limit reached): the plain link still goes.
      if (live) setToken(made?.token ?? null);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const origin = globalThis.location?.origin ?? '';
  const url = who ? inviteUrlFor(origin, token, who) : inviteUrl(origin, token);
  const name = api.account?.displayName?.trim();
  const text = who ? t(`account.invite.text.${who}` as MessageKey) : name ? t('account.share.textNamed', { name }) : t('account.share.text');
  const channels = channelsFor(api.account?.addressParts?.country ?? countryOfLocale(globalThis.navigator?.language));
  const direct = directChannel(channels);
  const send = async (channel: ShareChannel, to?: PickedContact) => {
    const how = await openChannel(channel, { text, url, ...(to?.tel ? { tel: to.tel } : {}), ...(to?.email ? { email: to.email } : {}) });
    setNote(how === 'copied' ? t('account.share.copied') : how === 'failed' ? t('account.share.failed') : null);
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('account.share.title')}>
      <p class="share__lede">{t('account.share.lede')}</p>
      {whos.length ? (
        <>
          <p class="share__label" id="share-who">
            {t('account.invite.who')}
          </p>
          <div class="share__chips share__whos" role="group" aria-labelledby="share-who">
            {whos.map((w) => (
              <button key={w} type="button" class={`chip chip--tap${w === who ? ' chip--on' : ''}`} aria-pressed={w === who} data-who={w} onClick={() => setWho(w)}>
                {t(`account.invite.who.${w}` as MessageKey)}
              </button>
            ))}
          </div>
        </>
      ) : null}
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
      <p class="share__link">{t('account.share.yourLink', { url })}</p>
      {joined > 0 ? <Note tone="ok" icon="check" title={t('account.share.joined', { n: joined })} /> : null}
      {note ? (
        <p class="share__said" role="status">
          {note}
        </p>
      ) : null}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
