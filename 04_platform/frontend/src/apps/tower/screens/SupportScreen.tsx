import { useEffect, useState } from 'preact/hooks';
import { Icon, refusalSentence } from '../../../shared/ui';
import { formatMoney, useT } from '../../../shared/i18n';
import type { LoadFound } from '../../../shared/loadFinder';
import { isLoadLabel, ssccOfScan } from '../../../shared/scan';
import { leftAboardStep, loadStatusWord, parcelStatusWord } from '../network';
import { ConsignmentNoteCard } from './ConsignmentNoteCard';
import { TrailPanel } from './TrailPanel';
import { WayPanel } from './WayPanel';
import { WithdrawBlock } from './Withdraw';
import { BuyerReturnsPanel } from './BuyerReturnsPanel';
import type { TowerActions, TowerState } from '../useTowerApp';
import { stamp } from '../stamp';
import { SoldInChatPanel } from './SoldInChatPanel';
import { Facts } from '../Queue';

/** A reference, in the face of a code; nothing when there is none (a fact with nothing is left out). */
const codeOf = (ref?: string | null) => (ref ? <span class="ctbl__mono">{ref}</span> : null);

/**
 * The screen that answers a phone call.
 *
 * Somebody is standing at a counter, or on the line, and the question is always the same: where is this
 * parcel and what happens next. So it is one box, one lookup, and the parcel's own history — not a
 * search over the whole network, because the caller already knows the number on the sticker.
 *
 * THE RELEASE CODE IS THE POINT OF THE SECOND HALF. A parcel never carries its own release key and the
 * shop that hands it over never learns it; both codes are minted at genesis and the only way back from a
 * burnt one is rotation from here. Which is why this screen can reissue and cannot reveal: what comes
 * back is a NEW code sent to the buyer's app and the store — except for a peer send, where there is no
 * app to send it to and the OTP is returned once for the operator to read down the phone.
 */
/** 2026-12-21 — what the console's bar asked this screen to open (ConsoleBar.tsx): a parcel, a load or a bag, by its id or code. */
export interface SupportAsked {
  kind: 'parcels' | 'loads' | 'bags';
  ref: string;
  seq: number;
}

