import { useEffect, useState } from 'preact/hooks';
import { useLocale, useT } from '../../../shared/i18n';
import { areaWord } from '../../../shared/legalWords';
import { Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsolePick } from '../ConsolePick';
import { EVERY_NATION, LEGAL_MARKS, LEGAL_WHENS, UNION, nationSaid, tickNation, type LegalBoard, type LegalMark, type LegalQuestion, type LegalWhen } from '../legal';
import { NationTicks } from './LegalQuestionDetail';
import type { LegalClient, LegalSaid } from './LegalScreen';

interface Draft {
  area: string;
  when: LegalWhen;
  mark: LegalMark;
  nations: string[];
  q: string;
  moment: string;
  case: string;
  meanwhile: string;
  source: string;
}
const EMPTY: Draft = { area: '', when: 'before-country', mark: 'asked', nations: [], q: '', moment: '', case: '', meanwhile: '', source: '' };

/** A question written in the console, or one that is changed: what it says now is kept beside what it said in the book. */
export function LegalQuestionSheet({ board, client, by, id, onKept, onClose }: { board: LegalBoard; client: LegalClient; by: { by?: string }; id?: string; onKept: (id: string) => void; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [d, setD] = useState<Draft | null>(id ? null : EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    void (client.api.legalQuestion(id) as unknown as Promise<LegalSaid<LegalQuestion>>).then((r) => {
      const q = r.data;
      if (q) setD({ area: q.area, when: q.when, mark: q.mark, nations: q.nations, q: q.q, moment: q.moment, case: q.case ?? '', meanwhile: q.meanwhile ?? '', source: q.source ?? '' });
      else setError((r.error && refusalSentence(r.error)) || t('tower.conn.unread'));
    });
  }, [id]);

  const said = (c: string) => nationSaid(c, locale, t);
  // The countries our questions are about already: another is added from the same list as everywhere in the console.
  const known = [...new Set(board.questions.flatMap((q) => q.nations))].filter((c) => c !== EVERY_NATION && c !== UNION);
  const keep = async () => {
    if (!d) return;
    setBusy(true);
    const body = { area: d.area, when: d.when, mark: d.mark, nations: d.nations, q: d.q.trim(), moment: d.moment.trim(), case: d.case.trim(), meanwhile: d.meanwhile.trim(), source: d.source.trim(), ...by };
    const r = (await (id ? client.api.changeLegalQuestion(id, body) : client.api.addLegalQuestion(body))) as unknown as LegalSaid<LegalQuestion>;
    setBusy(false);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || t('tower.conn.unread'));
    onKept(r.data.id);
  };
  const text = (key: 'q' | 'moment' | 'case' | 'meanwhile' | 'source', label: string, rows: number, hint?: string) =>
    d ? (
      <label class="cfield">
        <span class="cfield__label">{label}</span>
        <textarea class="cinput" rows={rows} maxLength={6000} value={d[key]} onInput={(e) => setD({ ...d, [key]: e.currentTarget.value })} />
        {hint ? <span class="chint">{hint}</span> : null}
      </label>
    ) : null;

  return (
    <Sheet open onClose={onClose} title={id ? t('tower.legal.e.edit', { id }) : t('tower.legal.e.add')}>
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {!d ? (
        error ? null : (
          <p class="cons__empty">{t('tower.imports.loading')}</p>
        )
      ) : (
        <>
          {text('q', t('tower.legal.e.q'), 8, t('tower.legal.e.qHint'))}
          <ConsolePick label={t('tower.legal.about')} value={d.area} onChange={(area) => setD({ ...d, area })} options={board.areas.map((a) => ({ value: a.key, label: areaWord(a.key, a.title, t) }))} />
          <ConsolePick label={t('tower.legal.when')} value={d.when} onChange={(when) => setD({ ...d, when: when as LegalWhen })} options={LEGAL_WHENS.map((w) => ({ value: w, label: t(`tower.legal.when.${w}`) }))} />
          <NationTicks label={t('tower.legal.e.countries')} choices={[EVERY_NATION, UNION, ...d.nations.filter((c) => c !== EVERY_NATION && c !== UNION)]} chosen={d.nations} set={(nations) => setD({ ...d, nations })} said={said} />
          <ConsolePick
            bare
            small
            label={t('tower.legal.e.addCountry')}
            placeholder={t('tower.legal.e.addCountry')}
            value=""
            onChange={(c) => setD({ ...d, nations: tickNation(d.nations, c, true) })}
            options={known.filter((c) => !d.nations.includes(c)).map((c) => ({ value: c, label: said(c) })).sort((a, b) => a.label.localeCompare(b.label, locale))}
            allowFree={(typed) => (/^[A-Za-z]{2}$/.test(typed) && said(typed.toUpperCase()) !== typed.toUpperCase() ? typed.toUpperCase() : null)}
          />
          {text('moment', t('tower.legal.e.moment'), 2)}
          {text('case', t('tower.legal.e.case'), 3, t('tower.legal.s.optional'))}
          {text('meanwhile', t('tower.legal.e.meanwhile'), 3, t('tower.legal.s.optional'))}
          {text('source', t('tower.legal.e.source'), 2, t('tower.legal.q.sourceHint'))}
          <ConsolePick
            label={t('tower.legal.e.mark')}
            value={d.mark}
            onChange={(mark) => setD({ ...d, mark: mark as LegalMark })}
            options={LEGAL_MARKS.map((m) => ({ value: m, label: t(`tower.legal.e.mark.${m}`), ...(m === 'watch' ? { sub: t('tower.legal.e.mark.watchHint') } : m === 'dropped' ? { sub: t('tower.legal.e.mark.droppedHint') } : {}) }))}
          />
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !d.q.trim() || !d.area || !d.nations.length} onClick={() => void keep()}>
              {t('tower.legal.e.save')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={onClose}>
              {t('common.cancel')}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
