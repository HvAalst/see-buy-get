import { useStep } from '../../../shared/steps';
import type { ChatThread } from '../../../shared/conversation/logic';
import { slotName } from '../../../shared/shelfSlot';
import { ConversationList, ConversationSheet } from '../../../shared/conversation/Conversations';
import { narrow } from '../../../lib/sbg';
import { useState } from 'preact/hooks';
import { Button, Card, Checklist, CodeBoxes, ErrorNote, Listing, Note, ReadAloud, ScanField, refusalSentence } from '../../../shared/ui';
import { useT, readerLocale } from '../../../shared/i18n';
import { useConnectivity } from '../../../shared/connectivity';
import { dueDetail, handoverRoute, money, otpValid, releaseBlockedDetail, releaseStage } from '../logic';
import type { AgentActions, AgentState } from '../useAgentApp';
import { counterBlock, counterMoney, releaseDue } from '../counterPay';
import { saleAloud, saleOpen } from '../sale';
import { SaleSteps } from './SaleSteps';
import { CollectBody } from './CollectScreen';
import { CounterPay } from './CounterPayCard';
import { PhotoField } from './PhotoField';
import { DoorHandoverCard } from './DoorHandoverCard';
import type { SbgClient } from '../../../lib/sbg';

export interface ReleaseScreenProps {
  state: AgentState;
  actions: AgentActions;
  /** For the business parcels waiting here for their door driver (2026-10-29). */
  sbg?: SbgClient | null;
}

/**
 * THE COUNTER. One person is standing there wanting their parcel, so there is one screen.
 *
 * It used to be two — "Collect an order" and "Hand to a customer" — and a shopkeeper had to work out
 * which kind of customer they were facing before they could serve them. A person holding a code looks
 * identical either way, so the app's first question was one only the shopkeeper could answer, about a
 * parcel they had not found yet. The code comes first now, because it is the thing the customer has.
 *
 * What follows depends on what the code turns out to be, and the difference is forced by the secrets
 * themselves rather than chosen: an order code identifies a parcel on its own, a four-digit peer-send
 * code cannot identify anything and stays what it always was — a second factor checked against a parcel
 * already in hand. So that path still asks for the label or sticker, but SECOND, and only once we know
 * it is that kind of hand-over.
 */
