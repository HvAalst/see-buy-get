import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { useInstall } from '../../../shared/install';
import { practiceHref } from '../../../shared/learn/learn';
import { Button, ReadAloud, Sheet } from '../../../shared/ui';
import { AndroidInstallPicture, IosAddPicture } from '../../../shared/ui/InstallPictures';
import type { DriverState } from '../useDriverApp';
import { VehiclePicture } from './WelcomePictures';

/**
 * 2026-12-30 — RIGHT AFTER THE FIRST SIGN-IN FROM AN OFFICE'S INVITATION: the app on the phone, then a first day to practise, one at a time
 * and each with one button. Either may be passed over: the call to install stays under the top bar, and the practice stands on the first
 * screen until their first shift (PracticeFirst below).
 */
export function FirstDaySheet({ state, onClose }: { state: DriverState; onClose: () => void }) {
  const t = useT();
  const install = useInstall();
  const [step, setStep] = useState<'install' | 'practise'>(install.offer ? 'install' : 'practise');
  const [said, setSaid] = useState<string | null>(null);
  const name = state.driver?.displayName ?? '';
  const iphone = install.platform === 'ios';

  if (step === 'install') {
    const how = t(iphone ? 'install.step.home.ios' : install.canPrompt ? 'install.step.home.androidPrompt' : 'install.step.home.android');
    return (
      <Sheet open onClose={onClose} title={t('driver.firstDay.installTitle')}>
        <ReadAloud compact text={() => [t('driver.firstDay.installTitle'), how, iphone ? t('driver.firstDay.iphone') : ''].filter(Boolean).join('. ')} />
        <figure class="iguide__shot">
          {iphone ? <IosAddPicture /> : <AndroidInstallPicture />}
          <figcaption class="iguide__cap">{how}</figcaption>
        </figure>
        {iphone ? <p class="hint">{t('driver.firstDay.iphone')}</p> : null}
        {said ? (
          <p class="iguide__said" role="status">
            {said}
          </p>
        ) : null}
        {install.canPrompt ? (
          <Button
            chevron={false}
            onClick={async () => {
              const r = await install.install();
              if (r === 'accepted') setStep('practise');
              else setSaid(t(r === 'dismissed' ? 'install.result.dismissed' : 'install.result.unavailable'));
            }}
          >
            {t('install.now')}
          </Button>
        ) : null}
        {install.canPrompt ? (
          <Button variant="link" icon="chevronRight" onClick={() => setStep('practise')}>
            {t('common.next')}
          </Button>
        ) : (
          <Button onClick={() => setStep('practise')}>{t('common.next')}</Button>
        )}
      </Sheet>
    );
  }
  return (
    <Sheet open onClose={onClose} title={t('driver.firstDay.practiseTitle', { name })}>
      <ReadAloud compact text={() => `${t('driver.firstDay.practiseTitle', { name })}. ${t('driver.firstDay.practiseBody')}`} />
      <span class="welcome__pic welcome__pic--one">
        <VehiclePicture />
      </span>
      <p class="t-body">{t('driver.firstDay.practiseBody')}</p>
      <Button
        onClick={() => {
          onClose();
          globalThis.location?.assign(firstDayHref(state));
        }}
      >
        {t('driver.firstDay.practise')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('driver.firstDay.later')}
      </Button>
    </Sheet>
  );
}

/** The practice round of a first day, with examples of the country they drive in. */
export const firstDayHref = (state: Pick<DriverState, 'driver' | 'session'>): string => practiceHref('first-day', null, { country: state.driver?.workCountry, currency: state.session.currency });
