import { useEffect, useState } from 'preact/hooks';
import { Button, Note } from '../ui';
import { useT } from '../i18n';
import { browserAsksNot, countedHere, onCounted, setCountedHere } from '../counting';

/** Whether this phone is counted, read again when it changes anywhere on the page. */
export function useCounted(): boolean {
  const [on, setOn] = useState(countedHere);
  useEffect(() => onCounted(() => setOn(countedHere())), []);
  return on;
}

/**
 * 2026-12-27 — "HELP IMPROVE THE APP", opened: what is counted, what never is, and the one button. In Settings of every app, and under "Your data"
 * and "Cookies" on the public site for somebody who has no account (InfoScreen.tsx).
 */
export function CountHere() {
  const t = useT();
  const on = useCounted();
  const [lost, setLost] = useState(false);
  return (
    <>
      <p class="t-body">{t('account.count.lede')}</p>
      {(['account.count.what1', 'account.count.what2', 'account.count.site', 'account.count.what3', 'account.count.what4'] as const).map((k) => (
        <p key={k} class="t-body">
          {t(k)}
        </p>
      ))}
      {on ? null : <Note tone="info" icon="check" title={t('account.count.offTitle')} detail={t(browserAsksNot() ? 'account.count.asked' : 'account.count.offDetail')} />}
      {lost ? <Note tone="warn" icon="warning" title={t('account.count.lost')} /> : null}
      <p class="hint">{t('account.count.here')}</p>
      <Button variant={on ? 'outline' : 'primary'} chevron={false} onClick={() => setLost(!setCountedHere(!on))}>
        {t(on ? 'account.count.turnOff' : 'account.count.turnOn')}
      </Button>
    </>
  );
}
