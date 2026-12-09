import { Fragment } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { Icon, Listing, ServerListing, refusalSentence, useServerListing } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { useT, readerLocale, type MessageKey } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import type { TowerActions } from '../useTowerApp';

/** Staff's out-of-service order on one vehicle, as staff read it: since when, why, and which of us made it. */
export interface VehicleOrderShown {
  reason: string;
  at: string;
  by?: string;
}

/** One of a fleet's vehicles as staff read it (GET fleet/managers/:did/vehicles). */
export interface StaffVehicleRow {
  vehicleId: string;
  plate: string;
  vehicleClass: string;
  status: string;
  onShiftWith?: string;
  outOfService?: VehicleOrderShown;
}

/** One step of a vehicle's staff history: out of service, or back in service — when, by whom, why. Newest first. */
export interface VehicleStaffStep {
  act: 'outOfService' | 'backInService';
  at: string;
  by?: string;
  reason: string;
}

const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

/** The order in one line, as staff read it: "Out of service since {when}, by {name}: “{reason}”". */
export function vehicleOrderLine(order: VehicleOrderShown, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  return order.by
    ? t('tower.vehicleOrder.line', { when: when(order.at), name: order.by, reason: order.reason })
    : t('tower.vehicleOrder.lineNoName', { when: when(order.at), reason: order.reason });
}

/**
 * 2026-12-09 — A FLEET'S VEHICLES, WHERE STAFF TAKE ONE OUT OF SERVICE (w2-fleet 1; common practice: an out-of-service order on one
 * vehicle, as a roadside inspector or a platform's trust team gives it — with why, and a return to service that says why too).
 * Opened from the fleet's row in The fleets, by vetting. Read from the server a page at a time, searched there, those out of service
 * first. Each vehicle says whether it is out of service — in words and with a tag, never by its look alone — and opens to the order,
 * its history and the act.
 */
