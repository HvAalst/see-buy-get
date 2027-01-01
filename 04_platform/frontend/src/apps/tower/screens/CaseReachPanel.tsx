import { useEffect, useState } from 'preact/hooks';
import { narrow } from '../../../lib/sbg';
import { telOf } from '../../../shared/hubReach';
import { formatMoney, useT, type Translate } from '../../../shared/i18n';
import { platformOf } from '../../../shared/install';
import { Icon } from '../../../shared/ui';
import { DocumentButton } from '../../../shared/ui/DocumentButton';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { DRIVER_SAID, NOT_TAKEN, partyWord, saidWord, type CaseAct, type CaseFleet, type CaseLoad, type CaseNumber, type CaseOpens, type CaseParty, type CasePartyKind, type CaseReach, type FlagCaseRow } from '../cases';
import { Facts, Queue } from '../Queue';
import { stamp } from '../stamp';
import type { StopPerson } from '../stopSteps';
import type { TowerActions } from '../useTowerApp';

/** Whether a driver is at work, before they are rung: on a shift, on a break in it, or off, with since when. */
export function atWorkLine(p: Pick<CaseParty, 'atWork'>, t: Translate): string | null {
  const w = p.atWork;
  if (!w) return null;
  if (w.state === 'break') return t('tower.reach.work.break');
  if (w.state === 'on') return t('tower.reach.work.on', { when: stamp(w.since) });
  return w.since ? t('tower.reach.work.off', { when: stamp(w.since) }) : t('tower.reach.work.never');
}

/** Which number: a kind of party stands once on a case, a fleet is one of several. */
const keyOf = (party: CasePartyKind, of?: string) => (of ? `${party}:${of}` : party);

/** What a load nobody took pays, for whoever rings a fleet about it: the most its sender named, or how its price is made. */
function paysLine(load: CaseLoad, t: Translate): string {
  const how = t(load.driversNamePrice ? 'tower.reach.load.names' : 'tower.reach.load.rate');
  return load.most === undefined ? how : [t('tower.reach.load.upTo', { amount: formatMoney(load.most, load.currency) }), load.driversNamePrice ? how : null].filter(Boolean).join(' · ');
}

/**
 * WHO TO CALL ABOUT A CASE, AND WHAT TO DO (2026-12-28, the owner, on a load that had not arrived: "we need a shortcut to the driver
 * information here and a way to take action. otherwise we observe only and we are powerless").
 *
 * The people who can put it right, each with a number to call. A number is asked for one at a time and SHOWN: the desk this is read at
 * mostly has no app for calls, and somebody dials it on a telephone beside it. The server keeps that it was asked, by whom and whose,
 * and the case becomes theirs. It is held by this panel alone and gone when the case is closed.
 *
 * After the call, one tap says how it went. A time the driver gives goes to whoever sent the load and the case is over; "delivered
 * already" is the driver's own to record, so they are asked to in their app; nobody answering is written down for the next colleague.
 *
 * 2026-12-29 — A LOAD NO DRIVER TAKES (the owner: "Build all three") has no driver to call: its case names the fleets that could carry it,
 * the nearest first, each with its number. What the load pays, its day and taking it back are its sender's to change, in their own app.
 */
