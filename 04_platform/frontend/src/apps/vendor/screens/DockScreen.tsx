import { useState } from 'preact/hooks';
import { BagCloseFields } from '../../../shared/BagSealFields';
import { closeReady, closureBody, EMPTY_BAG_CLOSE, type BagCloseForm } from '../../../shared/bagSeal';
import { Button, Card, ErrorNote, Explainer, GlanceNumber, Listing, LiveBagTag, Note, Sheet } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { dockBlockers, stagingTone } from '../logic';
import type { VendorActions, VendorState } from '../useVendorApp';
import { HubHandIn } from './HubHandIn';
import { AnotherWaySheet } from '../../../shared/AnotherWaySheet';
import { PinOnMap } from '../../../shared/ui/PinOnMap';

/**
 * The store's own dock — the screen for a capability that has been backend-complete and invisible.
 *
 * Two screens in one, because a store is in one of two states and the second only exists after a decision:
 *
 *  - NO DOCK: an explanation and an offer. This half matters most. The dock has existed for months and no
 *    merchant could discover it, so the empty state has to sell the idea, not just host a form.
 *  - A DOCK: the day's bagging work — what is waiting, grouped by where it is going, the bags on the floor,
 *    and how much floor is left.
 */
export function DockScreen({ state, actions }: { state: VendorState; actions: VendorActions }) {
  const dock = state.vendor?.collection;
  // Reading B — the other way parcels leave the store: brought to a hub in bulk. A store with a dock of its own works that
  // first. One without leads with the hub where it has parcels or arrivals there — the screen's title is then the hub's,
  // and the offer of a dock follows; otherwise the offer leads, and the hub's short line follows it.
  const [hubWork, setHubWork] = useState(false);
  const hubFirst = !dock && hubWork;
  const hub = <HubHandIn key="hub" api={actions.hubs} vendorId={state.vendor?.vendorId ?? null} onWork={setHubWork} onMoney={() => void actions.refresh()} lead={hubFirst} />;
  const offer = <DockOffer key="offer" state={state} actions={actions} lead={!hubFirst} />;
  return (
    <div class="scr">
      {state.error ? <ErrorNote error={state.error} onRetry={() => void actions.loadDock()} /> : null}
      {dock ? <DockWork state={state} actions={actions} /> : null}
      {dock ? hub : hubFirst ? [hub, offer] : [offer, hub]}
    </div>
  );
}

/* ------------------------------------------------------------------ no dock -- */

/**
 * What a dock IS, in the terms a merchant weighs it in — a saved trip and one handover fewer — and the
 * things it is not, stated plainly so nobody enables it expecting a shop counter.
 */
