import { useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { tabAtTheTap } from '../../../shared/openPage';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { BeforeItHappens } from '../GuidedSteps';
import type { AccountChecked } from '../partnerAccounts';
import { keptAtProvider } from '../partnerMoneySteps';
import { stamp, stampDay } from '../stamp';
import { AccountFacts } from './PartnerAccounts';
import type { MoneyCtx } from './PartnerMoneySteps';
import { PROVIDER } from './PartnerPaymentFold';
import { NotYet, OnFoot } from './countryStepCtx';

/** Steps 1 to 3 of a partner's money (PartnerMoneySteps.tsx): its bank account given by its own people, checked by one of us, confirmed by another. */

export const Done = ({ children }: { children: string }) => (
  <p class="twr-done">
    <Icon name="check" size={16} />
    {children}
  </p>
);

/** The first few of some names, and how many more there are. */
export const someOf = (t: ReturnType<typeof useT>, names: string[], most = 4): string => {
  const said = names.slice(0, most).join(', ');
  return names.length > most ? t('tower.steps.names', { names: said, n: names.length - most }) : said;
};

/** Who can be the second person, said before the first part is done; or that nobody can, which would leave it waiting for good. */
export function Seconds({ names }: { names: string[] | null }) {
  const t = useT();
  if (!names) return null;
  return names.length ? <p>{t('tower.pm.seconds', { names: someOf(t, names, 6) })}</p> : <p class="cerr">{t('tower.pm.nobody')}</p>;
}

/** What the partner's own people do, one act a line, in their own app: we cannot do it for them. */
export function TheirPart({ joined, name, lines, leaveTo }: Pick<MoneyCtx, 'joined' | 'name' | 'leaveTo'> & { lines: string[] }) {
  const t = useT();
  return (
    <>
      {joined === 0 ? <NotYet said={t('tower.pm.noPeople', { company: name })} go={t('tower.nav.copeople')} onGo={() => leaveTo('copeople')} /> : null}
      <p>{t('tower.pm.theirPart', { company: name })}</p>
      <ol class="twr-pacc__steps">
        {lines.map((l) => (
          <li key={l}>
            <Abbreviated text={l} />
          </li>
        ))}
      </ol>
    </>
  );
}

export function GivenPart({ f, joined, name, goTo, leaveTo }: MoneyCtx) {
  const t = useT();
  const { payoutProvider } = f.pay;
  const { waiting, current, turnedDown, wanted } = f.account;
  const given = waiting ?? current;
  const next = () => goTo(waiting || !current ? 'check' : 'counters');
  if (given) {
    return (
      <>
        <Done>{t('tower.pm.given.done', { by: given.givenBy, date: stampDay(given.givenAt), bank: given.bankName, ends: given.ends })}</Done>
        {waiting && current ? <p>{t('tower.pacc.checkOther')}</p> : null}
        <p class="chint">{t('tower.pm.given.other')}</p>
        <OnFoot onNext={next} primary />
      </>
    );
  }
  if (wanted !== 'needed') {
    return (
      <>
        <p>{t(wanted === 'optional' ? 'tower.pacc.optional' : 'tower.pm.given.off')}</p>
        <OnFoot onNext={() => goTo('counters')} primary />
      </>
    );
  }
  return (
    <>
      <p>{t('tower.pm.given.lede', { company: name })}</p>
      {payoutProvider ? <p>{t('tower.pm.given.at', { provider: t(PROVIDER[payoutProvider]) })}</p> : null}
      {turnedDown ? <p>{t('tower.pacc.turnedDown', { bank: turnedDown.bankName, ends: turnedDown.ends, date: stampDay(turnedDown.at), reason: turnedDown.reason })}</p> : null}
      <TheirPart joined={joined} name={name} leaveTo={leaveTo} lines={[t('tower.pm.given.1'), t('tower.pm.given.2'), t('tower.pm.given.3')]} />
      <p class="chint">{t('tower.pm.given.waits')}</p>
      <OnFoot onNext={() => goTo('counters')} next={t('tower.pm.given.meanwhile')} />
    </>
  );
}

/** The letter of the bank, in a tab of its own; true once it could be opened. */
async function openLetter(api: MoneyCtx['api'], entityId: string, accountId: string, fail: MoneyCtx['fail'], gone: string): Promise<boolean> {
  // The tab at the tap: one opened after waiting is blocked as a pop-up.
  const tab = tabAtTheTap();
  fail(null);
  try {
    const r = (await api.partnerBankLetter(entityId, accountId)) as Result<unknown>;
    if (r.error || !r.data) {
      fail(r.error ? refusalSentence(r.error) : gone);
      return false;
    }
    tab.show(r.data as Blob);
    return true;
  } finally {
    tab.cancel();
  }
}

/**
 * The account beside its letter: the letter opened, and what was looked at ticked, before the button that says so can be pressed. Before, "It
 * is right" could be pressed with the letter unopened, and the second person took the first at their word.
 */
function Look({ a, call, children, ...p }: MoneyCtx & { a: AccountChecked; call: boolean; children: (ready: boolean, no: preact.ComponentChildren) => preact.ComponentChildren }) {
  const { f, name, busy, api, entityId, me, run, fail, leaveTo } = p;
  const t = useT();
  const [opened, setOpened] = useState(false);
  const [same, setSame] = useState(false);
  const [called, setCalled] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const { legalName } = f.account;
  const { payoutProvider } = f.pay;
  const no =
    why === null ? (
      <button type="button" class="cbtn cbtn--ghost" disabled={busy !== null} onClick={() => setWhy('')}>
        {t('tower.pacc.notRight')}
      </button>
    ) : null;
  return (
    <>
      <AccountFacts a={a} legalName={legalName} t={t} />
      {legalName ? null : <NotYet said={t('tower.pm.noName', { company: name })} go={t('tower.nav.company')} onGo={() => leaveTo('company')} />}
      {payoutProvider && !keptAtProvider(a.bankName, payoutProvider) ? <p class="cerr">{t('tower.pm.check.elsewhere', { provider: t(PROVIDER[payoutProvider]) })}</p> : null}
      <div>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy !== null} onClick={() => void openLetter(api, entityId, a.accountId, fail, t('tower.biz.fileGone')).then((ok) => ok && setOpened(true))}>
          <Icon name="paper" size={16} /> {t('tower.pacc.letter')}
        </button>
      </div>
      <label class="checkline">
        <input id="pm-same" type="checkbox" checked={same} disabled={!opened} onChange={(e) => setSame(e.currentTarget.checked)} />
        <span>
          {t('tower.pm.tick.same')}
          {opened ? null : <span class="chint"> {t('tower.pm.tick.open')}</span>}
        </span>
      </label>
      {call ? (
        <label class="checkline">
          <input id="pm-called" type="checkbox" checked={called} onChange={(e) => setCalled(e.currentTarget.checked)} />
          <span>{t('tower.pm.tick.called', { company: name })}</span>
        </label>
      ) : null}
      {children(opened && same && (called || !call) && why === null, no)}
      {why !== null ? (
        <div class="twr-before twr-before--wide">
          <label class="cfield">
            <span class="cfield__label">{t('tower.pacc.why')}</span>
            <textarea id="pm-why" class="cinput" rows={3} maxLength={300} value={why} onInput={(e) => setWhy(e.currentTarget.value)} />
          </label>
          <p class="chint">{t('tower.pacc.whyHint')}</p>
          <span class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost" disabled={busy !== null || why.trim().length < 5} onClick={() => void run('no', () => api.decidePartnerAccount(entityId, { accountId: a.accountId, right: false, reason: why.trim(), ...(me ? { by: me } : {}) }), t('tower.pm.sentBack', { company: name })).then((ok) => ok && setWhy(null))}>
              {t('tower.pacc.sendBack')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setWhy(null)}>
              {t('common.cancel')}
            </button>
          </span>
        </div>
      ) : null}
    </>
  );
}