export function ReleaseScreen({ state, actions, sbg = null }: ReleaseScreenProps) {
  const t = useT();
  const f = state.release;
  const p = f.parcel;
  const stage = p ? releaseStage(p.status) : null;
  const route = handoverRoute(state.collect.code);
  const found = state.collect.found;
  useStep('hand-out', found || stage === 'arrive' || stage === 'otp' ? 'check' : !p && Boolean(state.collect.code.trim()) && 'look');
  // HANDING OVER STAYS A SERVER CHECK (the user, 2026-10-18): a 4-digit code the phone could check is a code someone at
  // the counter could try all 10,000 of. So with no signal this screen says it first, in words, rather than failing at
  // the button — and says what still works.
  const signal = useConnectivity().online;
  // 2026-12-27 — what is still to be paid, by phone or QR code where that works here (counterPay.ts): before the code and the hand-over.
  const paying = stage === 'otp' ? counterMoney({ terms: state.takeInTerms, due: releaseDue(p), pay: state.phonePay, cashFor: state.payCashFor, moved: state.payMoved, gate: state.gate, online: signal }) : null;
  const digital = paying?.way === 'digital';
  // 2026-12-30 — sold in a chat (sale.ts): its buyer looks and pays the seller, and the seller says the money is there, before the hand-over below.
  const sold = saleOpen(p);
  const unwanted = sold && f.sale?.state === 'unwanted';
  const unpaid = sold ? t('agent.sale.first') : counterBlock(paying, signal, t);

  return (
    <div class="scr">
      <h1 class="scr__title">{t('agent.counter.title')}</h1>
      <p class="scr__lede">{t('agent.counter.lede')}</p>

      {!signal ? <Note tone="warn" icon="warning" title={t('agent.counter.noSignalTitle')} detail={t('agent.counter.noSignalDetail')} /> : null}
      {/* A business's parcels here on their way to its own door: handed only to their load's driver, by pass. */}
      <DoorHandoverCard sbg={sbg} shopDid={state.agent?.did} readBadge={actions.readBadge} checkBadgeId={actions.checkBadgeId} />
      {state.error && !(sold && stage === 'otp') ? <ErrorNote error={state.error} showDetail={state.error.code === 'SHELF_FULL'} /> : null}

      {/* The one question the customer can always answer. */}
      <Card>
        <ScanField
          id="counter-code"
          label={t('agent.counter.codeLabel')}
          value={state.collect.code}
          onValue={(v) => actions.setCollect({ code: v })}
          expect="collect"
          placeholder={t('agent.counter.codePh')}
          upper
          enterKeyHint="search"
          onScan={(v) => void actions.handOver(v)}
        />
        <div style="margin-top:12px">
          <Button chevron={false} onClick={() => void actions.handOver()} disabled={!state.collect.code.trim() || route === 'unknown'} busy={state.busy === 'collect-find'}>
            {t('agent.counter.go')}
          </Button>
        </div>
        {/* Said as soon as it is typed, not after a lookup: a mistyped order code that fell through to a
            search comes back "no parcel for that code", which reads as the parcel being missing rather
            than the code being wrong — and sends a shopkeeper to look at a shelf for nothing. */}
        {state.collect.code.trim() && route === 'unknown' ? (
          <p class="hint">{t('agent.counter.unknownCode')}</p>
        ) : null}
      </Card>

      {/* An ORDER code resolved a parcel by itself — straight to the shelf slot and the hand-over. */}
      {route === 'order' && found ? <CollectBody state={state} actions={actions} /> : null}

      {/* A PEER-SEND code cannot resolve anything, so now — and only now, knowing which hand-over this
          is — the shopkeeper is asked for the parcel. The code they already typed is carried over. */}
      {route === 'peer' && !p ? (
        <Card title={t('agent.counter.peerTitle')}>
          <p class="t-body">{t('agent.counter.peerBody')}</p>
          <ScanField
            id="pick-id"
            label={t('agent.release.stickerLabel')}
            value={f.stickerId}
            onValue={(v) => actions.setRelease({ stickerId: v })}
            expect="parcel"
            placeholder={t('agent.release.stickerPh')}
            upper
            enterKeyHint="search"
            onScan={(v) => void actions.findRelease(v)}
          />
          <div style="margin-top:12px">
            <Button chevron={false} onClick={() => void actions.findRelease()} disabled={!f.stickerId.trim()} busy={state.busy === 'find'}>
              {t('agent.release.findParcel')}
            </Button>
          </div>
        </Card>
      ) : null}

      {p && stage === 'arrive' ? (
        <Card title={t('agent.release.onBusTitle')} label={p.parcelId}>
          <p class="t-body">{t('agent.release.onBusBody')}</p>
          <div style="margin-top:12px">
            <Button chevron={false} onClick={() => void actions.markArrived()} busy={state.busy === 'arrive'}>
              {t('agent.release.markArrived')}
            </Button>
          </div>
        </Card>
      ) : null}

      {p && stage === 'otp' ? (
        <Card title={t(sold ? 'agent.sale.title' : 'agent.release.confirmHandover')} label={p.parcelId}>
          {p.binSlot && !unwanted ? <p class="t-body">{t('agent.release.fetchShelf', { slot: slotName(p.binSlot, t) })}</p> : null}
          {/* Money owed BEFORE the code and the hand-over button, never after them — as for an order collected by its code. */}
          {p.payAtCollection && !unwanted ? (
            <Note
              tone="warn"
              icon="wallet"
              title={t(digital ? (p.crossedFrom ? 'agent.counterPay.dueAbroad' : 'agent.counterPay.dueWayBack') : p.crossedFrom ? 'agent.release.abroadTitle' : 'agent.release.wayBackTitle', { amount: money(p.payAtCollection.amount, p.payAtCollection.currency) })}
              detail={dueDetail(p.payAtCollection, p.crossedFrom, t, !digital)}
            />
          ) : null}
          {p.holdingOwed && !unwanted ? <Note tone="warn" icon="clock" title={t('agent.collect.holdingTitle', { amount: money(p.holdingOwed, p.holdingCurrency) })} detail={t('agent.collect.holdingDetail')} /> : null}
          {sold ? <SaleSteps sale={f.sale} quiet={f.saleQuiet} otp={f.otp} online={signal} busy={state.busy} error={state.error} actions={actions} /> : null}
          {p.sale?.paid ? <Note tone="ok" icon="check" title={t('agent.sale.paid')} /> : null}
          {paying && !sold ? <CounterPay m={paying} online={signal} busy={state.busy} actions={actions} /> : null}
          {sold ? null : (
            <div class="field" style="margin-top:8px">
              <span class="field__label">{t('agent.release.enterCode')}</span>
              <CodeBoxes id="otp" label={t('agent.release.codeBoxLabel')} value={f.otp} onInput={(otp) => actions.setRelease({ otp })} />
            </div>
          )}
          {/* Taken in here and collected here (2026-11-05): the counter that saw the code at take-in releases it, so the
              hand-over is photographed — the receiver's evidence, if a collection is ever disputed. */}
          {!sold && (p.sameShop || (p.originAgentDid && p.originAgentDid === p.destAgentDid)) ? <Note tone="info" icon="camera" title={t('agent.release.hereTitle')} detail={t('agent.release.hereDetail')} /> : null}
          {sold ? null : (
            <div style="margin-top:12px">
              <PhotoField
                id="handover-photo"
                value={f.photoRef}
                label={t(p.sameShop || (p.originAgentDid && p.originAgentDid === p.destAgentDid) ? 'agent.release.handoverPhotoNeeded' : 'agent.release.handoverPhoto')}
                upload={(file) => actions.uploadPhoto('pod', file)}
                onCapture={(ref) => actions.setRelease({ photoRef: ref })}
              />
            </div>
          )}
          {unwanted ? null : (
            <div style="margin-top:12px">
              <Button chevron onClick={() => void actions.submitPickup()} disabled={!otpValid(f.otp) || (Boolean(p.sameShop || (p.originAgentDid && p.originAgentDid === p.destAgentDid)) && !f.photoRef) || Boolean(unpaid)} busy={state.busy === 'pickup'}>
                {t('agent.release.confirmHandover')}
              </Button>
              {unpaid ? <p class="hint" style="margin-top:8px">{unpaid}</p> : null}
            </div>
          )}
        </Card>
      ) : null}

      {p && stage === 'rate' ? (
        <Card title={t('agent.release.rateTitle')} label={p.parcelId}>
          <p class="t-body">{t('agent.release.rateBody')}</p>
          <div class="stars" role="group" aria-label={t('agent.release.rateAria')}>
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <button
                key={n}
                type="button"
                class={`starbtn${f.stars >= n ? ' starbtn--on' : ''}`}
                aria-pressed={f.stars >= n}
                aria-label={t('agent.release.starAria', { n })}
                onClick={() => actions.setRelease({ stars: n })}
              >
                {n}
              </button>
            ))}
          </div>
          <p class="hint">{f.stars === 0 ? t('agent.release.starHint0') : f.stars >= 4 ? t('agent.release.starHintHigh') : f.stars === 3 ? t('agent.release.starHintMid') : t('agent.release.starHintLow')}</p>
          <div style="margin-top:12px">
            <Button chevron={false} onClick={() => void actions.submitRating()} disabled={!f.stars} busy={state.busy === 'rate'}>
              {t('agent.saveRating')}
            </Button>
          </div>
        </Card>
      ) : null}

      {p && stage === 'blocked' ? <Note tone="info" icon="clock" title={t('agent.release.nothingTitle')} detail={releaseBlockedDetail(p.status, t)} /> : null}

      {p && stage === 'otp' && !unwanted ? (
        <Card title={t('agent.release.noCodeTitle')} tone="soft">
          <Checklist items={p.sale ? [t('agent.sale.noCode1'), t('agent.sale.noCode2'), t('agent.release.noCode3')] : [t('agent.release.noCode1'), t('agent.release.noCode2'), t('agent.release.noCode3')]} />
        </Card>
      ) : null}

      <WaitingCustomers state={state} actions={actions} />

      <div class="scr__foot">
        <ReadAloud
          text={() =>
            !p
              ? route === 'peer'
                ? t('agent.release.aloudScan')
                : t('agent.counter.aloudCode')
              : stage === 'otp'
                ? sold ? saleAloud(f.sale, t) : t('agent.release.aloudOtp')
                : stage === 'arrive'
                  ? t('agent.release.aloudArrive')
                  : stage === 'rate'
                    ? t('agent.release.aloudRate')
                    : releaseBlockedDetail(p.status, t)
          }
          label={t('agent.readAloud')}
        />
      </div>
    </div>
  );
}

