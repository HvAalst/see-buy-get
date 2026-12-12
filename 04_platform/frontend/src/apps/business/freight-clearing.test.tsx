import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { intentOf, withoutIntent } from '../../shared/launch';
import type { DeskRow } from './clearing';
import { sectionsFor } from './logic';
import { manifestKeysOf, manifestRefsBody } from './papers';
import { DeskPanel } from './screens/DeskScreen';
import { releaseBody, releaseLine, sideCountry } from './screens/FreightClearing';

/*
 * 2026-12-12 — A CLEARING AGENT ON A ROAD LOAD ACROSS A BORDER (the clearing-agent plan, part 7, D7). The sender appoints one for
 * each side under the load's papers; the agent opens the load from its Clearing desk or its notice (`?clear=<id>`), gives its own
 * side's numbers on the Moyale manifest and no other, and on the side the load enters records the release by customs.
 */
describe('a clearing agent on a road load across a border', () => {
  it('clears the side the load leaves in its country of departure, and the side it enters in its country of arrival', () => {
    expect(sideCountry({ from: 'KE', to: 'ET' }, 'export')).toBe('KE');
    expect(sideCountry({ from: 'KE', to: 'ET' }, 'import')).toBe('ET');
    expect(sideCountry({}, 'import')).toBe('');
  });

  it('sends a release only with its number, and the place only when one is given', () => {
    expect(releaseBody({ reference: '  ', place: 'Moyale' })).toBeUndefined();
    expect(releaseBody({ reference: ' EC-REL-3 ', place: '' })).toEqual({ reference: 'EC-REL-3' });
    expect(releaseBody({ reference: 'EC-REL-3', place: ' Moyale ' })).toEqual({ reference: 'EC-REL-3', place: 'Moyale' });
  });

  it('says the release with its place where the agent gave one, and without it where not', () => {
    const at = '2026-12-12T09:00:00.000Z';
    const withPlace = releaseLine({ reference: 'R-1', place: 'Moyale', at, entityId: 'a' });
    expect(withPlace.key).toBe('business.freightAgents.releasedAt');
    expect(t(withPlace.key, withPlace.params)).toContain('Moyale');
    const without = releaseLine({ reference: 'R-1', at, entityId: 'a' });
    expect(without.key).toBe('business.freightAgents.released');
    expect(t(without.key, without.params)).toContain('R-1');
    expect(t(without.key, without.params)).not.toContain('{place}');
  });

  it('shows a reader of the manifest only the numbers it gives — the eTIMS number only leaving Kenya', () => {
    expect(manifestKeysOf({ mayWrite: false, mayWriteKeys: ['exportEntry'], pair: 'KE>ET' })).toEqual([]);
    expect(manifestKeysOf({ mayWrite: true, pair: 'KE>ET' })).toEqual(['exportEntry', 'importDeclaration', 'etimsInvoice']);
    expect(manifestKeysOf({ mayWrite: true, pair: 'ET>KE' })).toEqual(['exportEntry', 'importDeclaration']);
    expect(manifestKeysOf({ mayWrite: true, mayWriteKeys: ['exportEntry', 'etimsInvoice'], pair: 'KE>ET' })).toEqual(['exportEntry', 'etimsInvoice']);
    expect(manifestKeysOf({ mayWrite: true, mayWriteKeys: ['importDeclaration'], pair: 'KE>ET' })).toEqual(['importDeclaration']);
  });

  it('sends the reader’s own numbers, trimmed, and nobody else’s — an emptied one sent empty', () => {
    const form = { exportEntry: ' KE-EX-77 ', importDeclaration: 'ET-D-9', etimsInvoice: '' };
    expect(manifestRefsBody(form, ['exportEntry', 'etimsInvoice'])).toEqual({ exportEntry: 'KE-EX-77', etimsInvoice: '' });
    expect(manifestRefsBody(form, ['importDeclaration'])).toEqual({ importDeclaration: 'ET-D-9' });
  });

  it('shows the Clearing desk to a company appointed on a road load, and none of the sender’s sections', () => {
    const sections = sectionsFor(['receiver'], false, ['freight']);
    expect(sections).toContain('desk');
    expect(sections).not.toContain('loads');
    expect(sections).not.toContain('imports');
    expect(sections).not.toContain('exports');
  });

  it('puts the road load on the desk as a kind of file of its own', () => {
    const row: DeskRow = { kind: 'freight', id: 'frt-1', code: 'FRT-1', title: 'Roasted coffee', party: 'Sidamo Coffee', country: 'ET', waiting: 'customs', step: 'awaiting_release', since: '2026-12-12T09:00:00.000Z' };
    const html = renderToString(<DeskPanel view={{ rows: [row], yours: 0 }} error={null} onOpen={() => {}} />);
    expect(html).toContain(t('business.desk.kind.freight'));
    expect(html).toContain('FRT-1');
  });

  it('opens from a notice’s link, which carries the load’s id and nothing a hand-made address could slip past it', () => {
    expect(intentOf('/?clear=frt-1')).toEqual({ clear: 'frt-1' });
    expect(intentOf('/?clear=../etc')).toBeNull();
    expect(withoutIntent('https://business.example/?clear=frt-1&x=1')).toBe('/?x=1');
  });

  it('opens over whatever section is open, from the desk and from the notice', () => {
    const app = readFileSync(new URL('./app.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/onLaunch\('clear', \(id\) => setClearing\(id\)\)/);
    expect(app).toMatch(/r\.kind === 'freight' \? setClearing\(r\.id\)/);
    expect(app).toMatch(/<FreightClearingDetail freightId=\{clearing\}/);
    const loads = readFileSync(new URL('./screens/LoadsScreen.tsx', import.meta.url), 'utf8');
    expect(loads).toMatch(/<FreightAgentsPanel freightId=\{row\.freightId\}/);
  });
});
