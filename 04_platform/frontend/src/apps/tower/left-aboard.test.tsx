// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t } from '../../shared/i18n';
import { LeftAboardPanel, leftAboardLines, leftAboardPatternLine } from './screens/LeftAboardPanel';
import { leftAboardStep } from './network';

/* 2026-12-17 — E13: a Cargo_After_Shift case shows staff the bags the driver kept aboard, with why, the driver's own words for
   "another reason", the bag's next place, and from when each is chased. A parcel's step says why beside its status. */
const read = (p: string) => readFileSync(`src/apps/tower/${p}`, 'utf8').replace(/\r\n/g, '\n');
const when = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });
const rows = [
  { code: 'BAG-1', why: 'other', words: 'The road was flooded', endedAt: '2026-12-17T17:00:00.000Z', chaseFrom: '2026-12-18T05:00:00.000Z', next: 'Kisumu Sort', nextKind: 'hub', parcels: 3 },
  { code: 'BAG-2', why: 'several_days', endedAt: '2026-12-17T17:00:00.000Z', chaseFrom: '2026-12-19T09:00:00.000Z', severalDays: true, plannedArrival: '2026-12-19T09:00:00.000Z', parcels: 1 },
];

describe('bags kept aboard, on a cargo-after-shift case', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('lists each bag with why, the driver’s words, its next place and from when it is chased', async () => {
    const asked: string[] = [];
    const client = { api: { caseBags: async (id: string) => (asked.push(id), { data: { place: 'B-1', bags: [], aboard: rows } }) } };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<LeftAboardPanel caseId="case_9" actions={{ client: () => client } as never} />, host);
    });
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    expect(asked).toEqual(['case_9']);
    const text = host.querySelector('[data-left-aboard]')!.textContent!;
    expect(text).toContain(t('tower.leftAboard.line', { code: 'BAG-1', count: 3, reason: t('tower.leftAboard.why.other') }));
    expect(text).toContain(t('tower.leftAboard.words', { words: 'The road was flooded' }));
    expect(text).toContain(t('tower.leftAboard.next', { place: 'Kisumu Sort' }));
    expect(text).toContain(t('tower.leftAboard.ended', { when: when(rows[0].endedAt), from: when(rows[0].chaseFrom) }));
    expect(text).toContain(t('tower.leftAboard.planned', { when: when(rows[1].plannedArrival!) }));
  });

  /* 2026-12-17 (round 5) — the driver's last 30 days beside this shift's bags: how many shifts ended with bags aboard, by reason. */
  it('shows how many of the driver’s shifts of the last 30 days ended with bags aboard, by reason — a count, no score', async () => {
    const pattern = { days: 30, shifts: 3, reasons: { breakdown: 2, staff: 1 } };
    const client = { api: { caseBags: async () => ({ data: { place: 'B-1', bags: [], aboard: rows, pattern } }) } };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<LeftAboardPanel caseId="case_9" actions={{ client: () => client } as never} />, host);
    });
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    const line = host.querySelector('[data-left-aboard-pattern]')!.textContent!;
    const reasons = [t('tower.leftAboard.patternReason', { reason: t('tower.leftAboard.why.breakdown'), count: 2 }), t('tower.leftAboard.patternReason', { reason: t('tower.leftAboard.why.staff'), count: 1 })].join(' · ');
    expect(line).toContain(t('tower.leftAboard.pattern', { count: 3, days: 30, reasons }));
    expect(line).toContain(t('tower.leftAboard.patternNote'));
    expect(leftAboardPatternLine({ days: 30, shifts: 0, reasons: {} }, t)).toBeNull();
    expect(leftAboardPatternLine(undefined, t)).toBeNull();
  });

  it('says so when no bag is kept aboard with a reason', async () => {
    const client = { api: { caseBags: async () => ({ data: { place: 'B-1', bags: [], aboard: [] } }) } };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<LeftAboardPanel caseId="case_9" actions={{ client: () => client } as never} />, host);
    });
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    expect(host.textContent).toContain(t('tower.leftAboard.none'));
  });

  it('is shown on a Cargo_After_Shift case, and a step says why beside its status', () => {
    expect(read('screens/CasesScreen.tsx')).toContain("{live && row.kind === 'Cargo_After_Shift' ? <LeftAboardPanel caseId={row.caseId} actions={actions} /> : null}");
    expect(leftAboardStep('breakdown', t)).toBe(t('tower.leftAboard.step', { reason: t('tower.leftAboard.why.breakdown') }));
    expect(leftAboardLines({ ...rows[1], why: 'unknown' } as never, t)[0]).toContain(t('tower.leftAboard.why.other'));
    expect(read('screens/TrailPanel.tsx')).toContain('{s.leftAboard ? ` · ${leftAboardStep(s.leftAboard, t)}` : \'\'}');
    expect(read('screens/SupportScreen.tsx')).toContain('{s.leftAboard ? <div class="ctbl__sub">{leftAboardStep(s.leftAboard, t)}</div> : null}');
  });
});

/* 2026-12-18 (L97) — where the driver said the bags are kept overnight, read by staff under the bag and counted in the pattern. */
describe('where bags kept aboard were kept, for staff', () => {
  it('says the place under the bag and counts it in the pattern; nothing where none was given', () => {
    const r = { code: 'BAG-1', why: 'closed', endedAt: '2026-12-18T18:00:00Z', chaseFrom: '2026-12-19T06:00:00Z', parcels: 2 };
    expect(leftAboardLines({ ...r, keptWhere: 'vehicle_home' }, t)).toContain(t('tower.leftAboard.kept', { place: t('tower.leftAboard.where.vehicle_home') }));
    expect(leftAboardLines(r, t).join(' ')).not.toContain(t('tower.leftAboard.where.vehicle_home'));
    expect(leftAboardPatternLine({ days: 30, shifts: 1, reasons: { closed: 1 }, kept: { vehicle_guarded: 1 } }, t)).toContain(t('tower.leftAboard.patternKept', { place: t('tower.leftAboard.where.vehicle_guarded'), count: 1 }));
  });
});
