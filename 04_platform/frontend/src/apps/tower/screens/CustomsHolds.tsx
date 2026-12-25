import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { quoteWho } from '../../../shared/quote';
import { ConsolePick } from '../ConsolePick';
import { CUSTOMS_HOLD_KINDS, holdDisputed, type CustomsHoldKind, type CustomsHoldView } from '../imports';
import { Queue } from '../Queue';
import { stampDay } from '../stamp';

/*
 * WHAT CUSTOMS DID (CL4), on an import and — 2026-12-11, the clearing-agent plan, part 4 — on an export: selected, examined,
 * queried, queued. Either party records one; the other is told and says, beside it, that it happened differently. Both
 * accounts stay, nobody decides between them, and none of it counts for or against the agent anywhere. One component, so
 * the import and the export say it alike.
 */
type Written = Promise<{ error?: unknown } | unknown>;

export interface CustomsHoldsProps {
  holds: CustomsHoldView[];
  /** A party to the file, signed in as its company: records, answers and ends holds. Staff and onlookers read. */
  canAct: boolean;
  /** The act running: its key, or true while anything runs. */
  busy: string | boolean | null;
  act: (key: string, write: () => Written, message: string, after?: () => void) => void;
  record: (body: { kind: CustomsHoldKind; note?: string }) => Written;
  answer: (holdId: string, body: { stance: 'disputed'; note?: string }) => Written;
  release: (holdId: string) => Written;
}

export function CustomsHolds({ holds, canAct, busy, act, record, answer, release }: CustomsHoldsProps) {
  const t = useT();
  const [form, setForm] = useState<{ kind: CustomsHoldKind; note: string }>({ kind: 'inspection_selected', note: '' });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const running = (key: string) => busy === true || busy === key;
  return (
    <>
      {/* Said before the form, because this field's whole risk is being read as an excuse box. It is not counted against
          the agent anywhere, and it is not counted FOR them either. */}
      <p class="cons__lede">{t('tower.imports.holdsHint')}</p>

      {holds.length === 0 ? (
        <p class="cons__empty">{t('tower.imports.holdsNone')}</p>
      ) : (
        <Queue
          rows={holds}
          rowKey={(h) => h.holdId}
          cols={[
            {
              head: t('tower.col.state'),
              cell: (h) => (
                <>
                  {h.releasedAt ? <span class="ctag ctag--ok">{t('tower.imports.holdReleased', { on: stampDay(h.releasedAt) })}</span> : null}
                  {/* A disputed hold is still SHOWN, and marked. Nothing here is ever deleted: the two accounts stand side by
                      side and a reader weighs them, which is not our job. */}
                  {holdDisputed(h) ? <span class="ctag ctag--warn">{t('tower.imports.holdDisputed')}</span> : null}
                </>
              ),
            },
            { head: t('tower.col.kind'), lead: true, cell: (h) => t(`tower.imports.holdKind.${h.kind}` as never) },
            { head: t('tower.col.day'), num: true, cell: (h) => stampDay(h.at) },
            {
              head: t('tower.col.details'),
              words: true,
              cell: (h) =>
                h.accounts.map((a, i) => (
                  <div key={`${h.holdId}-${i}`} class="chint">
                    {a.stance === 'disputed' ? t('tower.imports.holdSaysNot') : t('tower.imports.holdSays')}
                    {a.note ? ` — “${a.note}”` : ''} · {quoteWho(a.by, a.byStaff, t)}
                  </div>
                )),
            },
            canAct && {
              head: t('tower.col.act'),
              cell: (h) => (
                <div class="twr-panelend">
                  {/* Either party may answer, and the server refuses a dispute with no words: a bare contradiction is
                      something nobody can weigh. */}
                  <input
                    class="cinput cinput--sm"
                    placeholder={t('tower.imports.f.holdAnswer')}
                    value={notes[h.holdId] ?? ''}
                    onChange={(e) => setNotes({ ...notes, [h.holdId]: (e.target as HTMLInputElement).value })}
                  />
                  <button
                    type="button"
                    class="cbtn cbtn--ghost cbtn--sm"
                    disabled={running(`hold:${h.holdId}`)}
                    onClick={() =>
                      act(
                        `hold:${h.holdId}`,
                        () => answer(h.holdId, { stance: 'disputed', ...(notes[h.holdId]?.trim() ? { note: notes[h.holdId].trim() } : {}) }),
                        t('tower.imports.holdAnswered'),
                        () => setNotes({ ...notes, [h.holdId]: '' }),
                      )
                    }
                  >
                    {t('tower.imports.holdDispute')}
                  </button>
                  {h.releasedAt ? null : (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={running(`release:${h.holdId}`)} onClick={() => act(`release:${h.holdId}`, () => release(h.holdId), t('tower.imports.holdReleasedOk'))}>
                      {t('tower.imports.holdRelease')}
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {canAct ? (
        <div class="twr-panelend">
          <ConsolePick
            bare
            small
            label={t('tower.imports.f.holdKind')}
            value={form.kind}
            onChange={(v) => setForm({ ...form, kind: v as CustomsHoldKind })}
            options={CUSTOMS_HOLD_KINDS.map((k) => ({ value: k, label: t(`tower.imports.holdKind.${k}` as never) }))}
          />
          <input class="cinput cinput--sm" placeholder={t('tower.imports.f.holdNote')} value={form.note} onChange={(e) => setForm({ ...form, note: (e.target as HTMLInputElement).value })} />
          <button
            type="button"
            class="cbtn cbtn--ghost cbtn--sm"
            disabled={running('hold')}
            onClick={() => act('hold', () => record({ kind: form.kind, ...(form.note.trim() ? { note: form.note.trim() } : {}) }), t('tower.imports.holdRecorded'), () => setForm({ kind: 'inspection_selected', note: '' }))}
          >
            {t('tower.imports.holdRecord')}
          </button>
        </div>
      ) : null}
    </>
  );
}
