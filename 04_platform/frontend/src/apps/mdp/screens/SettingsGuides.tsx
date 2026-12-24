import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { readerLocale, useT } from '../../../shared/i18n';
import { columnLetter, SHELF_COLORS, slotName } from '../../../shared/shelfSlot';
import { Button, Note } from '../../../shared/ui';
import { COUNTER_COLS, COUNTER_ROWS, counterPlaces, CUT_OFF_TELL_MIN, cutOffMoment, zoneHubFor, type ZoneHub } from '../hubRules';
import { sortSummary } from '../logic';
import type { SortView } from '../types';
import { LearnMoreSheet, LearnStepper, type LearnStep } from '../../../shared/tv/LearnMore';

/*
 * 2026-12-10 — "LEARN MORE" FOR FOUR MORE HUB SETTINGS CARDS (the owner picked them: Bays, Cut-off times, Hub counter, Zones served).
 * Each on the shared step-through (LearnMore.tsx): its steps drawn in the design system's shapes, one example the reader changes —
 * worked out by the app's own rules, imported (logic.ts's sort answer, hubRules.ts's cut-off half hour, counter shelf and zone's hub,
 * shelfSlot.ts's place names), never a copy here — and the card's own action on the last step, for whoever may take it; everyone
 * else is told who decides, with no button. Nothing in an example is saved or sent.
 */

/** The last step's action, or why there is none: a button for whoever may, a note for everyone else. */
function Final({ action, label, note, onAct }: { action: boolean; label: string; note: string; onAct: () => void }) {
  return action ? (
    <Button chevron={false} onClick={onAct}>
      {label}
    </Button>
  ) : (
    <Note tone="info" icon="info" title={note} />
  );
}

/** A choice of a few, each a button that says what it is and whether it is the one chosen (pressed), never by a colour alone. */
function Choices<V extends string>({ label, options, value, onChoose }: { label: string; options: ReadonlyArray<{ value: V; said: string }>; value: V; onChoose: (v: V) => void }) {
  return (
    <div class="guide__choices" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" class={o.value === value ? 'guide__choice guide__choice--on' : 'guide__choice'} aria-pressed={o.value === value} onClick={() => onChoose(o.value)}>
          {o.value === value ? '✓ ' : ''}
          {o.said}
        </button>
      ))}
    </div>
  );
}

// --- bays ---

const EXAMPLE_STOPS = ['Nakuru', 'Thika', 'Embu'];

/** The floor from above: a place for each next stop, its name written there, a bag standing in it. */
function DrawnFloor({ names }: { names: string[] }) {
  const t = useT();
  return (
    <div class="guide__floor" role="group" aria-label={t('mdp.baysGuide.drawFloor')}>
      {EXAMPLE_STOPS.map((stop, i) => (
        <span key={stop} class="guide__bay">
          <b class="guide__bayname">{names[i]}</b>
          <span class="guide__bag" aria-hidden="true" />
          <span class="guide__small">{t('mdp.bays.cardTo', { stop })}</span>
        </span>
      ))}
    </div>
  );
}

/** The card hung at a bay, as it is printed: its name as large as the paper takes, the stop under it, black on white. */
function DrawnBayCard({ bay, stop }: { bay: string; stop: string }) {
  const t = useT();
  return (
    <div class="guide__paper" role="group" aria-label={t('mdp.baysGuide.drawCard')}>
      <b class="guide__paperbig">{bay}</b>
      <span class="guide__paperto">{t('mdp.bays.cardTo', { stop })}</span>
    </div>
  );
}

/** A phone showing what the sort answer says. */
function DrawnPhone({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <div class="guide__phone" role="group" aria-label={label}>
      {children}
    </div>
  );
}

type BayPick = 'none' | 'bay' | 'door';

/**
 * "Learn more about bays". `canName` false for the hub's people, or while it has no next stop yet: then `note`. `onNameNow` opens the
 * real sheet for naming a bay.
 */
