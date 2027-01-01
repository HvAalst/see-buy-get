import { useCallback, useEffect, useState } from 'preact/hooks';
import { narrow, type Result, type SbgError } from '../../../lib/sbg';
import { useT, type MessageKey } from '../../../shared/i18n';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { GuidedSteps, Lookup, StepsPanel, type LookupKey } from '../GuidedSteps';
import type { AccountStaffPage } from '../partnerAccounts';
import { MONEY_STEPS, moneyStepToOpen, moneySteps, waitsForMe, type MoneyFacts, type MoneyStep, type PayAccount } from '../partnerMoneySteps';
import { countryNameOf } from '../presence';
import type { Screen, TowerActions, TowerState } from '../useTowerApp';
import type { PartnerPayoutsView, PaymentAccountRead } from './PartnerPaymentFold';
import { CheckPart, GivenPart, SecondPart } from './PartnerMoneyAccount';
import { CountersPart, FeePart, KeyPart, LivePart } from './PartnerMoneyKey';

/**
 * 2027-01-01 — A PARTNER'S BANK ACCOUNT AND ITS PAYMENT KEY, STEP BY STEP (the owner: "After that continue with partner bank account and
 * payment key"). Seven steps that do the work, on one page: the account given, checked and confirmed; Mollie at its counters; the key its
 * shops and drivers are paid with; real money; and our fee. Opened from the partner's own page, from Money, or by the notice that something
 * waits; everything done already is read from the server (partnerMoneySteps.ts), so a colleague goes on where it stands.
 *
 * What walking it as the partner, as one of us and as the second found is held here: "It is right" could be pressed with the letter unopened;
 * two of us of whom one was its contact blocked each other; the key went by email; a test key was the choice nobody noticed; a key of another
 * company was taken; a new key stopped the payments at once; and nobody was told that a key waited.
 */
const NAMES: Record<MoneyStep, MessageKey> = { given: 'tower.pm.given', check: 'tower.pm.check', second: 'tower.pacc.state.second', counters: 'tower.partner.pay.collectTitle', key: 'tower.pm.key', live: 'tower.pm.live', fee: 'tower.partner.pay.feeTitle' };
const LOOKS: Partial<Record<MoneyStep, LookupKey>> = { given: 'account', check: 'letter', second: 'secondMoney', key: 'key', live: 'secondMoney' };

/** What every step is given: what the server has, and the ways to act and to move on. */
export interface MoneyCtx {
  f: MoneyFacts;
  read: PaymentAccountRead;
  payouts: PartnerPayoutsView | null;
  /** How many people of the partner can sign in to the Partner app; null where it could not be had. */
  joined: number | null;
  /** Who else of ours keeps the money there and can be the second person: for its account, and for its key. Null where it is not known. */
  seconds: { account: string[]; key: string[] } | null;
  name: string;
  country: string;
  busy: string | null;
  run: (key: string, write: () => Promise<Result<unknown>>, message?: string) => Promise<boolean>;
  fail: (said: string | null) => void;
  goTo: (key: MoneyStep) => void;
  leaveTo: (screen?: Screen) => void;
  api: NonNullable<ReturnType<TowerActions['client']>>['api'];
  me?: string;
  entityId: string;
}

type Api = MoneyCtx['api'];

interface Money {
  f: MoneyFacts;
  read: PaymentAccountRead;
  seconds: MoneyCtx['seconds'];
}
async function readMoney(api: Api, entityId: string): Promise<Money | { error: SbgError }> {
  const [bank, pay] = await Promise.all([api.partnerBank(entityId), api.partnerPaymentAccount(entityId)]);
  const refused = bank.error ?? pay.error;
  if (refused) return { error: refused as SbgError };
  const read = narrow<PaymentAccountRead>(pay.data)!;
  const account = narrow<{ account: PayAccount }>(pay.data)!.account;
  const page = bank.data as unknown as AccountStaffPage;
  const names = (all: typeof page.colleagues) => (all ?? []).map((p) => p.name);
  // Of the two who say that its account is right, one at least does not look after the partner.
  const first = page.account.waiting?.firstBy;
  const besideContact = page.readerIsContact && (!first || page.account.waiting?.firstMine || page.account.waiting?.bothContacts);
  return { read, f: { account: page.account, pay: account }, seconds: page.colleagues ? { account: names(besideContact ? page.colleagues.filter((p) => !p.contact) : page.colleagues), key: names(page.colleagues) } : null };
}

