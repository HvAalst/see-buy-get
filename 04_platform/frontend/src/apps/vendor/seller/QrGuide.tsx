import { useState } from 'preact/hooks';
import { EXAMPLE_SELLER } from '../../../shared/exampleSeller';
import { addEnglish, useT, wordsOf } from '../../../shared/i18n';
import { enScreens } from '../../../shared/i18n/catalogs/en.screens';
import { DrawnPhone, PhoneCode, PhoneRow, TwoPhones } from '../../../shared/payCode/PhoneDrawing';
import { LearnMoreSheet, type LearnStep } from '../../../shared/tv/LearnMore';
import { Button } from '../../../shared/ui';
import { PictureChoice } from './parts';

// The step-through's own few words ("Step 1 of 4", "Example") are the screens' (LearnMore.tsx).
addEnglish(enScreens);
wordsOf('screens');

/**
 * 2026-12-30 — BEING PAID WITH A QR CODE, step by step (the owner: "with their QR code needs a short training like pairing tv screens"): what it
 * is, where it stands in their own bank or wallet (tried on a drawn phone), how it comes to us, and what to look at. The last step's buttons are
 * the real ones: a picture of the code chosen, or the code scanned.
 */
export function QrGuide({ onScan, onPicture, onClose }: { onScan: () => void; onPicture: (file: File) => void; onClose: () => void }) {
  const t = useT();
  // The drawn app: its first page, until the reader taps the row they will look for in their own.
  const [found, setFound] = useState(false);
  const code = t('seller.qr.draw.code');
  const receive = t('seller.qr.draw.receive');
  const steps: LearnStep[] = [
    {
      id: 'what',
      title: t('seller.qr.what.t'),
      drawing: (
        <TwoPhones>
          <DrawnPhone title={t('seller.qr.draw.buyer')}>
            <PhoneRow icon="scan" meant>
              {t('seller.qr.draw.scan')}
            </PhoneRow>
          </DrawnPhone>
          <DrawnPhone title={EXAMPLE_SELLER}>
            <PhoneCode size={96} label={code} />
          </DrawnPhone>
        </TwoPhones>
      ),
      body: <p class="t-body">{t('seller.qr.what.b')}</p>,
    },
    {
      id: 'find',
      title: t('seller.qr.find.t'),
      drawing: (
        <DrawnPhone title={t('seller.qr.draw.you')}>
          {found ? (
            <>
              <PhoneCode size={120} label={code} />
              <PhoneRow icon="person">
                <bdi>{EXAMPLE_SELLER}</bdi>
              </PhoneRow>
            </>
          ) : (
            <>
              <PhoneRow icon="send">{t('seller.qr.draw.send')}</PhoneRow>
              <PhoneRow icon="scan" meant onTap={() => setFound(true)}>
                {receive}
              </PhoneRow>
            </>
          )}
        </DrawnPhone>
      ),
      example: t('seller.qr.find.try', { receive }),
      body: <p class="t-body">{t('seller.qr.find.b')}</p>,
    },
    {
      id: 'give',
      title: t('seller.qr.give.t'),
      drawing: (
        <DrawnPhone title={t('seller.qr.draw.store')}>
          <PhoneRow icon="camera">{t('seller.pay.scan')}</PhoneRow>
          <PhoneRow icon="image" meant>
            {t('seller.pay.picture')}
          </PhoneRow>
        </DrawnPhone>
      ),
      body: <p class="t-body">{t('seller.qr.give.b', { picture: t('seller.pay.picture'), scan: t('seller.pay.scan') })}</p>,
    },
    {
      id: 'check',
      title: t('seller.qr.check.t'),
      drawing: (
        <DrawnPhone title={t('seller.qr.draw.you')}>
          <PhoneRow icon="person" meant>
            <bdi>{EXAMPLE_SELLER}</bdi>
          </PhoneRow>
          <PhoneRow icon="check">{t('seller.qr.draw.arrived')}</PhoneRow>
        </DrawnPhone>
      ),
      body: (
        <>
          <p class="t-body">{t('seller.qr.check.b')}</p>
          <p class="t-body">{t('seller.qr.check.not')}</p>
        </>
      ),
    },
  ];
  return (
    <LearnMoreSheet
      title={t('seller.qr.title')}
      steps={steps}
      final={
        <div class="saleshare">
          <PictureChoice id="seller-guide-picture" look="outline" onCodePicture={onPicture} />
          <Button variant="outline" icon="camera" chevron={false} onClick={onScan}>
            {t('seller.pay.scan')}
          </Button>
        </div>
      }
      onClose={onClose}
    />
  );
}
