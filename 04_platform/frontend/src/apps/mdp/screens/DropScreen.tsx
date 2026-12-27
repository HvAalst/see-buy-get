import { useStep } from '../../../shared/steps';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Checklist, ErrorNote, Explainer, Listing, Note, ReadAloud } from '../../../shared/ui';
import { StickerField } from '../../../shared/ui/StickerField';
import { stickerProof, stickerScanned } from '../../../shared/sticker';
import { useT } from '../../../shared/i18n';
import { BagReceiptFields, BagReportSheet } from '../../../shared/BagSealFields';
import { EMPTY_BAG_RECEIPT, receiptBody, receiptReady, type BagReceiptForm } from '../../../shared/bagSeal';
import { heldLine } from '../../../shared/tamper';
import type { MdpActions, MdpState } from '../useMdpApp';
import { DueTag, dueById } from './DueTag';
import { TransferFields } from './TransferFields';
import { EMPTY_TRANSFER, crossesBorder, transferBody, type TransferForm } from '../transfer';
import type { SbgClient } from '../../../lib/sbg';
import { CheckInCard } from './CheckInCard';
import { ClosedBoxesCard } from './ClosedBoxesCard';

export interface DropScreenProps {
  state: MdpState;
  actions: MdpActions;
  /** 2026-12-08 — for the bags being checked in, parcel by parcel (hub plan part 4). */
  sbg?: SbgClient | null;
}

/**
 * A bus dropped a bag: received on its seal, then emptied — parcels join the queue, the tote frees up. Round 36: before
 * it is opened, the number read off its seal (never shown here), a photograph as it arrived, and whether it is as it was
 * closed. A seal not the one it was closed with, or a bag not as closed, is reported: the bag is held, operations told.
 */