export function BaysGuideSheet({ canName, note, onClose, onNameNow }: { canName: boolean; note: string; onClose: () => void; onNameNow: () => void }) {
  const t = useT();
  const bay4 = t('mdp.baysGuide.sampleBay', { n: 4 });
  const door2 = t('mdp.baysGuide.sampleDoor', { n: 2 });
  const [pick, setPick] = useState<BayPick>('bay');
  const bay = pick === 'bay' ? bay4 : pick === 'door' ? door2 : undefined;
  // What the sort screen says for a parcel sorted into a bag for Nakuru — the app's own sentence (logic.ts sortSummary).
  const sorted = { parcelId: 'SBG-1042', toteCode: 'BAG-17', toteId: 'tote_example', fillPct: 40, nextDestination: {} as SortView['nextDestination'], ...(bay ? { bay } : {}) } as SortView;
  const steps: LearnStep[] = [
    {
      id: 'what',
      title: t('mdp.baysGuide.whatTitle'),
      drawing: <DrawnFloor names={[t('mdp.baysGuide.sampleBay', { n: 1 }), t('mdp.baysGuide.sampleBay', { n: 2 }), door2]} />,
      body: <p class="t-body">{t('mdp.baysGuide.whatBody')}</p>,
    },
    {
      id: 'sort',
      title: t('mdp.baysGuide.sortTitle'),
      example: t('screens.learn.nothingSaved'),
      drawing: (
        <DrawnPhone label={t('mdp.baysGuide.drawSort')}>
          <p class="guide__said" role="status">
            {sortSummary(3, sorted, t)}
          </p>
        </DrawnPhone>
      ),
      body: (
        <>
          <p class="t-body">{t('mdp.baysGuide.sortBody')}</p>
          <p class="hint">{t('mdp.baysGuide.sortTry')}</p>
          <Choices
            label={t('mdp.bays.nameLabel')}
            value={pick}
            onChoose={setPick}
            options={[
              { value: 'none', said: t('mdp.baysGuide.noName') },
              { value: 'bay', said: bay4 },
              { value: 'door', said: door2 },
            ]}
          />
        </>
      ),
    },
    {
      id: 'card',
      title: t('mdp.baysGuide.cardTitle'),
      drawing: <DrawnBayCard bay={bay4} stop={EXAMPLE_STOPS[0]} />,
      body: <p class="t-body">{t('mdp.baysGuide.cardBody', { print: t('mdp.bays.print') })}</p>,
    },
    {
      id: 'name',
      title: t('mdp.baysGuide.nameTitle'),
      drawing: <DrawnFloor names={[bay4, t('mdp.baysGuide.sampleBay', { n: 2 }), door2]} />,
      body: <p class="t-body">{t('mdp.baysGuide.nameBody')}</p>,
    },
  ];
  return <LearnMoreSheet title={t('mdp.baysGuide.title')} steps={steps} onClose={onClose} final={<Final action={canName} label={t('mdp.baysGuide.nameNow')} note={note} onAct={onNameNow} />} />;
}

// --- cut-off times ---

/** The example: a stop whose bags leave by 16:00, and the time now, moved ten minutes at a time. */
const EXAMPLE_CUT_OFF_MIN = 16 * 60;
const EXAMPLE_NOW_MIN = 15 * 60;
const CLOCK_STEP_MIN = 10;
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Two clocks side by side: the time now and the stop's cut-off; the bag under them full by as much as the time has run. */
function DrawnClocks({ now, cutOff }: { now: number; cutOff: number }) {
  const t = useT();
  return (
    <div class="guide__clocks" role="group" aria-label={t('mdp.cutOffsGuide.drawTimes')}>
      <span class="guide__clock">
        <span class="guide__small">{t('mdp.cutOffsGuide.nowLabel')}</span>
        <b class="guide__time">{hhmm(now)}</b>
      </span>
      <span class="guide__arrow" aria-hidden="true">
        →
      </span>
      <span class="guide__clock guide__clock--cut">
        <span class="guide__small">{t('mdp.cutOffsGuide.cutLabel')}</span>
        <b class="guide__time">{hhmm(cutOff)}</b>
      </span>
    </div>
  );
}

/**
 * "Learn more about cut-off times". `canSet` false for the hub's people, for a hub whose clock is not known, or with no next stop yet:
 * then `note`. `zoneName` is the hub's clock as the card says it, where it has one; `required` at a sort centre.
 * 2026-12-10 — `chooseClock`, for the hub's owner while its clock is not known: the last step's button chooses it.
 */
