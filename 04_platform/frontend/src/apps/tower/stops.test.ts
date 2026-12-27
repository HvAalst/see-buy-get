import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { ACT_LABEL, STOP_APPS, STOP_CUTS, STOP_SPANS, actName, plainAct, refusedShare, stopRows, type StopRow, type StopsView } from './stops';

/** WHERE PEOPLE STOP (stops.ts, 2026-12-27): the names of what people did, and the arithmetic of the console's side. */
const row = (over: Partial<StopRow>): StopRow => ({ country: 'KE', app: 'driver', act: 'POST sbg/parcels/:id/pickup', reasons: [], device: [], lang: [], version: [], town: [], ...over });

describe('where people stop, as the console reads it', () => {
  it('names only acts the server has: a renamed route would leave its name behind and show as its own words', () => {
    // schema.d.ts writes a route `/v1/sbg/parcels/{id}/pickup`, with its method as a member of it.
    const schema = readFileSync('src/lib/sbg/schema.d.ts', 'utf8');
    const has = (act: string) => {
      const [method, route] = act.split(' ');
      const at = schema.indexOf(`    "/v1/${route.replace(/:(\w+)/g, '{$1}')}": {`);
      return at >= 0 && new RegExp(`^        ${method.toLowerCase()}: `, 'm').test(schema.slice(at, schema.indexOf('\n    };', at)));
    };
    expect(Object.keys(ACT_LABEL).filter((act) => !has(act))).toEqual([]);
    // The check itself can fail.
    expect(has('POST sbg/parcels/:id/pick-up')).toBe(false);
  });

  it('the spans, the cuts and the apps are the server’s', () => {
    const types = readFileSync('../backend/src/modules/pudo/use-days.types.ts', 'utf8');
    expect(types).toContain(`USE_SPANS = [${STOP_SPANS.join(', ')}]`);
    expect(types).toContain(`USE_CUTS = [${STOP_CUTS.map((c) => `'${c}'`).join(', ')}]`);
    for (const app of Object.keys(STOP_APPS)) expect(/USE_APPS = \[([^\]]*)\]/.exec(types)![1]).toContain(`'${app}'`);
    expect(/USE_APPS = \[([^\]]*)\]/.exec(types)![1].split(',').length).toBe(Object.keys(STOP_APPS).length);
  });

  it('says an act with no name of its own in the words of its route, without what stood in it', () => {
    expect(plainAct('POST sbg/fleet/drivers/:did/rest/answer')).toBe('fleet › drivers › rest › answer');
    expect(plainAct('GET sbg/ask-pages/:id')).toBe('ask pages');
    expect(actName('POST sbg/parcels/:id/pickup', t)).toBe(t('tower.stops.act.handOut'));
    expect(actName('POST sbg/new/thing', t)).toBe(t('tower.stops.act.other', { act: 'new › thing' }));
  });

  it('gives a share only where both numbers are said', () => {
    expect(refusedShare({ asked: 200, refused: 30 })).toBeCloseTo(0.15);
    expect(refusedShare({ asked: 200 })).toBeNull();
    expect(refusedShare({ refused: 30 })).toBeNull();
    expect(refusedShare({ asked: 0, refused: 0 })).toBeNull();
  });

  it('keeps the rows of one app, and reads an answer of another shape as none', () => {
    const view = { items: [row({}), row({ app: 'agent' })] } as unknown as StopsView;
    expect(stopRows(view, '').length).toBe(2);
    expect(stopRows(view, 'agent').map((r) => r.app)).toEqual(['agent']);
    expect(stopRows(null, '')).toEqual([]);
    expect(stopRows({} as StopsView, '')).toEqual([]);
  });
});
