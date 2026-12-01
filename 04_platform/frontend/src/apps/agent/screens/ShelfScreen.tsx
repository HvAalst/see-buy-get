import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Note, ReadAloud, Sheet } from '../../../shared/ui';
import { colourName, columnLetter, slotName } from '../../../shared/shelfSlot';
import { getLocale, useT, type Translate, readerLocale } from '../../../shared/i18n';
import { printShelfLabels, saveShelfLabels, shelfLabelsHtml } from '../shelf-labels';
import { DEFAULT_BAG_BAYS, MAX_BAG_BAYS, MAX_CLOSED_BAG_ROOM, MIN_SHELF_SLOTS, SHELF_COLORS, gridDims } from '../logic';
import type { AgentActions, AgentState } from '../useAgentApp';
import type { ShelfSlotView } from '../types';

export interface ShelfScreenProps {
  state: AgentState;
  actions: AgentActions;
}

const MAX_ROWS = 30;
const MAX_COLS = SHELF_COLORS.length; // one distinct colour per column — beyond this they repeat

/**
 * The pickup shelf, set up by the shop itself. The backend models the grid (rows × colour columns →
 * "Green-3" slots) and hands parcels to the first free slot; this screen is the agent-facing half: see the
 * current shelf with what's on it, size it, and mark BUNDLE slots — slots that pool small parcels (letters,
 * envelopes) instead of each burning a whole slot. Shrinking is blocked while it would strand a parcel;
 * a slot's type can only change while it is empty (so pooled parcels are never orphaned).
 *
 * 2026-12-01 (the owner: "They can set rows and columns but in their screen they are not named. Also i wonder if they
 * could click the grid and see which parcels are in their storage shelf"): every column is headed by its letter, the
 * colours are named under the grid in the reader's language, a cell reads as its place ("D3"), and a TAKEN place opens
 * to list what stands in it. An empty place still switches bundle on and off, so the two taps never meet.
 */