export function CutOffsGuideSheet({ canSet, note, zoneName, required, chooseClock, onClose, onSetNow }: { canSet: boolean; note: string; zoneName?: string; required: boolean; chooseClock?: () => void; onClose: () => void; onSetNow: () => void }) {
  const t = useT();
  const [now, setNow] = useState(EXAMPLE_NOW_MIN);
  const left = EXAMPLE_CUT_OFF_MIN - now;
  const moment = cutOffMoment(left);
  const nowLabel = t('mdp.cutOffsGuide.nowLabel');
  const steps: LearnStep[] = [
    {
      id: 'what',
      title: t('mdp.cutOffsGuide.whatTitle'),
      drawing: <DrawnClocks now={EXAMPLE_NOW_MIN} cutOff={EXAMPLE_CUT_OFF_MIN} />,
      body: <p class="t-body">{t('mdp.cutOffsGuide.whatBody')}</p>,
    },
    {
      id: 'half',
      title: t('mdp.cutOffsGuide.halfTitle'),
      example: t('screens.learn.nothingSaved'),
      drawing: <DrawnClocks now={now} cutOff={EXAMPLE_CUT_OFF_MIN} />,
      body: (
        <>
          <p class="t-body">{t('mdp.cutOffsGuide.halfBodyMany', { min: CUT_OFF_TELL_MIN })}</p>
          <p class="hint">{t('mdp.cutOffsGuide.halfTry')}</p>
          <LearnStepper
            label={nowLabel}
            value={hhmm(now)}
            lessLabel={t('screens.learn.less', { what: nowLabel })}
            moreLabel={t('screens.learn.more', { what: nowLabel })}
            onLess={() => setNow((n) => Math.max(EXAMPLE_NOW_MIN, n - CLOCK_STEP_MIN))}
            onMore={() => setNow((n) => Math.min(EXAMPLE_CUT_OFF_MIN + CLOCK_STEP_MIN, n + CLOCK_STEP_MIN))}
            atLeast={now <= EXAMPLE_NOW_MIN}
            atMost={now >= EXAMPLE_CUT_OFF_MIN + CLOCK_STEP_MIN}
          />
          <p class="learn__result" role="status">
            {moment === 'filling' ? t('mdp.cutOffsGuide.momentFilling') : moment === 'closeNow' ? t('mdp.cutOffsGuide.momentClose', { left }) : t('mdp.cutOffsGuide.momentGone')}
          </p>
        </>
      ),
    },
    {
      id: 'clock',
      title: t('mdp.cutOffsGuide.clockTitle'),
      drawing: <DrawnClocks now={EXAMPLE_NOW_MIN} cutOff={EXAMPLE_CUT_OFF_MIN} />,
      body: (
        <>
          <p class="t-body">{zoneName ? t('mdp.cutOffs.clock', { zone: zoneName }) : t('mdp.cutOffs.noClock')}</p>
          <p class="t-body">{t(required ? 'mdp.cutOffsGuide.required' : 'mdp.cutOffsGuide.optional')}</p>
        </>
      ),
    },
    {
      id: 'set',
      title: t('mdp.cutOffsGuide.setTitle'),
      drawing: <DrawnClocks now={EXAMPLE_NOW_MIN} cutOff={EXAMPLE_CUT_OFF_MIN} />,
      body: <p class="t-body">{t('mdp.cutOffsGuide.setBody')}</p>,
    },
  ];
  const final = chooseClock ? <Final action label={t('mdp.cutOffs.chooseClock')} note={note} onAct={chooseClock} /> : <Final action={canSet} label={t('mdp.cutOffsGuide.setNow')} note={note} onAct={onSetNow} />;
  return <LearnMoreSheet title={t('mdp.cutOffsGuide.title')} steps={steps} onClose={onClose} final={final} />;
}

// --- hub counter ---

/** The most rows drawn one by one; more are said in words beside the shelf. */
const ROWS_DRAWN = 6;
const EXAMPLE_SHELF = { rows: 3, cols: 4 };

/** A hub, and the same hub with a counter at its door where people bring and collect parcels. */
function DrawnCounter() {
  const t = useT();
  return (
    <div class="guide__pair" role="group" aria-label={t('mdp.counterGuide.drawWhat')}>
      <span class="guide__building">
        <span class="guide__roof" aria-hidden="true" />
        <span class="guide__front">
          <span class="guide__bag" aria-hidden="true" />
          <span class="guide__bag" aria-hidden="true" />
        </span>
        <span class="guide__small">{t('mdp.counter.sortsOnly')}</span>
      </span>
      <span class="guide__building">
        <span class="guide__roof" aria-hidden="true" />
        <span class="guide__front">
          <span class="guide__bag" aria-hidden="true" />
          <span class="guide__window">{t('mdp.counterGuide.counterWord')}</span>
        </span>
        <span class="guide__small">{t('mdp.counter.handsOut')}</span>
      </span>
    </div>
  );
}

