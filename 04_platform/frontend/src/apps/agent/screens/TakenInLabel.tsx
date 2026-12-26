import { Button, CodeCard, labelGot, Note, PaperSheet, QrBlock, ReadAloud, Sheet, usePaper } from '../../../shared/ui';
import { money, receiptUrl } from '../logic';
import { useT, readerLocale } from '../../../shared/i18n';
import { soldSaid } from '../carrier';
import type { AgentActions, AgentState, TakenIn } from '../useAgentApp';

/**
 * What a take-in hands the counter: the label to print and stick on, the tracking key, and the pickup code for the
 * SENDER standing there — not printed on the parcel, and never learned by the collecting shop, so this is where it
 * reaches a human. The same block whether the take-in went at once or waited for a signal.
 */
export function TakenInLabel({ label, onThermal, busy }: { label: TakenIn; onThermal?: (parcelId: string) => void; busy?: boolean }) {
  const t = useT();
  // 2026-11-02 — the label in the slide-up, on its page as it will print, never in the browser (the owner: "the print
  // function in slide up"). In hand since the take-in, so nothing is fetched.
  const paper = usePaper();
  const openLabel = () => paper.show(t('common.doc.label'), async () => labelGot(label.svg, `${t('common.doc.label')} — ${label.parcelId}`, t('common.doc.labelGone')));
  // 2026-11-18 — a parcel abroad: its customs papers, for the pouch (parcels across a border, step 2b).
  const openPapers = () => paper.show(t('agent.accept.abroad.papersTitle'), async () => labelGot(label.papersSvg, `${t('agent.accept.abroad.papersTitle')} — ${label.parcelId}`, t('agent.accept.abroad.papersGone')));
  return (
    <>
      <PaperSheet state={paper} />
      {label.svg ? (
        <>
          {/* Trusted markup: the SVG comes from OUR backend label builder, nothing user-authored. */}
          <div class="labelbox" dangerouslySetInnerHTML={{ __html: label.svg }} />
          <Button chevron={false} onClick={openLabel}>
            {t('agent.accept.openLabel')}
          </Button>
          {/* Round 27 — the same label for a thermal label printer (ZPL), 100 × 150 mm. */}
          {onThermal ? (
            <Button variant="link" icon="download" busy={busy} onClick={() => onThermal(label.parcelId)}>
              {t('agent.accept.thermalLabel')}
            </Button>
          ) : null}
        </>
      ) : null}
      {label.papersSvg ? (
        <>
          <Button variant="outline" chevron={false} onClick={openPapers}>
            {t('agent.accept.abroad.papers')}
          </Button>
          <p class="hint">{t('agent.accept.abroad.papersHint')}</p>
        </>
      ) : null}
      {/* 2026-12-13 — the sender's receipt: their phone's camera on this opens the parcel's tracking, no app and no text message
          (texts carry only codes). The same code is on the label. */}
      {label.trackingKey ? (
        <>
          <QrBlock value={receiptUrl(label.trackingKey)} size={160} caption={label.trackingKey} label={t('agent.accept.receiptQrLabel', { key: label.trackingKey })} />
          <p class="hint">{t('agent.accept.receiptHint')}</p>
          <p class="hint" style="margin-top:8px">{t('agent.accept.trackingKey', { key: label.trackingKey })}</p>
        </>
      ) : null}
      {label.releaseCode ? (
        <>
          <CodeCard label={t('agent.accept.pickupCodeLabel')} code={label.releaseCode} />
          <p class="hint">{t('agent.accept.pickupCodeHint')}</p>
          <ReadAloud text={() => t('agent.accept.pickupCodeAloud', { digits: label.releaseCode!.split('').join(', ') })} label={t('agent.accept.pickupCodeSay')} />
        </>
      ) : null}
    </>
  );
}

/**
 * A TAKE-IN MADE WITHOUT A SIGNAL HAS REACHED SEEBUYGET. Its label and its release code exist only now, so they are shown
 * now — once, wherever the shopkeeper is in the app, the way they would have been at the counter. The code is not
 * kept on the phone or put in any list afterwards: a code a shop could look up later is a parcel it could release.
 */
export function LateTakeInSheet({ state, actions }: { state: AgentState; actions: AgentActions }) {
  const t = useT();
  const late = state.lateTakeIns[0];
  return (
    <Sheet open={Boolean(late)} onClose={actions.dismissLateTakeIn} title={t('agent.accept.lateTitle')}>
      {late ? (
        <>
          <p class="t-body">{t('agent.accept.lateBody', { parcel: late.parcelId, time: new Date(late.queuedAt).toLocaleTimeString(readerLocale(), { hour: '2-digit', minute: '2-digit' }) })}</p>
          {/* 2026-11-08 — priced from the card at the moment it was taken in: the cash it was charged, and the price told where they differ. */}
          {late.cash ? (
            <Note
              tone={late.told != null ? 'warn' : 'info'}
              icon="wallet"
              title={late.sold ? soldSaid(late.sold, t) : t('agent.accept.lateCharged', { amount: money(late.cash.amount, late.cash.currency) })}
              detail={late.told != null ? t('agent.accept.lateToldOther', { told: money(late.told, late.cash.currency) }) : ''}
            />
          ) : null}
          <TakenInLabel label={late} onThermal={(id) => void actions.thermalLabel(id)} busy={state.busy === 'thermal'} />
          {late.releaseCode && late.senderMobile ? <p class="hint">{t('agent.accept.lateCall', { phone: late.senderMobile })}</p> : null}
          <Button variant="link" icon="check" onClick={actions.dismissLateTakeIn}>
            {state.lateTakeIns.length > 1 ? t('agent.accept.lateNext', { n: state.lateTakeIns.length - 1 }) : t('agent.accept.lateDone')}
          </Button>
        </>
      ) : null}
    </Sheet>
  );
}
