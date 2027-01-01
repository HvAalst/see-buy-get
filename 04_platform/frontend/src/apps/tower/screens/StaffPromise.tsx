import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { Icon, refusalSentence } from '../../../shared/ui';
import { myStaffAccount, promiseStaff, type StaffRow } from '../api';
import { stampDay } from '../stamp';
import type { TowerActions } from '../useTowerApp';

/**
 * 2027-01-01 — WHAT EVERYBODY ON STAFF PROMISES OF WHAT THEY SEE HERE: names, addresses, ID papers and money of people who never met them. Asked
 * once, with a name typed under it and the time kept, in the same few lines wherever it is asked: when somebody chooses their first password
 * (WelcomeScreen.tsx), and under Settings of whoever was on staff before it was asked. Question L128 is the lawyer's: whether this is enough.
 */
export const PROMISE = ['tower.promise.1', 'tower.promise.2', 'tower.promise.3', 'tower.promise.4'] as const;

export function PromiseLines() {
  const t = useT();
  return (
    <ul class="twr-promise">
      {PROMISE.map((k) => (
        <li key={k}>{t(k)}</li>
      ))}
    </ul>
  );
}

export function PromisePanel({ actions }: { actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [me, setMe] = useState<StaffRow | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (client) void myStaffAccount(client).then((r) => r.data && setMe(r.data));
  }, [client]);
  if (!client || !me) return null;
  const sign = async () => {
    setBusy(true);
    setError(null);
    const r = await promiseStaff(client, name.trim());
    setBusy(false);
    if (r.error || !r.data) return setError(r.error ? refusalSentence(r.error) : null);
    setMe(r.data);
  };
  return (
    <section class="cons__panel" data-promise>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.promise.title')}</span>
      </div>
      <PromiseLines />
      {me.promisedAt ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {t('tower.promise.done', { name: me.promisedAs ?? me.name, day: stampDay(me.promisedAt) })}
        </p>
      ) : (
        <div class="twr-promise__sign">
          <label class="cfield">
            <span class="cfield__label">{t('tower.promise.name')}</span>
            <input id="promise-name" class="cinput" dir="auto" maxLength={120} placeholder={me.name} value={name} onInput={(e) => setName(e.currentTarget.value)} />
          </label>
          {error ? (
            <p class="cerr" role="alert">
              {error}
            </p>
          ) : null}
          <button type="button" class="cbtn cbtn--primary" disabled={busy || name.trim().length < 2} onClick={() => void sign()}>
            {t('tower.promise.go')}
          </button>
        </div>
      )}
    </section>
  );
}
