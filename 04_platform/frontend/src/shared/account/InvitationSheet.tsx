import { formatDate, useT } from '../i18n';
import { Button, Sheet } from '../ui';
import { QrBlock } from '../ui/QrBlock';
import { channelsFor, countryOfLocale } from '../device';
import { INVITATION_PATH, codeSaid, invitationUrl } from '../invitation';
import { ShareLink } from './ShareLink';

/**
 * 2026-12-28 — SENDING AN INVITATION TO A CONTRACT, from the Business app (to a carrier) and from the Fleet app (to a customer): the ways
 * to send its link, a code to scan for whoever stands beside you, and the letters to read out over a telephone. Its sender sends it, with
 * their own words above it; we send nothing.
 */
export function InvitationSheet({ open, onClose, title, lede, text, code, until, country }: { open: boolean; onClose: () => void; title: string; lede: string; text: string; code: string; until: string; country?: string }) {
  const t = useT();
  const url = invitationUrl(code);
  const site = `${(globalThis.location?.host ?? '').replace(/^www\./, '')}${INVITATION_PATH.replace(/\/$/, '')}`;
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p class="share__lede">{lede}</p>
      <ShareLink text={text} url={url} channels={channelsFor(country || countryOfLocale(globalThis.navigator?.language))} linkLine={t('account.invitation.link', { url })} />
      <p class="share__label">{t('account.invitation.scan')}</p>
      <QrBlock value={url} size={168} label={t('account.invitation.qr')} />
      <p class="share__label">{t('account.invitation.call')}</p>
      <p class="invited__code">{codeSaid(code.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}</p>
      <p class="share__lede">{t('account.invitation.callNote', { address: site })}</p>
      <p class="share__link">{t('account.invitation.until', { date: formatDate(until) })}</p>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
