import { useEffect, useRef, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { telOf } from '../../../shared/hubReach';
import { platformOf } from '../../../shared/install';
import { endedWords, idWords, isOpen, moveWarnings, roleLines, type MoveRow } from '../accountMoves';
import { BeforeItHappens, Choice, GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import {
  answersTo,
  cardSeen,
  cardSentNow,
  cardToSend,
  DIFFERS_WORDS,
  holderIn,
  isSecond,
  keepMove,
  moveSteps,
  MOVE_CALLS,
  MOVE_CARDS,
  MOVE_PARTS,
  onlyRefuse,
  openBefore,
  readMove,
  refusalWords,
  toCard,
  wantsIn,
  whatsAppOf,
  WHY_LEAST,
  WHY_MOST,
  type MoveChecks,
  type MoveDraft,
  type MoveFile,
  type MovePart,
  type MoveQuestion,
  type MoveWant,
  type OnlyRefuse,
} from '../moveSteps';
import { stamp, stampDay, stampDayUtc } from '../stamp';
import { doubtKey, doubtsInWords } from '../stopSteps';
import type { TowerActions, TowerState } from '../useTowerApp';
import { Fact, NotYet, OnFoot } from './countryStepCtx';
import { DocumentStrip, throughDoor } from './DocumentStrip';
import { namesSaid, Warn, YesNo } from './JoinSteps';
import { Found } from './StopDetail';

/**
 * 2027-01-02 — MOVING AN ACCOUNT TO ANOTHER NUMBER, STEP BY STEP, in place of one box of text and “I checked who is asking”: the old number is
 * called first, their card is held against the account, they are asked what only its holder knows, and a second person calls the new number and
 * asks something too before the account moves. The rules are in moveSteps.ts; what is found is kept by the server as it is found.
 *
 * THEIR FILE (the owner, the same day: "it should show these reference details ... I am missing the file of the person who is called"). What we hold
 * stands beside each thing that is asked, and all of it together behind “Their file” on every step: until then the answer was typed and the server
 * said right or wrong, and nothing on the screen said who was on the phone.
 */
const NAMES: Record<MovePart, MessageKey> = { asked: 'tower.mv.asked', old: 'tower.mv.old', card: 'tower.mv.card', knows: 'tower.mv.knows', decide: 'tower.mv.decide' };
const LOOKS: Partial<Record<MovePart, LookupKey>> = { old: 'moveOld', knows: 'moveKnows', decide: 'moveSecond' };
const WANTS: Record<MoveWant, MessageKey> = { call: 'tower.mv.wants.call', said: 'tower.mv.wants.said', seen: 'tower.mv.wants.seen', name: 'tower.jn.wants.name', number: 'tower.mv.wants.number', ask: 'tower.mv.wants.ask' };
/** Why there is one way left. Two of them are said by the account itself, above, as what speaks against it. */
const ONLY: Record<OnlyRefuse, MessageKey> = { noAccount: 'tower.moves.noAccount', pin: 'tower.mv.only.pin', hasOld: 'tower.mv.only.hasOld', wrong: 'tower.mv.only.wrong' };

interface Ctx {
  row: MoveRow;
  c: MoveChecks;
  d: MoveDraft;
  me: string;
  busy: boolean;
  actions: TowerActions;
  set: (over: Partial<MoveDraft>) => void;
  goTo: (part: MovePart) => void;
  act: (write: () => Promise<unknown>, then?: (row: MoveRow) => void) => Promise<void>;
  end: (said: string) => void;
  /** What we hold of the account; read when a step needs it or when it is opened, and then kept as long as these steps are on the screen. */
  file: MoveFile | null;
  fileBad: string | null;
  fileAgain: () => void;
}

export function MoveSteps({ state, actions, moveId, onLeave }: { state: TowerState; actions: TowerActions; moveId: string; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const me = state.who?.name ?? '';
  const [row, setRow] = useState<MoveRow | null>(null);
  const [at, setAt] = useState<MovePart>('asked');
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [file, setFile] = useState<MoveFile | null>(null);
  const [fileBad, setFileBad] = useState<string | null>(null);
  const [fileOpen, setFileOpen] = useState(false);
  const live = useRef(true);

  const read = async (): Promise<MoveRow | null> => {
    if (!client) return null;
    const r = (await client.api.accountMove(moveId)) as unknown as Result<MoveRow>;
    if (!live.current) return null;
    if (r.error || !r.data) {
      setError(refusalSentence(r.error ?? null));
      return null;
    }
    setRow(r.data);
    return r.data;
  };
  useEffect(() => {
    live.current = true;
    setRow(null);
    setFile(null);
    setFileBad(null);
    setError(null);
    void read().then((r) => {
      if (!r?.checks) return;
      const begun = r.checks.called || r.checks.card || r.checks.answers.length;
      setAt(r.state === 'checked' ? 'decide' : !begun ? 'asked' : onlyRefuse(r) ? 'decide' : (openBefore(readMove(me, moveId), r.checks) ?? 'decide'));
    });
    return () => {
      live.current = false;
    };
  }, [moveId, Boolean(client)]);

  const d = readMove(me, moveId);
  const set = (over: Partial<MoveDraft>) => {
    keepMove(me, moveId, { ...readMove(me, moveId), ...over });
    redraw((x) => x + 1);
  };
  const goTo = (to: MovePart) => {
    setError(null);
    setAt(to);
  };
  const act = async (write: () => Promise<unknown>, then?: (row: MoveRow) => void) => {
    setBusy(true);
    setError(null);
    const r = (await write()) as Result<MoveRow>;
    if (!live.current) return;
    setBusy(false);
    if (r.error || !r.data) {
      const said = refusalSentence(r.error ?? null);
      // What stood in the way may have ended it (its PIN was used since): what stands there is read again.
      await read();
      if (live.current) setError(said);
      return;
    }
    setRow(r.data);
    then?.(r.data);
  };
  const end = (said: string) => {
    keepMove(me, moveId, null);
    setDone(said);
    void actions.refresh();
  };

  const over = done !== null || Boolean(row && !isOpen(row));
  const list = row ? moveSteps(row, d, at, over) : [{ key: 'asked' as const, state: 'now' as const, open: false }];
  // Opening it is noted in their name: so not before there is something to hold against it, or before they ask for it.
  const hasFile = Boolean(!over && row?.checks && row.namesAccount);
  const needsFile = hasFile && (fileOpen || at === 'card' || at === 'knows' || (at === 'decide' && isSecond(row!, me)));
  useEffect(() => {
    if (!needsFile || file || fileBad || !client) return;
    void client.api.moveFile(moveId, me || undefined).then((r) => {
      if (!live.current) return;
      if (r.error || !r.data) setFileBad(refusalSentence(r.error ?? null));
      else setFile(r.data as unknown as MoveFile);
    });
  }, [needsFile, file, fileBad]);
  const ctx: Ctx | null = row?.checks ? { row, c: row.checks, d, me, busy, actions, set, goTo, act, end, file, fileBad, fileAgain: () => setFileBad(null) } : null;
  return (
    <GuidedSteps
      title={row ? t('tower.mv.titleOf', { ref: row.reference }) : t('tower.mv.title')}
      steps={list.map((x) => ({ ...x, name: t(x.key === 'decide' && row?.state === 'checked' ? 'tower.jn.second' : NAMES[x.key]) }))}
      at={over ? 'decide' : at}
      onAt={goTo}
      onLeave={onLeave}
      lookup={
        <>
          {LOOKS[at] && !over ? <Lookup of={LOOKS[at]!} /> : null}
          {hasFile ? (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm twr-steps__aside" aria-expanded={fileOpen} onClick={() => setFileOpen(!fileOpen)}>
              <Icon name="badge" size={16} />
              {t(fileOpen ? 'tower.mv.file.close' : 'tower.mv.file')}
            </button>
          ) : null}
        </>
      }
    >
      {fileOpen && hasFile && ctx ? <TheirFile {...ctx} /> : null}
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
      {over ? (
        <>
          {done || !row ? null : <p>{endedWords(row, t, stamp)}</p>}
          <div>
            <button type="button" class="cbtn cbtn--primary" onClick={onLeave}>
              {t('common.done')}
            </button>
          </div>
        </>
      ) : !ctx ? (
        error ? null : <p class="cons__empty">{t('tower.imports.loading')}</p>
      ) : at === 'asked' ? (
        <AskedPart {...ctx} />
      ) : at === 'old' ? (
        <OldPart {...ctx} />
      ) : at === 'card' ? (
        <CardPart {...ctx} />
      ) : at === 'knows' ? (
        <KnowsPart {...ctx} />
      ) : row!.state === 'checked' ? (
        <SecondPart {...ctx} />
      ) : (
        <DecidePart {...ctx} />
      )}
    </GuidedSteps>
  );
}

/* --------------------------------------------------------------------------------------------- the same pieces -- */

/**
 * WHAT TO SAY (the owner, 2027-01-02: "on the phone call we put instructions what to ask for and that a second member of staff will call and ask
 * a similar question"). The sentences themselves, in the order of the call. None gives the name of whoever calls, none says whether an answer
 * was right, and the one about a colleague is said whatever came out: a difference would tell somebody who is after the account how far they got.
 */
function Say({ lines, end }: { lines: MessageKey[]; end?: boolean }) {
  const t = useT();
  return (
    <section class="twr-say" data-say={end ? 'end' : 'start'}>
      <p class="cfield__label">{t(end ? 'tower.mv.say.end' : 'tower.mv.say.title')}</p>
      <ol>
        {lines.map((k) => (
          <li key={k}>{t(k)}</li>
        ))}
      </ol>
    </section>
  );
}

/** What we hold for one thing that can be asked, one line each. */
function heldFor(q: MoveQuestion, f: MoveFile, t: Translate): string[] {
  if (q === 'email') return f.email ? [f.email] : [];
  if (q === 'payout') return f.payoutEnds.map((ends) => t('tower.mv.file.ends', { ends }));
  if (q === 'parcel') return f.parcels.map((p) => `${p.parcelId} · ${stampDay(p.acceptedAt)}`);
  return f.licences.flatMap((l) => (q === 'licence' ? (l.ends ? [t('tower.mv.file.ends', { ends: l.ends })] : []) : l.until ? [stampDayUtc(l.until)] : []));
}

/** Lines of ours, or that we hold none. */
function Lines({ of }: { of: string[] }) {
  const t = useT();
  return of.length ? (
    <>
      {of.map((l) => (
        <div key={l}>
          <bdi>{l}</bdi>
        </div>
      ))}
    </>
  ) : (
    <>{t('tower.mv.file.none')}</>
  );
}

/** While their file is not there: that it is read, or why not, with the way to try again. */
function FileWaits({ fileBad, fileAgain }: Pick<Ctx, 'fileBad' | 'fileAgain'>) {
  const t = useT();
  if (!fileBad) return <p class="chint">{t('common.loading')}</p>;
  return (
    <>
      <p class="cerr" role="alert">
        {fileBad}
      </p>
      <div>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={fileAgain}>
          {t('common.retry')}
        </button>
      </div>
    </>
  );
}

/** The photo on their badge, where they are a driver who has one: it comes through the driver's own door. */
function TheirPhoto({ file, actions }: { file: MoveFile; actions: TowerActions }) {
  return (
    <>
      {file.photos.map((p) => (
        <DocumentStrip key={p.mediaId} refs={[p.mediaId]} state={{ busyId: null }} actions={actions} load={throughDoor(actions, (api, id, v) => api.portraitBlob(p.did, id, v))} titleKey="tower.mv.file.photo" emptyKey="tower.mv.file.photo" goneKey="tower.mv.file.photoGone" large />
      ))}
    </>
  );
}

/** THEIR FILE, whole: who is called, and everything we hold that their card and their answers are held against. */
function TheirFile(x: Ctx) {
  const { row, c, file, actions } = x;
  const t = useT();
  const a = row.account;
  return (
    <section class="twr-before" data-file>
      <p class="twr-clear__t">{t('tower.mv.file')}</p>
      <p class="chint">{t('tower.mv.file.kept')}</p>
      {file ? (
        <>
          <dl class="cons__facts">
            <Fact k={t('tower.mv.f.names')}>
              <Lines of={c.names} />
            </Fact>
            {a?.roles.length ? <Fact k={t('tower.moves.fact.who')}>{roleLines(a, t).join(' · ')}</Fact> : null}
            {a ? <Fact k={t('tower.moves.fact.since')}>{stampDay(a.since)}</Fact> : null}
            <Fact k={t('tower.mv.a.email')}>
              <Lines of={heldFor('email', file, t)} />
            </Fact>
            <Fact k={t('tower.mv.file.idCard')}>
              <Lines of={file.idEnds.map((ends) => t('tower.mv.file.ends', { ends }))} />
            </Fact>
            {file.licences.length || a?.roles.some((r) => r.role === 'driver') ? (
              <Fact k={t('tower.mv.file.licence')}>
                <Lines of={file.licences.map((l) => [l.ends ? t('tower.mv.file.ends', { ends: l.ends }) : '', l.until ? t('tower.mv.file.until', { day: stampDayUtc(l.until) }) : ''].filter(Boolean).join(' · '))} />
              </Fact>
            ) : null}
            <Fact k={t('tower.mv.a.payout')}>
              <Lines of={heldFor('payout', file, t)} />
            </Fact>
            <Fact k={t('tower.mv.file.parcels')}>
              <Lines of={heldFor('parcel', file, t)} />
            </Fact>
          </dl>
          <TheirPhoto file={file} actions={actions} />
        </>
      ) : (
        <FileWaits {...x} />
      )}
    </section>
  );
}

/**
 * Call one of the two numbers: it is opened when this is pressed, and that is noted. `video`: their card is to be seen, so WhatsApp stands beside the
 * call (the owner, 2027-01-02), where a video call is what most of them use. WhatsApp gets their number with it, which is said before it is pressed.
 */
function CallIt({ which, label, row, me, actions, onOpened, video }: Pick<Ctx, 'row' | 'me' | 'actions'> & { which: 'old' | 'new'; label: MessageKey; onOpened?: () => void; video?: boolean }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [dial, setDial] = useState<{ tel: string; chat: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ask = async () => {
    const client = actions.client();
    if (!client) return;
    setAsking(true);
    setError(null);
    const r = (await client.api.reachForMove(row.moveId, which, me || undefined)) as unknown as Result<{ phone?: string }>;
    setAsking(false);
    if (r.error) return setError(refusalSentence(r.error));
    if (!r.data?.phone) return setError(t('tower.st.call.none'));
    setDial({ tel: telOf(r.data.phone), chat: whatsAppOf(r.data.phone) });
    onOpened?.();
  };
  return (
    <div data-call={which}>
      {dial ? (
        <div class="twr-before__act">
          <a class="cbtn cbtn--primary" href={dial.tel}>
            <Icon name="phone" size={16} />
            {t('tower.badgePhotos.callNow')}
          </a>
          {video ? (
            <a class="cbtn cbtn--ghost" href={dial.chat} target="_blank" rel="noopener noreferrer">
              <Icon name="camera" size={16} />
              {t('tower.mv.wa')}
            </a>
          ) : null}
        </div>
      ) : (
        <button type="button" class="cbtn cbtn--primary" disabled={asking} onClick={() => void ask()}>
          <Icon name="phone" size={16} />
          {t(label)}
        </button>
      )}
      <p class="chint">{t('tower.badgePhotos.callNowNote')}</p>
      {dial && platformOf() === 'other' ? <p class="chint">{t('tower.badgePhotos.callNowDesk')}</p> : null}
      {dial && video ? <p class="chint">{t('tower.mv.wa.ask')}</p> : null}
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** What was found and by whom: what the second person reads, and what stands on a request that is over. */
export function FoundFacts({ c, until }: { c: MoveChecks; until?: string }) {
  const t = useT();
  const answers = c.answers.filter((a) => !until || a.at < until);
  const by = (x: { by: string; at: string }) => <span class="chint">{t('tower.moves.fact.checkedBy', { who: x.by, when: stamp(x.at) })}</span>;
  return (
    <>
      {c.called ? (
        <Fact k={t('tower.mv.old')}>
          {t(`tower.mv.called.${c.called.said}`)}
          {by(c.called)}
        </Fact>
      ) : null}
      {c.card ? (
        <Fact k={t('tower.mv.card')}>
          {[t(`tower.mv.seen.${c.card.seen}`), c.card.sameName === undefined ? '' : t(c.card.sameName ? 'tower.mv.f.nameSame' : 'tower.mv.f.nameOther'), c.card.sameNumber === undefined ? '' : t(c.card.sameNumber ? 'tower.mv.f.numberSame' : 'tower.mv.f.numberOther')]
            .filter(Boolean)
            .join(' · ')}
          {by(c.card)}
        </Fact>
      ) : null}
      {answers.length ? (
        <Fact k={t('tower.mv.knows')}>
          {answers.map((a) => `${t(`tower.mv.a.${a.question}`)}: ${t(a.right ? 'tower.mv.right' : 'tower.mv.wrong')}`).join(' · ')}
          {by(answers[answers.length - 1])}
        </Fact>
      ) : null}
    </>
  );
}

/** What is not as it should be, one line each. */
export function MoveDiffersList({ differs }: { differs: MoveChecks['differs'] }) {
  const t = useT();
  return (
    <ul class="twr-found">
      {differs.map((x) => (
        <li key={x} data-differs={x}>
          <Icon name="warning" size={16} />
          <div>
            <p>{t(DIFFERS_WORDS[x])}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Why there is one way left; with what the account itself says of it, where that is why. */
function OnlyWay({ row, only }: { row: MoveRow; only: OnlyRefuse }) {
  const t = useT();
  const since = row.account?.pinUsedSince;
  return (
    <>
      {only === 'pin' && since ? <p class="cerr">{t('tower.moves.warn.pinUsed', { when: stamp(since) })}</p> : null}
      <p>{t(ONLY[only])}</p>
    </>
  );
}

const before = (part: MovePart): MovePart => MOVE_PARTS[MOVE_PARTS.indexOf(part) - 1];

/* ------------------------------------------------------------------------------------------- 1. what they ask -- */

function AskedPart({ row, goTo }: Ctx) {
  const t = useT();
  const a = row.account;
  const only = onlyRefuse(row);
  return (
    <>
      <p>{t('tower.mv.asked.lede')}</p>
      <dl class="cons__facts">
        <Fact k={t('tower.moves.fact.asked')}>{stamp(row.askedAt)}</Fact>
        <Fact k={t('tower.moves.fact.lapses')}>{stamp(row.lapsesAt)}</Fact>
        <Fact k={t('tower.moves.fact.from')}>{t('tower.moves.fact.ends', { ends: row.oldEnds })}</Fact>
        <Fact k={t('tower.moves.fact.to')}>{t('tower.moves.fact.endsProved', { ends: row.newEnds })}</Fact>
        <Fact k={t('tower.moves.fact.id')}>{idWords(row, t)}</Fact>
        {row.note ? (
          <Fact k={t('tower.moves.fact.note')}>
            <span dir="auto">{row.note}</span>
          </Fact>
        ) : null}
        {a ? (
          <>
            <Fact k={t('tower.moves.fact.who')}>{roleLines(a, t).join(' · ')}</Fact>
            <Fact k={t('tower.moves.fact.since')}>{stampDay(a.since)}</Fact>
            <Fact k={t('tower.moves.fact.pin')}>{t(a.hasPin ? 'tower.moves.fact.pinYes' : 'tower.moves.fact.pinNo')}</Fact>
          </>
        ) : null}
      </dl>
      {moveWarnings(row, t, stamp).map((w) => (
        <p class={w.tone === 'danger' ? 'cerr' : 'cons__caveat'} key={w.text}>
          {w.text}
        </p>
      ))}
      {only ? <p>{t(ONLY[only])}</p> : null}
      <OnFoot onNext={() => goTo(only ? 'decide' : 'old')} primary next={only ? t('tower.mv.refuse') : undefined} />
    </>
  );
}

/* ------------------------------------------------------------------------------------------- 2. the old number -- */

function OldPart(x: Ctx) {
  const { row, c, d, me, busy, set, goTo, act, end } = x;
  const t = useT();
  const client = x.actions.client();
  const picked = d.said ?? c.called?.said;
  const want = wantsIn('old', d, c);
  const say = (then: (row: MoveRow) => void) => act(() => client!.api.moveCalled(row.moveId, { said: picked!, ...(me ? { by: me } : {}) }), then);
  if (!c.oldHeld) {
    return (
      <>
        <p>{t('tower.mv.old.none')}</p>
        <OnFoot onBack={() => goTo('asked')} onNext={() => goTo('card')} primary />
      </>
    );
  }
  const next = () => {
    const to = picked === 'theirsYes' ? 'decide' : 'card';
    if (!d.said || d.said === c.called?.said) return goTo(to);
    void say(() => {
      set({ said: undefined });
      goTo(to);
    });
  };
  return (
    <>
      <p>{t('tower.mv.old.lede')}</p>
      <Say lines={['tower.mv.say.hello', 'tower.mv.say.old']} />
      <p class="chint">{t('tower.mv.say.oldNot')}</p>
      <CallIt which="old" label="tower.mv.old.call" row={row} me={me} actions={x.actions} onOpened={() => set({ dialled: true })} />
      {d.dialled || c.called ? (
        <>
          <p class="cfield__label" id="mv-called">
            {t('tower.mv.old.q')}
          </p>
          <div class="twr-choices" role="radiogroup" aria-labelledby="mv-called">
            {MOVE_CALLS.map((k) => (
              <Choice key={k} on={picked === k} name={t(`tower.mv.called.${k}`)} is={t(`tower.mv.called.${k}.is`)} onPick={() => set({ said: k })} />
            ))}
          </div>
        </>
      ) : null}
      {want ? <p class="chint">{t(WANTS[want])}</p> : null}
      {picked === 'theirsNo' ? <Say end lines={['tower.mv.say.stays', 'tower.mv.say.never']} /> : null}
      {picked === 'theirsNo' ? (
        <BeforeItHappens said={{ what: t('tower.mv.b.stop'), who: t('tower.jn.b.one'), when: `${t('tower.zp.now')}.`, told: t('tower.mv.b.stopTold'), undo: t('tower.mv.b.again') }}>
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void say(() => end(t('tower.mv.done.stopped')))}>
            {t('tower.mv.do.stop')}
          </button>
        </BeforeItHappens>
      ) : picked === 'theirsYes' ? (
        <p>{t('tower.mv.only.hasOld')}</p>
      ) : (
        <p class="chint">{t('tower.mv.old.sim')}</p>
      )}
      <OnFoot onBack={() => goTo('asked')} onNext={picked === 'theirsNo' ? undefined : next} primary next={picked === 'theirsYes' ? t('tower.mv.refuse') : undefined} disabled={busy || want !== null} />
    </>
  );
}

/* ------------------------------------------------------------------------------------------------ 3. their card -- */

/** How their card was seen, and what is on it: the same for whoever checks first and for the second person. */
function TheCard({ c, d, set, file, fileBad, fileAgain, actions }: Pick<Ctx, 'c' | 'd' | 'set' | 'file' | 'fileBad' | 'fileAgain' | 'actions'>) {
  const t = useT();
  const seen = cardSeen(d, c);
  const pick = (over: Partial<MoveDraft>) => set({ seen, sameName: d.sameName ?? c.card?.sameName, sameNumber: d.sameNumber ?? c.card?.sameNumber, ...over });
  return (
    <>
      <p class="cfield__label" id="mv-seen">
        {t('tower.mv.card.q')}
      </p>
      <div class="twr-choices" role="radiogroup" aria-labelledby="mv-seen">
        {MOVE_CARDS.map((k) => (
          <Choice key={k} on={seen === k} name={t(`tower.mv.seen.${k}`)} is={t(`tower.mv.seen.${k}.is`)} onPick={() => pick({ seen: k })} />
        ))}
      </div>
      {seen && seen !== 'none' ? (
        <>
          {file ? <TheirPhoto file={file} actions={actions} /> : null}
          {c.names.length ? (
            <>
              <dl class="cons__facts">
                <Fact k={t('tower.mv.f.names')}>
                  <span dir="auto">{c.names.join(' · ')}</span>
                </Fact>
              </dl>
              <YesNo id="move-name" q={t('tower.mv.name.q')} yes={t('tower.jn.name.yes')} no={t('tower.jn.name.no')} on={d.sameName ?? c.card?.sameName} onPick={(sameName) => pick({ sameName })} />
            </>
          ) : null}
          {c.numberHeld && !file ? <FileWaits fileBad={fileBad} fileAgain={fileAgain} /> : null}
          {c.numberHeld && file ? (
            <>
              <dl class="cons__facts">
                <Fact k={t('tower.mv.file.idCard')}>
                  <Lines of={file.idEnds.map((ends) => t('tower.mv.file.ends', { ends }))} />
                </Fact>
              </dl>
              <YesNo id="move-number" q={t('tower.mv.number.q')} yes={t('tower.mv.number.yes')} no={t('tower.mv.number.no')} on={d.sameNumber ?? c.card?.sameNumber} onPick={(sameNumber) => pick({ sameNumber })} />
            </>
          ) : null}
          {!c.names.length && !c.numberHeld ? <p class="cons__caveat">{t('tower.mv.card.noneHeld')}</p> : null}
        </>
      ) : null}
    </>
  );
}

function CardPart(x: Ctx) {
  const { row, c, d, me, busy, set, goTo, act } = x;
  const t = useT();
  const client = x.actions.client();
  const want = wantsIn('card', d, c);
  const next = () => {
    if (!cardToSend(d)) return goTo('knows');
    const key = cardSentNow(d);
    void act(
      () => client!.api.moveCard(row.moveId, toCard(d, c, me || undefined)),
      () => {
        set({ cardSent: key });
        goTo('knows');
      },
    );
  };
  return (
    <>
      <p>{t('tower.mv.card.lede')}</p>
      <p class="cfield__label">{t('tower.mv.first.title')}</p>
      <Say lines={['tower.mv.say.first', 'tower.mv.say.ref', 'tower.mv.say.card', 'tower.mv.say.video']} />
      <p class="chint">{t('tower.mv.say.refIs', { ref: row.reference })}</p>
      <p class="chint">{t('tower.mv.say.noName')}</p>
      <CallIt which="new" label="tower.mv.new.call" row={row} me={me} actions={x.actions} video />
      <TheCard {...x} />
      {want ? <p class="chint">{t(WANTS[want])}</p> : null}
      <OnFoot onBack={() => goTo('old')} onNext={next} primary disabled={busy || want !== null} />
    </>
  );
}

/* ------------------------------------------------------------------------------------- 4. what only they know -- */

/** One question at a time: read out, held against what stands under it, the same or not. `since`: only what the second person asked themselves. */
function Questions({ row, c, me, busy, actions, act, since, file, fileBad, fileAgain }: Ctx & { since?: string }) {
  const t = useT();
  const client = actions.client();
  const say = (q: MoveQuestion, right: boolean) => void act(() => client!.api.moveAnswer(row.moveId, { question: q, right, ...(me ? { by: me } : {}) }));
  // How many wrong ones are left is said while there is still something to ask: once it is enough, it only worries.
  // The second person is offered first what the first one did not ask: a similar question, not the same one.
  const asked = (q: MoveQuestion) => Number(Boolean(since) && c.answers.some((a) => a.question === q && a.at < since!));
  const questions = [...c.questions].sort((a, b) => asked(a) - asked(b));
  const wrongs = c.answers.some((a) => !a.right) && (since ? !c.ownCheck : c.rightLeft > 0);
  if (!file) return <FileWaits fileBad={fileBad} fileAgain={fileAgain} />;
  return (
    <>
      {questions.map((q) => {
        const was = answersTo(q, c, since);
        return (
          <section key={q} class="twr-before" data-question={q}>
            {was.right ? (
              <>
                <p class="twr-done" role="status">
                  <Icon name="check" size={16} />
                  {t(`tower.mv.a.${q}`)}: {t('tower.mv.right')}
                </p>
                <div>
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => say(q, false)}>
                    {t('tower.mv.sameNot')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p class="cfield__label">{t(`tower.mv.q.${q}`)}</p>
                <dl class="cons__facts">
                  <Fact k={t('tower.mv.held')}>
                    <Lines of={heldFor(q, file, t)} />
                    {q === 'parcel' && file.parcelsMore ? <span class="chint">{t('tower.mv.file.older', { n: file.parcelsMore })}</span> : null}
                  </Fact>
                </dl>
                {was.wrong ? (
                  <p class="cerr" role="status">
                    {t('tower.mv.wrongTimes', { n: was.wrong })}
                  </p>
                ) : null}
                <div class="twr-before__act">
                  <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => say(q, true)}>
                    {t('tower.mv.same')}
                  </button>
                  <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => say(q, false)}>
                    {t('tower.mv.other')}
                  </button>
                </div>
              </>
            )}
          </section>
        );
      })}
      {wrongs && c.wrongLeft > 0 ? <Warn>{t('tower.mv.wrongLeft', { n: c.wrongLeft })}</Warn> : null}
    </>
  );
}

function KnowsPart(x: Ctx) {
  const { row, c, d, goTo } = x;
  const t = useT();
  const want = wantsIn('knows', d, c);
  const only = onlyRefuse(row);
  return (
    <>
      <p>{t(c.questions.length ? 'tower.mv.knows.lede' : 'tower.mv.knows.none')}</p>
      {only ? (
        <p>{t(ONLY[only])}</p>
      ) : c.questions.length ? (
        <>
          <Say lines={['tower.mv.say.only']} />
          <Questions {...x} />
        </>
      ) : null}
      {only || !c.questions.length ? null : <p class="chint">{want ? t(WANTS[want]) : c.rightLeft ? t('tower.mv.rightLeft', { n: c.rightLeft }) : t('tower.mv.knows.enough')}</p>}
      <Say end lines={[c.questions.length ? 'tower.mv.say.colleague' : 'tower.mv.say.colleagueCard', 'tower.mv.say.keep', 'tower.mv.say.read', 'tower.mv.say.never']} />
      <OnFoot onBack={() => goTo('card')} onNext={() => goTo('decide')} primary={Boolean(only) || (!want && !c.rightLeft)} next={only ? t('tower.mv.refuse') : undefined} disabled={want !== null && !only} />
    </>
  );
}

/* --------------------------------------------------------------------------------------------- 5. the decision -- */

/** The refusal: words that stand ready and say nothing of an account, looked through before they go. */
function RefuseIt({ row, c, d, me, busy, actions, set, act, end, onNot }: Ctx & { onNot?: () => void }) {
  const t = useT();
  const reason = d.reason ?? t(refusalWords(row));
  const holder = holderIn(reason, c.names);
  const found = doubtsInWords({ sourceWords: '', reason }, '', me);
  const short = reason.trim().length < WHY_LEAST;
  const ready = !short && !holder && (!found.length || d.looked === doubtKey(found));
  return (
    <>
      <label class="cfield">
        <span class="cfield__label">{t('tower.jn.reason')}</span>
        <textarea id="mv-reason" class="cinput" dir="auto" rows={5} maxLength={WHY_MOST} value={reason} onInput={(e) => set({ reason: e.currentTarget.value })} />
        <span class="chint">{t('tower.mv.reason.hint')}</span>
      </label>
      {holder ? <Warn>{t('tower.mv.reason.holder', { name: holder })}</Warn> : null}
      <Found name="move" found={found} looked={d.looked} onLooked={(looked) => set({ looked })} />
      {short ? <p class="chint">{t('tower.mv.wants.reason')}</p> : ready || holder ? null : <p class="chint">{t('tower.st.wants.looked')}</p>}
      {ready ? (
        <BeforeItHappens said={{ what: t('tower.mv.b.refuse'), who: t('tower.jn.b.one'), when: `${t('tower.zp.now')}.`, told: t('tower.mv.b.refuseTold'), undo: t('tower.mv.b.again') }}>
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void act(() => actions.client()!.api.refuseAccountMove(row.moveId, reason.trim(), me || undefined), () => end(t('tower.mv.done.refused')))}>
            {t('tower.mv.refuse')}
          </button>
        </BeforeItHappens>
      ) : null}
      {onNot ? (
        <div>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onNot}>
            {t('tower.mv.notRefuse')}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** The refusal that is always there, whatever was found: some things no question asks about. */
function Rather({ set }: Pick<Ctx, 'set'>) {
  const t = useT();
  return (
    <div>
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => set({ way: 'refuse', reason: undefined })}>
        {t('tower.mv.refuse')}
      </button>
    </div>
  );
}

function DecidePart(x: Ctx) {
  const { row, c, d, me, busy, actions, set, goTo, act, end } = x;
  const t = useT();
  const only = onlyRefuse(row);
  const foot = (to: MovePart) => <OnFoot onBack={() => goTo(to)} />;
  if (only) {
    return (
      <>
        <OnlyWay row={row} only={only} />
        <RefuseIt {...x} />
        {foot(only === 'hasOld' ? 'old' : 'asked')}
      </>
    );
  }
  const open = openBefore(d, c);
  const not = () => set({ way: undefined, reason: undefined });
  const clean = !open && c.mayPass && !c.differs.length;
  if (d.way === 'refuse' && (open || clean || !c.mayPass)) {
    return (
      <>
        <RefuseIt {...x} onNot={not} />
        {foot('knows')}
      </>
    );
  }
  if (open || !c.mayPass) {
    const to = open ?? (c.questions.length ? 'knows' : 'card');
    return (
      <>
        <NotYet said={open ? t('tower.sf.first', { step: t(NAMES[open]) }) : t('tower.mv.nothing')} go={t(NAMES[to])} onGo={() => goTo(to)} />
        <Rather set={set} />
        {foot(before('decide'))}
      </>
    );
  }
  const passOn = (why?: string) => void act(() => actions.client()!.api.checkAccountMove(row.moveId, why, me || undefined), () => end(t('tower.mv.done.on', { ref: row.reference })));
  const onward = (why?: string) =>
    c.seconds.length ? (
      <BeforeItHappens said={{ what: t('tower.mv.b.on'), who: namesSaid(c.seconds, t), when: t('tower.jn.b.when2'), told: t('tower.jn.b.told2'), undo: t('tower.mv.b.onUndo') }}>
        <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => passOn(why)}>
          {t('tower.jn.do.second')}
        </button>
      </BeforeItHappens>
    ) : (
      <Warn>{t('tower.mv.noSecond')}</Warn>
    );
  if (clean) {
    return (
      <>
        <p>{t('tower.mv.allGood')}</p>
        {onward()}
        <Rather set={set} />
        {foot('knows')}
      </>
    );
  }
  const enough = d.why.trim().length >= WHY_LEAST;
  return (
    <>
      <p>{t('tower.mv.differs')}</p>
      <MoveDiffersList differs={c.differs} />
      <p class="cfield__label" id="mv-way">
        {t('tower.jn.way')}
      </p>
      <div class="twr-choices" role="radiogroup" aria-labelledby="mv-way">
        <Choice on={d.way === 'refuse'} name={t('tower.mv.refuse')} is={t('tower.mv.way.refuse.is')} onPick={() => set({ way: 'refuse', reason: undefined })} />
        <Choice on={d.way === 'on'} name={t('tower.mv.way.on')} is={t('tower.mv.way.on.is')} onPick={() => set({ way: 'on' })} />
      </div>
      {d.way === 'refuse' ? <RefuseIt {...x} /> : null}
      {d.way === 'on' ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('tower.mv.why')}</span>
            <textarea id="mv-why" class="cinput" dir="auto" rows={4} maxLength={WHY_MOST} value={d.why} onInput={(e) => set({ why: e.currentTarget.value })} />
            <span class="chint">{t('tower.jn.why.hint')}</span>
          </label>
          {enough ? onward(d.why.trim()) : <p class="chint">{t('tower.jn.wants.why')}</p>}
        </>
      ) : null}
      {foot('knows')}
    </>
  );
}

/* ------------------------------------------------------------------------------------------ the second person -- */

/** It waits for a second person: what the first found, a call and a question of their own, and then the account moves. The first may still refuse. */
function SecondPart(x: Ctx) {
  const { row, c, d, me, busy, actions, set, act, end } = x;
  const t = useT();
  const client = actions.client();
  const only = onlyRefuse(row);
  const second = isSecond(row, me);
  const notRefuse = () => set({ way: undefined, reason: undefined });
  // Where there is nothing to ask, the second person sees the card themselves: what the first one said of it stands above, and not in their field.
  const own: MoveChecks = { ...c, card: c.card && row.checkedAt && c.card.at >= row.checkedAt ? c.card : undefined };
  const cardWant = wantsIn('card', d, own);
  return (
    <>
      <p>{second ? t('tower.mv.second.asked', { by: row.checkedBy ?? '', day: stampDay(row.checkedAt ?? row.askedAt) }) : c.seconds.length ? t('tower.mv.second.yours', { names: c.seconds.slice(0, 4).join(', ') }) : t('tower.mv.noSecond')}</p>
      {row.differs?.length ? <MoveDiffersList differs={row.differs} /> : null}
      <dl class="cons__facts">
        {row.checkedWhat ? (
          <Fact k={t('tower.mv.f.why')}>
            <span dir="auto">{row.checkedWhat}</span>
          </Fact>
        ) : null}
        <FoundFacts c={c} until={row.checkedAt} />
        {row.account ? <Fact k={t('tower.moves.fact.who')}>{roleLines(row.account, t).join(' · ')}</Fact> : null}
        {c.names.length ? (
          <Fact k={t('tower.mv.f.names')}>
            <span dir="auto">{c.names.join(' · ')}</span>
          </Fact>
        ) : null}
        {row.note ? (
          <Fact k={t('tower.moves.fact.note')}>
            <span dir="auto">{row.note}</span>
          </Fact>
        ) : null}
      </dl>
      {moveWarnings(row, t, stamp)
        .filter((w) => w.tone === 'danger' || row.account?.numberChangedAt)
        .map((w) => (
          <p class="cerr" key={w.text}>
            {w.text}
          </p>
        ))}
      {only || d.way === 'refuse' ? (
        <>
          {only ? <p>{t(ONLY[only])}</p> : null}
          <RefuseIt {...x} onNot={only ? undefined : notRefuse} />
        </>
      ) : (
        <>
          {second ? (
            <>
              <p class="cfield__label">{t('tower.mv.new.title')}</p>
              <Say lines={['tower.mv.say.second', 'tower.mv.say.ref', ...(c.questions.length ? (['tower.mv.say.only'] as const) : (['tower.mv.say.card', 'tower.mv.say.video'] as const))]} />
              <p class="chint">{t('tower.mv.say.refIs', { ref: row.reference })}</p>
              <p class="chint">{t('tower.mv.say.noName')}</p>
              <CallIt which="new" label="tower.mv.new.call" row={row} me={me} actions={actions} onOpened={() => void act(() => client!.api.accountMove(row.moveId))} video={!c.questions.length} />
              <p class="cfield__label">{t('tower.mv.own.title')}</p>
              {c.questions.length ? (
                <>
                  <p>{t('tower.mv.knows.lede')}</p>
                  <Questions {...x} since={row.checkedAt} />
                </>
              ) : (
                <>
                  <p>{t('tower.mv.own.card')}</p>
                  <TheCard {...x} c={own} />
                  {cardToSend(d) ? (
                    <div>
                      <button
                        type="button"
                        class="cbtn cbtn--ghost"
                        disabled={busy || cardWant !== null}
                        onClick={() => {
                          const key = cardSentNow(d);
                          void act(() => client!.api.moveCard(row.moveId, toCard(d, c, me || undefined)), () => set({ cardSent: key }));
                        }}
                      >
                        {t('tower.mv.own.cardKeep')}
                      </button>
                    </div>
                  ) : null}
                </>
              )}
              <Say end lines={['tower.mv.say.read', 'tower.mv.say.never']} />
              {c.newCalled && c.ownCheck ? (
                <BeforeItHappens said={{ what: t('tower.mv.b.move', { ends: row.newEnds }), who: t('tower.jn.b.two', { by: row.checkedBy ?? '' }), when: `${t('tower.zp.now')}.`, told: t('tower.mv.b.moveTold'), undo: t('tower.mv.b.moveUndo') }}>
                  <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void act(() => client!.api.approveAccountMove(row.moveId, me || undefined), () => end(t('tower.mv.done.moved')))}>
                    <Icon name="check" size={16} />
                    {t('tower.moves.approveCta')}
                  </button>
                </BeforeItHappens>
              ) : (
                <p class="chint">{t(!c.newCalled ? 'tower.mv.wants.newCall' : c.questions.length ? 'tower.mv.wants.own' : 'tower.mv.wants.ownCard')}</p>
              )}
            </>
          ) : null}
          <Rather set={set} />
        </>
      )}
    </>
  );
}
