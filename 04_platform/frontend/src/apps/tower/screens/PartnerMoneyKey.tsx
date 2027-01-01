import { useState } from 'preact/hooks';
import { useT, type MessageKey } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { BeforeItHappens, Choice, Lookup } from '../GuidedSteps';
import { collectWorks, keptKey, nextPayout, ownTrips, waitingKey, type KeyFacts } from '../partnerMoneySteps';
import { stamp, stampDay } from '../stamp';
import { Done, Seconds, TheirPart, someOf } from './PartnerMoneyAccount';
import type { MoneyCtx } from './PartnerMoneySteps';
import { CollectLine, PROVIDER } from './PartnerPaymentFold';
import { Fact, NotYet, OnFoot } from './countryStepCtx';

/** Steps 4 to 7 of a partner's money (PartnerMoneySteps.tsx): what its counters take, the key it pays with, real money, and our fee. */

/** Why a step on payments is not needed: it sells its own trips, or no provider works with us in its country — and what that means there. */
function NoPayments({ f, name, country }: Pick<MoneyCtx, 'f' | 'name' | 'country'>) {
  const t = useT();
  if (ownTrips(f)) return <p>{t('tower.pm.trips', { company: name })}</p>;
  return (
    <>
      <p>{t('tower.pm.noProvider', { country })}</p>
      <p>{t(f.pay.testCounts ? 'tower.pm.noProvider.test' : 'tower.pm.noProvider.open')}</p>
    </>
  );
}

export function CountersPart(p: MoneyCtx) {
  const { f, read, name, joined, goTo, leaveTo } = p;
  const t = useT();
  const { pay } = f;
  const foot = (primary: boolean) => <OnFoot onBack={() => goTo('second')} onNext={() => goTo('key')} primary={primary} />;
  if (ownTrips(f) || !pay.collectProvider) {
    return (
      <>
        <NoPayments {...p} />
        {foot(true)}
      </>
    );
  }
  const provider = t(PROVIDER[pay.collectProvider]);
  const works = collectWorks(pay);
  const off = Boolean(pay.collect?.off);
  return (
    <>
      <p>{t('tower.pm.counters.lede', { provider, company: name })}</p>
      {off ? <p>{t('tower.pm.counters.off', { provider })}</p> : null}
      {off ? null : works ? <Done>{t('tower.partner.pay.collectOn', { name: pay.collect?.organizationName ?? provider, by: pay.collect?.connectedBy ?? '', at: stamp(pay.collect?.connectedAt ?? '') })}</Done> : <CollectLine read={read} t={t} bare />}
      {pay.collect?.needsRegistration ? <NotYet said={t('tower.partner.pay.collectNeedsReg')} go={t('tower.nav.company')} onGo={() => leaveTo('company')} /> : null}
      {off || works || pay.collect?.needsRegistration ? null : <TheirPart joined={joined} name={name} leaveTo={leaveTo} lines={[t('tower.pm.counters.1'), t('tower.pm.counters.2', { provider })]} />}
      {foot(works)}
    </>
  );
}

const SAME: Record<NonNullable<KeyFacts['opensSame']>, { key: MessageKey; tone: CtagTone }> = {
  yes: { key: 'tower.pm.opens.yes', tone: 'ok' },
  no: { key: 'tower.pm.opens.no', tone: 'warn' },
  unknown: { key: 'tower.pm.opens.unknown', tone: 'quiet' },
};

/** One key, never the key itself: its last four, who put it in, and which account it opens as its provider says. */
function KeyLines({ k, title }: { k: KeyFacts; title: string }) {
  const t = useT();
  const same = SAME[k.opensSame ?? 'unknown'];
  return (
    <dl class="cons__facts">
      <Fact k={title}>{t('tower.pm.key.ends', { ends: k.ends })}</Fact>
      <Fact k={t('tower.pm.key.by')}>{t(k.from === 'partner' ? 'tower.pm.key.byPartner' : 'tower.sells.byAt', { by: k.by, at: stamp(k.at) })}</Fact>
      <Fact k={t('tower.pm.opens')}>
        {k.opensHolder ? <bdi>{k.opensHolder}</bdi> : null}
        {k.opensHolder && k.opensEnds ? ', ' : null}
        {k.opensEnds ? t('tower.pm.key.ends', { ends: k.opensEnds }) : null} <span class={ctag(same.tone)}>{t(same.key)}</span>
      </Fact>
    </dl>
  );
}