export function SupportScreen({ state, actions, asked }: { state: TowerState; actions: TowerActions; asked?: SupportAsked | null }) {
  const t = useT();
  const [id, setId] = useState('');
  // Round 19 — a load's package barcode (SSCC), our label's QR or a load's code finds the LOAD, not a parcel.
  const [load, setLoad] = useState<LoadFound | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // 2026-12-21 — a bag opened from the console's bar: its trail, as a load's and a parcel's are shown.
  const [bag, setBag] = useState<string | null>(null);
  const p = load || bag ? null : state.lookup;

  const submit = async (e: Event) => {
    e.preventDefault();
    const text = id.trim();
    if (!text) return;
    setLoad(null);
    setLoadError(null);
    setBag(null);
    if (ssccOfScan(text) || isLoadLabel(text)) {
      const client = actions.client();
      if (!client) return;
      // Round 32 — a GS1 barcode may be a store parcel's own: its parcel opens, as by its id.
      if (ssccOfScan(text)) {
        const parcel = await client.api.findParcelBySscc(text);
        if (parcel.data) return void actions.lookupParcel(parcel.data.parcelId);
      }
      const r = await client.api.findLoad(text);
      if (r.data) return setLoad(r.data as unknown as LoadFound);
      return setLoadError(r.error?.code === 'NOT_FOUND' ? t(ssccOfScan(text) ? 'common.ssccScan.nothing' : 'common.loadScan.none') : (r.error && refusalSentence(r.error)) || t('common.loadScan.failed'));
    }
    void actions.lookupParcel(text);
  };

  // The bar's ask: put in the box and looked up, as if typed here.
  useEffect(() => {
    if (!asked) return;
    setId(asked.ref);
    setLoad(null);
    setLoadError(null);
    setBag(asked.kind === 'bags' ? asked.ref : null);
    if (asked.kind === 'parcels') void actions.lookupParcel(asked.ref);
    if (asked.kind === 'loads') {
      const client = actions.client();
      if (client) void client.api.findLoad(asked.ref).then((r) => (r.data ? setLoad(r.data as unknown as LoadFound) : setLoadError(t('common.loadScan.none'))));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked?.seq]);

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.support.title')}</h1>
        <p class="cons__lede">{t('tower.support.lede')}</p>
      </header>

      <form class="twr-lookup" onSubmit={(e) => void submit(e)}>
        <input
          class="cinput"
          value={id}
          placeholder={t('tower.support.placeholder')}
          aria-label={t('tower.support.placeholder')}
          onInput={(e) => setId((e.target as HTMLInputElement).value)}
        />
        <button type="submit" class="cbtn cbtn--primary" disabled={!id.trim() || state.busyId === 'lookup'}>
          {t('tower.support.look')}
        </button>
      </form>

      {state.queueError && !load ? <p class="cerr" style="max-width:96ch">{state.queueError}</p> : null}
      {loadError ? <p class="cerr" style="max-width:96ch">{loadError}</p> : null}
      {bag ? (
        <section class="cons__panel" data-bag-trail>
          <TrailPanel unitRef={bag} actions={actions} />
        </section>
      ) : null}
      {load ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{load.package && load.packages ? t('common.loadScan.package', { no: load.package, of: load.packages, code: load.code }) : t('common.loadScan.load', { code: load.code })}</span>
            <span class="ctag ctag--info">{loadStatusWord(load.status, t)}</span>
          </div>
          <p class="crow__sub">{t('common.loadScan.what', { description: load.description, from: load.pickupLabel, to: load.destLabel })}</p>
          {load.sscc ? <p class="chint mono-t">SSCC {load.sscc}</p> : null}
          <ConsignmentNoteCard freightId={load.freightId} api={actions.client()?.api as never} />
          <TrailPanel unitRef={load.code} actions={actions} />
        </section>
      ) : null}
      {state.done ? (
        <p class="twr-done" style="margin:0 0 16px">
          <Icon name="check" size={16} />
          {state.done}
        </p>
      ) : null}

      {load ? null : !p ? (
        <div class="cons__panel">
          <div class="cons__empty">
            <p class="cons__emptyt">{t('tower.support.emptyTitle')}</p>
            <p>{t('tower.support.emptyBody')}</p>
          </div>
        </div>
      ) : (
        <>
          <section class="cons__panel">
            <div class="cons__panelhead">
              <span class="cons__panelt">{p.parcelId}</span>
              <span class="ctbl__sub">
                <span class="ctag ctag--info">{parcelStatusWord(String(p.status), t, p.scans?.[p.scans.length - 1]?.dealtWith)}</span> {p.size ?? '—'} · {p.origin ?? '—'} → {p.destination ?? '—'}
                {/* WHOSE PROMISE. An operator answering the phone about a parcel has to know whether this
                    is ours to answer for or a carrier's — it decides what they may offer the person on
                    the line. Absent on parcels taken in before the question was asked. */}
                {p.takeInPromise ? <span class={p.takeInPromise === 'ours' ? 'ctag ctag--ok' : 'ctag ctag--warn'}>{p.takeInPromise === 'theirs' && p.soldBy ? t('tower.support.promiseNamed', { carrier: p.soldBy }) : t(p.takeInPromise === 'ours' ? 'tower.support.promiseOurs' : 'tower.support.promiseTheirs')}</span> : null}
                {/* A parcel held at a border: the first question is whether its papers were in the pouch
                    when the shop took it in. */}
                {p.crossesBorder ? (
                  <span class={p.papersSeen ? 'ctag ctag--ok' : 'ctag ctag--warn'}>
                    {p.papersSeen ? t('tower.support.papersSeen', { at: stamp(p.papersSeen.at) }) : t('tower.support.papersNotSeen')}
                  </span>
                ) : null}
              </span>
            </div>

            {/* The recovery half of the release lockout, and only where a release is still possible. A
                parcel that has been collected has no code left to rotate. */}
            {p.status === 'Ready_For_Pickup' || p.status === 'Unclaimed' ? (
              <div class="twr-release">
                <span class={p.releaseLockedAt ? 'ctag ctag--warn' : 'ctag ctag--ok'}>
                  {p.releaseLockedAt ? t('tower.support.locked') : t('tower.support.live')}
                </span>
                <p class="chint">{t('tower.support.reissueHint')}</p>
                <button
                  type="button"
                  class="cbtn cbtn--ghost"
                  disabled={state.busyId === 'reissue'}
                  onClick={() => void actions.reissueRelease(p.parcelId)}
                >
                  {t('tower.support.reissue')}
                </button>
              </div>
            ) : null}

            {/* A person's parcel, withdrawn (2026-10-27): said first, then done with why. */}
            <WithdrawBlock parcel={p} state={state} actions={actions} />
            {/* Withdrawn at a hub: the parcel taking it back to its sender — and, on that one, what the counter takes in cash. */}
            {p.returnParcelId ? <p class="chint">{t('tower.withdraw.comesBackAs', { id: p.returnParcelId })}</p> : null}
            {p.returnOf ? <p class="chint">{p.payAtCollection ? t('tower.withdraw.takesBackDue', { id: p.returnOf, amount: formatMoney(p.payAtCollection.amount, p.payAtCollection.currency) }) : t('tower.withdraw.takesBack', { id: p.returnOf })}</p> : null}

            {/* The OTP for a peer send comes back ONCE, and it is the only code this screen ever shows.
                Kept until it is dismissed by hand — a toast would take it away mid-sentence. */}
            {state.reissued ? (
              <div class="twr-reveal">
                <p class="twr-clear__t">{state.reissued.otp ? t('tower.support.otpTitle') : t('tower.support.sentTitle')}</p>
                <p class="twr-clear__b">{state.reissued.otp ? t('tower.support.otpBody') : t('tower.support.sentBody')}</p>
                {state.reissued.otp ? <p class="twr-reveal__creds"><span class="ctbl__mono twr-reveal__pw">{state.reissued.otp}</span></p> : null}
                <button type="button" class="cbtn cbtn--primary" onClick={actions.dismissReissued}>
                  {t('tower.support.otpDone')}
                </button>
              </div>
            ) : null}

            {(p.scans ?? []).length === 0 ? (
              <p class="cons__empty">{t('tower.support.noScans')}</p>
            ) : (
              <table class="ctbl">
                <thead>
                  <tr>
                    <th>{t('tower.support.col.step')}</th>
                    <th>{t('tower.support.col.note')}</th>
                    <th>{t('tower.support.col.when')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(p.scans ?? []).map((s, i) => (
                    <tr key={`${s.at}-${i}`}>
                      <td class="ctbl__strong">
                        {parcelStatusWord(String(s.status), t, s.dealtWith)}
                        {/* 2026-12-17 — kept aboard when the driver's shift ended (E13): why. */}
                        {s.leftAboard ? <div class="ctbl__sub">{leftAboardStep(s.leftAboard, t)}</div> : null}
                      </td>
                      <td class="ctbl__sub">{s.note || '—'}</td>
                      <td class="ctbl__sub">
                        {stamp(s.at)}
                        {/* Round 23 — done with no signal: dated by the phone that did it, and when it reached us beside it. */}
                        {s.receivedAt ? <div>{t('tower.support.heardLate', { at: stamp(s.receivedAt) })}</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          {/* 2026-12-31 — sold with a link in a chat: between whom, and a buyer who cannot order let to order again. */}
          {p.soldInChat ? <SoldInChatPanel parcelId={p.parcelId} actions={actions} /> : null}
          {/* 2026-11-06 — its way: its plan's stops, where it is, and every step it took off them, with why. */}
          {p.way ? <WayPanel way={p.way} /> : null}
          <TrailPanel unitRef={p.parcelId} actions={actions} />

          {p.dropoffPhotoRef || p.deliveredPhotoRef || p.contentPhotoRef ? (
            <section class="cons__panel" style="margin-top:18px">
              <div class="cons__panelhead">
                <span class="cons__panelt">{t('tower.support.proofTitle')}</span>
                <span class="ctbl__sub">{t('tower.support.proofHint')}</span>
              </div>
              <Facts
                rows={[
                  [t('tower.support.proof.content'), codeOf(p.contentPhotoRef)],
                  [t('tower.support.proof.dropoff'), codeOf(p.dropoffPhotoRef)],
                  [t('tower.support.proof.delivered'), codeOf(p.deliveredPhotoRef)],
                ]}
              />
            </section>
          ) : null}
        </>
      )}
      {/* 2026-12-15 — returns buyers asked for, where each stands: its parcel opens in the lookup above with one tap. */}
      <BuyerReturnsPanel client={actions.client()} onOpen={(id) => void actions.lookupParcel(id)} state={state} actions={actions} />
    </>
  );
}
