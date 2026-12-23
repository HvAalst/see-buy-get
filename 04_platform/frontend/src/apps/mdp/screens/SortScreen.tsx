import { Button, Card, ErrorNote, Explainer, Listing, ReadAloud, ScanField } from '../../../shared/ui';
import { slotName } from '../../../shared/shelfSlot';
import { heldLine } from '../../../shared/tamper';
import { readerLocale, useT } from '../../../shared/i18n';
import { moveLine } from '../keptSort';
import { bagLine, fillPercent, fillingBags, placeLine, sortSummary, swatchIndex } from '../logic';
import { PlaceMark } from '../PlaceMark';
import type { MdpActions, MdpState } from '../useMdpApp';
import { TamperSheet } from './TamperSheet';
import { WeighSheet } from './WeighSheet';
import { useState } from 'preact/hooks';
import type { SbgClient } from '../../../lib/sbg';
import { RelabelCard } from './RelabelCard';
import { HandoverCard } from './HandoverCard';
import { AbroadCard } from './AbroadCard';
import { setAsideIds } from '../abroad';
import { DueTag, dueById } from './DueTag';

export interface SortScreenProps {
  state: MdpState;
  actions: MdpActions;
  /** 2026-11-13 — for weighing a parcel on the floor (site tools, T2). */
  sbg?: SbgClient | null;
}

/**
 * The sort loop — the screen a worker lives on. Scan a sticker, and the answer is ONE
 * instruction readable from a step back: the bag code, colour-keyed to its destination.
 * The queue chips let a worker tap instead of rescan when the pile is already listed.
 */