/** The key taken away, at once and by one alone: what stops with it is said before. */
function TakeAway({ next, ...p }: MoneyCtx & { next?: boolean }) {
  const { f, name, busy, run, api, entityId } = p;
  const t = useT();
  const [asked, setAsked] = useState(false);
  if (!asked) {
    return (
      <div>
        <button type="button" class="cbtn cbtn--ghost" onClick={() => setAsked(true)}>
          {t(next ? 'tower.pm.key.takeNext' : 'tower.pm.key.take')}
        </button>
      </div>
    );
  }
  const pays = Boolean(f.pay.liveBy) && !next;
  return (
    <BeforeItHappens
      said={{
        what: t(pays ? 'tower.pm.take.b.what' : 'tower.pm.take.b.whatIdle', { company: name }),
        who: pays ? t('tower.pm.b.hands', { company: name }) : t('tower.pm.b.company', { company: name }),
        when: t('tower.zp.now'),
        told: t('tower.pm.b.peopleMail', { company: name }),
        undo: t('tower.pm.take.b.undo'),
      }}
    >
      <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void run('take', () => api.takePartnerPayoutKey(entityId, next), t(next && f.pay.liveBy ? 'tower.pm.key.takenNext' : 'tower.pm.key.taken')).then(() => setAsked(false))}>
        {t(next ? 'tower.pm.key.takeNext' : 'tower.pm.key.take')}
      </button>
      <button type="button" class="cbtn cbtn--ghost" onClick={() => setAsked(false)}>
        {t('common.cancel')}
      </button>
    </BeforeItHappens>
  );
}

/**
 * The key put in: best by the partner's own people in their own app, so that it never travels by email or chat; else here, with a plain choice
 * between trying and paying. Before, "a test key" was a tick already set, and a live key kept as a test one paid nobody.
 */
