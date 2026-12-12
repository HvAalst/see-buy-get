import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { ConsolePick } from '../ConsolePick';
import { QUOTE_LINE_KINDS, linesTotal, type FeeLineDraft, type QuoteLineKind } from '../../../shared/quote';

/*
 * 2026-12-11 — THE AGENT'S QUOTATION, LINE BY LINE (the clearing-agent plan, part 5, D5). A forwarder's quotation keeps its own
 * service fee apart from the costs it pays out for the trader: duty and taxes, the state's other levies, port charges and
 * storage, permits. Each line is a kind and an amount; a levy is named by the agent ("IDF", "railway levy") — no country's
 * own names are built in. The figure is the lines' sum, never typed apart. A line that carries its receipt stays: no
 * "Remove" for it. One component, so the import and the export ask it alike.
 */
export function FeeLinesForm({ lines, onChange, currency, oneFigure }: { lines: FeeLineDraft[]; onChange: (lines: FeeLineDraft[]) => void; currency?: string; oneFigure?: boolean }) {
  const t = useT();
  const set = (i: number, patch: Partial<FeeLineDraft>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const total = linesTotal(lines);
  return (
    <div>
      <h3 class="cons__sub">{t('quote.lines.formTitle')}</h3>
      <p class="chint">{t('quote.lines.hint')}</p>
      {/* 2026-12-11 (R4) — a quotation sent as one figure opens as the agent's own fee: said, so duty in it is split out. */}
      {oneFigure ? <p class="chint">{t('quote.lines.wasOneFigure')}</p> : null}
      {lines.map((l, i) => (
        <div class="twr-knobs__row" key={l.lineId ?? `new-${i}`}>
          <div class="twr-knob">
            <ConsolePick
              small
              label={t('quote.lines.kind')}
              value={l.kind}
              onChange={(v) => set(i, { kind: v as QuoteLineKind })}
              options={QUOTE_LINE_KINDS.map((k) => ({ value: k, label: t(`quote.kind.${k}` as MessageKey) }))}
            />
          </div>
          <label class="twr-knob cfield">
            <span class="cfield__label">{t(l.kind === 'other' ? 'quote.lines.labelOther' : 'quote.lines.label')}</span>
            <input class="cinput" maxLength={80} value={l.label} onInput={(e) => set(i, { label: (e.target as HTMLInputElement).value })} />
          </label>
          <label class="twr-knob cfield">
            <span class="cfield__label">{t('quote.lines.amount')}</span>
            <input class="cinput" type="number" min={0} step="0.01" value={l.amount} onInput={(e) => set(i, { amount: (e.target as HTMLInputElement).value })} />
          </label>
          {lines.length > 1 && !l.receipted ? (
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onChange(lines.filter((_, j) => j !== i))}>
                {t('quote.lines.remove')}
              </button>
            </div>
          ) : null}
        </div>
      ))}
      <div class="twr-panelend">
        <span class="chint">{t('quote.lines.total', { total: `${total.toLocaleString(readerLocale(), { maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ''}` })}</span>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={lines.length >= 20} onClick={() => onChange([...lines, { kind: 'duty_tax', label: '', amount: '' }])}>
          {t('quote.lines.add')}
        </button>
      </div>
    </div>
  );
}
