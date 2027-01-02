import { useEffect, useRef, useState } from 'preact/hooks';
import type { components, Result } from '../../../lib/sbg';
import { useT, type MessageKey } from '../../../shared/i18n';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { BeforeItHappens, Choice, GuidedSteps, Lookup, type GuidedStep } from '../GuidedSteps';
import { Facts } from '../Queue';
import { stamp, stampDay } from '../stamp';
import type { TowerActions, TowerState } from '../useTowerApp';
import { CallIt, Say } from './CallParts';
import { OnFoot } from './countryStepCtx';

/**
 * 2027-01-02 — A NEW CODE TO COLLECT A PARCEL, STEP BY STEP, in place of one press that put the code on our screen to be read out to whoever called.
 * The code goes to whom it belongs: to whoever reads it by themselves, and then nobody here sees it; or on the phone, to whoever answers on the
 * number on the parcel and knows what we hold beside the question. The server asks the same (release-code.service.ts): the call by the same one of
 * us, the right answer, and within the half hour.
 */
type Desk = components['schemas']['ReleaseCodeDesk'];
type Given = components['schemas']['ReleaseCodeGiven'];
type Side = Desk['call'][number];
type CallSaid = 'noAnswer' | 'notInUse' | 'another' | 'theirs';
type Part = 'who' | 'call' | 'give';

const PARTS: Record<Part, MessageKey> = { who: 'tower.rc.p.who', call: 'tower.rc.p.call', give: 'tower.rc.p.give' };
const CALLS: ReadonlyArray<[CallSaid, MessageKey, MessageKey]> = [
  ['theirs', 'tower.rc.called.theirs', 'tower.rc.called.theirs.is'],
  ['another', 'tower.rc.called.another', 'tower.rc.called.another.is'],
  ['noAnswer', 'tower.mv.called.noAnswer', 'tower.mv.called.noAnswer.is'],
  ['notInUse', 'tower.mv.called.notInUse', 'tower.mv.called.notInUse.is'],
];
/** What is said and asked: to whoever it is for, to whoever sent it, and to whoever ordered it in a chat. */
const SAYS: Record<Side | 'buyer', MessageKey[]> = {
  receiver: ['tower.mv.say.hello', 'tower.rc.say.receiver', 'tower.rc.say.receiverQ'],
  sender: ['tower.mv.say.hello', 'tower.rc.say.sender', 'tower.rc.say.senderQ'],
  buyer: ['tower.mv.say.hello', 'tower.rc.say.buyer', 'tower.rc.say.buyerQ'],
};

/** What we hold, for the question that was asked of them and no more. */
export function heldRows(held: Desk['held'], side: Side): Array<[MessageKey, string]> {
  const rows: Array<[MessageKey, string | undefined]> = held.ordered
    ? [['tower.rc.h.ordered', held.ordered], ['tower.sale.seller', held.seller]]
    : [
        ['tower.rc.h.shop', [held.fromShop, held.fromPlace].filter(Boolean).join(' · ') || undefined],
        side === 'sender' ? ['tower.rc.h.day', held.handedInAt ? stampDay(held.handedInAt) : undefined] : ['tower.rc.h.sender', held.senderName],
      ];
  return rows.filter((r): r is [MessageKey, string] => Boolean(r[1]));
}