export function SortScreen({ state, actions, sbg }: SortScreenProps) {
  const [weighing, setWeighing] = useState(false);
  const t = useT();
  const last = state.last;
  const filling = fillingBags(state.totes);
  // Round 35 — held under the tamper protocol: listed apart, never offered to sort.
  const held = state.inbound.filter((p) => p.held && p.atMdpId === state.hub?.mdpId);
  // 2026-11-18 — …and set aside for the route abroad (step 2c): handed to its carrier, or under customs control, never sorted.
  const heldIds = setAsideIds(state.inbound, state.hub?.mdpId);
  const sortable = state.queue.filter((id) => !heldIds.has(id));
  // 2026-11-06 — late, or on time, beside each (the owner: "when we show 'late' we can also show 'on time'").
  const due = dueById(state.inbound);
  // 2026-12-08 — said over the camera kept open, so the next parcel is scanned without looking down (hub plan part 1).
  // 2026-12-08 — a sort waiting for its bag's tag (hub plan part 4, D5): the next scan is that bag, said so over the camera.
  const putAsk = state.putAsk;
  const cameraSays = putAsk ? t('mdp.put.camera', { bag: putAsk.toteCode }) : last ? (last.aside ? t('mdp.kept.cameraAside', { id: last.parcelId }) : last.counterSlot ? t('mdp.sort.cameraShelf', { id: last.parcelId, slot: slotName(last.counterSlot, t) }) : last.bay ? t('mdp.sort.cameraBagBay', { id: last.parcelId, bag: last.toteCode, bay: last.bay }) : t('mdp.sort.cameraBag', { id: last.parcelId, bag: last.toteCode })) : undefined;
  // 2026-12-08 — with no signal, when the sort table this phone answers from was read (hub plan part 2).
  const tableAt = state.tableAt ? new Date(state.tableAt).toLocaleTimeString(readerLocale(), { hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <div class="scr">
      <h1 class="scr__title">{t('mdp.sort.title')}</h1>
      <Explainer who={state.hub?.did} id="mdp.sort.how" text={t('mdp.sort.lede')} />

      {/* 2026-12-04 — a parcel held, or its bag held after wrong seal numbers, refused in the server's words (the review). */}
      {state.error ? <ErrorNote error={state.error} asSaid /> : null}

      {/* 2026-10-27 — a parcel its store called off here: its new label, printed and put over the old one, then sorted. */}
      <RelabelCard state={state} actions={actions} />
      {/* …or going to its store's own door as a load: kept aside, handed to that load's driver by their pass. */}
      <HandoverCard state={state} actions={actions} />
      {/* 2026-11-18 — parcels abroad: handed to the route's carrier where it leaves; received and cleared where it arrives. */}
      <AbroadCard sbg={sbg ?? null} mdpId={state.hub?.mdpId} onChanged={() => void actions.refresh()} />

      {/* 2026-12-08 — what the server asks of what was sorted or received with no signal, until each is done (hub plan part 2). */}
      {state.moves.length ? (
        <Card title={t('mdp.kept.movesTitle')}>
          <p class="hint">{t('mdp.kept.movesLede')}</p>
          <ul class="moves">
            {state.moves.map((m) => (
              <li key={m.id} class="moves__row">
                <span class="moves__body">
                  <span class="moves__what">{moveLine(m, t)}</span>
                  {m.bay ? <span class="hint">{t('mdp.sort.atBay', { bay: m.bay })}</span> : null}
                  {m.why ? <span class="hint">{m.why}</span> : null}
                </span>
                <Button variant="outline" full={false} chevron={false} onClick={() => actions.moveDone(m.id)}>
                  {t('mdp.kept.done')}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {putAsk && last ? (
        // 2026-12-08 — the bag named, nothing sorted yet: put the parcel in, then scan that bag's tag (hub plan part 4, D5).
        <section class={`place place--${swatchIndex(last.nextDestination.id)}`} aria-live="polite">
          <p class="place__k">{t('mdp.put.askTitle')}</p>
          <p class="place__bag">
            <PlaceMark index={swatchIndex(last.nextDestination.id)} large />
            {putAsk.toteCode}
          </p>
          {putAsk.bay ? <p class="place__bay">{t('mdp.sort.atBay', { bay: putAsk.bay })}</p> : null}
          <p class="place__dest">{putAsk.bay ? t('mdp.put.askBay', { id: putAsk.parcelId, bag: putAsk.toteCode, bay: putAsk.bay }) : t('mdp.put.ask', { id: putAsk.parcelId, bag: putAsk.toteCode })}</p>
        </section>
      ) : last?.aside ? (
        // 2026-12-08 — sorted with no signal, no bag for it known on this phone: set aside until the server says which.
        <section class="place" aria-live="polite">
          <p class="place__k">{t('mdp.kept.asideTitle')}</p>
          <p class="place__bag">{last.parcelId}</p>
          <p class="place__meta">{last.nextDestination.label ? t('mdp.kept.asideFor', { stop: last.nextDestination.label }) : t('mdp.kept.asideNone')}</p>
        </section>
      ) : last?.counterSlot ? (
        // 2026-11-09 — for this hub's own counter: onto its shelf by hand, no bag.
        <section class={`place place--${swatchIndex(last.nextDestination.id)}`} aria-live="polite">
          <p class="place__k">{t('mdp.sort.toCounter')}</p>
          <p class="place__bag">{slotName(last.counterSlot, t)}</p>
          <p class="place__meta">{t('mdp.sort.toCounterMeta', { id: last.parcelId })}</p>
        </section>
      ) : last ? (
        <section class={`place place--${swatchIndex(last.nextDestination.id)}`} aria-live="polite">
          <p class="place__k">{t('mdp.sort.placeInBag')}</p>
          {/* The bag's code, and the mark that stands by that bag in the list below: matched by shape as well as colour. */}
          <p class="place__bag">
            <PlaceMark index={swatchIndex(last.nextDestination.id)} large />
            {last.toteCode}
          </p>
          {/* 2026-12-08 — where that bag stands, by the name the hub gave its bay: words and a number, never a colour. */}
          {last.bay ? <p class="place__bay">{t('mdp.sort.atBay', { bay: last.bay })}</p> : null}
          <p class="place__dest">{placeLine(last, t)}</p>
          {/* 2026-12-08 — from the table kept on this phone, with no signal: checked when the signal is back. */}
          <p class="place__meta">{last.kept ? t('mdp.kept.answerNote') : t('mdp.sort.placeMeta', { id: last.parcelId, pct: last.fillPct })}</p>
        </section>
      ) : null}

      <Card>
        <ScanField
          id="sort-id"
          label={putAsk ? t('mdp.put.scanLabel', { bag: putAsk.toteCode }) : t('mdp.sort.nextParcel', { count: state.queue.length })}
          value={state.form.sortId}
          onValue={(v) => actions.setForm({ sortId: v })}
          expect={putAsk ? 'tote' : 'parcel'}
          placeholder={putAsk ? putAsk.toteCode : t('mdp.sort.scanSticker')}
          upper
          enterKeyHint="go"
          onScan={(v) => void actions.submitSort(v)}
          // 2026-12-08 — a hand scanner's Enter sorts, the box keeps the keyboard; the camera stays open for the next.
          onEnter={(v) => void actions.submitSort(v)}
          continuous
          {...(cameraSays ? { scanSaid: cameraSays } : {})}
        />
        {state.stale ? (
          <p class="hint" aria-live="polite">
            {tableAt ? t('mdp.kept.tableAt', { time: tableAt }) : t('mdp.kept.tableNone')}
          </p>
        ) : null}
        {state.sortWaiting > 0 ? (
          <p class="hint" aria-live="polite">
            {t('mdp.sort.waiting', { count: state.sortWaiting })}
          </p>
        ) : null}
        <div style="margin-top:12px">
          <Button chevron={false} onClick={() => void actions.submitSort()} disabled={!state.form.sortId.trim()} busy={state.busy === 'sort'}>
            {t('mdp.sort.cta')}
          </Button>
        </div>
        {putAsk ? (
          <Button variant="link" icon="close" full={false} onClick={actions.skipPut}>
            {t('mdp.put.skip', { id: putAsk.parcelId })}
          </Button>
        ) : null}
        <Button variant="link" icon="warning" onClick={() => actions.openTamper(state.form.sortId.trim().toUpperCase())}>
          {t('mdp.tamper.open')}
        </Button>
        {sortable.length ? (
          <Listing rows={sortable} words={(id) => [id]} pageSize={12}>
            {(shown) => (
              <div class="chips" style="margin-top:12px">
                {shown.map((id) => (
                  <button key={id} type="button" class={`chip chip--tap${state.form.sortId === id ? ' chip--on' : ''}`} onClick={() => actions.pickSortId(id)}>
                    <span class="mono">{id}</span>
                    <DueTag due={due.get(id)} />
                  </button>
                ))}
              </div>
            )}
          </Listing>
        ) : (
          <p class="hint" style="margin-top:12px">
            {t('mdp.sort.queueEmpty')}
          </p>
        )}
      </Card>

      {held.length ? (
        <Card title={t('mdp.tamper.heldHere', { count: held.length })} tone="soft">
          <Listing rows={held} words={(p) => [p.parcelId, p.held ? heldLine(p.held, t) : '']}>
            {(shown) => (
              <ul class="hint" style="padding-inline-start:18px;margin:0">
                {shown.map((p) => (
                  <li key={p.parcelId}>
                    <b class="mono">{p.parcelId}</b> — {p.held ? heldLine(p.held, t) : ''}
                  </li>
                ))}
              </ul>
            )}
          </Listing>
        </Card>
      ) : null}

      {filling.length ? (
        <Card title={t('mdp.sort.openBags')} tone="soft">
          <Listing rows={filling} words={(bag) => [bag.code, bagLine(bag, t)]}>
            {(shown) => (
              <div class="bags">
                {shown.map((bag) => (
                  <div key={bag.code} class="bagrow bagrow--static">
                    <PlaceMark index={swatchIndex(bag.destinationNodeId)} />
                    <span class="bagrow__body">
                      <span class="bagrow__code">{bag.code}</span>
                      <span class="bagrow__dest">{bagLine(bag, t)}</span>
                      {bag.bay ? <span class="bagrow__dest">{t('mdp.bag.bayLine', { bay: bag.bay })}</span> : null}
                      <span class="fillbar" role="progressbar" aria-valuenow={fillPercent(bag.unitsUsed, bag.capacityUnits)} aria-valuemin={0} aria-valuemax={100} aria-label={t('mdp.bagFillAria', { code: bag.code })}>
                        <span style={`width:${fillPercent(bag.unitsUsed, bag.capacityUnits)}%`} />
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Listing>
        </Card>
      ) : null}

      <div class="scr__foot">
        <ReadAloud text={() => sortSummary(state.queue.length, state.last, t)} label={t('mdp.readAloud')} />
      </div>

      {/* 2026-11-13 — weigh a parcel on the floor, on a scale that counts (site tools, T2). */}
      {sbg && state.hub ? (
        <Button variant="link" icon="weight" full={false} onClick={() => setWeighing(true)}>
          {t('mdp.weigh.open')}
        </Button>
      ) : null}
      <TamperSheet state={state} actions={actions} />
      {weighing ? <WeighSheet open onClose={() => setWeighing(false)} sbg={sbg ?? null} mdpId={state.hub?.mdpId} /> : null}
    </div>
  );
}