function PutKeyIn(p: MoneyCtx) {
  const { f, joined, name, seconds, busy, run, goTo, leaveTo, api, entityId } = p;
  const t = useT();
  const { pay } = f;
  const provider = t(PROVIDER[pay.payoutProvider!]);
  const [who, setWho] = useState<'partner' | 'us' | null>(null);
  const [kind, setKind] = useState<'live' | 'test' | null>(pay.liveBy ? 'live' : null);
  const [key, setKey] = useState('');
  const ready = /^\S{16,400}$/.test(key.trim());
  const live = kind === 'live';
  return (
    <>
      <p>{t('tower.pm.key.who')}</p>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.pm.key.who')}>
        <Choice on={who === 'partner'} name={t('tower.pm.key.them')} is={t('tower.pm.key.them.is')} onPick={() => setWho('partner')} />
        <Choice on={who === 'us'} name={t('tower.pm.key.us')} is={t('tower.pm.key.us.is')} onPick={() => setWho('us')} />
      </div>
      {who === 'partner' ? (
        <>
          <TheirPart joined={joined} name={name} leaveTo={leaveTo} lines={[t('tower.pm.key.1', { provider }), t('tower.pm.key.2'), t('tower.pm.key.3')]} />
          <p class="chint">{t('tower.pm.key.waits')}</p>
        </>
      ) : null}
      {who === 'us' ? (
        <>
          {pay.liveBy ? null : (
            <>
              <p>
                {t('tower.pm.key.which')} <Lookup of="testKey" />
              </p>
              <div class="twr-choices" role="radiogroup" aria-label={t('tower.pm.key.which')}>
                <Choice on={live} name={t('tower.pm.key.live')} is={t('tower.pm.key.live.is')} onPick={() => setKind('live')} />
                <Choice on={kind === 'test'} name={t('tower.pm.key.test')} is={t('tower.pm.key.test.is')} onPick={() => setKind('test')} />
              </div>
            </>
          )}
          {kind ? (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.partner.pay.keyLabel', { provider })}</span>
                <input id="pm-key" class="cinput" type="password" autoComplete="off" spellcheck={false} value={key} onInput={(e) => setKey(e.currentTarget.value)} />
              </label>
              <p class="chint">{t('tower.pm.key.never')}</p>
              {live && seconds && !seconds.key.length ? <Seconds names={seconds.key} /> : null}
              <BeforeItHappens
                said={{
                  what: `${t(live ? 'tower.pm.key.b.live' : 'tower.pm.key.b.test', { provider })}${pay.liveBy ? ` ${t('tower.pm.key.b.beside')}` : ''}`,
                  who: t('tower.pm.b.hands', { company: name }),
                  when: t('tower.pm.key.b.when', { provider }),
                  told: `${t('tower.pm.b.peopleMail', { company: name })}${live && seconds?.key.length ? ` ${t('tower.pm.key.b.toldUs', { names: someOf(t, seconds.key) })}` : ''}`,
                  undo: t('tower.pm.key.b.undo', { company: name }),
                }}
              >
                <button
                  type="button"
                  class="cbtn cbtn--primary"
                  disabled={busy !== null || !ready}
                  onClick={() =>
                    void run('key', () => api.setPartnerPayoutKey(entityId, key.trim(), !live), t(live ? 'tower.pm.key.said' : 'tower.pm.key.saidTest')).then((ok) => {
                      // A key that was refused is taken off the screen too: it is put in again, never left standing.
                      setKey('');
                      if (!ok) return;
                      // Kept: the form closes, so that nobody thinks the same key is asked for again.
                      setWho(null);
                      setKind(null);
                      if (live) goTo('live');
                    })
                  }
                >
                  {t('tower.partner.pay.keySave')}
                </button>
              </BeforeItHappens>
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}

export function KeyPart(p: MoneyCtx) {
  const { f, goTo } = p;
  const t = useT();
  const { pay } = f;
  const [another, setAnother] = useState(false);
  const back = () => goTo('counters');
  if (ownTrips(f) || !pay.payoutProvider) {
    return (
      <>
        <NoPayments {...p} />
        <OnFoot onBack={back} onNext={() => goTo('fee')} primary />
      </>
    );
  }
  const kept = keptKey(pay);
  if (!kept) {
    return (
      <>
        <p>{t('tower.pm.key.lede', { company: p.name })}</p>
        <PutKeyIn {...p} />
        <OnFoot onBack={back} />
      </>
    );
  }
  return (
    <>
      {pay.keyTest ? <p>{t('tower.pm.key.isTest')}</p> : <Done>{t(pay.liveBy ? 'tower.pm.key.inUse' : 'tower.pm.key.in')}</Done>}
      <KeyLines k={kept} title={t(pay.keyTest ? 'tower.pm.key.test' : 'tower.pm.key.live')} />
      {pay.next ? (
        <>
          <p>{t('tower.pm.key.nextWaits')}</p>
          <KeyLines k={pay.next} title={t('tower.pm.key.newer')} />
          <TakeAway {...p} next />
        </>
      ) : null}
      {another || pay.keyTest ? (
        <PutKeyIn {...p} />
      ) : (
        <div>
          <button type="button" class="cbtn cbtn--ghost" onClick={() => setAnother(true)}>
            {t('tower.pm.key.another')}
          </button>
        </div>
      )}
      <TakeAway {...p} />
      <OnFoot onBack={back} onNext={pay.keyTest ? undefined : () => goTo('live')} primary />
    </>
  );
}

/** Real money: the second person looks at which account the key opens, and at whether there is enough in it, before anybody is paid from it. */
export function LivePart(p: MoneyCtx) {
  const { f, payouts, seconds, name, busy, run, goTo, api, entityId } = p;
  const t = useT();
  const [meant, setMeant] = useState(false);
  const { pay } = f;
  const k = waitingKey(pay);
  const foot = (primary: boolean) => <OnFoot onBack={() => goTo('key')} onNext={() => goTo('fee')} primary={primary} />;
  if (ownTrips(f) || !pay.payoutProvider) {
    return (
      <>
        <NoPayments {...p} />
        {foot(true)}
      </>
    );
  }
  if (!k) {
    return (
      <>
        {pay.liveBy ? (
          <>
            <Done>{t('tower.pm.live.done', { by: pay.liveBy, date: stampDay(pay.liveAt ?? '') })}</Done>
            <p>{t('tower.pm.live.daily', { company: name, at: stamp(nextPayout()) })}</p>
          </>
        ) : (
          <NotYet said={t(pay.keyTest ? 'tower.pm.live.test' : 'tower.pm.live.first')} go={t('tower.pm.key')} onGo={() => goTo('key')} />
        )}
        {foot(Boolean(pay.liveBy))}
      </>
    );
  }
  const other = k.opensSame === 'no';
  const waits = payouts?.waitingAmount ?? 0;
  const facts = (
    <>
      <KeyLines k={k} title={t(pay.next ? 'tower.pm.key.newer' : 'tower.pm.key.live')} />
      {other ? <p class="cerr">{t('tower.pm.live.other', { company: name })}</p> : null}
      {!f.account.current ? <NotYet said={t('tower.pm.live.noAccount')} go={t('tower.pm.given')} onGo={() => goTo('given')} /> : null}
    </>
  );
  if (k.mine) {
    return (
      <>
        <p>{t('tower.pm.live.mine')}</p>
        <Seconds names={seconds?.key ?? null} />
        {facts}
        {foot(false)}
      </>
    );
  }
  return (
    <>
      <p>{t('tower.pm.live.lede', { by: k.by, date: stamp(k.at) })}</p>
      {facts}
      {other ? (
        <label class="checkline">
          <input id="pm-meant" type="checkbox" checked={meant} onChange={(e) => setMeant(e.currentTarget.checked)} />
          <span>{t('tower.pm.tick.meant', { company: name })}</span>
        </label>
      ) : null}
      {/* What the account of this very key holds, as the provider answers it now. No answer: it may have been withdrawn there. */}
      {pay.waitingHolds != null ? (
        <p>{t(!waits ? 'tower.pm.live.nothing' : waits > pay.waitingHolds ? 'tower.pm.live.short' : 'tower.pm.live.holds', { held: cash(pay.waitingHolds, pay.currency), waits: cash(waits, pay.currency) })}</p>
      ) : (
        <p class="cerr">{t('tower.pm.live.silent', { provider: t(PROVIDER[pay.payoutProvider]) })}</p>
      )}
      <BeforeItHappens
        said={{
          what: `${t('tower.pm.live.b.what', { company: name })}${pay.next ? ` ${t('tower.pm.live.b.instead')}` : ''}`,
          who: t('tower.pm.live.b.who', { n: payouts?.waiting ?? 0 }),
          when: t('tower.pm.live.b.when', { at: stamp(nextPayout()) }),
          told: t('tower.pm.b.people', { company: name }),
          undo: t('tower.pm.live.b.undo'),
        }}
      >
        <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || (other && !meant)} onClick={() => void run('live', () => api.switchPartnerPayoutLive(entityId), t('tower.pm.live.said'))}>
          {t('tower.pm.live.go')}
        </button>
      </BeforeItHappens>
      <TakeAway {...p} next={Boolean(pay.next)} />
      {foot(false)}
    </>
  );
}

export function FeePart(p: MoneyCtx) {
  const { f, name, busy, run, goTo, leaveTo, api, entityId } = p;
  const t = useT();
  const { pay } = f;
  const [pct, setPct] = useState('');
  const figure = Number(pct);
  const ready = pct.trim() !== '' && Number.isFinite(figure) && figure >= 0 && figure <= 50;
  return (
    <>
      {ownTrips(f) ? (
        <p>{t('tower.pm.fee.trips', { company: name })}</p>
      ) : (
        <>
          {pay.feePct != null ? <Done>{t('tower.partner.pay.feeNow', { pct: pay.feePct, by: pay.feeSetBy ?? '', at: stamp(pay.feeSetAt ?? '') })}</Done> : <p>{t('tower.partner.pay.feeLede')}</p>}
          <label class="cfield">
            <span class="cfield__label">{t(pay.feePct != null ? 'tower.pm.fee.other' : 'tower.partner.pay.feePct')}</span>
            <input id="pm-fee" class="cinput cinput--sm" type="number" inputMode="decimal" min={0} max={50} step="0.01" value={pct} onInput={(e) => setPct(e.currentTarget.value)} />
          </label>
          <BeforeItHappens
            said={{
              what: ready ? t('tower.pm.fee.b.what', { pct: figure, example: cash(Math.round(figure * 100) / 100, pay.currency), of: cash(100, pay.currency) }) : t('tower.pm.fee.b.empty'),
              who: t('tower.pm.b.company', { company: name }),
              when: t('tower.pm.fee.b.when'),
              told: t('tower.pm.fee.b.told', { company: name }),
              undo: t('tower.pm.fee.b.undo'),
            }}
          >
            <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || !ready} onClick={() => void run('fee', () => api.setPartnerFee(entityId, Math.round(figure * 100) / 100), t('tower.pm.fee.said')).then((ok) => ok && setPct(''))}>
              {t('tower.partner.pay.feeSave')}
            </button>
          </BeforeItHappens>
        </>
      )}
      {f.account.wanted === 'needed' || f.account.current ? <p>{t('tower.pm.weekly', { company: name })}</p> : null}
      <OnFoot onBack={() => goTo('live')} onNext={() => leaveTo('money')} next={t('tower.pm.toMoney')} primary={ownTrips(f) || pay.feePct != null} />
    </>
  );
}
