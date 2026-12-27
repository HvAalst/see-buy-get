import { Button, Card, Checklist, Note, QrBlock, Sheet } from '../../../shared/ui';
import { slotName } from '../../../shared/shelfSlot';
import { useT } from '../../../shared/i18n';
import { qrPayload } from '../../../shared/qr';
import { useConnectivity } from '../../../shared/connectivity';
import { counterBlock, counterMoney, orderDue } from '../counterPay';
import { dueDetail, money } from '../logic';
import type { AgentActions, AgentState } from '../useAgentApp';
import { CounterPayCard } from './CounterPayCard';
import { PhotoField } from './PhotoField';

export interface CollectScreenProps {
  state: AgentState;
  actions: AgentActions;
}

/**
 * Everything that happens once an ORDER code has resolved a parcel: the shelf slot (the hero — it is the
 * one thing the shopkeeper needs), the contents check, what is owed, hand over, or report a problem.
 *
 * Split out from the screen so the merged counter flow can render it without duplicating any of it. The
 * counter asks for the customer's code once and then shows whichever hand-over that code turned out to
 * be; two copies of this markup would be two places for the hand-over to drift apart.
 */
export function CollectBody({ state, actions }: CollectScreenProps) {
  const t = useT();
  const f = state.collect;
  const found = f.found;
  const items = found?.parcel.items ?? [];
  const slot = f.found?.binSlot || found?.parcel.binSlot;
  // 2026-12-27 — by phone or QR code where that works here (counterPay.ts): before the hand-over, as cash is.
  const { online } = useConnectivity();
  const paying = counterMoney({ terms: state.takeInTerms, due: orderDue(found), pay: state.phonePay, cashFor: state.payCashFor, moved: state.payMoved, gate: state.gate, online });
  const digital = paying?.way === 'digital';
  const unpaid = counterBlock(paying, online, t);

  return (
    <>
      {found ? (
        <>
          <section class="slot" aria-label={t('agent.collect.shelfAria')}>
            <p class="slot__label">{t('agent.collect.fetchFromShelf')}</p>
            <p class="slot__value">{slot ? slotName(slot, t) : '—'}</p>
            <p class="slot__sub">{found.parcel.parcelId}</p>
          </section>

          {/* The parcel's own code, so a shelf search can be a scan rather than a squint
              at a sticker in bad light. */}
          <Card label={t('agent.collect.parcelCode')}>
            <QrBlock
              value={qrPayload('parcel', found.parcel.parcelId)}
              size={132}
              caption={found.parcel.parcelId}
              label={t('agent.collect.qrLabel', { id: found.parcel.parcelId })}
            />
          </Card>

          {/* Money owed BEFORE the hand-over button, never after it. The holding fee is taken in cash and kept by
              the shop (ParcelService.collectConfirm posts nothing); the amount is the same figure the customer's own
              app showed them — one arithmetic, one number, no argument. */}
          {/* 2026-12-14 — paid here as it is collected, whichever code opens it (as the 4-digit release says it). */}
          {found.payAtCollection ? (
            <Note
              tone="warn"
              icon="wallet"
              title={t(digital ? (found.parcel.crossedFrom ? 'agent.counterPay.dueAbroad' : 'agent.counterPay.dueWayBack') : found.parcel.crossedFrom ? 'agent.release.abroadTitle' : 'agent.release.wayBackTitle', { amount: money(found.payAtCollection.amount, found.payAtCollection.currency) })}
              detail={dueDetail(found.payAtCollection, found.parcel.crossedFrom, t, !digital)}
            />
          ) : null}
          {found.holdingOwed ? (
            <Note
              tone="warn"
              icon="clock"
              title={t('agent.collect.holdingTitle', { amount: money(found.holdingOwed, found.currency) })}
              detail={t('agent.collect.holdingDetail')}
            />
          ) : null}

          {paying ? <CounterPayCard m={paying} online={online} busy={state.busy} actions={actions} /> : null}

          <Card label={t('agent.collect.checkContents')}>
            {items.length ? (
              <Checklist items={items.map((it) => t('agent.collect.itemLine', { qty: it.qty, name: it.name }))} />
            ) : (
              <p class="hint">{t('agent.collect.noItems')}</p>
            )}
          </Card>

          {/* Taken in here and collected here (2026-11-05): photographed as it is handed over, as well as its code. */}
          {found.parcel.originAgentDid && found.parcel.originAgentDid === found.parcel.destAgentDid ? (
            <>
              <Note tone="info" icon="camera" title={t('agent.release.hereTitle')} detail={t('agent.release.hereDetail')} />
              <PhotoField id="collect-hand-photo" value={f.handPhotoRef} label={t('agent.release.handoverPhotoNeeded')} upload={(file) => actions.uploadPhoto('pod', file)} onCapture={(ref) => actions.setCollect({ handPhotoRef: ref })} />
            </>
          ) : null}
          {/* 2026-11-15 — the code was emailed, and an email can be forwarded: the name on their ID is checked too (plan R3). */}
          {found.checkName ? (
            <>
              <Note tone="warn" icon="badge" title={t('agent.collect.checkNameTitle', { name: found.checkName })} detail={t('agent.collect.checkNameDetail')} />
              <label class="checkline" style="margin-top:8px">
                <input type="checkbox" checked={f.nameChecked} onChange={(e) => actions.setCollect({ nameChecked: e.currentTarget.checked })} />
                <span>{t('agent.collect.checkNameTick', { name: found.checkName })}</span>
              </label>
            </>
          ) : null}
          <div class="scr__cta">
            <Button onClick={() => void actions.confirmCollect()} busy={state.busy === 'collect-confirm'} disabled={Boolean(unpaid) || (Boolean(found.parcel.originAgentDid && found.parcel.originAgentDid === found.parcel.destAgentDid) && !f.handPhotoRef) || (Boolean(found.checkName) && !f.nameChecked)}>
              {t('agent.collect.handOverGood')}
            </Button>
            {unpaid ? <p class="hint" style="margin-top:8px">{unpaid}</p> : null}
          </div>
          <Button variant="outline" onClick={() => actions.setCollect({ disputing: true })}>
            {t('agent.collect.reportProblem')}
          </Button>
        </>
      ) : null}

      <Sheet open={f.disputing} onClose={() => actions.setCollect({ disputing: false })} title={t('agent.collect.disputeTitle')}>
        <div class="field">
          <label class="field__label" for="dispute-reason">
            {t('agent.collect.problemLabel')}
          </label>
          <input
            id="dispute-reason"
            class="input"
            value={f.reason}
            onInput={(e) => actions.setCollect({ reason: e.currentTarget.value })}
            placeholder={t('agent.collect.problemPh')}
          />
        </div>
        <PhotoField id="dispute-photo" value={f.photoRef} label={t('agent.collect.problemPhoto')} upload={(file) => actions.uploadPhoto('dispute', file)} onCapture={(ref) => actions.setCollect({ photoRef: ref })} />
        <Button
          chevron={false}
          disabled={!f.reason.trim() || !f.photoRef}
          busy={state.busy === 'dispute'}
          onClick={() => void actions.submitDispute()}
        >
          {t('agent.collect.sendReport')}
        </Button>
        <Button variant="link" icon="chevronLeft" onClick={() => actions.setCollect({ disputing: false })}>
          {t('agent.collect.goBack')}
        </Button>
      </Sheet>
    </>
  );
}