function DockOffer({ state, actions, lead = true }: { state: VendorState; actions: VendorActions; lead?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [zone, setZone] = useState('');
  const [bays, setBays] = useState('2');
  const [corner, setCorner] = useState('0');
  // Starts at the storefront pin, which is usually close and always a better start than nothing — but it is
  // editable, because the loading door is not the shop window.
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(state.vendor?.location ?? null);

  const blockers = dockBlockers({ label, zone, point, bays, corner }, t);

  return (
    <>
      {lead ? <h1 class="scr__title">{t('vendor.dock.offerTitle')}</h1> : <h2 class="scr__section">{t('vendor.dock.offerTitle')}</h2>}
      <Explainer who={state.vendor?.did} id="vendor.dock.how" text={t('vendor.dock.offerLede')} />

      <Card title={t('vendor.dock.whatTitle')}>
        <ul class="bullets">
          <li>{t('vendor.dock.what1')}</li>
          <li>{t('vendor.dock.what2')}</li>
          <li>{t('vendor.dock.what3')}</li>
        </ul>
        {/* The limits sit on the same card as the benefits rather than buried below them — a dock is
            outbound only, and a store that enabled it expecting returns would find out from a driver. */}
        <p class="card__note">{t('vendor.dock.notNote')}</p>
      </Card>

      <div class="scr__cta">
        <Button onClick={() => setOpen(true)}>{t('vendor.dock.setUp')}</Button>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title={t('vendor.dock.setUp')}>
        <div class="field">
          <label class="field__label" for="dock-label">
            {t('vendor.dock.labelLabel')}
          </label>
          <input id="dock-label" class="input" value={label} onInput={(e) => setLabel(e.currentTarget.value)} placeholder={t('vendor.dock.labelPlaceholder')} />
          <p class="card__note">{t('vendor.dock.labelNote')}</p>
        </div>

        <div class="field" style="margin-top:12px">
          <label class="field__label" for="dock-zone">
            {t('vendor.dock.zoneLabel')}
          </label>
          <input id="dock-zone" class="input" value={zone} onInput={(e) => setZone(e.currentTarget.value)} />
          <p class="card__note">{t('vendor.dock.zoneNote')}</p>
        </div>

        <div class="field" style="margin-top:12px">
          <label class="field__label" for="dock-bays">
            {t('vendor.dock.baysLabel')}
          </label>
          <input id="dock-bays" class="input" type="number" min="1" inputMode="numeric" value={bays} onInput={(e) => setBays(e.currentTarget.value)} />
          <p class="card__note">{t('vendor.dock.baysNote')}</p>
        </div>

        <div class="field" style="margin-top:12px">
          <label class="field__label" for="dock-corner">
            {t('vendor.dock.cornerLabel')}
          </label>
          <input id="dock-corner" class="input" type="number" min="0" inputMode="numeric" value={corner} onInput={(e) => setCorner(e.currentTarget.value)} />
          <p class="card__note">{t('vendor.dock.cornerNote')}</p>
        </div>

        <div class="field" style="margin-top:12px">
          <span class="field__label">{t('vendor.dock.pinLabel')}</span>
          <p class="card__note">{t('vendor.dock.pinNote')}</p>
          <div style="margin-top:10px">
            <PinOnMap
              id="dock-pin-search"
              title={t('vendor.dock.pinLabel')}
              mapLabel={t('vendor.dock.pinMapLabel')}
              pins={state.points.filter((p) => p.location).map((p) => ({ id: p.did, label: p.shopName, point: p.location! }))}
              onPin={setPoint}
              pin={point}
              // The storefront pin orients the map without claiming to BE the answer: the loading door is
              // usually near it and almost never on it.
              reference={point ? null : (state.vendor?.location ?? null)}
            />
          </div>
        </div>

        <div class="scr__cta">
          <Button
            disabled={Boolean(blockers)}
            busy={state.busy === 'dock-enable'}
            onClick={() => {
              if (blockers || !point) return;
              void actions.enableDock({ label: label.trim(), zone: zone.trim(), location: point, bays: Number(bays), closedRoom: Number(corner) });
              setOpen(false);
            }}
          >
            {t('vendor.dock.enable')}
          </Button>
          {blockers ? <p class="hint" style="margin-top:8px">{blockers}</p> : null}
        </div>
      </Sheet>
    </>
  );
}

/* ------------------------------------------------------------ the day's work -- */

function DockWork({ state, actions }: { state: VendorState; actions: VendorActions }) {
  const t = useT();
  const dock = state.vendor!.collection!;
  const plan = state.dock;
  // Round 36 — the bag being closed for the road, and how.
  const [closingBag, setClosingBag] = useState<string | null>(null);
  // 2026-12-03 — a bag's tag shown on the screen: its QR code and check code, for the driver. 2026-12-04 — the QR code
  // changes every 30 seconds, asked for while it is shown (the owner: "I love the idea of point 1 and 2").
  const [tagOf, setTagOf] = useState<string | null>(null);
  const tagBag = plan?.bags.find((b) => b.code === tagOf);
  // 2026-11-06 — the group being sent another way (its key and its parcels).
  const [another, setAnother] = useState<{ key: string; parcelIds: string[] } | null>(null);
  const [closing, setClosing] = useState<BagCloseForm>(EMPTY_BAG_CLOSE);
  // 'idle' counts as loading: this loads after mount, and flashing "nothing to bag" at a store with a full
  // floor would be worse than a moment of nothing (the register epic's lesson).
  const loading = state.dockState === 'idle' || state.dockState === 'loading';

  if (loading && !plan) return <p class="hint">{t('vendor.dock.loading')}</p>;
  if (!plan) return null;

  const { staging } = plan;
  return (
    <>
      <h1 class="scr__title">{dock.label}</h1>
      <p class="scr__lede">{t('vendor.dock.workLede', { zone: dock.zone })}</p>

      {/* The floor as one figure and its bar: how much of the room the store DECLARED is in use. `alert`
          turns it red only when genuinely full, never merely busy — two bays with one bag is 50% and not a
          problem, and colouring that would teach the store to ignore the colour. */}
      <GlanceNumber
        value={staging.used}
        label={t('vendor.dock.onFloor')}
        percent={staging.capacity > 0 ? Math.round((staging.used / staging.capacity) * 100) : 0}
        sub={t('vendor.dock.floorSub', { used: String(staging.used), capacity: String(staging.capacity), free: String(staging.free) })}
        alert={stagingTone(staging) === 'warn'}
      />

      {/* A full floor is a real refusal rather than a warning — openDockBag rejects — so it is said before
          the store taps, not after. */}
      {staging.free === 0 ? <Note tone="warn" icon="warning" title={t('vendor.dock.fullTitle')} detail={t('vendor.dock.fullDetail', { n: String(staging.capacity) })} /> : null}
      {/* 2026-11-06 — the closed bags waiting for a driver, and the corner they stand in. */}
      {staging.closed?.waiting ? <p class="card__note">{staging.closed.corner ? t('vendor.dock.cornerWaiting', { waiting: staging.closed.waiting, corner: staging.closed.corner }) : t('vendor.dock.closedWaiting', { waiting: staging.closed.waiting })}</p> : null}

      <AnotherWaySheet
        open={another !== null}
        count={another?.parcelIds.length ?? 0}
        ways={plan.ways ?? []}
        exclude={another?.key}
        busy={state.busy === 'dock-another-way'}
        onSend={(toHubId, reason, note) => {
          if (!another) return;
          void actions.sendDockAnotherWay(another.parcelIds, toHubId, reason, note).then((ok) => ok && setAnother(null));
        }}
        onClose={() => setAnother(null)}
      />

      <Card title={t('vendor.dock.waitingTitle')}>
        {plan.groups.length === 0 ? (
          <p class="card__note">{t('vendor.dock.nothingWaiting')}</p>
        ) : (
          <Listing rows={plan.groups} words={(g) => [g.label, g.openBagCode]}>
           {(shownGroups) => (
            <>
          {shownGroups.map((g) => (
            <div key={g.key} class="dockrow">
              <div class="dockrow__text">
                <span class="dockrow__label">{g.label}</span>
                <span class="dockrow__sub">{t('vendor.dock.parcelsWaiting', { n: String(g.parcelIds.length) })}</span>
                {/* 2026-11-06 — no driver going their way, the hub on it full: through another hub, the reason said. */}
                {plan.ways?.length ? (
                  <Button variant="link" icon="repeat" onClick={() => setAnother({ key: g.key, parcelIds: g.parcelIds })}>
                    {t('anotherWay.open')}
                  </Button>
                ) : null}
              </div>
              {g.openBagCode ? (
                <Button
                  variant="outline"
                  busy={g.parcelIds.some((id) => state.busy === `dock-fill-${id}`)}
                  onClick={() => {
                    const next = g.parcelIds[0];
                    if (next) void actions.fillDockBag(g.openBagCode!, next);
                  }}
                >
                  {t('vendor.dock.addOne')}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  disabled={staging.free === 0}
                  busy={state.busy === `dock-open-${g.key}`}
                  onClick={() => void actions.openDockBag(g.key)}
                >
                  {t('vendor.dock.openBag')}
                </Button>
              )}
            </div>
          ))}
            </>
           )}
          </Listing>
        )}
      </Card>

      <Card title={t('vendor.dock.bagsTitle')}>
        {plan.bags.length === 0 ? (
          <p class="card__note">{t('vendor.dock.noBags')}</p>
        ) : (
          <Listing rows={plan.bags} words={(b) => [b.code, b.destinationLabel]}>
           {(shownBags) => (
            <>
          {shownBags.map((b) => (
            <div key={b.code} class="dockrow">
              <div class="dockrow__text">
                <span class="dockrow__label">{b.destinationLabel || b.code}</span>
                <span class="dockrow__sub">{t('vendor.dock.bagSub', { code: b.code, n: String(b.parcels), pct: String(b.fillPct) })}</span>
                {/* 2026-11-02 — closed, and held on the dock for room at the hub it goes to: it goes on by itself. */}
                {b.waitsFor ? <span class="dockrow__sub">{t('vendor.dock.waitsFor', { hub: b.waitsFor })}</span> : null}
              </div>
              <Button variant="outline" disabled={b.parcels === 0} busy={state.busy === `dock-seal-${b.code}`} onClick={() => setClosingBag(b.code)}>
                {t('vendor.dock.seal')}
              </Button>
              {b.status !== 'filling' ? (
                <Button variant="link" icon="badge" full={false} onClick={() => setTagOf(b.code)}>
                  {t('common.sticker.showTag')}
                </Button>
              ) : null}
            </div>
          ))}
            </>
           )}
          </Listing>
        )}
        {/* Sealing is the store's own act and the only thing that publishes a bag. Said here because a
            store waiting on a driver who was never told is the failure this sentence prevents. */}
        <p class="card__note">{t('vendor.dock.sealNote')}</p>
      </Card>

      {/* 2026-12-03 — the bag's tag on the screen, for the driver to scan as they take it, or type with its check code. */}
      <Sheet open={Boolean(tagBag)} onClose={() => setTagOf(null)} title={tagBag ? t('common.sticker.tagFor', { code: tagBag.code }) : ''}>
        {tagBag ? (
          <>
            <p class="t-body">{t('common.sticker.tagLede')}</p>
            {/* 2026-12-04 — typing closed (five wrong check codes) is said under it; a bag gone from the dock closes this. */}
            <LiveBagTag key={tagBag.code} code={tagBag.code} read={actions.dockBagSticker} label={t('common.sticker.tagFor', { code: tagBag.code })} onRefused={() => void actions.loadDock()} />
            <Button variant="link" icon="close" onClick={() => setTagOf(null)}>
              {t('common.close')}
            </Button>
          </>
        ) : null}
      </Sheet>

      {/* Round 36 — closed for the road: a coded seal (suggested) with its number and a photograph, or a photograph alone. */}
      <Sheet open={closingBag !== null} onClose={() => setClosingBag(null)} title={t('vendor.dock.closeTitle', { code: closingBag ?? '' })}>
        {closingBag ? (
          <>
            <BagCloseFields id="dock-close" value={closing} onChange={setClosing} upload={(f) => actions.uploadSealPhoto(f)} disabled={state.busy === `dock-seal-${closingBag}`} />
            <Button
              chevron={false}
              busy={state.busy === `dock-seal-${closingBag}`}
              disabled={!closeReady(closing)}
              onClick={async () => {
                if (await actions.sealDockBag(closingBag, { closure: closureBody(closing) })) {
                  setClosingBag(null);
                  setClosing(EMPTY_BAG_CLOSE);
                }
              }}
            >
              {t('vendor.dock.seal')}
            </Button>
            <Button variant="link" icon="close" onClick={() => setClosingBag(null)}>
              {t('vendor.dock.closeCancel')}
            </Button>
          </>
        ) : null}
      </Sheet>

      <DockRoom state={state} actions={actions} />

      <div class="scr__foot">
        <Button variant="link" icon="close" busy={state.busy === 'dock-disable'} onClick={() => void actions.disableDock()}>
          {t('vendor.dock.stop')}
        </Button>
        <p class="card__note">{t('vendor.dock.stopNote')}</p>
      </div>
    </>
  );
}

/**
 * 2026-11-06 — ITS ROOM FOR BAGS, said again (the owner: "go ahead", as a shop says it under Set up shelves): the bags the
 * store works on at once, and the closed bags it keeps in a corner while they wait for a driver. A closed bag with no corner
 * left stands where it works, and takes one of the places.
 */
function DockRoom({ state, actions }: { state: VendorState; actions: VendorActions }) {
  const t = useT();
  const dock = state.vendor!.collection!;
  const [bays, setBays] = useState(String(dock.bays));
  const [corner, setCorner] = useState(String(dock.closedRoom ?? 0));
  const blockers = dockBlockers({ label: dock.label, zone: dock.zone, point: dock.location, bays, corner }, t);
  const changed = Number(bays) !== dock.bays || Number(corner) !== (dock.closedRoom ?? 0);
  return (
    <Card title={t('vendor.dock.roomTitle')}>
      <div class="field">
        <label class="field__label" for="dock-room-bays">
          {t('vendor.dock.baysLabel')}
        </label>
        <input id="dock-room-bays" class="input" type="number" min="1" inputMode="numeric" value={bays} onInput={(e) => setBays(e.currentTarget.value)} />
      </div>
      <div class="field" style="margin-top:12px">
        <label class="field__label" for="dock-room-corner">
          {t('vendor.dock.cornerLabel')}
        </label>
        <input id="dock-room-corner" class="input" type="number" min="0" inputMode="numeric" value={corner} onInput={(e) => setCorner(e.currentTarget.value)} />
        <p class="card__note">{t('vendor.dock.cornerNote')}</p>
      </div>
      {blockers ? <p class="hint">{blockers}</p> : null}
      <div style="margin-top:12px">
        <Button variant="outline" chevron={false} disabled={!changed || Boolean(blockers)} busy={state.busy === 'dock-room'} onClick={() => void actions.saveDockRoom(Number(bays), Number(corner))}>
          {t('vendor.dock.roomSave')}
        </Button>
      </div>
    </Card>
  );
}
