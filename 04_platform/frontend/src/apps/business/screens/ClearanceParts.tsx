import { useState } from 'preact/hooks';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { ctag } from '../../../shared/ui/ctag';
import { quoteWho } from '../../../shared/quote';
import type { components } from '../../../lib/sbg';

/*
 * 2026-12-11 — THE CLEARANCE, STEP BY STEP (the clearing-agent plan, part 4). The appointed agent records each step as customs'
 * system shows it — declared with its entry number, duty assessed, duty paid, released, out of the port (on an export: the
 * entry, assessed, paid, released, and the exporter's loading on board) — with the day it
 * happened; the trader and staff read the same lines. Customs' own acts (the holds) are said apart, tagged "Customs' doing".
 * A step recorded wrongly is taken back with why and stays, tagged "Taken back". Nothing here is timed or scored.
 */
export type ClearanceView = components['schemas']['ClearanceTimeline'];
type Entry = components['schemas']['ClearanceTimelineEntry'];
export type StepKey = 'declared' | 'assessed' | 'duty_paid' | 'released' | 'out_of_port';
export const STEP_KEYS: readonly StepKey[] = ['declared', 'assessed', 'duty_paid', 'released', 'out_of_port'];
/**
 * What an export's agent records (2026-12-11): the declaration is the export entry it gives on the papers list, and the
 * loading on board is the exporter's word on the box — so neither is offered here, nor taken back here.
 */
export const EXPORT_STEP_KEYS: readonly StepKey[] = ['assessed', 'duty_paid', 'released'];

export type StepForm = { key: StepKey | ''; at: string; reference: string; note: string };
export type StepBody = { key: StepKey; at?: string; reference?: string; note?: string };

const whenOf = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** One line's name in the reader's words. */
export function entryKey(e: Pick<Entry, 'kind'>): MessageKey {
  return `business.clearance.kind.${e.kind}` as MessageKey;
}

/** The steps standing now: recorded by the agent's side and not taken back. */
export function standingSteps(c: ClearanceView): StepKey[] {
  return c.entries.filter((e) => e.who === 'agent' && !e.withdrawn && (STEP_KEYS as readonly string[]).includes(e.kind)).map((e) => e.kind as StepKey);
}

/** The steps the agent may still record on this file: of its own kind's steps, those not standing. */
export function openSteps(c: ClearanceView, keys: readonly StepKey[] = STEP_KEYS): StepKey[] {
  const standing = standingSteps(c);
  return keys.filter((k) => !standing.includes(k));
}

/** What the form sends, or nothing while it is not complete: a step, and the entry number on the declaration. */
export function stepBody(form: StepForm): StepBody | undefined {
  if (!form.key) return undefined;
  const reference = form.reference.trim();
  if (form.key === 'declared' && !reference) return undefined;
  const at = form.at ? new Date(form.at) : undefined;
  if (at && !Number.isFinite(at.getTime())) return undefined;
  const note = form.note.trim();
  return { key: form.key, ...(at ? { at: at.toISOString() } : {}), ...(reference ? { reference } : {}), ...(note ? { note } : {}) };
}