export function CodeSteps({ state, actions, parcelId, onLeave }: { state: TowerState; actions: TowerActions; parcelId: string; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const me = state.who?.name;
  const by = me ? { by: me } : {};
  const [desk, setDesk] = useState<Desk | null>(null);
  const [at, setAt] = useState<Part>('who');
  const [way, setWay] = useState<'send' | 'call' | undefined>();
  const [side, setSide] = useState<Side | undefined>();
  const [opened, setOpened] = useState(false);
  const [callSaid, setCallSaid] = useState<CallSaid | undefined>();
  const [same, setSame] = useState<boolean | undefined>();
  const [given, setGiven] = useState<Given | null>(null);
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    void client?.api.releaseCode(parcelId, me).then((r) => {
      if (!live.current) return;
      if (r.error) return setError(refusalSentence(r.error));
      if (!r.data) return;
      setDesk(r.data);
      setSide(r.data.call[0]);
    });
    return () => {
      live.current = false;
    };
  }, [parcelId, Boolean(client)]);

  const goTo = (to: Part) => {
    setError(null);
    setAt(to);
  };
  const ask = async <T,>(write: () => Promise<unknown>, then: (data: T) => void) => {
    setBusy(true);
    setError(null);
    const r = (await write()) as Result<T>;
    if (!live.current) return;
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    if (r.data) then(r.data);
  };
  const callAt = (s: Side) => {
    setSide(s);
    setOpened(false);
    setCallSaid(undefined);
    setSame(undefined);
  };

  // Nobody reads it by themselves: the phone is the one way there is, and is not asked about.
  const on = desk && !desk.readers.length ? 'call' : way;
  const none = Boolean(desk && (desk.notNow || desk.heldUntil || (!desk.readers.length && !desk.call.length)));
  const done = given !== null && (!given.code || read);
  const list: Array<GuidedStep<Part>> = (['who', 'call', 'give'] as const).map((key) => ({
    key,
    name: t(PARTS[key]),
    state: given ? (key === 'call' && on === 'send' ? 'skip' : 'done') : key === at ? 'now' : key === 'call' && on === 'send' ? 'skip' : (key === 'who' && at !== 'who') || (key === 'call' && at === 'give') ? 'done' : 'todo',
    open: !given && (key === 'who' || (key === 'call' && on === 'call' && !none && at !== 'who') || key === at),
  }));
  const lookup = at === 'call' ? 'codeCall' : 'codeWho';

  return (
    <GuidedSteps title={t('tower.rc.title', { id: parcelId })} steps={list} at={at} onAt={goTo} onLeave={onLeave} lookup={given ? null : <Lookup of={lookup} />}>
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {!desk ? (
        error ? null : <p class="cons__empty">{t('tower.imports.loading')}</p>
      ) : given ? (
        given.code && !read ? (
          <div class="twr-reveal" data-new-code>
            <p class="twr-clear__t">{t('tower.rc.read')}</p>
            <Say lines={['tower.rc.read.say']} />
            <p class="twr-reveal__creds">
              <span class="ctbl__mono twr-reveal__pw twr-reveal__say" dir="ltr">
                {given.code}
              </span>
            </p>
            <Say end lines={['tower.rc.read.counter']} />
            <p class="twr-clear__b">{t('tower.rc.read.note')}</p>
            <button type="button" class="cbtn cbtn--primary" onClick={() => setRead(true)}>
              {t('tower.rc.read.done')}
            </button>
          </div>
        ) : done ? (
          <>
            <p class="twr-done" role="status">
              <Icon name="check" size={16} />
              {t(given.code ? 'tower.rc.done.read' : 'tower.rc.done.sent')}
            </p>
            {given.code ? null : <Tell title="tower.rc.no.tell" lines={given.sentTo.map((r) => `tower.rc.tell.${r}` as const)} />}
            <div>
              <button type="button" class="cbtn cbtn--primary" onClick={onLeave}>
                {t('common.done')}
              </button>
            </div>
          </>
        ) : null
      ) : at === 'who' ? (
        <>
          <Facts
            rows={[
              [t('tower.rc.f.at'), desk.atShop ? <bdi>{desk.atShop}</bdi> : null],
              [t('tower.rc.f.code'), desk.closedAt ? t('tower.rc.f.since', { when: stamp(desk.closedAt) }) : desk.notNow ? null : t('tower.rc.f.works')],
            ]}
          />
          {desk.notNow ? (
            <p>{t(`tower.rc.not.${desk.notNow}`)}</p>
          ) : desk.heldUntil ? (
            <p>{t('tower.rc.held', { when: stamp(desk.heldUntil) })}</p>
          ) : desk.readers.length ? (
            <>
              <p>{t('tower.rc.who.some')}</p>
              <ul class="twr-found__said">
                {desk.readers.map((r) => (
                  <li key={r}>{t(`tower.rc.r.${r}`)}</li>
                ))}
              </ul>
              {desk.call.length ? (
                <>
                  <p class="cfield__label" id="rc-way">
                    {t('tower.rc.way.q')}
                  </p>
                  <div class="twr-choices" role="radiogroup" aria-labelledby="rc-way">
                    <Choice on={way === 'send'} name={t('tower.rc.way.send')} is={t('tower.rc.way.send.is')} onPick={() => setWay('send')} />
                    <Choice on={way === 'call'} name={t('tower.rc.way.call')} is={t('tower.rc.way.call.is')} onPick={() => setWay('call')} />
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <p>{t(desk.call.length ? 'tower.rc.who.none' : 'tower.rc.nobody')}</p>
          )}
          {none ? null : (
            <OnFoot
              onNext={() => {
                const to = desk.readers.length && !desk.call.length ? 'send' : on!;
                setWay(to);
                goTo(to === 'send' ? 'give' : 'call');
              }}
              primary
              disabled={Boolean(desk.readers.length && desk.call.length) && !way}
            />
          )}
        </>
      ) : at === 'call' && side ? (
        <CallPart
          desk={desk}
          side={side}
          onSide={callAt}
          opened={opened}
          onOpened={() => setOpened(true)}
          said={callSaid}
          onSaid={(s) => {
            setCallSaid(s);
            setSame(undefined);
          }}
          same={same}
          onSame={setSame}
          busy={busy}
          reach={() => client?.api.reachForCode(parcelId, side, me)}
          onBack={() => goTo('who')}
          onNext={() =>
            void ask<Desk>(
              () => client!.api.codeCalled(parcelId, { side, said: 'theirs', right: true, ...by }),
              (d) => {
                setDesk(d);
                if (d.mayRead) goTo('give');
              },
            )
          }
        />
      ) : (
        <>
          <BeforeItHappens
            said={{
              what: t(on === 'send' ? 'tower.rc.b.send' : 'tower.rc.b.read'),
              who: t('tower.jn.b.one'),
              when: `${t('tower.zp.now')}.`,
              told: t('tower.rc.b.told'),
              undo: t('tower.rc.b.undo'),
            }}
          >
            <button
              type="button"
              class="cbtn cbtn--primary"
              disabled={busy}
              onClick={() => void ask<Given>(() => client!.api.giveCode(parcelId, { ...(on === 'call' ? { onThePhone: true } : {}), ...by }), setGiven)}
            >
              {t(on === 'send' ? 'tower.rc.do.send' : 'tower.rc.do.read')}
            </button>
          </BeforeItHappens>
          <OnFoot onBack={() => goTo(on === 'send' ? 'who' : 'call')} />
        </>
      )}
    </GuidedSteps>
  );
}

/** What to say to whoever asked us, where that is somebody else than the one we called. */
function Tell({ title, lines }: { title: MessageKey; lines: MessageKey[] }) {
  const t = useT();
  return (
    <section class="twr-say" data-say="tell">
      <p class="cfield__label">{t(title)}</p>
      <ol>
        {lines.map((k) => (
          <li key={k}>{t(k)}</li>
        ))}
      </ol>
    </section>
  );
}

interface CallProps {
  desk: Desk;
  side: Side;
  onSide: (side: Side) => void;
  opened: boolean;
  onOpened: () => void;
  said: CallSaid | undefined;
  onSaid: (said: CallSaid) => void;
  same: boolean | undefined;
  onSame: (same: boolean) => void;
  busy: boolean;
  reach: () => Promise<unknown> | undefined;
  onBack: () => void;
  onNext: () => void;
}

/** The number on the parcel, what to say on it, and what came of it. What we hold shows once they say that the parcel is theirs, and not before. */
function CallPart({ desk, side, onSide, opened, onOpened, said, onSaid, same, onSame, busy, reach, onBack, onNext }: CallProps) {
  const t = useT();
  const other = desk.call.find((s) => s !== side);
  const no = (said && said !== 'theirs') || (said === 'theirs' && same === false);
  return (
    <>
      <p>{t('tower.rc.call.lede')}</p>
      {other ? (
        <>
          <p class="cfield__label" id="rc-side">
            {t('tower.rc.side.q')}
          </p>
          <div class="twr-choices" role="radiogroup" aria-labelledby="rc-side">
            {desk.call.map((s) => (
              <Choice key={s} on={side === s} name={t(`tower.rc.side.${s}`)} is={t(`tower.rc.side.${s}.is`)} onPick={() => (s === side ? undefined : onSide(s))} />
            ))}
          </div>
        </>
      ) : null}
      <Say lines={SAYS[desk.held.ordered ? 'buyer' : side]} />
      <p class="chint">{t('tower.rc.say.not')}</p>
      <CallIt key={side} mark={side} label={`tower.rc.call.${side}`} reach={reach} onOpened={onOpened} />
      {opened ? (
        <>
          <p class="cfield__label" id="rc-called">
            {t('tower.mv.old.q')}
          </p>
          <div class="twr-choices" role="radiogroup" aria-labelledby="rc-called">
            {CALLS.map(([key, name, is]) => (
              <Choice key={key} on={said === key} name={t(name)} is={t(is)} onPick={() => onSaid(key)} />
            ))}
          </div>
        </>
      ) : null}
      {said === 'theirs' ? (
        <section class="twr-before" data-held>
          <p class="twr-clear__t">{t('tower.mv.held')}</p>
          <Facts rows={heldRows(desk.held, side).map(([k, v]) => [t(k), <bdi>{v}</bdi>] as const)} />
          <div class="twr-choices" role="radiogroup" aria-label={t('tower.mv.held')}>
            <Choice on={same === true} name={t('tower.mv.same')} is={t('tower.rc.same.is')} onPick={() => onSame(true)} />
            <Choice on={same === false} name={t('tower.mv.other')} is={t('tower.rc.other.is')} onPick={() => onSame(false)} />
          </div>
        </section>
      ) : null}
      {no ? (
        <>
          <p class="cerr" role="status">
            {t('tower.rc.no')}
          </p>
          {other ? (
            <div>
              <button type="button" class="cbtn cbtn--ghost" onClick={() => onSide(other)}>
                {t(`tower.rc.call.${other}`)}
              </button>
            </div>
          ) : null}
          <Tell title="tower.rc.no.tell" lines={['tower.rc.no.say']} />
        </>
      ) : opened && (!said || same === undefined) ? (
        <p class="chint">{t(said ? 'tower.rc.wants.right' : 'tower.rc.wants.called')}</p>
      ) : null}
      <OnFoot onBack={onBack} onNext={no ? undefined : onNext} primary disabled={busy || !(said === 'theirs' && same)} />
    </>
  );
}
