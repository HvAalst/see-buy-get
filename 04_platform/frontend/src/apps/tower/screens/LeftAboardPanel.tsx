import { useEffect, useState } from 'preact/hooks';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { narrow } from '../../../lib/sbg';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { TowerActions } from '../useTowerApp';
import { leftAboardWhy } from '../network';

/** 2026-12-17 — one bag a driver kept aboard when their shift ended, as the server reads it to staff (LeftAboardRow, E13). */
export interface LeftAboardRow {
  code: string;
  why: string;
  /** "Another reason": the driver's few words — read here, by staff, and nowhere on a parcel's steps. */
  words?: string;
  endedAt: string;
  chaseFrom: string;
  severalDays?: boolean;
  plannedArrival?: string;
  next?: string;
  nextKind?: 'shop' | 'hub';
  parcels: number;
  /** 2026-12-18 (L97) — where the driver said the bags are kept overnight, where their country asks it: staff and the fleet office only. */
  keptWhere?: string;
}

/** 2026-12-17 (round 5) — the driver's shifts of the last `days` days that ended with bags aboard, by reason (the server's LeftAboardPattern). */
export interface LeftAboardPattern {
  days: number;
  shifts: number;
  reasons: Partial<Record<string, number>>;
  /** 2026-12-18 (L97) — the same shifts by where the bags were kept, where the country asked it. */
  kept?: Partial<Record<string, number>>;
}

/** 2026-12-18 (L97) — where bags kept aboard overnight were kept, in the order the driver is offered them. */
const KEPT_ORDER = ['vehicle_guarded', 'vehicle_home', 'indoors', 'other'] as const;
const KEPT_WORD: Record<(typeof KEPT_ORDER)[number], string> = {
  vehicle_guarded: 'tower.leftAboard.where.vehicle_guarded',
  vehicle_home: 'tower.leftAboard.where.vehicle_home',
  indoors: 'tower.leftAboard.where.indoors',
  other: 'tower.leftAboard.where.other',
};
/** A place said in words; one the console does not know is shown as sent. */
export function keptWhereSaid(w: string, t: Translate): string {
  return w in KEPT_WORD ? t(KEPT_WORD[w as keyof typeof KEPT_WORD] as Parameters<Translate>[0]) : w;
}

/** The reasons in the order a driver taps them, then the two that are not theirs. */
const PATTERN_ORDER = ['several_days', 'breakdown', 'closed', 'other', 'staff', 'system'];

/**
 * 2026-12-17 (round 5) — A PATTERN, SHOWN TO A PERSON WHO DECIDES: how many of this driver's shifts in the last days ended with bags
 * aboard, and by which reason. A plain count — no score, and nothing follows from it by itself. Nothing where there were none.
 */
export function leftAboardPatternLine(p: LeftAboardPattern | undefined, t: Translate): string | null {
  if (!p || !p.shifts) return null;
  const known = PATTERN_ORDER.filter((w) => (p.reasons[w] ?? 0) > 0);
  const rest = Object.keys(p.reasons).filter((w) => !PATTERN_ORDER.includes(w) && (p.reasons[w] ?? 0) > 0);
  const reasons = [...known, ...rest].map((w) => t('tower.leftAboard.patternReason', { reason: leftAboardWhy(w, t), count: p.reasons[w]! })).join(' · ');
  const line = t('tower.leftAboard.pattern', { count: p.shifts, days: p.days, reasons });
  const kept = KEPT_ORDER.filter((w) => (p.kept?.[w] ?? 0) > 0).map((w) => t('tower.leftAboard.patternKept', { place: keptWhereSaid(w, t), count: p.kept![w]! }));
  return kept.length ? [line, kept.join(' · ')].join(' ') : line;
}

const when = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });

/** One bag kept aboard, in lines: the bag, its parcels and why; the driver's words; its next place; when the shift ended and from when it is chased. */
export function leftAboardLines(r: LeftAboardRow, t: Translate): string[] {
  return [
    t('tower.leftAboard.line', { code: r.code, count: r.parcels, reason: leftAboardWhy(r.why, t) }),
    ...(r.words ? [t('tower.leftAboard.words', { words: r.words })] : []),
    ...(r.keptWhere ? [t('tower.leftAboard.kept', { place: keptWhereSaid(r.keptWhere, t) })] : []),
    ...(r.next ? [t('tower.leftAboard.next', { place: r.next })] : []),
    ...(r.plannedArrival ? [t('tower.leftAboard.planned', { when: when(r.plannedArrival) })] : []),
    t('tower.leftAboard.ended', { when: when(r.endedAt), from: when(r.chaseFrom) }),
  ];
}

/**
 * 2026-12-17 — A CARGO_AFTER_SHIFT CASE'S BAGS KEPT ABOARD (E13, the owner's answer b: "allowed with a reason"). The driver said why
 * each bag stays on the vehicle; staff read it here with the driver's own words for "another reason", the bag's next shop or hub, and
 * from when it is chased: a local run the next morning, a run over several days once its planned arrival has passed. Nothing is done
 * here: the case's own buttons are the acts.
 */
export function LeftAboardPanel({ caseId, actions }: { caseId: string; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [rows, setRows] = useState<LeftAboardRow[] | null>(null);
  const [pattern, setPattern] = useState<LeftAboardPattern | undefined>(undefined);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let live = true;
    void client.api.caseBags(caseId).then((r) => {
      if (!live) return;
      if (r.error) return setFailed(refusalSentence(r.error));
      const read = narrow<{ aboard?: LeftAboardRow[]; pattern?: LeftAboardPattern }>(r.data);
      setPattern(read?.pattern);
      setRows(read?.aboard ?? []);
    });
    return () => {
      live = false;
    };
  }, [client, caseId]);

  return (
    <section class="cons__panel" data-left-aboard>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.leftAboard.title')}</span>
      </div>
      <p class="chint">{t('tower.leftAboard.lede')}</p>
      {/* 2026-12-17 (round 5) — the driver's last 30 days, beside this shift's bags: a count for the person deciding, no score. */}
      {leftAboardPatternLine(pattern, t) ? (
        <div class="crows" data-left-aboard-pattern>
          <div class="crow crow--static">
            <span class="crow__body">
              <span class="crow__top">
                <span class="crow__name">{leftAboardPatternLine(pattern, t)}</span>
              </span>
              <span class="crow__sub">{t('tower.leftAboard.patternNote')}</span>
            </span>
          </div>
        </div>
      ) : null}
      {failed ? <p class="cerr">{failed}</p> : null}
      {rows === null && !failed ? (
        <p class="cons__empty">{t('tower.imports.loading')}</p>
      ) : rows && rows.length === 0 ? (
        <p class="cons__empty">{t('tower.leftAboard.none')}</p>
      ) : rows ? (
        <div class="crows">
          {rows.map((r) => {
            const [top, ...rest] = leftAboardLines(r, t);
            return (
              <div class="crow crow--static" key={r.code}>
                <span class="crow__body">
                  <span class="crow__top">
                    <span class="crow__name">{top}</span>
                  </span>
                  {rest.map((line) => (
                    <span class="crow__sub" key={line}>
                      {line}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