export function CaseReachPanel({ row, actions, busy, error, act, onActed, onOpen, canOpen, onStop }: { row: FlagCaseRow; actions: TowerActions; busy: boolean; error: string | null; act: (what: CaseAct, body?: Record<string, unknown>) => Promise<FlagCaseRow | null>; onActed: (r: FlagCaseRow) => void; onOpen?: (o: CaseOpens) => void; canOpen?: (o: CaseOpens) => boolean; /** 2027-01-01 — the steps to stop one of them, for who may: this case is then where we know it from. */ onStop?: (people: StopPerson[], caseId: string) => void }) {
  const t = useT();
  const client = actions.client();
  const live = row.state === 'open' || row.state === 'taken';
  const [reach, setReach] = useState<CaseReach | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [numbers, setNumbers] = useState<Record<string, CaseNumber>>({});
  const [asking, setAsking] = useState<string | null>(null);
  // An act of this panel, answered where it was pressed: what came of it, or that the server refused it.
  const [refused, setRefused] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  // Read again after everything that happens to the case: who has it, what was asked, whether the load arrived meanwhile.
  useEffect(() => {
    if (!client) return;
    let mine = true;
    void client.api.caseReach(row.caseId).then((r) => {
      if (!mine) return;
      if (r.error) return setFailed(refusalSentence(r.error));
      setFailed(null);
      setReach(narrow<CaseReach>(r.data) ?? null);
    });
    return () => {
      mine = false;
    };
  }, [client, row.caseId, row.state, row.history.length]);

  // The case is over: no number of it stays on the screen. (Another case is another panel: its key is the case.)
  useEffect(() => {
    if (!live) setNumbers({});
  }, [live]);

  if (failed) {
    return (
      <section class="cons__panel" data-case-reach>
        <p class="cerr" role="alert">
          {failed}
        </p>
      </section>
    );
  }
  // A blocked corridor or a pilot number has nobody to call.
  if (!reach || (!reach.parties.length && !reach.opens)) return null;

  const ask = async (party: CasePartyKind, of?: string) => {
    setAsking(keyOf(party, of));
    setRefused(false);
    setDone(null);
    const r = await actions.caseNumber(row.caseId, party, of);
    setAsking(null);
    if (!r) return;
    if ('party' in r) {
      setNumbers((n) => ({ ...n, [keyOf(party, of)]: r }));
      if (r.case) onActed(r.case);
    } else setFailed(refusalSentence(r));
  };
  const tell = async (what: CaseAct, body?: Record<string, unknown>, said?: string) => {
    setDone(null);
    const r = await act(what, body);
    setRefused(!r);
    if (r && said) setDone(said);
  };
  const nameOf = (p: CaseParty) => p.name || t('tower.reach.person');
  const driver = reach.parties.find((p) => p.party === 'driver');
  const load = reach.load;
  const opens = (o: CaseOpens | undefined): o is CaseOpens => Boolean(o && onOpen && (canOpen?.(o) ?? true));
  const records = reach.parties.filter((p) => opens(p.opens));
  const stoppable = reach.parties.flatMap((p) => (p.stop ? [{ who: p.stop, name: nameOf(p) }] : []));
  const untaken = row.kind === NOT_TAKEN;
  const fleets = reach.fleets ?? [];
  // One number on the screen, to read or to dial; before it is asked for, the button; and where there is none, that.
  const numberCell = (party: CasePartyKind, held: boolean, none: string, of?: string) => {
    const got = numbers[keyOf(party, of)];
    if (got?.phone)
      return (
        <span class="twr-panelend">
          <bdi class="ctbl__mono" dir="ltr">
            {got.phone}
          </bdi>
          <a class="cbtn cbtn--primary cbtn--sm" href={telOf(got.phone)}>
            <Icon name="phone" size={14} />
            {t('tower.badgePhotos.callNow')}
          </a>
        </span>
      );
    if (!held || got) return <span class="chint">{none}</span>;
    return live ? (
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={asking !== null} onClick={() => void ask(party, of)}>
        <Icon name="phone" size={14} />
        {t('tower.reach.show')}
      </button>
    ) : null;
  };
  const noAnswer = (party: CasePartyKind, of?: string) => (
    <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void tell('no-answer', { party, ...(of ? { of } : {}) }, t('tower.reach.done.noAnswer'))}>
      {t('tower.reach.noAnswer')}
    </button>
  );
  const desk = platformOf() === 'other' ? <p class="chint">{t('tower.reach.desk')}</p> : null;

  return (
    <section class="cons__panel" data-case-reach>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.reach.title')}</span>
      </div>
      <Queue
        rows={reach.parties}
        rowKey={(p) => p.party}
        cols={[
          { head: t('tower.reach.col.who'), cell: (p) => partyWord(p.party, t) },
          {
            head: t('tower.reach.col.name'),
            lead: true,
            words: true,
            cell: (p) => nameOf(p),
            sub: (p) => [p.line, atWorkLine(p, t)].filter(Boolean).map((line) => <div key={line}>{line}</div>),
          },
          {
            head: t('tower.reach.col.number'),
            // No number is an answer, and says why where it is a person's: we keep only the mark of a number they sign in with.
            cell: (p) => numberCell(p.party, p.held, t(p.party !== 'sender' || p.name ? 'tower.reach.noNumber' : untaken ? 'tower.reach.noNumberSender' : 'tower.reach.noNumberPerson')),
          },
        ]}
        // How the call went, under the one who was called: one tap each.
        under={(p) =>
          live && numbers[p.party]?.phone ? (
            <>
              <p class="cfield__label">{t(p.party === 'driver' && reach.canSay ? 'tower.reach.how' : 'tower.reach.after', { name: nameOf(p) })}</p>
              <div class="twr-panelend" data-reach-said>
                {p.party === 'driver' && reach.canSay
                  ? DRIVER_SAID.map((s) => (
                      <button key={s} type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void tell('driver-said', { said: s }, s === 'delivered' ? t('tower.reach.done.delivered', { name: nameOf(p) }) : t('tower.reach.done.time'))}>
                        {saidWord(s, t)}
                      </button>
                    ))
                  : null}
                {noAnswer(p.party)}
              </div>
              <p class="chint">{t(p.party === 'driver' && reach.canSay ? 'tower.reach.howHint' : 'tower.reach.afterHint')}</p>
              {desk}
            </>
          ) : null
        }
      />
      {live && untaken && load ? (
        <>
          <p class="chint">{t('tower.reach.senderDoes')}</p>
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.reach.fleets.title')}</span>
          </div>
          <p class="chint">{fleets.length ? t(load.driversNamePrice ? 'tower.reach.fleets.price' : 'tower.reach.fleets.take', { code: load.code }) : t('tower.reach.fleets.none')}</p>
          <Queue
            data-reach-fleets
            rows={fleets}
            rowKey={(f: CaseFleet) => f.did}
            cols={[
              {
                head: t('tower.reach.col.name'),
                lead: true,
                words: true,
                cell: (f) => f.name,
                sub: (f) => [t('tower.reach.fleets.fit', { n: f.vehicles }), f.atWork ? t('tower.reach.fleets.out', { n: f.atWork }) : null].filter(Boolean).join(' · '),
              },
              { head: t('tower.reach.col.far'), num: true, cell: (f) => (f.km === undefined ? '—' : t('tower.reach.fleets.km', { km: f.km })) },
              { head: t('tower.reach.col.number'), cell: (f) => numberCell('fleet', f.held, t('tower.reach.noNumber'), f.did) },
            ]}
            under={(f) =>
              numbers[keyOf('fleet', f.did)]?.phone ? (
                <>
                  <p class="cfield__label">{t('tower.reach.after', { name: f.name })}</p>
                  <div class="twr-panelend" data-reach-said>
                    {noAnswer('fleet', f.did)}
                  </div>
                  <p class="chint">{t('tower.reach.afterHint')}</p>
                  {desk}
                </>
              ) : null
            }
          />
          {reach.moreFleets ? <p class="chint">{t('tower.reach.fleets.more', { n: reach.moreFleets })}</p> : null}
        </>
      ) : null}
      {live && [...reach.parties, ...fleets].some((p) => p.held) ? <p class="chint">{t('tower.reach.kept')}</p> : null}
      {done ? (
        <p role="status" data-reach-done>
          {done}
        </p>
      ) : null}
      {refused && error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      <div class="twr-panelend" data-reach-acts>
        {live && driver && (reach.canAsk || reach.askAgainAt) ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || !reach.canAsk} onClick={() => void tell('ask-driver')}>
            <Icon name="bell" size={14} />
            {t('tower.reach.ask')}
          </button>
        ) : null}
        {load && client ? <DocumentButton look="console" label={t('tower.reach.note')} title={load.code} fetch={() => client.api.loadNotePage(load.freightId)} /> : null}
        {opens(reach.opens) ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onOpen!(reach.opens!)}>
            {t(reach.opens!.kind === 'loads' ? 'tower.reach.openLoad' : reach.opens!.kind === 'bags' ? 'tower.reach.openBag' : 'tower.reach.openParcel')}
          </button>
        ) : null}
        {records.map((p) => (
          <button key={p.party} type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onOpen!(p.opens!)}>
            {t(p.party === 'driver' ? 'tower.reach.openDriver' : 'tower.reach.openPlace', { name: nameOf(p) })}
          </button>
        ))}
        {live && onStop && stoppable.length ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" data-reach-stop onClick={() => onStop(stoppable, row.caseId)}>
            <Icon name="pause" size={14} />
            {t('tower.st.title')}
          </button>
        ) : null}
      </div>
      {live && driver && reach.askAgainAt ? <p class="chint">{t('tower.reach.askedAgain', { when: stamp(reach.askAgainAt) })}</p> : null}
      {live && driver && reach.canAsk ? <p class="chint">{t(driver.takesNotices ? 'tower.reach.askHint' : 'tower.reach.askUnheard', { name: nameOf(driver) })}</p> : null}
      {/* The load's own steps come after the people: whoever opens a late load is here to call. */}
      {load ? (
        <Facts
          data-reach-load
          rows={[
            [t('tower.reach.load.route'), `${load.from} → ${load.to}`],
            load.offeredSince && [t('tower.reach.load.offered'), stamp(load.offeredSince)],
            load.pickupAt && [t('tower.reach.load.pickup'), stamp(load.pickupAt)],
            load.what && [t('tower.reach.load.goods'), [load.what, load.weightKg ? `${load.weightKg} kg` : null].filter(Boolean).join(' · ')],
            load.offeredSince && [t('tower.reach.load.pays'), paysLine(load, t)],
            load.takenOverAt && [t('tower.reach.load.takenOver'), stamp(load.takenOverAt)],
            load.expectedAt && [t('tower.reach.load.expected'), stamp(load.expectedAt)],
            load.askedAt && [t('tower.reach.load.asked'), stamp(load.askedAt)],
            load.toldAt && [t(untaken ? 'tower.reach.load.toldUntaken' : 'tower.reach.load.told'), stamp(load.toldAt)],
            load.said && [t('tower.reach.load.said'), `${saidWord(load.said, t)} · ${stamp(load.saidAt)}`],
          ]}
        />
      ) : null}
    </section>
  );
}
