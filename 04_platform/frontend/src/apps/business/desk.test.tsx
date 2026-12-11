import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { navGroupsFor, sectionsFor } from './logic';
import { deskGroups, type DeskRow, type DeskView } from './clearing';
import { DeskPanel, deskStepKey } from './screens/DeskScreen';

/*
 * 2026-12-11 — THE CLEARING DESK (the clearing-agent plan, part 1; the owner, D3): one list of every file a clearing agent holds,
 * grouped by whose move it is, the agent's own first. Shown to whoever clears, is appointed, or is named to clear parcels.
 */
const row = (code: string, waiting: DeskRow['waiting'], step: DeskRow['step'], o: Partial<DeskRow> = {}): DeskRow => ({
  kind: 'import',
  id: code,
  code,
  title: 'Factory plant',
  party: 'Yukel Trading',
  place: 'Mombasa',
  country: 'KE',
  waiting,
  step,
  since: '2026-12-02T08:00:00.000Z',
  ...o,
});

describe('the Clearing desk', () => {
  it('is the first of a clearing agent’s shipments, and shown to one appointed or named whatever it said it does', () => {
    expect(navGroupsFor(['clearing_agent']).find((g) => g.key === 'shipments')?.sections.slice(0, 2)).toEqual(['home', 'desk']);
    expect(sectionsFor(['shipper'])).not.toContain('desk');
    expect(sectionsFor(['shipper'], true)).toContain('desk');
    expect(sectionsFor(['receiver'], false, ['imports'])).toContain('desk');
  });

  it('groups by whose move it is, the agent’s own first', () => {
    const groups = deskGroups([row('A', 'them', 'papers_missing'), row('B', 'you', 'publish_list'), row('C', 'done', 'released'), row('D', 'customs', 'held')]);
    expect(groups.map((g) => g.waiting)).toEqual(['you', 'customs', 'them', 'done']);
  });

  it('says what each file waits for, with how many papers, and which kind of file it is', () => {
    const view: DeskView = { rows: [row('IMP-001', 'you', 'check_papers', { count: 2 }), row('EXP-004', 'them', 'fee_agreement', { kind: 'export' }), row('P-9', 'customs', 'awaiting_release', { kind: 'parcel' })], yours: 1 };
    const html = renderToString(<DeskPanel view={view} error={null} onOpen={() => {}} />);
    expect(html).toContain(t('business.desk.yours', { count: 1 }));
    expect(html).toContain(t('business.desk.step.check_papers', { count: 2 }));
    expect(html).toContain(t('business.desk.group.customs'));
    expect(html).toContain(t('business.desk.customsNote'));
    expect(html).toContain(t('business.desk.kind.export'));
    expect(html).toContain('IMP-001');
  });

  it('has words for every step the server can send', () => {
    const steps: DeskRow['step'][] = ['accept_country', 'publish_list', 'check_papers', 'give_entry', 'quote_fee', 'answer_hold', 'record_customs', 'held', 'awaiting_release', 'papers_missing', 'fee_agreement', 'to_port', 'on_the_way', 'duty_unpaid', 'released', 'loaded'];
    for (const step of steps) expect(t(deskStepKey(row('X', 'you', step)), { count: 1 })).not.toBe(deskStepKey(row('X', 'you', step)));
  });

  it('says so when the desk is empty', () => {
    expect(renderToString(<DeskPanel view={{ rows: [], yours: 0 }} error={null} onOpen={() => {}} />)).toContain(t('business.desk.empty'));
  });
});