/** The timeline, oldest first: the agent's steps, and customs' doing tagged apart. */
export function ClearanceLines({ clearance, byAir = false }: { clearance: ClearanceView; byAir?: boolean }) {
  const t = useT();
  if (!clearance.entries.length) return <p class="cons__empty">{t('business.clearance.none')}</p>;
  return (
    <div class="crows">
      {clearance.entries.map((e, i) => (
        <div class="crow" key={`${e.kind}-${e.at}-${i}`}>
          <span class="crow__body">
            <span class="crow__top">
              <span class="crow__name">{e.holdKind ? `${t(entryKey(e))}: ${t(`tower.imports.holdKind.${e.holdKind}` as MessageKey)}` : byAir && e.kind === 'loaded' ? t('business.clearance.kind.loadedAir') : t(entryKey(e))}</span>
              {e.who === 'customs' ? <span class={ctag('warn')}>{t('business.clearance.customs')}</span> : null}
              {e.disputed ? <span class={ctag('warn')}>{t('business.clearance.disputed')}</span> : null}
              {e.withdrawn ? <span class={ctag('quiet')}>{t('business.clearance.takenBackTag')}</span> : null}
              {/* 2026-12-11 (W1) — beside "duty paid", where the quotation has a duty line: its receipt given, or not (never refused). */}
              {e.receipt === 'given' ? <span class={ctag('ok')}>{t('business.clearance.receiptGiven')}</span> : e.receipt === 'none' ? <span class={ctag('warn')}>{t('business.clearance.receiptNone')}</span> : null}
            </span>
            <span class="crow__sub">
              {[whenOf(e.at), e.reference ? t(e.kind === 'declared' ? 'business.clearance.entry' : 'business.clearance.ref', { reference: e.reference }) : '', quoteWho(e.by, e.byStaff, t)].filter(Boolean).join(' · ')}
            </span>
            {e.note ? <span class="chint">{e.note}</span> : null}
            {e.withdrawn ? <span class="chint">{t('business.clearance.takenBack', { when: whenOf(e.withdrawn.at), reason: e.withdrawn.reason })}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * The agent's own acts: record a step not yet standing, or take one back with why. A release is recorded here as well,
 * but never taken back (if customs takes it back, that is a hold). `keys`: the steps this file's agent records.
 */
export function StepActs({
  clearance,
  busy,
  onRecord,
  onWithdraw,
  keys = STEP_KEYS,
}: {
  clearance: ClearanceView;
  busy: boolean;
  onRecord: (body: StepBody) => Promise<boolean>;
  onWithdraw: (key: StepKey, reason: string) => Promise<boolean>;
  keys?: readonly StepKey[];
}) {
  const t = useT();
  const [form, setForm] = useState<StepForm | null>(null);
  const [back, setBack] = useState<{ key: StepKey; reason: string } | null>(null);
  const standing = standingSteps(clearance);
  const open = openSteps(clearance, keys);
  const body = form ? stepBody(form) : undefined;
  return (
    <div class="twr-knobs__row">
      {form ? (
        <>
          <div class="cfield">
            <span class="cfield__label">{t('business.clearance.record')}</span>
            <div class="twr-panelend" style="justify-content:flex-start;flex-wrap:wrap">
              {open.map((k) => (
                <button key={k} type="button" aria-pressed={form.key === k} class={`cbtn cbtn--sm ${form.key === k ? 'cbtn--on' : 'cbtn--ghost'}`} onClick={() => setForm({ ...form, key: k })}>
                  {t(entryKey({ kind: k }))}
                </button>
              ))}
            </div>
          </div>
          <label class="cfield">
            <span class="cfield__label">{t('business.clearance.when')}</span>
            <input class="cinput" type="datetime-local" value={form.at} onInput={(e) => setForm({ ...form, at: (e.target as HTMLInputElement).value })} />
            <span class="chint">{t('business.clearance.whenHint')}</span>
          </label>
          <label class="cfield">
            <span class="cfield__label">{t(form.key === 'declared' ? 'business.clearance.entryLabel' : 'business.clearance.refLabel')}</span>
            <input class="cinput mono" value={form.reference} maxLength={60} onInput={(e) => setForm({ ...form, reference: (e.target as HTMLInputElement).value })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('business.clearance.note')}</span>
            <input class="cinput" value={form.note} maxLength={300} onInput={(e) => setForm({ ...form, note: (e.target as HTMLInputElement).value })} />
          </label>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setForm(null)}>
              {t('business.clearance.cancel')}
            </button>
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !body} onClick={() => void (body ? onRecord(body).then((ok) => ok && setForm(null)) : undefined)}>
              {t('business.clearance.save')}
            </button>
          </div>
        </>
      ) : back ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('business.clearance.why', { step: t(entryKey({ kind: back.key })) })}</span>
            <input class="cinput" value={back.reason} maxLength={300} onInput={(e) => setBack({ ...back, reason: (e.target as HTMLInputElement).value })} />
          </label>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setBack(null)}>
              {t('business.clearance.cancel')}
            </button>
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !back.reason.trim()} onClick={() => void onWithdraw(back.key, back.reason.trim()).then((ok) => ok && setBack(null))}>
              {t('business.clearance.takeBack')}
            </button>
          </div>
        </>
      ) : (
        <div class="twr-panelend" style="justify-content:flex-start;flex-wrap:wrap">
          {open.length ? (
            <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={() => setForm({ key: '', at: '', reference: '', note: '' })}>
              {t('business.clearance.record')}
            </button>
          ) : null}
          {standing
            .filter((k) => k !== 'released' && keys.includes(k))
            .map((k) => (
              <button key={k} type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setBack({ key: k, reason: '' })}>
                {t('business.clearance.takeBackOne', { step: t(entryKey({ kind: k })) })}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
