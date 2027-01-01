import { Abbreviated } from '../../../shared/ui/Abbr';
import { useEffect, useState } from 'preact/hooks';
import { Icon, refusalSentence } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { useT } from '../../../shared/i18n';
import { markedInstalled, useInstall } from '../../../shared/install';
import { usePush } from '../../../shared/usePush';
import { confirmTwoStep, saveStaffNoticeSettings, staffNoticeSettings, startTwoStep, thisComputersZone, type StaffNoticeSettings, type TwoStepSetup } from '../api';
import type { TowerActions, TowerState } from '../useTowerApp';
import { CompanyPasswordPanel } from './CompanyPasswordPanel';
import { TwoStepSetupPanel } from './TwoStepSetup';
import { LanguagePanel } from './LanguagePanel';
import { TextSizePanel } from './TextSizePanel';
import { LookPanel } from './LookPanel';
import { PromisePanel } from './StaffPromise';

/**
 * A MEMBER OF STAFF'S OWN SETTINGS — how they sign in, and (2026-12-05) how they are told what waits on them. The
 * password, two-step sign-in, and notices.
 *
 * Staff act for nobody, so there is nothing else here: no places, no contact card. What there is matters a great
 * deal, because a staff account reaches every country and every company's money.
 */
export function StaffSettings({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.settings')}</h1>
        <p class="cons__lede">{t('tower.twoStep.settingsLede')}</p>
      </header>
      <LanguagePanel />
      <TextSizePanel />
      <LookPanel />
      <NoticesPanel actions={actions} />
      <TwoStepPanel state={state} actions={actions} />
      <CompanyPasswordPanel actions={actions} />
      <PromisePanel actions={actions} />
    </>
  );
}

/**
 * 2026-12-05 — NOTICES WHEN THE CONSOLE IS CLOSED (the owner: "The staff console may contain a ton of things to check and
 * confirm. We need notification of staff when they do not have their console open. One way to do it is to install it on
 * desktop and send push notices"). On or off for this computer, and a test; the console installed as an app where the
 * browser offers it; off duty; quiet hours, on the clock they work by. What is told and when is the server's
 * (staff-notice.service.ts), said here as it is.
 */
