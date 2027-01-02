import { ctag } from '../../../shared/ui/ctag';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { ConsoleDetail } from '../ConsoleDetail';
import { MOVE_LABEL, MOVE_TONE, endedWords, idWords, isOpen, moveSub, roleLines, type MoveRow } from '../accountMoves';
import { onMovingAsk, takeMovingAsk } from '../moveSteps';
import type { TowerActions, TowerState } from '../useTowerApp';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { stamp } from '../stamp';
import { Queue } from '../Queue';
import { Fact } from './countryStepCtx';
import { FoundFacts, MoveDiffersList, MoveSteps } from './MoveSteps';

/**
 * ACCOUNT MOVES — somebody with no number, no PIN and no inbox they can read has asked for their account to be moved
 * to a new number, and it takes two of us.
 *
 * The user, 2026-10-01: "2 seebuyget staff can move an account." One member of staff checks who is asking and writes
 * down what they checked; a second, different one approves, and the account moves. Either may refuse, with a reason
 * the person reads against their reference.
 *
 * It is also exactly what somebody after another person's account would ask for. So a request opens on what there is
 * to check the asker against and on whatever speaks against them — the account's PIN used since it was asked, an ID
 * that differs — before it offers anything to press.
 *
 * 2027-01-02 — one that waits on us opens its steps (MoveSteps.tsx): the old number called first, their card, what only they know, and a second
 * person who makes a check of their own. One that is over opens what was found and how it ended.
 */
export function AccountMovesScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.accountMoves;
  // Which one, and whether it was still open as it was opened: its steps stay on the screen once it is decided in them.
  const [open, setOpen] = useState<{ moveId: string; steps: boolean } | null>(null);
  const [asked, setAsked] = useState<string | null>(takeMovingAsk);
  useEffect(() => onMovingAsk(() => setAsked(takeMovingAsk())), []);
  const show = (moveId: string) => setOpen({ moveId, steps: isOpen(rows?.find((r) => r.moveId === moveId) ?? { state: 'asked' }) });
  // From a notice: as soon as the list is there, which says whether it still waits.
  useEffect(() => {
    if (!asked || !rows) return;
    show(asked);
    setAsked(null);
  }, [asked, rows]);
  const waiting = rows?.filter(isOpen) ?? [];
  const rest = rows?.filter((r) => !isOpen(r)) ?? [];

  if (open?.steps) return <MoveSteps key={open.moveId} state={state} actions={actions} moveId={open.moveId} onLeave={() => setOpen(null)} />;
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.moves.title')}</h1>
        <p class="cons__lede">{t('tower.moves.lede')}</p>
      </header>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.moves.waitingTitle')}</span>
          {rows ? <span class="chint">{t('tower.moves.waitingCount', { n: waiting.length })}</span> : null}
        </div>
        {rows === null ? <p class="cons__empty">{t('tower.imports.loading')}</p> : waiting.length === 0 ? <p class="cons__empty">{t('tower.moves.waitingNone')}</p> : <Rows rows={waiting} onOpen={show} />}
      </section>

      {rest.length ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.moves.doneTitle')}</span>
            <span class="chint">{t('tower.moves.doneCount', { n: rest.length })}</span>
          </div>
          <Rows rows={rest} onOpen={show} />
        </section>
      ) : null}

      {open ? <MoveDetail moveId={open.moveId} actions={actions} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function Rows({ rows, onOpen }: { rows: MoveRow[]; onOpen: (moveId: string) => void }) {
  const t = useT();
  return (
    <Listing rows={rows} words={(r) => [r.reference, r.state, t(MOVE_LABEL[r.state]), moveSub(r, t)]}>
      {(shown) => (
        <Queue
          rows={shown}
          rowKey={(r) => r.moveId}
          onOpen={(r) => onOpen(r.moveId)}
          cols={[
            { head: t('tower.col.state'), cell: (r) => <span class={ctag(MOVE_TONE[r.state])}>{t(MOVE_LABEL[r.state])}</span> },
            { head: t('tower.col.ref'), lead: true, cell: (r) => r.reference },
            { head: t('tower.col.details'), words: true, cell: (r) => moveSub(r, t) },
          ]}
        />
      )}
    </Listing>
  );
}

/** One that is over: what they asked, what was found and by whom, and how it ended. */
function MoveDetail({ moveId, actions, onClose }: { moveId: string; actions: TowerActions; onClose: () => void }) {
  const t = useT();
  const client = actions.client();
  const [row, setRow] = useState<MoveRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The account behind a request is read one request at a time: it is somebody's, and the list does not carry it.
  useEffect(() => {
    setRow(null);
    setError(null);
    if (!client) return undefined;
    let live = true;
    void client.api.accountMove(moveId).then((r) => {
      if (!live) return;
      if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || t('tower.moves.unread'));
      setRow(r.data as unknown as MoveRow);
    });
    return () => {
      live = false;
    };
  }, [moveId, Boolean(client)]);

  if (!row) {
    return (
      <ConsoleDetail openKey={moveId} title={t('tower.moves.title')} onClose={onClose}>
        {error ? <p class="cerr"><Abbreviated text={error} /></p> : <p class="cons__empty">{t('tower.imports.loading')}</p>}
      </ConsoleDetail>
    );
  }
  return (
    <ConsoleDetail openKey={moveId} title={row.reference} onClose={onClose}>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{row.reference}</span>
          <span class={ctag(MOVE_TONE[row.state])}>{t(MOVE_LABEL[row.state])}</span>
        </div>
        <dl class="cons__facts">
          <Fact k={t('tower.moves.fact.ended')}>
            {endedWords(row, t, stamp)}
            {row.reason ? (
              <span class="chint" dir="auto">
                {row.reason}
              </span>
            ) : null}
          </Fact>
          <Fact k={t('tower.moves.fact.asked')}>{stamp(row.askedAt)}</Fact>
          <Fact k={t('tower.moves.fact.from')}>{t('tower.moves.fact.ends', { ends: row.oldEnds })}</Fact>
          <Fact k={t('tower.moves.fact.to')}>{t('tower.moves.fact.endsProved', { ends: row.newEnds })}</Fact>
          <Fact k={t('tower.moves.fact.id')}>{idWords(row, t)}</Fact>
          {row.note ? (
            <Fact k={t('tower.moves.fact.note')}>
              <span dir="auto">{row.note}</span>
            </Fact>
          ) : null}
          {row.account ? <Fact k={t('tower.moves.fact.who')}>{roleLines(row.account, t).join(' · ')}</Fact> : null}
        </dl>
      </section>

      {row.checks?.called || row.checks?.card || row.checks?.answers.length || row.checkedBy ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.mv.foundTitle')}</span>
          </div>
          {row.differs?.length ? <MoveDiffersList differs={row.differs} /> : null}
          <dl class="cons__facts">
            {row.checkedBy ? (
              <Fact k={t('tower.moves.fact.checked')}>
                {t('tower.moves.fact.checkedBy', { who: row.checkedBy, when: row.checkedAt ? stamp(row.checkedAt) : '' })}
                {row.checkedWhat ? (
                  <span class="chint" dir="auto">
                    {row.checkedWhat}
                  </span>
                ) : null}
              </Fact>
            ) : null}
            {row.checks ? <FoundFacts c={row.checks} /> : null}
          </dl>
        </section>
      ) : null}
    </ConsoleDetail>
  );
}
