import { CopyButton } from '../../../shared/CopyButton';
import { useT } from '../../../shared/i18n';
import { trackingLink } from '../logic';

/**
 * 2026-12-27 — THE TRACKING CODE, WHERE THE LOAD OR THE PARCEL IS (the owner, of a load in "My parcels": "I am missing the tracking code on
 * this page"). The code itself, copied by a tap, and under it the link that opens the public tracking page, to pass on to whoever waits for
 * the goods. The same words and the same place on a load, on a parcel, and on the page that says it is booked: it was called three things.
 *
 * The code is public and opens nothing: the page behind it shows where the goods are, never a price, a number, or the code that releases
 * them. `share` is left out where there is nothing to follow any more, and to a receiver, who is shown the code alone.
 */
export function TrackingCode({ code, of, share = true }: { code?: string; of: string; share?: boolean }) {
  const t = useT();
  if (!code) return null;
  return (
    <div class="trackcode">
      <p class="field__label">{t('send.track.codeLabel')}</p>
      <div class="linkcol">
        <CopyButton variant="link" mono text={code} label={code} say={t('send.tracking.copy', { code })} copied={t('send.tracking.copied')} />
        {share ? <CopyButton variant="link" share text={trackingLink(code)} words={t('send.tracking.shareText', { code: of })} label={t('send.tracking.share')} copied={t('send.toast.linkCopied')} /> : null}
      </div>
    </div>
  );
}