export function CheckPart(p: MoneyCtx) {
  const { f, seconds, name, busy, run, goTo, api, me, entityId } = p;
  const t = useT();
  const a = f.account.waiting;
  if (!a) {
    return (
      <>
        {f.account.current ? <Done>{t('tower.pm.second.done', { date: stampDay(f.account.current.confirmedAt ?? ''), bank: f.account.current.bankName, ends: f.account.current.ends })}</Done> : <NotYet said={t('tower.pm.check.first')} go={t('tower.pm.given')} onGo={() => goTo('given')} />}
        <OnFoot onBack={() => goTo('given')} onNext={() => goTo('second')} />
      </>
    );
  }
  if (a.firstBy) {
    return (
      <>
        <Done>{t('tower.pm.check.done', { by: a.firstBy, date: stamp(a.firstAt ?? '') })}</Done>
        <OnFoot onBack={() => goTo('given')} onNext={() => goTo('second')} primary />
      </>
    );
  }
  return (
    <>
      <p>{t(f.account.current ? 'tower.pacc.checkOther' : 'tower.pm.check.lede', { company: name })}</p>
      <Look {...p} a={a} call>
        {(ready, no) => (
          <>
            {seconds && !seconds.account.length ? <Seconds names={seconds.account} /> : null}
            <BeforeItHappens
              said={{
                what: t('tower.pm.check.b.what'),
                who: t('tower.pm.b.company', { company: name }),
                when: t('tower.zp.now'),
                told: seconds?.account.length ? t('tower.pm.check.b.told', { names: someOf(t, seconds.account) }) : t('tower.pm.check.b.toldAny'),
                undo: t('tower.pm.check.b.undo'),
              }}
            >
              <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || !ready} onClick={() => void run('right', () => api.decidePartnerAccount(entityId, { accountId: a.accountId, right: true, ...(me ? { by: me } : {}) }), t('tower.pm.check.said')).then((ok) => ok && goTo('second'))}>
                {t('tower.pacc.right')}
              </button>
              {no}
            </BeforeItHappens>
          </>
        )}
      </Look>
      <OnFoot onBack={() => goTo('given')} />
    </>
  );
}

