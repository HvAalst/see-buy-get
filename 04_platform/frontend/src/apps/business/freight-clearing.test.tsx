import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { intentOf, withoutIntent } from '../../shared/launch';
import type { DeskRow, FreightClearingView } from './clearing';
import { sectionsFor } from './logic';
import { manifestKeysOf, manifestRefsBody } from './papers';
import { DeskPanel } from './screens/DeskScreen';
import { releaseBody, releaseLine, sideCountry } from './screens/FreightClearing';
import { FreightSides, freightStepKeys } from './screens/FreightSides';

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

/*
 * 2026-12-12 — EACH SIDE AS ON AN IMPORT (part 7's weaknesses W1, W2). On any border the agent records its own side's
 * declaration, duty assessed and duty paid; at Moyale the manifest carries the declaration. Its fee goes line by line, the sender
 * agrees, and a payment asked for with no receipt is reported on the side's own file.
 */
describe('each side of a road load at a border, as on an import', () => {
  const timeline = { entries: [] };
  const view = (over: Partial<FreightClearingView> = {}): FreightClearingView => ({
    freightId: 'frt-1',
    code: 'FRT-1',
    crosses: true,
    from: 'KE',
    to: 'TZ',
    agents: [{ side: 'import', entityId: 'ag-1', name: 'Namanga Clearing', appointedAt: '2026-12-12T08:00:00.000Z' } as never],
    mayAppoint: true,
    yourSides: [],
    mayRelease: false,
    manifest: false,
    sides: [{ side: 'import', clearance: timeline, mayRecord: false, mayAgree: false, reportFileId: 'frt-1:import' }],
    ...over,
  });
  const client = { api: {}, clearing: {} } as never;
  const shown = (v: FreightClearingView, act = true, shipper = true) =>
    renderToString(<FreightSides v={v} client={client} act={act} shipper={shipper} onChanged={async () => {}} />);

  it('lets the agent record the declaration itself, except where the Moyale manifest carries it', () => {
    expect(freightStepKeys(false)).toEqual(['declared', 'assessed', 'duty_paid']);
    expect(freightStepKeys(true)).toEqual(['assessed', 'duty_paid']);
  });

  it('shows nothing where the reader may read no side', () => {
    expect(shown(view({ sides: [] }))).toBe('');
  });

  it('shows the sender the side, that no fee is quoted yet by its agent, and where to report a payment asked for', () => {
    const html = shown(view());
    expect(html).toContain(t('business.clearance.title'));
    expect(html).toContain(t('business.clearance.ledeTrader'));
    expect(html).toContain(t('business.exports.fee.none', { name: 'Namanga Clearing' }));
    expect(html).toContain(t('business.report.title'));
    expect(html).not.toContain(t('business.freightAgents.stepsLede'));
  });

  it('asks the sender to agree to a quoted fee only when it may, and says when it was agreed', () => {
    const fee = { quoteId: 'q-1', status: 'open', currency: 'TZS', amount: 150000, lines: [], subject: { kind: 'clearing', id: 'x' }, issuer: { name: 'Namanga Clearing' }, payer: { name: 'Sidamo Coffee' }, history: [], createdAt: '2026-12-12T08:30:00.000Z' } as never;
    const open = shown(view({ sides: [{ side: 'import', clearance: timeline, fee, mayRecord: false, mayAgree: true, reportFileId: 'frt-1:import' }] }));
    expect(open).toContain(t('business.exports.fee.agree'));
    const viewer = shown(view({ sides: [{ side: 'import', clearance: timeline, fee, mayRecord: false, mayAgree: true, reportFileId: 'frt-1:import' }] }), false);
    expect(viewer).not.toContain(t('business.exports.fee.agree'));
    expect(viewer).toContain(t('business.exports.fee.notAgreed'));
  });

  it('gives the agent its steps and its fee form, and at Moyale says the declaration goes on the manifest', () => {
    const asAgent = { side: 'import' as const, clearance: timeline, mayRecord: true, mayAgree: false, reportFileId: 'frt-1:import' };
    const html = shown(view({ yourSides: ['import'], sides: [asAgent] }), true, false);
    expect(html).toContain(t('business.freightAgents.stepsLede'));
    expect(html).toContain(t('business.freightAgents.fee.noneAgent'));
    expect(html).toContain(t('business.freightAgents.fee.hint'));
    expect(html).not.toContain(t('business.freightAgents.declareOnManifest'));
    const moyale = shown(view({ from: 'KE', to: 'ET', manifest: true, yourSides: ['import'], sides: [asAgent] }), true, false);
    expect(moyale).toContain(t('business.freightAgents.declareOnManifest'));
  });
});