export function FleetVehiclesStaff({ did, actions, by }: { did: string; actions: TowerActions; /** The member of staff's name, for a sign-in that carries none. */ by?: string }) {
  const t = useT();
  const [turn, setTurn] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const list = useServerListing<StaffVehicleRow>(
    async (ask) => {
      const r = await actions.client()?.api.fleetVehicles(did, ask);
      const page = r && !r.error ? (r.data as { items: StaffVehicleRow[]; total: number } | undefined) : undefined;
      return page ?? null;
    },
    [did, turn],
  );
  return (
    <div class="twr-clear">
      <p class="chint">{t('tower.vehicleOrder.vehiclesNote')}</p>
      {done ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      <ServerListing
        list={list}
        placeholder={t('tower.vehicleOrder.search')}
        loading={<p class="cons__empty">{t('tower.queues.loading')}</p>}
        empty={<p class="cons__empty">{t('tower.vehicleOrder.vehiclesNone')}</p>}
        failed={
          <p class="cons__empty">
            {t('common.listFailed')}{' '}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={list.reload}>
              {t('tower.record.checkAgain')}
            </button>
          </p>
        }
      >
        {(shown) => (
          <div class="crows">
            {shown.map((v) => (
              <Fragment key={v.vehicleId}>
                <button type="button" class={`crow${open === v.vehicleId ? ' crow--on' : ''}`} aria-expanded={open === v.vehicleId} onClick={() => setOpen(open === v.vehicleId ? null : v.vehicleId)}>
                  <span class="cface" aria-hidden="true">
                    <Icon name="truck" size={18} />
                  </span>
                  <span class="crow__body">
                    <span class="crow__top">
                      <span class="crow__name">{v.plate}</span>
                      {v.outOfService ? <span class={ctag('danger')}>{t('tower.vehicleOrder.tag')}</span> : null}
                    </span>
                    <span class="crow__sub">{v.onShiftWith ? t('tower.papers.onShiftWith', { name: v.onShiftWith }) : t('tower.papers.offShiftShort')}</span>
                  </span>
                  <span class="crow__tail">
                    <Icon name={open === v.vehicleId ? 'chevronDown' : 'chevronRight'} size={16} />
                  </span>
                </button>
                {open === v.vehicleId ? (
                  <div class="twr-clear">
                  <VehicleOrder
                    vehicleId={v.vehicleId}
                    plate={v.plate}
                    order={v.outOfService}
                    actions={actions}
                    by={by}
                    onDone={(said) => {
                      setDone(said);
                      setTurn((n) => n + 1);
                    }}
                  />
                  </div>
                ) : null}
              </Fragment>
            ))}
          </div>
        )}
      </ServerListing>
    </div>
  );
}

/**
 * One vehicle's order as staff read it, its staff history, and the act: take it out of service, or put it back — each with why.
 * Keyed by the order it lifts (as a fleet's stop is): an order made by somebody else meanwhile empties the words, so words written
 * to take it out of service are never sent as why it may carry again; and the server is told which order is lifted.
 */
export function VehicleOrder({ vehicleId, plate, order, actions, by, onDone }: { vehicleId: string; plate: string; order?: VehicleOrderShown; actions: TowerActions; by?: string; onDone: (said: string) => void }) {
  const t = useT();
  return (
    <>
      {order ? <p class="chint">{vehicleOrderLine(order, t)}</p> : null}
      <VehicleStaffHistory key={order?.at ?? 'none'} vehicleId={vehicleId} actions={actions} />
      <VehicleOrderAct key={order ? `back:${order.at}` : 'out'} back={Boolean(order)} since={order?.at} vehicleId={vehicleId} plate={plate} actions={actions} by={by} onDone={onDone} />
    </>
  );
}

function VehicleOrderAct({ back, since, vehicleId, plate, actions, by, onDone }: { back: boolean; since?: string; vehicleId: string; plate: string; actions: TowerActions; by?: string; onDone: (said: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const send = async () => {
    const api = actions.client()?.api;
    if (!api) return;
    setBusy(true);
    const named = by ? { by } : {};
    const r = back
      ? await api.vehicleBackInService(vehicleId, { reason: why.trim(), ...named, ...(since ? { since } : {}) })
      : await api.vehicleOutOfService(vehicleId, { reason: why.trim(), ...named });
    setBusy(false);
    if (r.error) return setRefusal(r.error);
    setRefusal(null);
    setOpen(false);
    setWhy('');
    onDone(t(back ? 'tower.vehicleOrder.backDone' : 'tower.vehicleOrder.done', { plate }));
  };
  return (
    <>
      <span class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--ghost cbtn--sm"
          disabled={busy}
          aria-expanded={open}
          onClick={() => {
            setRefusal(null);
            setOpen(!open);
          }}
        >
          {t(back ? 'tower.vehicleOrder.backAsk' : 'tower.vehicleOrder.ask')}
        </button>
      </span>
      {open ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t(back ? 'tower.vehicleOrder.backWhy' : 'tower.vehicleOrder.why')}</span>
            <textarea class="ctextarea" rows={2} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
          </label>
          <p class="chint">{t(back ? 'tower.vehicleOrder.backNote' : 'tower.vehicleOrder.note')}</p>
          {refusal ? (
            <p class="cerr" role="alert">
              {refusalSentence(refusal)}
            </p>
          ) : null}
          <span class="twr-clear__act">
            <button type="button" class={back ? 'cbtn cbtn--primary cbtn--sm' : 'cbtn cbtn--danger cbtn--sm'} disabled={busy || !why.trim()} onClick={() => void send()}>
              {t(back ? 'tower.vehicleOrder.backDo' : 'tower.vehicleOrder.do')}
            </button>
          </span>
        </>
      ) : null}
    </>
  );
}

/** Every out-of-service order and every way back of one vehicle: when, who, why. Read each time it is opened; staff's alone. */
function VehicleStaffHistory({ vehicleId, actions }: { vehicleId: string; actions: TowerActions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<VehicleStaffStep[] | null>(null);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const asked = useRef(0);
  const read = async () => {
    const api = actions.client()?.api;
    if (!api) return;
    const mine = ++asked.current;
    setSteps(null);
    setRefusal(null);
    const r = await api.vehicleStaffHistory(vehicleId);
    if (mine !== asked.current) return;
    if (r.error) return setRefusal(r.error);
    setSteps((r.data as { items?: VehicleStaffStep[] } | undefined)?.items ?? []);
  };
  const what = (s: VehicleStaffStep) => t(s.act === 'outOfService' ? 'tower.vehicleOrder.step.out' : 'tower.vehicleOrder.step.back');
  return (
    <>
      <span class="twr-clear__act">
        <button
          type="button"
          class="cbtn cbtn--ghost cbtn--sm"
          aria-expanded={open}
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void read();
          }}
        >
          <Icon name="clock" size={14} />
          {t('tower.fleets.history')}
        </button>
      </span>
      {open ? (
        <>
          <p class="chint">{t('tower.vehicleOrder.historyNote')}</p>
          {refusal ? (
            <p class="cerr" role="alert">
              {refusalSentence(refusal)}
            </p>
          ) : steps === null ? (
            <p class="cons__empty">{t('tower.queues.loading')}</p>
          ) : steps.length === 0 ? (
            <p class="cons__empty">{t('tower.vehicleOrder.historyNone')}</p>
          ) : (
            <Listing rows={steps} words={(s) => [what(s), s.by, s.reason, when(s.at)]}>
              {(shown) => (
                <div class="crows">
                  {shown.map((s, i) => (
                    <div class="crow crow--static" key={`${s.at}:${s.act}:${i}`}>
                      <span class="crow__body">
                        <span class="crow__top">
                          <span class="crow__name">{what(s)}</span>
                        </span>
                        <span class="crow__sub">{when(s.at)}</span>
                        {s.by ? <span class="crow__sub">{t('tower.badgePhotos.historyBy', { by: s.by })}</span> : null}
                        <span class="crow__sub">{t('tower.badgePhotos.historyWhy', { reason: s.reason })}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Listing>
          )}
        </>
      ) : null}
    </>
  );
}
