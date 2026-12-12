import { useState } from 'preact/hooks';
import { readerLocale, useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { countryNameIn } from '../../../shared/documents/documents';
import { draftLinesOf, linesBlocker, linesBody, wasOneFigure, type FeeLineDraft } from '../../../shared/quote';
import { CurrencySelect } from '../../tower/screens/CurrencySelect';
import { QuotePanel } from '../../tower/screens/QuotePanel';
import { FeeLinesForm } from '../../tower/screens/FeeLines';
import type { BusinessClient } from '../api';
import type { FreightClearingView, FreightSide } from '../clearing';
import { ClearanceLines, StepActs, type StepKey } from './ClearanceParts';
import { PaymentReports } from './ReportParts';

/*
 * 2026-12-12 — EACH SIDE OF A ROAD LOAD AT A BORDER, AS ON AN IMPORT (part 7's weaknesses W1, W2). For each side the reader may
 * read — both for the sender, its own for an agent — the clearance as a timeline (the declaration, duty assessed, duty paid, and
 * on the side it enters the release), the agent's fee line by line with each cost's receipt, and a payment asked for with no
 * receipt, reported privately. The agent records its steps and quotes; the sender agrees. Nothing here is timed or scored.
 */

/** The steps an agent records on its side: the declaration too, except where the Moyale manifest carries it. */
export function freightStepKeys(manifest: boolean): readonly StepKey[] {
  return manifest ? ['assessed', 'duty_paid'] : ['declared', 'assessed', 'duty_paid'];
}

type FeeForm = { lines: FeeLineDraft[] | null; currency: string; reference: string; note: string };
const NO_FEE: FeeForm = { lines: null, currency: '', reference: '', note: '' };

export function FreightSides({ v, client, act, shipper, onChanged }: { v: FreightClearingView; client: BusinessClient; act: boolean; shipper: boolean; onChanged: () => Promise<void> }) {
  if (!v.sides.length) return null;
  return (
    <>
      {v.sides.map((s) => (
        <FreightSidePanel key={s.side} v={v} side={s} client={client} act={act} shipper={shipper} onChanged={onChanged} />
      ))}
    </>
  );
}

function FreightSidePanel({ v, side, client, act, shipper, onChanged }: { v: FreightClearingView; side: FreightSide; client: BusinessClient; act: boolean; shipper: boolean; onChanged: () => Promise<void> }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [fee, setFee] = useState<FeeForm>(NO_FEE);
  const [requoting, setRequoting] = useState(false);
  const agent = v.agents.find((a) => a.side === side.side);
  const country = (side.side === 'export' ? v.from : v.to) ?? '';
  const asAgent = side.mayRecord && act;
  const run = async (write: () => Promise<{ error?: unknown }>, said?: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNote(null);
    const r = await write();
    setBusy(false);
    if (r.error) {
      setError(refusalSentence(r.error as never));
      return false;
    }
    if (said) setNote(said);
    await onChanged();
    return true;
  };
  const lines = fee.lines ?? draftLinesOf(side.fee);

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t(side.side === 'export' ? 'business.freightAgents.side.export' : 'business.freightAgents.side.import', { country: countryNameIn(country, readerLocale() ?? 'en') })}</span>
      </div>

      <h3 class="cons__sub">{t('business.clearance.title')}</h3>
      <p class="cons__lede">{t(asAgent ? 'business.freightAgents.stepsLede' : 'business.clearance.ledeTrader')}</p>
      {asAgent && v.manifest ? <p class="chint">{t('business.freightAgents.declareOnManifest')}</p> : null}
      <ClearanceLines clearance={side.clearance} />
      {asAgent ? (
        <StepActs
          clearance={side.clearance}
          busy={busy}
          keys={freightStepKeys(v.manifest)}
          onRecord={(body) => run(() => client.recordFreightStep(v.freightId, { side: side.side, ...body }), t('business.clearance.done'))}
          onWithdraw={(key, reason) => run(() => client.withdrawFreightStep(v.freightId, { side: side.side, key, reason }), t('business.clearance.backDone'))}
        />
      ) : null}

      {agent || side.fee ? (
        <>
          <h3 class="cons__sub">{t('business.exports.fee.title')}</h3>
          {side.fee ? (
            <>
              {side.fee.agreedAt ? (
                <p class="chint">{t('business.exports.fee.agreed', { who: side.fee.agreedBy ?? '', when: new Date(side.fee.agreedAt).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) })}</p>
              ) : side.mayAgree && act ? (
                <div class="twr-panelend">
                  <span class="chint">{t('business.exports.fee.agreeHint')}</span>
                  <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void run(() => client.agreeFreightFee(v.freightId, side.side), t('business.exports.fee.agreedNote'))}>
                    {t('business.exports.fee.agree')}
                  </button>
                </div>
              ) : (
                <p class="chint">{t('business.exports.fee.notAgreed')}</p>
              )}
              <QuotePanel quote={side.fee} api={client.api as never} canChange={act && (shipper || side.mayRecord)} onChanged={() => onChanged()} />
            </>
          ) : asAgent ? (
            <p class="chint">{t('business.freightAgents.fee.noneAgent')}</p>
          ) : agent ? (
            <p class="chint">{t('business.exports.fee.none', { name: agent.name })}</p>
          ) : null}
          {asAgent && side.fee && side.fee.status === 'open' && !requoting ? (
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setRequoting(true)}>
                {t('business.exports.fee.change')}
              </button>
            </div>
          ) : null}
          {asAgent && (!side.fee || (side.fee.status === 'open' && requoting)) ? (
            <>
              <FeeLinesForm lines={lines} onChange={(next) => setFee({ ...fee, lines: next })} currency={fee.currency || side.fee?.currency} oneFigure={wasOneFigure(side.fee)} />
              <div class="biz-two">
                <CurrencySelect api={client.api as never} value={fee.currency} onChange={(currency) => setFee({ ...fee, currency })} label={t('business.exports.fee.currency')} near={[country]} />
              </div>
              <div class="biz-two">
                <label class="cfield">
                  <span class="cfield__label">{t('business.exports.fee.reference')}</span>
                  <input class="cinput" maxLength={60} value={fee.reference} onInput={(e) => setFee({ ...fee, reference: (e.target as HTMLInputElement).value })} />
                </label>
                <label class="cfield">
                  <span class="cfield__label">{t('business.exports.fee.note')}</span>
                  <input class="cinput" maxLength={300} value={fee.note} onInput={(e) => setFee({ ...fee, note: (e.target as HTMLInputElement).value })} />
                </label>
              </div>
              <p class="chint">{t('business.freightAgents.fee.hint')}</p>
              <div class="twr-panelend">
                <button
                  type="button"
                  class="cbtn cbtn--primary cbtn--sm"
                  disabled={busy || Boolean(linesBlocker(lines))}
                  onClick={() =>
                    void run(
                      () =>
                        client.quoteFreightFee(v.freightId, {
                          side: side.side,
                          lines: linesBody(lines),
                          ...(fee.currency.trim() ? { currency: fee.currency.trim() } : {}),
                          ...(fee.reference.trim() ? { reference: fee.reference.trim() } : {}),
                          ...(fee.note.trim() ? { note: fee.note.trim() } : {}),
                        }),
                      t('business.freightAgents.fee.sent'),
                    ).then((ok) => {
                      if (!ok) return;
                      setRequoting(false);
                      setFee(NO_FEE);
                    })
                  }
                >
                  {t(side.fee ? 'business.exports.fee.resend' : 'business.exports.fee.send')}
                </button>
              </div>
            </>
          ) : null}
        </>
      ) : null}

      {/* A payment asked for with no receipt, reported privately: the sender and this side's agent only. */}
      <h3 class="cons__sub">{t('business.report.title')}</h3>
      <PaymentReports
        clearing={client.clearing}
        api={client.api}
        fileKind="freight"
        fileId={side.reportFileId}
        canReport={act}
        otherParty={Boolean(agent) || side.mayRecord}
        {...(side.fee?.currency ? { currency: side.fee.currency } : {})}
      />
      {note ? (
        <p class="chint" role="status">
          {note}
        </p>
      ) : null}
      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}
    </section>
  );
}