/**
 * CV5 — THE PARCELS WAITING ON THE SHELF, and a word with the people they are waiting for.
 *
 * The network reminds a receiver once, automatically. Everything after that is a person: "we close at six",
 * "it has been here a week", "I come tomorrow". The shop can only reach a customer who signed in to the Send app
 * with the phone they gave — and when there is nobody to reach, the screen says so and what to tell them.
 */
function WaitingCustomers({ state, actions }: ReleaseScreenProps) {
  const t = useT();
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ parcelId: string; text: string } | null>(null);
  // Longest waiting first: the one that has sat there a week is the one to write to.
  const waiting = state.shopParcels.filter((x) => x.status === 'Ready_For_Pickup' || x.status === 'Unclaimed').sort((a, b) => (a.readyAt ?? '').localeCompare(b.readyAt ?? ''));

  const message = async (parcelId: string) => {
    if (!actions.chatApi) return;
    setBusy(parcelId);
    setFailed(null);
    const r = await actions.chatApi.openAboutParcel(parcelId);
    setBusy(null);
    if (r.error) return setFailed({ parcelId, text: refusalSentence(r.error) });
    const opened = narrow<ChatThread>(r.data);
    if (opened) setThread(opened);
  };

  return (
    <>
      <Card title={t('agent.counter.waitingTitle')}>
        <p class="card__note">{t('agent.counter.waitingBody')}</p>
        {waiting.length === 0 ? (
          <p class="hint">{t('agent.counter.waitingNone')}</p>
        ) : (
          <Listing rows={waiting} words={(x) => [x.parcelId, x.binSlot, x.destZone, x.status]}>
           {(shownWaiting) => (
          <div class="rows" role="list">
            {shownWaiting.map((x) => (
              <div key={x.parcelId} class="row row--static">
                <span class="row__body">
                  <span class="row__t">{x.parcelId}</span>
                  <span class="row__s">
                    {x.binSlot ? t('agent.counter.onShelf', { slot: slotName(x.binSlot, t) }) : x.destZone}
                    {x.readyAt ? ` · ${t('agent.counter.since', { when: new Date(x.readyAt).toLocaleDateString(readerLocale()) })}` : ''}
                    {x.status === 'Unclaimed' ? ` · ${t('agent.counter.unclaimed')}` : ''}
                    {saleOpen(x) ? ` · ${t('agent.sale.short')}` : ''}
                  </span>
                  {failed?.parcelId === x.parcelId ? <span class="row__s">{failed.text}</span> : null}
                </span>
                <span class="row__end">
                  <Button variant="link" icon="chat" full={false} chevron={false} busy={busy === x.parcelId} onClick={() => void message(x.parcelId)}>
                    {t('agent.counter.message')}
                  </Button>
                </span>
              </div>
            ))}
          </div>
           )}
          </Listing>
        )}
      </Card>

      <Card title={t('agent.counter.messagesTitle')}>
        <ConversationList api={actions.chatApi} subject="parcel" refreshKey={tick} onOpen={setThread} emptyText={t('agent.counter.messagesNone')} />
      </Card>

      <ConversationSheet api={actions.chatApi} thread={thread} onClose={() => setThread(null)} onChanged={() => setTick((n) => n + 1)} />
    </>
  );
}