export function ShelfScreen({ state, actions }: ShelfScreenProps) {
  const t = useT();
  const grid = state.shelf;

  useEffect(() => {
    if (state.shelfState === 'idle') void actions.loadShelf();
  }, [state.shelfState, actions]);

  const cur = gridDims(grid?.grid);
  const loadedBundles = useMemo(() => (grid?.grid ?? []).filter((s) => s.consolidation).map((s) => s.label), [grid]);

  const [rows, setRows] = useState<number | null>(null);
  const [cols, setCols] = useState<number | null>(null);
  const [bundles, setBundles] = useState<Set<string>>(new Set());
  /** The taken place whose contents are shown, by its label as the server keeps it ("Green-3"). */
  const [seen, setSeen] = useState<string | null>(null);
  /** The print page could not be opened (a phone that blocks new windows): said, with the file as the way out. */
  const [labelsBlocked, setLabelsBlocked] = useState(false);
  // Adopt the server's current dimensions + bundle slots once the grid lands (never clobber a live edit).
  useEffect(() => {
    if (cur && rows === null) {
      setRows(cur.rows);
      setCols(cur.cols);
      setBundles(new Set(loadedBundles));
    }
  }, [cur, rows, loadedBundles]);

  if (!grid && state.shelfState === 'loading') return <div class="scr"><p class="hint">{t('agent.shelf.loading')}</p></div>;
  if (!grid && state.shelfState === 'error' && state.shelfError) return <div class="scr"><ErrorNote error={state.shelfError} onRetry={() => void actions.loadShelf()} /></div>;
  if (!grid) return <div class="scr" />;

  const r = rows ?? cur?.rows ?? 4;
  const c = cols ?? cur?.cols ?? 5;

  // Occupancy from the server grid: a normal slot's occupiedBy, or a bundle slot's pooled items.
  const occAt = (row: number, col: number) => grid.grid.find((s) => s.row === row && s.col === col);
  const itemCount = (s?: { occupiedBy?: string; items?: string[] }) => (s?.items ? s.items.length : s?.occupiedBy ? 1 : 0);
  const occupied = grid.grid.filter((s) => itemCount(s) > 0);
  const orphan = occupied.filter((s) => s.row > r || s.col > c); // occupied slots the new dimensions would remove
  const total = r * c;
  const free = total - occupied.filter((s) => s.row <= r && s.col <= c).length;

  // The bundle labels inside the current dimensions — the save payload + the "changed" comparison.
  const bundlePayload: string[] = [];
  for (let ci = 0; ci < c; ci += 1) {
    const color = SHELF_COLORS[ci % SHELF_COLORS.length];
    for (let ri = 1; ri <= r; ri += 1) {
      const label = `${color}-${ri}`;
      if (bundles.has(label)) bundlePayload.push(label);
    }
  }

  const belowMin = total < MIN_SHELF_SLOTS;
  const dimsChanged = !cur || r !== cur.rows || c !== cur.cols;
  const bundlesChanged = bundlePayload.length !== loadedBundles.length || bundlePayload.some((l) => !loadedBundles.includes(l));
  const canSave = (dimsChanged || bundlesChanged) && !belowMin && orphan.length === 0;

  // What stands in the place that was tapped: the grid knows which parcels, the shop's list knows since when.
  const seenParcels = slotContents(grid.grid, seen, state.shopParcels);

  /** From a place straight to its parcel in Hand out, found by its code. */
  const handOut = (parcelId: string) => {
    setSeen(null);
    openInHandOut(actions, parcelId);
  };

  // The labels for the shelf as it is shown here, in the language the app is read in.
  const labels = () => shelfLabelsHtml(r, c, t, getLocale());
  const printLabels = () => setLabelsBlocked(!printShelfLabels(labels()));

  const toggleBundle = (label: string) =>
    setBundles((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });

  return (
    <div class="scr">
      <h1 class="scr__title">{t('agent.shelf.title')}</h1>
      <p class="scr__lede">{t('agent.shelf.lede')}</p>

      {/* A refused change names the slot and the parcel standing in it — a parcel that arrived after this screen
          was read, so the screen's own warning below could not have known. That sentence is the server's, and is shown. */}
      {state.error ? <ErrorNote error={state.error} showDetail={state.error.code === 'INVALID_STATE' || state.error.code === 'INVALID_INPUT'} /> : null}

      <Card>
        <Stepper id="shelf-rows" label={t('agent.shelf.rows')} value={r} min={1} max={MAX_ROWS} onChange={setRows} />
        <Stepper id="shelf-cols" label={t('agent.shelf.cols')} value={c} min={1} max={MAX_COLS} onChange={setCols} />
        <p class="card__note">{t('agent.shelf.freeOf', { free, total })}</p>
      </Card>

      <div class={`shelfgrid${c > 7 ? ' shelfgrid--dense' : ''}`} role="group" aria-label={t('agent.shelf.gridAria')}>
        {/* Each column's letter over it, on its colour: what the shop writes on the shelf itself. */}
        <div class="shelfgrid__row shelfgrid__row--head" aria-hidden="true">
          {Array.from({ length: c }, (_, ci) => (
            <span key={ci} class={`shelfhead shelfcell--${SHELF_COLORS[ci % SHELF_COLORS.length].toLowerCase()}`}>{columnLetter(ci)}</span>
          ))}
        </div>
        {Array.from({ length: r }, (_, ri) => (
          <div class="shelfgrid__row" key={ri}>
            {Array.from({ length: c }, (_, ci) => {
              const color = SHELF_COLORS[ci % SHELF_COLORS.length];
              const label = `${color}-${ri + 1}`;
              const isBundle = bundles.has(label);
              const n = itemCount(occAt(ri + 1, ci + 1));
              const taken = n > 0; // a slot's type can only change while it is empty: a taken one opens instead
              const name = slotName(label, t);
              const aria = isBundle
                ? (n === 1 ? t('agent.shelf.slotBundleAriaOne', { label: name }) : t('agent.shelf.slotBundleAriaMany', { label: name, count: n }))
                : n > 0
                  ? t('agent.shelf.slotTakenAria', { label: name })
                  : t('agent.shelf.slotFreeAria', { label: name });
              return (
                <button
                  key={ci}
                  type="button"
                  class={`shelfcell shelfcell--${color.toLowerCase()}${isBundle ? ' shelfcell--bundle' : ''}${n > 0 ? ' shelfcell--taken' : ''}`}
                  aria-pressed={taken ? undefined : isBundle}
                  aria-haspopup={taken ? 'dialog' : undefined}
                  aria-label={aria}
                  onClick={() => (taken ? setSeen(label) : toggleBundle(label))}
                >
                  {columnLetter(ci)}{ri + 1}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* The colours by name, in the reader's language: a tint alone does not say "teal". */}
      <ul class="shelfcols" aria-label={t('agent.shelf.colsAria')}>
        {Array.from({ length: c }, (_, ci) => {
          const color = SHELF_COLORS[ci % SHELF_COLORS.length];
          return (
            <li key={ci} class="shelfcols__item">
              <span class={`shelfhead shelfcell--${color.toLowerCase()}`}>{columnLetter(ci)}</span> {colourName(color, t)}
            </li>
          );
        })}
      </ul>

      <p class="card__note" style="margin-top:8px">{t('agent.shelf.markHint', { example: slotName('Green-3', t) })}</p>
      <p class="card__note" style="margin-top:8px">{t('agent.shelf.seeHint')}</p>
      <p class="card__note" style="margin-top:8px">{t('agent.shelf.bundleHint')}</p>

      <div class="shelflegend" aria-hidden="true">
        <span class="shelflegend__item"><span class="shelfcell shelfcell--legendfree" /> {t('agent.shelf.legendFree')}</span>
        <span class="shelflegend__item"><span class="shelfcell shelfcell--legendfree shelfcell--taken" /> {t('agent.shelf.legendTaken')}</span>
        <span class="shelflegend__item"><span class="shelfcell shelfcell--legendfree shelfcell--bundle" /> {t('agent.shelf.legendBundle')}</span>
      </div>

      {/* The other pile in the room. The shelf holds parcels waiting for a customer; these are the bags
          waiting for a bus, and until now nothing asked how many the shop could actually stand on its floor. */}
      {/* The same letters, colours and numbers for the shelf on the wall: printed here, or saved to print elsewhere. */}
      <Card label={t('agent.shelf.labelsTitle')}>
        <p class="card__note">{t('agent.shelf.labelsBody')}</p>
        <div class="shelflabels">
          <Button variant="outline" chevron={false} disabled={belowMin} onClick={printLabels}>{t('agent.shelf.labelsPrint')}</Button>
          <Button variant="outline" chevron={false} disabled={belowMin} onClick={() => saveShelfLabels(labels())}>{t('agent.shelf.labelsSave')}</Button>
        </div>
        {labelsBlocked ? <Note tone="warn" icon="warning" title={t('agent.shelf.labelsBlocked')} /> : null}
      </Card>

      <BagBays state={state} actions={actions} />

      {belowMin ? <Note tone="warn" icon="warning" title={t('agent.shelf.minSlots', { min: MIN_SHELF_SLOTS })} /> : null}
      {orphan.length ? (
        <Note tone="warn" icon="warning" title={orphan.length === 1 ? t('agent.shelf.orphanOne', { count: orphan.length }) : t('agent.shelf.orphanMany', { count: orphan.length })} />
      ) : null}

      <div class="scr__cta">
        <Button busy={state.busy === 'shelf'} disabled={!canSave} onClick={() => void actions.saveShelf(r, c, bundlePayload)}>
          {t('agent.shelf.save')}
        </Button>
      </div>

      <div class="scr__foot">
        <ReadAloud text={() => t('agent.shelf.aloud', { total, free })} label={t('agent.readAloud')} />
      </div>

      <Sheet open={seenParcels.length > 0} onClose={() => setSeen(null)} title={seen ? t('agent.shelf.inSlotTitle', { slot: slotName(seen, t) }) : ''}>
        <p class="card__note">{t('agent.shelf.inSlotCount', { count: seenParcels.length })}</p>
        <div class="rows" role="list">
          {seenParcels.map(({ id, parcel }) => (
            // One tap from the place to the parcel's own hand-over: the code is carried, nothing is typed.
            <button key={id} type="button" class="row" role="listitem" aria-label={t('agent.shelf.inSlotHandOutAria', { parcel: id })} onClick={() => handOut(id)}>
              <span class="row__body">
                <span class="row__t mono">{id}</span>
                <span class="row__s">{[slotParcelLine(parcel, t), t('agent.shelf.inSlotHandOut')].filter(Boolean).join(' · ')}</span>
              </span>
              <span class="row__chev" aria-hidden="true" />
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/**
 * From a place on the shelf to its parcel's own hand-over: the Hand out screen, with the parcel already found by its
 * code. The screen first (it clears what was there), then the parcel — the other way round and the screen would open empty.
 */
export function openInHandOut(actions: Pick<AgentActions, 'go' | 'findRelease'>, parcelId: string): void {
  actions.go('release');
  void actions.findRelease(parcelId);
}

/**
 * The parcels standing in one place of the shelf: every one the grid has there (several in a bundle slot), each with what
 * the shop's own list knows of it. Nothing for a place that is empty, or that this shelf does not have.
 */
export function slotContents<P extends { parcelId: string }>(grid: ShelfSlotView[], label: string | null, parcels: P[]): Array<{ id: string; parcel?: P }> {
  const slot = label ? grid.find((s) => s.label === label) : undefined;
  const ids = slot ? (slot.consolidation ? (slot.items ?? []) : slot.occupiedBy ? [slot.occupiedBy] : []) : [];
  return ids.map((id) => ({ id, parcel: parcels.find((p) => p.parcelId === id) }));
}

/**
 * What is known of a parcel standing in a place: since when it waits, and whether its free days are over. A parcel the
 * shop's list does not carry (it was read a moment before the parcel came) is still named by its code, with no line.
 */
export function slotParcelLine(parcel: { readyAt?: string; status?: string } | undefined, t: Translate): string {
  if (!parcel) return '';
  return [parcel.readyAt ? t('agent.shelf.inSlotSince', { when: new Date(parcel.readyAt).toLocaleDateString(readerLocale()) }) : '', parcel.status === 'Unclaimed' ? t('agent.counter.unclaimed') : ''].filter(Boolean).join(' · ');
}

/**
 * Bag space — how many outbound bags this shop works on at once, and (2026-11-06) how many closed ones it can keep waiting.
 *
 * The same declaration as the shelf, for the other pile in the room: a kiosk has space for a couple, a
 * hardware store for plenty, and only the shopkeeper knows which they are. It matters because a bag is
 * refused once the floor is full, and because the bag plan then has to say WHICH destinations to pack
 * first rather than listing everything that is waiting.
 *
 * Two numbers, because the two kinds of bag need different room (the owner: "open bags need space to work around, but full
 * bags can be kept in any empty corner, but that differs from shop to shop"): an open bag needs space beside the counter;
 * a closed one waiting for a driver can stand in any corner — as many as the shop says. A closed bag with no corner left
 * stands where it was filled, and takes a place to work in.
 */
function BagBays({ state, actions }: ShelfScreenProps) {
  const t = useT();
  const current = state.agent?.bagBays ?? DEFAULT_BAG_BAYS;
  const currentCorner = state.agent?.closedBagRoom ?? 0;
  const [bays, setBays] = useState<number | null>(null);
  const [corner, setCorner] = useState<number | null>(null);
  const n = bays ?? current;
  const c = corner ?? currentCorner;
  return (
    <Card label={t('agent.shelf.baysTitle')}>
      <Stepper id="bag-bays" label={t('agent.shelf.baysLabel')} value={n} min={1} max={MAX_BAG_BAYS} onChange={setBays} />
      <Stepper id="bag-corner" label={t('agent.shelf.cornerLabel')} value={c} min={0} max={MAX_CLOSED_BAG_ROOM} onChange={setCorner} />
      <p class="card__note">{t('agent.shelf.baysNote')}</p>
      <Button variant="outline" chevron={false} busy={state.busy === 'bag-bays'} disabled={n === current && c === currentCorner} onClick={() => void actions.saveBagBays(n, c)}>
        {t('agent.shelf.baysSave')}
      </Button>
    </Card>
  );
}

function Stepper({ id, label, value, min, max, onChange }: { id: string; label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const t = useT();
  return (
    <div class="stepper">
      <span class="stepper__label" id={`${id}-l`}>{label}</span>
      <div class="stepper__ctrl" role="group" aria-labelledby={`${id}-l`}>
        <button type="button" class="stepper__btn" aria-label={t('agent.shelf.decrease')} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
        <span class="stepper__val" aria-live="polite">{value}</span>
        <button type="button" class="stepper__btn" aria-label={t('agent.shelf.increase')} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
      </div>
    </div>
  );
}