export function SecondPart(p: MoneyCtx) {
  const { f, seconds, name, busy, run, goTo, api, me, entityId } = p;
  const t = useT();
  const { waiting: a, current } = f.account;
  const foot = <OnFoot onBack={() => goTo('check')} onNext={() => goTo('counters')} primary={Boolean(!a && current)} />;
  if (!a) {
    return (
      <>
        {current ? <Done>{t('tower.pm.second.done', { date: stampDay(current.confirmedAt ?? ''), bank: current.bankName, ends: current.ends })}</Done> : <NotYet said={t('tower.pm.check.first')} go={t('tower.pm.given')} onGo={() => goTo('given')} />}
        {foot}
      </>
    );
  }
  if (!a.firstBy) {
    return (
      <>
        <NotYet said={t('tower.pm.second.first')} go={t('tower.pm.check')} onGo={() => goTo('check')} />
        {foot}
      </>
    );
  }
  if (a.firstMine || a.bothContacts) {
    return (
      <>
        <p>{a.firstMine ? t('tower.pm.second.mine') : t('tower.pm.second.contacts', { who: a.firstBy, company: name })}</p>
        <Seconds names={seconds?.account ?? null} />
        <AccountFacts a={a} legalName={f.account.legalName} t={t} />
        {foot}
      </>
    );
  }
  return (
    <>
      <p>{t('tower.pm.second.lede', { by: a.firstBy, date: stamp(a.firstAt ?? '') })}</p>
      <Look {...p} a={a} call={false}>
        {(ready, no) => (
          <BeforeItHappens
            said={{
              what: `${t('tower.pm.second.b.what', { company: name })}${current ? ` ${t('tower.pm.second.b.instead', { bank: current.bankName, ends: current.ends })}` : ''}`,
              who: t('tower.pm.b.company', { company: name }),
              when: t('tower.zp.now'),
              told: t('tower.pm.b.people', { company: name }),
              undo: t('tower.pm.second.b.undo'),
            }}
          >
            <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || !ready} onClick={() => void run('confirm', () => api.decidePartnerAccount(entityId, { accountId: a.accountId, right: true, ...(me ? { by: me } : {}) }), t('tower.pm.second.said'))}>
              {t('tower.pacc.confirm')}
            </button>
            {no}
          </BeforeItHappens>
        )}
      </Look>
      {foot}
    </>
  );
}
