import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { Listing } from '../../../shared/ui/Listing';
import { PastLink } from '../../../shared/ui/PastLink';
import { ConsoleDetail } from '../ConsoleDetail';
import { StepsPanel } from '../GuidedSteps';
import { countryNameOf, type CatalogueCountry } from '../presence';
import { Queue } from '../Queue';
import { stampDay } from '../stamp';
import { KIND_WORDS, onStopAsk, STANDING_TONE, standingOf, takeStopAsk, waitsOnReader, type StopAsk, type StopRow } from '../stopSteps';
import type { Screen, TowerActions, TowerState } from '../useTowerApp';
import { Part, STANDING_WORDS, StopActs, StopFacts, StopLine } from './StopDetail';
import { StopSteps } from './StopSteps';

/**
 * 2027-01-01 — STOPPED BY US: every shop, hub, driver and fleet that takes nothing new because one of us decided so, what waits on us first,
 * and the steps to stop one (StopSteps.tsx), which open in its place. Opened by the menu, by a notice at one stop, and from a shop's row, a
 * hub's card, a fleet or a driver, which it goes back to.
 */
export function StoppedScreen({ state, actions, onHub }: { state: TowerState; actions: TowerActions; onHub: (mdpId: string) => void }) {
  const t = useT();
  const rows = state.stopped;
  const me = state.who?.name;
  const [ask, setAsk] = useState<{ ask: StopAsk; seq: number } | null>(() => {
    const was = takeStopAsk();
    return was ? { ask: was, seq: 0 } : null;
  });
  const [open, setOpen] = useState<string | null>(null);
  const [fresh, setFresh] = useState<StopRow | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const openAsk = (next: StopAsk) => setAsk((was) => ({ ask: next, seq: (was?.seq ?? 0) + 1 }));
  useEffect(
    () =>
      onStopAsk(() => {
        const was = takeStopAsk();
        if (was) openAsk(was);
      }),
    [],
  );
  const shown = ask && 'show' in ask.ask ? ask.ask : null;
  const steps = ask && 'steps' in ask.ask ? ask.ask : null;
  // The stop that was asked for: the one that stands, or else the last that is over.
  const wanted = shown ? (rows?.find((r) => r.who === shown.show && !r.ended) ?? rows?.find((r) => r.who === shown.show)) : undefined;
  const id = open ?? wanted?.stopId;
  const listed = id ? rows?.find((r) => r.stopId === id) : undefined;
  // What the last act answered, until the list is read again.
  const row = listed && fresh?.stopId === listed.stopId ? fresh : listed;
  useEffect(() => setFresh(null), [rows]);

  const leave = (back?: Screen) => {
    setAsk(null);
    setOpen(null);
    setDone(null);
    if (back) actions.go(back);
  };
  if (steps) return <StopSteps key={ask!.seq} state={state} actions={actions} ask={steps} onLeave={() => leave(steps.back)} onShow={(who) => openAsk({ show: who, back: steps.back })} onHub={onHub} />;

  const show = (stopId: string) => {
    setDone(null);
    setOpen(stopId);
  };
  const ours = rows?.filter(waitsOnReader) ?? [];
  const running = rows?.filter((r) => !r.ended && !waitsOnReader(r)) ?? [];
  const over = rows?.filter((r) => r.ended) ?? [];
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.stopped')}</h1>
        <p class="cons__lede">{t('tower.st.lede')}</p>
      </header>
      <StepsPanel title={t('tower.st.start')} said={t('tower.st.start.said')} go={t('tower.st.start.go')} primary={!ours.length} onGo={() => openAsk({ steps: {} })} />
      <Part title={t('tower.moves.waitingTitle')} side={rows ? <span class="chint">{t('tower.moves.waitingCount', { n: ours.length })}</span> : null}>
        {rows === null ? <p class="cons__empty">{t('tower.imports.loading')}</p> : ours.length === 0 ? <p class="cons__empty">{t('tower.st.waitsNone')}</p> : <Rows of={ours} catalogue={state.catalogue} onOpen={show} />}
      </Part>
      {running.length ? (
        <Part title={t('tower.st.running')} side={<span class="chint">{t('tower.moves.doneCount', { n: running.length })}</span>}>
          <Rows of={running} catalogue={state.catalogue} onOpen={show} />
        </Part>
      ) : rows && !ours.length ? (
        <p class="cons__empty">{t('tower.st.nobody')}</p>
      ) : null}
      {over.length ? (
        <div>
          <PastLink look="console" title={t('tower.st.over')} count={over.length}>
            {(close) => (
              <Queue
                rows={over}
                rowKey={(r) => r.stopId}
                onOpen={(r) => {
                  close();
                  show(r.stopId);
                }}
                cols={[
                  { head: t('tower.col.name'), lead: true, cell: (r) => r.name },
                  { head: t('tower.st.col.what'), cell: (r) => t(KIND_WORDS[r.kind]) },
                  { head: t('tower.col.details'), words: true, cell: (r) => <StopLine row={r} /> },
                ]}
              />
            )}
          </PastLink>
        </div>
      ) : null}
      {shown && rows && !wanted && !open ? <p class="cons__empty">{t('tower.st.gone')}</p> : null}
      {row ? (
        <ConsoleDetail openKey={row.stopId} title={row.name} onClose={() => leave(open ? undefined : shown?.back)}>
          {done ? (
            <p class="twr-done" role="status">
              <Icon name="check" size={16} />
              {done}
            </p>
          ) : null}
          <Part title={t('tower.st.theStop')}>
            <StopFacts row={row} catalogue={state.catalogue} actions={actions} />
          </Part>
          {row.ended ? null : (
            <Part title={t('tower.moves.decideTitle')}>
              <StopActs
                key={`${row.stopId}:${row.kept.length}`}
                row={row}
                actions={actions}
                me={me}
                onRow={(next, said) => {
                  setFresh(next);
                  setDone(said);
                }}
              />
            </Part>
          )}
        </ConsoleDetail>
      ) : null}
    </>
  );
}

function Rows({ of, catalogue, onOpen }: { of: StopRow[]; catalogue: CatalogueCountry[] | null; onOpen: (stopId: string) => void }) {
  const t = useT();
  return (
    <Listing rows={of} words={(r) => [r.name, r.line, t(KIND_WORDS[r.kind]), r.country, r.country ? countryNameOf(r.country, catalogue) : '', r.reason, r.by]}>
      {(some) => (
        <Queue
          rows={some}
          rowKey={(r) => r.stopId}
          onOpen={(r) => onOpen(r.stopId)}
          cols={[
            { head: t('tower.col.state'), cell: (r) => <span class={ctag(STANDING_TONE[standingOf(r)])}>{t(STANDING_WORDS[standingOf(r)])}</span> },
            { head: t('tower.col.name'), lead: true, cell: (r) => r.name },
            { head: t('tower.st.col.what'), cell: (r) => [t(KIND_WORDS[r.kind]), r.country ? countryNameOf(r.country, catalogue) : ''].filter(Boolean).join(' · ') },
            { head: t('tower.st.f.stopped'), cell: (r) => stampDay(r.at) },
            { head: t('tower.col.details'), words: true, cell: (r) => <StopLine row={r} /> },
          ]}
        />
      )}
    </Listing>
  );
}
