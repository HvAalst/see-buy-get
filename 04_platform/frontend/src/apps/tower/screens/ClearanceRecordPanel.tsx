import { useT, type MessageKey } from '../../../shared/i18n';
import type { ClearanceRecordView } from '../imports';

/**
 * 2026-12-12 — A CLEARING AGENT'S OWN RECORD, the same object a shipper reads on its page (CL4 item 1). Moved out of the
 * Imports section so the Clearing desk can show it too: a company appointed only on road loads has no Imports section, and
 * would otherwise never see its own record. Nothing here is a score; the server's caveat is said in the reader's language.
 */
export function ClearanceRecordPanel({ mine }: { mine: { record: ClearanceRecordView; measured?: string } }) {
  const t = useT();
  if (mine.record.appointed <= 0) return null;
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.imports.recordTitle')}</span>
      </div>
      {/* THE SAME OBJECT A SHIPPER READS at /@handle, field for field. Reciprocal visibility is the
          condition that makes publishing a bad figure fair: a record handed down is a verdict, one
          both parties hold is an account. So this is their copy, not a private version of it. */}
      <p class="cons__lede">{t('tower.imports.recordMine')}</p>
      {/* 2026-12-12 — carried by the server beside the figures, said here in the reader's language. */}
      <p class="cons__caveat">{mine.measured ? t('tower.imports.recordMeasured') : null}</p>
      <ul class="twr-checklist">
        <li>{t('tower.imports.recordAppointed', { n: mine.record.appointed })}</li>
        <li>{t('tower.imports.recordListed', { n: mine.record.listed, of: mine.record.listable ?? mine.record.appointed })}</li>
        <li>{t('tower.imports.recordCleared', { n: mine.record.cleared })}</li>
        {mine.record.ended ? <li>{t('tower.imports.recordEnded', { n: mine.record.ended })}</li> : null}
        {/* 2026-12-12 (part 8) — by kind of work, where there is more than containers. */}
        {(mine.record.kinds ?? []).some((k) => k.key !== 'import')
          ? (mine.record.kinds ?? []).map((k) => (
              <li key={k.key}>{t('tower.imports.recordKind', { kind: t(`tower.imports.recordKindName.${k.key}` as MessageKey), appointed: k.appointed, cleared: k.cleared })}</li>
            ))
          : null}
        {mine.record.listedLate > 0 ? (
          <li>
            <span class="ctag ctag--warn">{t('tower.imports.recordLate', { n: mine.record.listedLate, papers: mine.record.latePapers })}</span>
          </li>
        ) : (
          <li>{t('tower.imports.recordNoLate')}</li>
        )}
        {mine.record.thin ? (
          <li class="chint">{t('tower.imports.recordThin', { n: mine.record.ratesNeed })}</li>
        ) : (
          <>
            {mine.record.listHours != null ? <li>{t('tower.imports.recordListHours', { h: mine.record.listHours })}</li> : null}
            {mine.record.checkHours != null ? <li>{t('tower.imports.recordCheckHours', { h: mine.record.checkHours })}</li> : null}
            {mine.record.declareHours != null ? <li>{t('tower.imports.recordDeclareHours', { h: mine.record.declareHours })}</li> : null}
          </>
        )}
        {/* Counted, labelled, and not subtracted from anything above it. */}
        {mine.record.holds.recorded > 0 ? (
          <li class="chint">{t('tower.imports.recordHolds', { holds: mine.record.holds.recorded, disputed: mine.record.holds.disputed })}</li>
        ) : null}
      </ul>
    </section>
  );
}