export function PartnerMoneySteps({ state, actions, entityId, openAt, onLeave }: { state: TowerState; actions: TowerActions; entityId: string; /** One step asked for; without it, the one that waits. */ openAt?: MoneyStep; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const company = (state.entities ?? []).find((e) => e.entityId === entityId);
  const name = company?.name ?? '';
  const code = company?.jurisdiction ?? '';
  const me = state.who?.name;

  const [money, setMoney] = useState<Money | null>(null);
  const [payouts, setPayouts] = useState<PartnerPayoutsView | null>(null);
  const [joined, setJoined] = useState<number | null>(null);
  const [at, setAt] = useState<MoneyStep | null>(openAt ?? null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client) return null;
    const r = await readMoney(client.api, entityId);
    if ('error' in r) {
      setError(refusalSentence(r.error));
      return null;
    }
    setMoney(r);
    return r;
  }, [client, entityId]);

  useEffect(() => {
    let live = true;
    void load().then((r) => {
      if (live && r) setAt((was) => was ?? moneyStepToOpen(moneySteps(r.f), r.f));
    });
    return () => {
      live = false;
    };
  }, [load]);

  // Beside the work itself: who can sign in there, and what waits to be paid. Said where it is known.
  useEffect(() => {
    if (!client) return undefined;
    let live = true;
    const { api } = client;
    void Promise.all([api.partnerMembers(entityId, { limit: 1, offset: 0 }), api.partnerPayouts(entityId)]).then(
      ([members, out]) => {
        if (!live) return;
        setJoined(members.error ? null : (narrow<{ joined?: number }>(members.data)?.joined ?? null));
        setPayouts(out.error ? null : (narrow<PartnerPayoutsView>(out.data) ?? null));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [client, entityId]);

  const run: MoneyCtx['run'] = async (key, write, message) => {
    setBusy(key);
    setError(null);
    setDone(null);
    const r = await write();
    // Read again after a refusal too: what stood in the way is often what somebody else did meanwhile.
    await load();
    setBusy(null);
    if (r.error) {
      setError(refusalSentence(r.error as SbgError));
      return false;
    }
    if (message) setDone(message);
    return true;
  };
  const goTo: MoneyCtx['goTo'] = (key) => {
    setError(null);
    setDone(null);
    setAt(key);
  };
  const leaveTo: MoneyCtx['leaveTo'] = (screen) => {
    onLeave();
    if (screen) void actions.enterCompany(entityId, screen);
  };

  const title = t('tower.pm.titleOf', { company: name });
  if (!money || !at || !client) {
    return (
      <>
        <header class="cons__head">
          <h1 class="cons__title">{title}</h1>
        </header>
        {error ? <p class="cerr">{error}</p> : <p class="cons__empty">{t('tower.queues.loading')}</p>}
      </>
    );
  }
  const ctx: MoneyCtx = { ...money, payouts, joined, name, country: countryNameOf(code, state.catalogue), busy, run, fail: setError, goTo, leaveTo, api: client.api, me, entityId };
  const draw = () => {
    if (at === 'given') return <GivenPart {...ctx} />;
    if (at === 'check') return <CheckPart key={ctx.f.account.waiting?.accountId} {...ctx} />;
    if (at === 'second') return <SecondPart key={ctx.f.account.waiting?.accountId} {...ctx} />;
    if (at === 'counters') return <CountersPart {...ctx} />;
    if (at === 'key') return <KeyPart {...ctx} />;
    if (at === 'live') return <LivePart {...ctx} />;
    return <FeePart {...ctx} />;
  };
  return (
    <GuidedSteps title={title} steps={moneySteps(money.f).map((s) => ({ ...s, open: true, name: t(NAMES[s.key]) }))} at={at} onAt={goTo} onLeave={() => leaveTo()} lookup={LOOKS[at] ? <Lookup of={LOOKS[at]!} /> : undefined}>
      {done ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {draw()}
    </GuidedSteps>
  );
}

/** The way into the steps: where it stands, and whose turn it is. Nothing for whoever does not keep the money there: the server says so. */
export function PartnerMoneyPanel({ api, entityId, again, onGo }: { api: Pick<Api, 'partnerBank' | 'partnerPaymentAccount'>; entityId: string; /** Read again when this changes. */ again?: unknown; onGo: () => void }) {
  const t = useT();
  const [f, setF] = useState<MoneyFacts | null>(null);
  useEffect(() => {
    let live = true;
    setF(null);
    void readMoney(api as Api, entityId).then(
      (r) => live && setF('error' in r ? null : r.f),
      () => undefined,
    );
    return () => {
      live = false;
    };
    // `api` is new at each draw.
  }, [entityId, again]);
  if (!f) return null;
  const steps = moneySteps(f);
  const key = moneyStepToOpen(steps, f);
  const row = steps.find((s) => s.key === key)!;
  const words = { at: MONEY_STEPS.indexOf(key) + 1, total: MONEY_STEPS.length, name: t(NAMES[key]) };
  const mine = waitsForMe(f) !== null;
  const over = !mine && row.state !== 'now' && row.state !== 'waits';
  const begun = Boolean(f.account.waiting || f.account.current || f.pay.keyEnds || f.pay.collect?.connected || f.pay.feePct != null);
  return (
    <StepsPanel
      title={t('tower.pm.title')}
      said={over ? t('tower.pm.said.done') : t(mine ? 'tower.pm.said.yours' : row.state === 'waits' ? 'tower.pm.said.waits' : 'tower.zp.said.next', words)}
      primary={mine || row.state === 'now'}
      go={t(over || (!mine && row.state === 'waits') ? 'tower.zp.look' : begun ? 'tower.zp.goOn' : 'tower.zp.begin')}
      onGo={onGo}
    />
  );
}
