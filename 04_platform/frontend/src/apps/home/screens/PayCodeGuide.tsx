import { useState } from 'preact/hooks';
import { handOverFile } from '../../../shared/archive/handOver';
import { addEnglish, useT, wordsOf } from '../../../shared/i18n';
import { enScreens } from '../../../shared/i18n/catalogs/en.screens';
import { DrawnPhone, PhoneCode, PhoneRow, TwoPhones } from '../../../shared/payCode/PhoneDrawing';
import { qrPicture } from '../../../shared/payCode/qrPicture';
import { LearnMoreSheet, type LearnStep } from '../../../shared/tv/LearnMore';
import { Button } from '../../../shared/ui';

// The step-through's own few words ("Step 1 of 4", "Example") are the screens' (LearnMore.tsx): fetched with this page, not before.
addEnglish(enScreens);
wordsOf('screens');

/**
 * 2026-12-30 — HOW A BUYER PAYS WITH THE SELLER'S CODE, step by step, on the phone it is shown on: the code is kept as a picture first, for no
 * camera sees its own screen; then opened in the payment app; then the name; and where that app reads no pictures, the shop shows it.
 */
export function PayCodeGuide({ code, seller, name, sum, onClose }: { code: string; seller: string; /** The name the payment app must show. */ name: string; sum: string; onClose: () => void }) {
  const t = useT();
  const [saved, setSaved] = useState(false);
  const save = async () => {
    const picture = await qrPicture(code);
    if (picture && (await handOverFile('payment-code.png', picture, seller, 'image/png')) !== 'cancelled') setSaved(true);
  };
  const label = t('order.pay.codeLabel', { seller });
  const steps: LearnStep[] = [
    {
      id: 'save',
      title: t('order.guide.save.t'),
      drawing: (
        <DrawnPhone title={t('order.guide.draw.pictures')} label={t('order.guide.draw.phone')}>
          <PhoneCode value={code} size={140} label={label} />
        </DrawnPhone>
      ),
      body: (
        <>
          <p class="t-body">{t('order.guide.save.b')}</p>
          <Button chevron={false} icon={saved ? 'check' : 'download'} variant={saved ? 'outline' : 'primary'} onClick={() => void save()}>
            {t('order.guide.save.do')}
          </Button>
          <p class="t-body" role="status">
            {saved ? t('order.guide.save.done') : null}
          </p>
        </>
      ),
    },
    {
      id: 'open',
      title: t('order.guide.open.t'),
      drawing: (
        <DrawnPhone title={t('order.guide.draw.app')} label={t('order.guide.draw.phone')}>
          <PhoneRow icon="camera">{t('order.guide.draw.camera')}</PhoneRow>
          <PhoneRow icon="image" meant>
            {t('order.guide.draw.picture')}
          </PhoneRow>
        </DrawnPhone>
      ),
      body: <p class="t-body">{t('order.guide.open.b')}</p>,
    },
    {
      id: 'pay',
      title: t('order.guide.pay.t'),
      drawing: (
        <DrawnPhone title={t('order.guide.draw.app')} label={t('order.guide.draw.phone')}>
          <PhoneRow icon="person" meant>
            <bdi>{name}</bdi>
          </PhoneRow>
          <PhoneRow icon="wallet">
            {t('order.guide.draw.pay')} <b>{sum}</b>
          </PhoneRow>
        </DrawnPhone>
      ),
      body: <p class="t-body">{t('order.guide.pay.b', { name, seller, sum })}</p>,
    },
    {
      id: 'shop',
      title: t('order.guide.shop.t'),
      drawing: (
        <TwoPhones>
          <DrawnPhone title={t('order.guide.draw.app')} label={t('order.guide.draw.phone')}>
            <PhoneRow icon="scan" meant>
              {t('order.guide.draw.camera')}
            </PhoneRow>
          </DrawnPhone>
          <DrawnPhone title={t('order.guide.draw.shopPhone')}>
            <PhoneCode value={code} size={96} label={label} />
          </DrawnPhone>
        </TwoPhones>
      ),
      body: <p class="t-body">{t('order.guide.shop.b')}</p>,
    },
  ];
  return (
    <LearnMoreSheet
      title={t('order.guide.title')}
      steps={steps}
      final={
        <Button chevron={false} icon="check" onClick={onClose}>
          {t('common.done')}
        </Button>
      }
      onClose={onClose}
    />
  );
}