/** The counter's shelf: each place named by its column's letter and its row — words and numbers, no colour shown. */
function DrawnShelf({ rows, cols }: { rows: number; cols: number }) {
  const t = useT();
  const drawn = Math.min(rows, ROWS_DRAWN);
  return (
    <div class="guide__shelfwrap" role="group" aria-label={t('mdp.counterGuide.drawShelf')}>
      <span class="guide__shelf" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} aria-hidden="true">
        {Array.from({ length: drawn * cols }, (_, i) => (
          <span key={i} class="guide__place">
            {columnLetter(i % cols)}
            {Math.floor(i / cols) + 1}
          </span>
        ))}
      </span>
      {rows > drawn ? <span class="guide__small">{t('mdp.counterGuide.moreRows', { count: rows - drawn })}</span> : null}
    </div>
  );
}

/** What the card's own button would do from the last step: open the counter, or why not. */
export type CounterNow = { kind: 'open' } | { kind: 'note'; note: string };

/**
 * "Learn more about the hub counter". `now` the last step's action: opening it, for the hub's owner; else why there is none.
 * 2026-12-10 — `reopens`: the counter was opened once and is closed now: its last step says it opens again as it was.
 */
export function CounterGuideSheet({ now, reopens = false, onClose, onOpenNow }: { now: CounterNow; reopens?: boolean; onClose: () => void; onOpenNow: () => void }) {
  const t = useT();
  const [shelf, setShelf] = useState(EXAMPLE_SHELF);
  const rowsLabel = t('mdp.counter.rows');
  const colsLabel = t('mdp.counterGuide.colsLabel');
  const places = counterPlaces(shelf.rows, shelf.cols);
  const steps: LearnStep[] = [
    { id: 'what', title: t('mdp.counterGuide.whatTitle'), drawing: <DrawnCounter />, body: <p class="t-body">{t('mdp.counterGuide.whatBody')}</p> },
    {
      id: 'shelf',
      title: t('mdp.counterGuide.shelfTitle'),
      example: t('screens.learn.nothingSaved'),
      drawing: <DrawnShelf rows={shelf.rows} cols={shelf.cols} />,
      body: (
        <>
          <p class="t-body">{t('mdp.counterGuide.shelfBody')}</p>
          <p class="hint">{t('mdp.counterGuide.shelfTry')}</p>
          <LearnStepper
            label={rowsLabel}
            value={String(shelf.rows)}
            lessLabel={t('screens.learn.less', { what: rowsLabel })}
            moreLabel={t('screens.learn.more', { what: rowsLabel })}
            onLess={() => setShelf((s) => ({ ...s, rows: Math.max(COUNTER_ROWS.min, s.rows - 1) }))}
            onMore={() => setShelf((s) => ({ ...s, rows: Math.min(COUNTER_ROWS.max, s.rows + 1) }))}
            atLeast={shelf.rows <= COUNTER_ROWS.min}
            atMost={shelf.rows >= COUNTER_ROWS.max}
          />
          <LearnStepper
            label={colsLabel}
            value={String(shelf.cols)}
            lessLabel={t('screens.learn.less', { what: colsLabel })}
            moreLabel={t('screens.learn.more', { what: colsLabel })}
            onLess={() => setShelf((s) => ({ ...s, cols: Math.max(COUNTER_COLS.min, s.cols - 1) }))}
            onMore={() => setShelf((s) => ({ ...s, cols: Math.min(COUNTER_COLS.max, s.cols + 1) }))}
            atLeast={shelf.cols <= COUNTER_COLS.min}
            atMost={shelf.cols >= COUNTER_COLS.max}
          />
          <p class="learn__result" role="status">
            {t('mdp.counterGuide.placesThen', { count: places })} {t('mdp.counterGuide.lastPlace', { slot: slotName(`${SHELF_COLORS[shelf.cols - 1]}-${shelf.rows}`, t) })}
          </p>
        </>
      ),
    },
    { id: 'work', title: t('mdp.counterGuide.workTitle'), drawing: <DrawnCounter />, body: <p class="t-body">{t('mdp.counterGuide.workBody')}</p> },
    {
      id: 'open',
      title: t('mdp.counterGuide.openTitle'),
      drawing: <DrawnCounter />,
      body: (
        <>
          <p class="t-body">{t('mdp.counterGuide.openBody', { sortOnly: t('mdp.counter.toSortOnly') })}</p>
          {reopens ? <p class="t-body">{t('mdp.counterGuide.reopens', { openNow: t('mdp.counterGuide.openNow') })}</p> : null}
        </>
      ),
    },
  ];
  return (
    <LearnMoreSheet
      title={t('mdp.counterGuide.title')}
      steps={steps}
      onClose={onClose}
      final={<Final action={now.kind === 'open'} label={t('mdp.counterGuide.openNow')} note={now.kind === 'note' ? now.note : ''} onAct={onOpenNow} />}
    />
  );
}

// --- zones served ---