export function DropScreen({ state, actions, sbg }: DropScreenProps) {
  const t = useT();
  // 2026-12-03 — the tag as scanned (its secret kept aside) or its number typed with the check code under its QR code.
  const shown = stickerScanned(state.form.dropCode);
  const code = shown.code.toUpperCase();
  const proof = stickerProof(shown, state.form.dropCheck);
  const bag = state.drop.bag;
  const looked = bag !== undefined && bag !== null;
  const busy = state.busy === 'drop';
  useStep('hub-bag', looked ? 'receipt' : Boolean(state.form.dropCode.trim()) && 'look');
  // 2026-11-06 — late, or on time, beside each parcel waiting to be sorted.
  const due = dueById(state.inbound);
  const [receipt, setReceipt] = useState<BagReceiptForm>(EMPTY_BAG_RECEIPT);
  const [reporting, setReporting] = useState(false);
  // 2026-11-24 — a bag from another country: the driver's pass and what is wrong with it (slice 4).
  const [transfer, setTransfer] = useState<TransferForm>(EMPTY_TRANSFER);
  const crossing = looked && crossesBorder(bag.fromCountry, state.hub?.country);
  const handover = crossing ? transferBody(transfer) : null;
  useEffect(() => {
    setReceipt(EMPTY_BAG_RECEIPT);
    setReporting(false);
    setTransfer(EMPTY_TRANSFER);
  }, [code]);

  return (
    <div class="scr">
      <h1 class="scr__title">{t('mdp.drop.title')}</h1>
      <Explainer who={state.hub?.did} id="mdp.drop.how" text={t('mdp.drop.lede')} />

      {state.error ? <ErrorNote error={state.error} asSaid /> : null}

      <Card>
        <StickerField
          id="drop-code"
          label={t('mdp.drop.bagCode')}
          expect="tote"
          shown={shown}
          // 2026-12-04 — another bag's number: the check code typed for the last one goes, never sent against this one.
          onShown={(v) => actions.setForm(v.code.trim().toUpperCase() !== shown.code.trim().toUpperCase() ? { dropCode: v.qr ?? v.code, dropCheck: '' } : { dropCode: v.qr ?? v.code })}
          check={state.form.dropCheck}
          onCheck={(c) => actions.setForm({ dropCheck: c })}
          placeholder="BAG-000"
          checkHint={t('common.sticker.bagCheckHint')}
          onScan={(v) => void actions.lookDropBag(v.qr ?? v.code)}
        />
        {!looked ? (
          <div style="margin-top:12px">
            <Button variant="outline" onClick={() => void actions.lookDropBag()} disabled={!code.trim()}>
              {t('mdp.drop.look')}
            </Button>
          </div>
        ) : null}
      </Card>

      {looked && bag.held ? <Note tone="warn" icon="warning" title={t('mdp.bag.heldTitle')} detail={`${heldLine(bag.held, t)} ${t('common.bag.heldNote')}`} /> : null}

      {looked && !bag.held ? (
        <>
          {/* 2026-12-08 — no signal: the bag as the sort table on this phone has it coming; its seal checked once the signal is back,
              and from another country it waits, closed (hub plan part 2). */}
          {state.drop.kept ? <Note tone="info" icon="offline" title={t(crossing ? 'mdp.kept.crossWaits' : 'mdp.kept.dropNoteTitle')} detail={t(crossing ? 'mdp.kept.crossWaitsDetail' : 'mdp.kept.dropNote')} /> : null}
          <Card>
            {state.drop.mismatch !== undefined ? (
              <>
                <Note tone="warn" icon="warning" title={t('common.bag.mismatchTitle')} detail={t('common.bag.mismatchBody')} />
                {/* 2026-12-04 — as the server counted them: the third holds the bag. */}
                {state.drop.tries ? <p class="hint">{t('common.bag.wrongSoFar', { wrong: state.drop.tries.wrong, holdsAt: state.drop.tries.holdsAt })}</p> : null}
                <Button variant="link" icon="warning" full={false} onClick={() => setReporting(true)}>
                  {t('common.bag.mismatchReport')}
                </Button>
              </>
            ) : null}
            <BagReceiptFields id="drop-receive" closedWith={bag.closedWith} value={receipt} onChange={setReceipt} upload={(f) => actions.uploadPhoto(f, 'seal')} onReport={() => setReporting(true)} disabled={busy} />
          </Card>
          {crossing ? (
            <Card>
              <TransferFields fromCountry={bag.fromCountry!} value={transfer} onChange={setTransfer} upload={(f) => actions.uploadPhoto(f, 'seal')} disabled={busy} readBadge={actions.readBadge} checkBadgeId={actions.checkBadgeId} />
              {handover && 'error' in handover && transfer.pass.trim() ? <p class="hint">{t(handover.error)}</p> : null}
            </Card>
          ) : null}
          <div class="scr__cta">
            <Button
              onClick={async () => {
                const refused = await actions.submitDrop(receiptBody(receipt), handover && 'body' in handover ? handover.body : undefined);
                if (refused === 'TAMPER_REPORT_FIRST') setReporting(true);
              }}
              disabled={!receiptReady(receipt, bag.closedWith) || Boolean(handover && 'error' in handover) || !proof}
              busy={busy}
            >
              {t('mdp.drop.empty')}
            </Button>
          </div>
        </>
      ) : null}

      {/* 2026-11-06 — in the bag just emptied, parcels not planned to come here, nobody having said why: not the hub's doing, and
          planned on from here — sorted as the screen says. Said until the next bag. */}
      {state.drop.offPlan?.length ? (
        <Note
          tone="info"
          icon="info"
          title={t('mdp.drop.offPlanTitle')}
          detail={t('mdp.drop.offPlanBody', { count: state.drop.offPlan.length, planned: [...new Set(state.drop.offPlan.map((o) => o.planned))].join(', ') })}
        />
      ) : null}

      {/* 2026-12-08 — a bag received where bags are checked in: each parcel scanned out of it, short and extra told to whoever
          closed it (hub plan part 4, D4). Read again as the line to sort changes — a bag dropped, a parcel sorted. */}
      <CheckInCard sbg={sbg ?? null} mdpId={state.hub?.mdpId} refreshKey={state.queue.length} />

      {state.queue.length ? (
        <Card title={state.queue.length === 1 ? t('mdp.drop.readyOne', { count: state.queue.length }) : t('mdp.drop.readyMany', { count: state.queue.length })}>
          <Listing rows={state.queue} words={(id) => [id]} pageSize={12}>
            {(shown) => (
              <div class="chips">
                {shown.map((id) => (
                  <span key={id} class="chip">
                    <span class="mono">{id}</span>
                    <DueTag due={due.get(id)} />
                  </span>
                ))}
              </div>
            )}
          </Listing>
          <div style="margin-top:12px">
            <Button chevron onClick={() => actions.go('sort')}>
              {t('mdp.drop.startSorting')}
            </Button>
          </div>
        </Card>
      ) : (
        <Card title={t('mdp.drop.whatHappens')} tone="soft">
          <Checklist items={[t('mdp.drop.item1'), t('mdp.drop.item2'), t('mdp.drop.item3')]} />
        </Card>
      )}

      {/* 2026-12-16 — boxes staff closed, scanned in from their driver and kept for disposal, off the sort (E8). */}
      <ClosedBoxesCard sbg={sbg ?? null} mdpId={state.hub?.mdpId ?? null} />

      <div class="scr__foot">
        <ReadAloud
          text={() =>
            state.queue.length
              ? t('mdp.drop.aloudReady', { count: state.queue.length })
              : t('mdp.drop.aloudEmpty')
          }
          label={t('mdp.readAloud')}
        />
      </div>

      <BagReportSheet
        code={reporting ? code : null}
        closedWith={bag?.closedWith}
        numberRead={state.drop.mismatch}
        upload={(f) => actions.uploadPhoto(f, 'tamper')}
        busy={state.busy === 'bag-report'}
        onSend={async (body) => {
          if (await actions.reportBag(code, body)) setReporting(false);
        }}
        onClose={() => setReporting(false)}
      />
    </div>
  );
}