export function NoticesPanel({ actions }: { actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const push = usePush(actions.notices());
  const install = useInstall();
  const [settings, setSettings] = useState<StaffNoticeSettings | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const here = thisComputersZone();

  const take = (s: StaffNoticeSettings) => {
    setSettings(s);
    setFrom(s.quietFrom ?? '');
    setTo(s.quietTo ?? '');
  };
  // Read again when notices are turned on or off here: how many computers they reach has moved.
  useEffect(() => {
    if (!client) return;
    void staffNoticeSettings(client).then((r) => (r.data ? take(r.data) : undefined));
  }, [client, push.state]);

  const save = async (input: { offDuty?: boolean; quietFrom?: string; quietTo?: string; zone?: string }) => {
    if (!client) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    const r = await saveStaffNoticeSettings(client, input);
    setBusy(false);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || null);
    take(r.data);
    setSaved(true);
  };
  // Both times, or neither: one alone is not quiet hours.
  const half = Boolean(from) !== Boolean(to);
  const unchanged = settings ? from === (settings.quietFrom ?? '') && to === (settings.quietTo ?? '') : true;

  return (
    <section class="cons__panel" style="margin-bottom:18px">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.notices.title')}</span>
        {push.state === 'on' ? <span class={ctag('ok')}>{t('tower.notices.on')}</span> : push.state === 'loading' ? null : <span class={ctag('warn')}>{t('tower.notices.off')}</span>}
      </div>
      <p class="cons__lede">{t('tower.notices.lede')}</p>
      <p class="chint">{t('tower.notices.escalate')}</p>

      {push.state === 'unsupported' ? (
        <p class="cerr">{t('notify.push.unsupported')}</p>
      ) : push.state === 'denied' ? (
        <p class="cerr">{t('notify.push.blocked.detail')}</p>
      ) : push.state === 'on' ? (
        <div class="twr-notices__acts">
          <button type="button" class="cbtn cbtn--ghost" disabled={push.busy !== null} onClick={() => void push.test()}>
            {t('tower.notices.test')}
          </button>
          <button type="button" class="cbtn cbtn--ghost" disabled={push.busy !== null} onClick={() => void push.disable()}>
            {t('tower.notices.turnOff')}
          </button>
        </div>
      ) : push.state === 'prompt' ? (
        <div class="twr-notices__acts">
          <button type="button" class="cbtn cbtn--primary" disabled={push.busy !== null} onClick={() => void push.enable()}>
            {t('tower.notices.turnOn')}
          </button>
        </div>
      ) : null}
      {push.flash ? (
        <p class={push.flash.tone === 'ok' ? 'twr-done' : 'cerr'} role="status">
          {push.flash.text}
        </p>
      ) : null}
      {settings ? <p class="chint">{settings.devices ? t('tower.notices.devices', { n: settings.devices }) : t('tower.notices.noDevices')}</p> : null}
      <p class="chint">{t('tower.notices.browser')}</p>

      {/* Installed, its notices come under its own name and icon, and it opens in a window of its own. Installed from this
          tab, the tab itself stays a tab: the mark the install left says so. */}
      {install.installed || markedInstalled() ? (
        <p class="chint">{t('tower.notices.installed')}</p>
      ) : install.canPrompt ? (
        <div class="twr-notices__acts">
          <button type="button" class="cbtn cbtn--ghost" onClick={() => void install.install()}>
            {t('tower.notices.install')}
          </button>
        </div>
      ) : (
        <p class="chint">{t('tower.notices.installHow')}</p>
      )}

      {settings ? (
        <>
          <label class="cfield cfield--check" style="margin-top:14px">
            <input type="checkbox" checked={settings.offDuty} disabled={busy} onChange={(e) => void save({ offDuty: e.currentTarget.checked })} />
            <span>{t('tower.notices.offDuty')}</span>
          </label>
          <p class="chint">{t('tower.notices.offDutyHint')}</p>

          <div class="cfield" style="margin-top:14px">
            <span class="cfield__label">{t('tower.notices.quietTitle')}</span>
            <span class="chint">{t('tower.notices.quietHint')}</span>
          </div>
          <div class="twr-knobs__row">
            <label class="twr-knob cfield">
              <span class="cfield__label">{t('tower.notices.quietFrom')}</span>
              <input class="cinput" type="time" value={from} onInput={(e) => setFrom(e.currentTarget.value)} />
            </label>
            <label class="twr-knob cfield">
              <span class="cfield__label">{t('tower.notices.quietTo')}</span>
              <input class="cinput" type="time" value={to} onInput={(e) => setTo(e.currentTarget.value)} />
            </label>
          </div>
          <div class="twr-notices__acts">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || half || unchanged} onClick={() => void save({ quietFrom: from, quietTo: to })}>
              {t('tower.notices.quietSave')}
            </button>
            {settings.quietFrom ? (
              <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => void save({ quietFrom: '', quietTo: '' })}>
                {t('tower.notices.quietClear')}
              </button>
            ) : null}
            {half ? <span class="chint">{t('tower.notices.quietBoth')}</span> : null}
          </div>

          {/* Their clock: taken from the computer they turned notices on on, and theirs to change. */}
          <p class="chint" style="margin-top:14px">
            {t('tower.notices.zone', { zone: settings.zone })}
          </p>
          {settings.zone !== here ? (
            <div class="twr-notices__acts">
              <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => void save({ zone: here })}>
                {t('tower.notices.useHere', { zone: here })}
              </button>
            </div>
          ) : null}
          {error ? (
            <p class="cerr">
              <Abbreviated text={error} />
            </p>
          ) : null}
          {saved && !error ? (
            <p class="twr-done" role="status">
              <Icon name="check" size={16} />
              {t('tower.notices.saved')}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

/** On: says so, and what to do if the phone is lost. Off (a sandbox): the same three steps as at sign-in. */
function TwoStepPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [setup, setSetup] = useState<TwoStepSetup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (!client) return;
    setBusy(true);
    setError(null);
    const r = await startTwoStep(client);
    setBusy(false);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || null);
    setSetup(r.data);
    setCode('');
  };

  const confirm = async () => {
    if (!client) return;
    setBusy(true);
    setError(null);
    const r = await confirmTwoStep(client, code);
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setSetup(null);
    actions.noteStaffTwoStep(true);
  };

  return (
    <section class="cons__panel" style="margin-bottom:18px">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.twoStep.title')}</span>
        {state.staffTwoStep ? <span class="ctag ctag--ok">{t('tower.twoStep.on')}</span> : <span class="ctag ctag--warn">{t('tower.twoStep.off')}</span>}
      </div>
      {state.staffTwoStep ? (
        <>
          <p class="twr-done" style="margin:12px 0">
            <Icon name="check" size={16} />
            {t('tower.twoStep.onBody')}
          </p>
          <p class="chint">{t('tower.twoStep.lost')}</p>
        </>
      ) : setup ? (
        <>
          <TwoStepSetupPanel setup={setup} code={code} onCode={setCode} disabled={busy} />
          {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
          <div class="twr-panelend" style="margin-top:12px">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || code.length !== 6} onClick={() => void confirm()}>
              {t('tower.twoStep.turnOn')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setSetup(null)}>
              {t('tower.presence.cancel')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p class="cons__lede">{t('tower.twoStep.offBody')}</p>
          {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
          <button type="button" class="cbtn cbtn--primary" style="margin-top:12px" disabled={busy} onClick={() => void start()}>
            {t('tower.twoStep.setUp')}
          </button>
        </>
      )}
    </section>
  );
}