/** The example: a shop, and three hubs serving its zone — how far each is by road, and its sort fee. */
const EXAMPLE_HUBS: ReadonlyArray<Omit<ZoneHub, 'room'>> = [
  { id: 'A', km: 5, fee: 40 },
  { id: 'B', km: 5.4, fee: 30 },
  { id: 'C', km: 9, fee: 20 },
];

/** Your hub's zone in the middle of the zones around it. */
function DrawnZones() {
  const t = useT();
  return (
    <div class="guide__zones" role="group" aria-label={t('mdp.zonesGuide.drawZones')}>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} class={i === 4 ? 'guide__zone guide__zone--yours' : 'guide__zone'}>
          {i === 4 ? t('mdp.zonesGuide.yourZone') : i % 2 ? t('mdp.zonesGuide.nearZone') : ''}
        </span>
      ))}
    </div>
  );
}

/** The shop, and the three hubs with how far each is; the one its parcels go to marked in words and by a heavier frame. */
function DrawnChoice({ hubs, chosen }: { hubs: ZoneHub[]; chosen?: string }) {
  const t = useT();
  return (
    <div class="guide__route" role="group" aria-label={t('mdp.zonesGuide.drawWhich')}>
      <span class="guide__shop">{t('mdp.zonesGuide.shop')}</span>
      <span class="guide__hubs">
        {hubs.map((h) => (
          <span key={h.id} class={h.id === chosen ? 'guide__hub guide__hub--chosen' : 'guide__hub'}>
            <b>{t('mdp.zonesGuide.sampleHub', { letter: h.id })}</b>
            <span class="guide__small">{t('mdp.zones.km', { km: h.km.toLocaleString(readerLocale()) })}</span>
            <span class="guide__small">{t('mdp.zonesGuide.fee', { fee: h.fee })}</span>
            <span class="guide__small">{h.room ? t('mdp.zonesGuide.hasRoom') : t('mdp.zonesGuide.noRoom')}</span>
            {h.id === chosen ? <span class="guide__small">✓ {t('mdp.zonesGuide.chosen')}</span> : null}
          </span>
        ))}
      </span>
    </div>
  );
}

/** "Learn more about zones served". `canServe` false for the hub's people, or with no zone near to add: then `note`. */
export function ZonesGuideSheet({ canServe, note, onClose, onServeNow }: { canServe: boolean; note: string; onClose: () => void; onServeNow: () => void }) {
  const t = useT();
  const [room, setRoom] = useState<Record<string, boolean>>({ A: true, B: true, C: true });
  const hubs: ZoneHub[] = EXAMPLE_HUBS.map((h) => ({ ...h, room: room[h.id] }));
  const chosen = zoneHubFor(hubs);
  const steps: LearnStep[] = [
    { id: 'what', title: t('mdp.zonesGuide.whatTitle'), drawing: <DrawnZones />, body: <p class="t-body">{t('mdp.zonesGuide.whatBody')}</p> },
    {
      id: 'which',
      title: t('mdp.zonesGuide.whichTitle'),
      example: t('screens.learn.nothingSaved'),
      drawing: <DrawnChoice hubs={hubs} chosen={chosen} />,
      body: (
        <>
          <p class="t-body">{t('mdp.zonesGuide.whichBody')}</p>
          <p class="hint">{t('mdp.zonesGuide.whichTry')}</p>
          <div class="guide__choices">
            {hubs.map((h) => {
              const name = t('mdp.zonesGuide.sampleHub', { letter: h.id });
              return (
                <button
                  key={h.id}
                  type="button"
                  class={h.room ? 'guide__choice guide__choice--on' : 'guide__choice'}
                  aria-pressed={h.room}
                  onClick={() => setRoom((r) => ({ ...r, [h.id]: !r[h.id] }))}
                >
                  {t(h.room ? 'mdp.zonesGuide.roomOn' : 'mdp.zonesGuide.roomOff', { hub: name })}
                </button>
              );
            })}
          </div>
          <p class="learn__result" role="status">
            {t('mdp.zonesGuide.goesTo', { hub: t('mdp.zonesGuide.sampleHub', { letter: chosen ?? '' }) })}
          </p>
        </>
      ),
    },
    { id: 'serve', title: t('mdp.zonesGuide.serveTitle'), drawing: <DrawnZones />, body: <p class="t-body">{t('mdp.zonesGuide.serveBody')}</p> },
  ];
  return <LearnMoreSheet title={t('mdp.zonesGuide.title')} steps={steps} onClose={onClose} final={<Final action={canServe} label={t('mdp.zonesGuide.serveNow')} note={note} onAct={onServeNow} />} />;
}
