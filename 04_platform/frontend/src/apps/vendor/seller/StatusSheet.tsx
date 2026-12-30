import { useEffect, useState } from 'preact/hooks';
import { CopyButton } from '../../../shared/CopyButton';
import { canShareFiles, handOverFile } from '../../../shared/archive/handOver';
import { triggerDownloadBlob } from '../../../shared/download';
import { getLocale, isRTL, useT } from '../../../shared/i18n';
import { Button, Note, Sheet } from '../../../shared/ui';
import { money } from '../logic';
import type { SaleLinkView, SellerView } from './api';
import { statusAddress } from './logic';
import { statusPicture } from './statusPicture';
import type { SellerActions } from './useSellerApp';

/**
 * 2026-12-30 — A PICTURE FOR A STATUS, from the photo of what is sold: shown as it will stand there, with the three things to do, in the order
 * they work: the words with the link are copied first, for sharing leaves this app.
 */
export function StatusSheet({ link: l, me, words, actions, onClose }: { link: SaleLinkView; me: SellerView; /** What goes before the link in a chat. */ words: string; actions: SellerActions; onClose: () => void }) {
  const t = useT();
  const rtl = isRTL(getLocale());
  const [made, setMade] = useState<{ blob: Blob; url: string } | null>(null);
  const [cannot, setCannot] = useState(false);
  const [saved, setSaved] = useState(false);
  const shares = canShareFiles('image/jpeg', 'status.jpg');

  useEffect(() => {
    let on = true;
    let url = '';
    void (async () => {
      const photo = await actions.photo(l.photoRef);
      const blob = await statusPicture(
        { what: l.what, price: money(l.price, l.currency), points: [...(l.lookFirst ? [t('seller.status.onLook')] : []), t('seller.status.onShop')], ask: t('seller.status.onAsk'), address: statusAddress(l, me) },
        photo.data,
        rtl,
      );
      if (!on) return;
      if (!blob) return setCannot(true);
      url = URL.createObjectURL(blob);
      setMade({ blob, url });
    })();
    return () => {
      on = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [l.linkId, rtl]);

  const hand = async (share: boolean) => {
    if (!made) return;
    if (share) {
      if ((await handOverFile('status.jpg', made.blob, l.what, 'image/jpeg')) === 'saved') setSaved(true);
      return;
    }
    triggerDownloadBlob('status.jpg', made.blob);
    setSaved(true);
  };

  return (
    <Sheet open onClose={onClose} title={t('seller.status.title')}>
      <p class="t-body">{t('seller.status.lede')}</p>
      {made ? <img class="statuspic" src={made.url} alt={t('seller.status.title')} /> : cannot ? <Note tone="warn" icon="warning" title={t('seller.status.cannot')} /> : <p class="hint" role="status">{t('seller.status.drawing')}</p>}
      <ol class="statussteps">
        <li>
          <span>{t('seller.status.how1')}</span>
          <CopyButton text={l.url} words={words} withWords label={t('seller.link.copy')} copied={t('seller.copied')} />
        </li>
        {cannot ? null : (
          <>
            <li>
              <span>{t(shares ? 'seller.status.how2' : 'seller.status.how2Save')}</span>
              <Button variant="primary" full={false} chevron={false} icon={shares ? 'send' : 'download'} disabled={!made} onClick={() => void hand(shares)}>
                {t(shares ? 'seller.status.share' : 'seller.status.save')}
              </Button>
            </li>
            <li>
              <span>{t('seller.status.how3')}</span>
            </li>
          </>
        )}
      </ol>
      <p class="hint" role="status">{saved ? t('seller.status.saved') : null}</p>
      <div class="linkcol">
        {shares && made ? (
          <Button variant="link" icon="download" onClick={() => void hand(false)}>
            {t('seller.status.save')}
          </Button>
        ) : null}
        <Button variant="link" icon="chevronLeft" onClick={onClose}>
          {t('common.back')}
        </Button>
      </div>
    </Sheet>
  );
}
