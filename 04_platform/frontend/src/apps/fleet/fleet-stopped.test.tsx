import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'preact-render-to-string';
import { formatDate, t } from '../../shared/i18n';
import { enHelpApp } from '../../shared/i18n/catalogs/en.help-app';
import { FleetStoppedNote } from './screens/DashboardScreen';
import { RunsScreen } from './screens/RunsScreen';
import { LinesScreen } from './screens/LinesScreen';
import { EMPTY_RUN } from './logic';
import type { FleetActions, FleetState } from './useFleetApp';

/*
 * 2026-12-07 — A FLEET STOPPED BY SEEBUYGET STAFF, IN ITS OWN APP (the owner: "Still many weaknesses, fix them as well", W5).
 * The dashboard says since when and staff's words — quoted, so words written with no full stop do not run into what follows —
 * what goes on and what does not, and how to answer; never who of staff. The runs screen says its runs are off the board, and
 * not the way out of a lapsed paper, which a stop is not.
 */
const AT = '2026-12-07T08:00:00.000Z';
const STOP = { reason: 'Two parcels went missing on its runs this week', at: AT };
const runs = (over: Partial<FleetState>) =>
  renderToString(
    <RunsScreen
      state={{ corridors: [], manager: { did: 'did:glos:kilima' }, departures: [], notOffered: [], trips: [], drivers: [], vehicles: [], busy: null, error: null, ...over } as unknown as FleetState}
      actions={{ refresh: () => undefined } as unknown as FleetActions}
    />,
  );
const plain = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

describe('a fleet stopped by SeeBuyGet staff, in the Fleet app', () => {
  it('the dashboard note: since when and staff’s words in quotes, what goes on, how to answer — never who', () => {
    const html = plain(renderToString(<FleetStoppedNote stop={STOP} />));
    expect(html).toContain(t('fleet.stopped.title'));
    expect(html).toContain(t('fleet.stopped.detail', { date: formatDate(AT, { day: 'numeric', month: 'short', year: 'numeric' }), reason: STOP.reason }));
    expect(t('fleet.stopped.detail', { date: 'x', reason: STOP.reason })).toContain(`“${STOP.reason}”`);
  });

  it('it sits at the top of the dashboard while the server says so, and is not one to dismiss (read from the screen’s source)', () => {
    const src = readFileSync(join('src', 'apps', 'fleet', 'screens', 'DashboardScreen.tsx'), 'utf8');
    expect(src).toContain('{d?.stopped ? <FleetStoppedNote stop={d.stopped} /> : null}');
    // Before the declaration and every tile: the first thing under the country note.
    expect(src.indexOf('<FleetStoppedNote stop={d.stopped} />')).toBeLessThan(src.indexOf('<DeclarationCard'));
  });

  it('the runs screen: off the board because of the stop — not the way out of a lapsed paper', () => {
    const stopped = plain(runs({ dashboard: { stopped: STOP } as never, notOffered: ['SeeBuyGet staff stopped Kilima Logistics'] }));
    expect(stopped).toContain(t('fleet.runs.notOfferedTitle'));
    expect(stopped).toContain(t('fleet.runs.stoppedDetail'));
    expect(stopped).not.toContain('SeeBuyGet staff stopped Kilima Logistics.');
    // A lapsed paper is still said as it was, with its own way out.
    const lapsed = plain(runs({ dashboard: {} as never, notOffered: ['Operator licence lapsed 9 Sep 2026'] }));
    expect(lapsed).toContain(t('fleet.runs.notOffered', { why: 'Operator licence lapsed 9 Sep 2026' }));
    expect(lapsed).not.toContain(t('fleet.runs.stoppedDetail'));
    // Neither: nothing said.
    expect(plain(runs({ dashboard: {} as never }))).not.toContain(t('fleet.runs.notOfferedTitle'));
  });

  it('the lines screen: no new line while stopped — said above the form, the button not offered, and a refusal in the server’s own sentence (the review of W5)', () => {
    const form = { originZone: 'Nairobi', destZone: 'Mombasa', name: '', vehicleType: 'truck', schedule: '', note: '' };
    const lines = (over: Partial<FleetState>) =>
      renderToString(
        <LinesScreen
          state={{ corridors: [], manager: { did: 'did:glos:kilima' }, lForm: form, busy: null, error: null, ...over } as unknown as FleetState}
          actions={{ refresh: () => undefined, setLForm: () => undefined, proposeLine: async () => undefined } as unknown as FleetActions}
        />,
      );
    const button = (html: string) => html.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*?Propose it(?:(?!<\/button>)[\s\S])*?<\/button>/)?.[0] ?? '';
    const stopped = lines({ dashboard: { stopped: STOP } as never });
    expect(plain(stopped)).toContain(t('fleet.stopped.title'));
    expect(plain(stopped)).toContain(t('fleet.lines.stoppedDetail'));
    expect(button(stopped)).toMatch(/\sdisabled/);
    // Never staff's words here: those are on the dashboard.
    expect(plain(stopped)).not.toContain(STOP.reason);
    // Not stopped, a whole form: offered, and nothing said.
    const free = lines({ dashboard: {} as never });
    expect(plain(free)).not.toContain(t('fleet.lines.stoppedDetail'));
    expect(button(free)).not.toBe('');
    expect(button(free)).not.toMatch(/\sdisabled/);
    // Stopped, an unfinished form's own hint is not said beside the stop: one reason at a time. Not stopped, it is.
    const unfinished = { ...form, destZone: '' } as FleetState['lForm'];
    expect(plain(lines({ dashboard: { stopped: STOP } as never, lForm: unfinished }))).not.toContain(t('fleet.lines.needZones'));
    expect(plain(lines({ dashboard: {} as never, lForm: unfinished }))).toContain(t('fleet.lines.needZones'));
    // Refused by the server (the stop came in after the last read): its own sentence, not the shared line.
    const sentence = 'SeeBuyGet staff stopped Kilima Logistics, so it cannot propose a line until it may work again';
    const refusedHtml = plain(lines({ dashboard: {} as never, error: { code: 'CARRIER_NOT_TRADING', status: 409, retryable: false, detail: sentence } as never }));
    expect(refusedHtml).toContain(sentence);
    expect(refusedHtml).not.toContain('This carrier is not taking new work right now.');
  });

  it('the runs screen: no new run while stopped or a paper lapsed — the button not offered, one hint beside it, and a refusal in the server’s own sentence (the second review of W5)', () => {
    const line = { corridorId: 'cor_1', name: 'Nairobi – Mombasa', status: 'active', owner: { managerDid: 'did:glos:kilima' }, originZone: 'Nairobi', destZone: 'Mombasa' };
    const truck = { vehicleId: 'veh_1', plate: 'KDA 001A', status: 'ACTIVE', capacityKg: 10_000 };
    const whole = { ...EMPTY_RUN, corridorId: 'cor_1', vehicleId: 'veh_1', leavesAt: '2099-01-05T06:00', amount: '120' };
    const withForm = (over: Partial<FleetState>) => runs({ corridors: [line] as never, vehicles: [truck] as never, rForm: whole, runCurrency: 'KES', ...over });
    const button = (html: string) => html.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*?Put it on the board(?:(?!<\/button>)[\s\S])*?<\/button>/)?.[0] ?? '';
    // Free to work, a whole form: offered, and nothing said.
    const free = withForm({ dashboard: {} as never });
    expect(button(free)).not.toBe('');
    expect(button(free)).not.toMatch(/\sdisabled/);
    expect(plain(free)).not.toContain(t('fleet.runs.notTakingHint'));
    // Stopped, or a paper lapsed: the note at the top says why, and the button is not offered.
    const stopped = withForm({ dashboard: { stopped: STOP } as never, notOffered: ['SeeBuyGet staff stopped Kilima Logistics'] });
    expect(button(stopped)).toMatch(/\sdisabled/);
    expect(plain(stopped)).toContain(t('fleet.runs.notTakingHint'));
    const lapsed = withForm({ dashboard: {} as never, notOffered: ['Operator licence lapsed 9 Sep 2026'] });
    expect(button(lapsed)).toMatch(/\sdisabled/);
    expect(plain(lapsed)).toContain(t('fleet.runs.notTakingHint'));
    // One reason at a time: an unfinished form's own hint is not said beside the stop. Free, it is.
    expect(plain(withForm({ dashboard: { stopped: STOP } as never, rForm: { ...whole, amount: '' } }))).not.toContain(t('fleet.runs.needAmount'));
    expect(plain(withForm({ dashboard: {} as never, rForm: { ...whole, amount: '' } }))).toContain(t('fleet.runs.needAmount'));
    // Refused by the server all the same (the stop came in after the last read): its own sentence, not the shared English line.
    const sentence = 'This carrier is not taking new work: SeeBuyGet staff stopped Kilima Logistics';
    const refusedHtml = plain(runs({ dashboard: {} as never, error: { code: 'CARRIER_NOT_TRADING', status: 409, retryable: false, detail: sentence } as never }));
    expect(refusedHtml).toContain(sentence);
    expect(refusedHtml).not.toContain('This carrier is not taking new work right now.');
  });

  it('the runs screen with no line of its own: stopped, it is not sent to propose one — a stopped fleet cannot — and a lapsed paper, which does not stop a line, still is (the third review of W5)', () => {
    const stopped = plain(runs({ dashboard: { stopped: STOP } as never, notOffered: ['SeeBuyGet staff stopped Kilima Logistics'] }));
    expect(stopped).toContain(t('fleet.runs.notTakingHint'));
    expect(stopped).not.toContain(t('fleet.runs.noLines'));
    const lapsed = plain(runs({ dashboard: {} as never, notOffered: ['Operator licence lapsed 9 Sep 2026'] }));
    expect(lapsed).toContain(t('fleet.runs.noLines'));
    expect(lapsed).not.toContain(t('fleet.runs.notTakingHint'));
    expect(plain(runs({ dashboard: {} as never }))).toContain(t('fleet.runs.noLines'));
  });

  it('the help says how to answer, as the note does, and that who of staff did it is not shown', () => {
    expect(enHelpApp['help.fleet-stopped.note1']).toContain('To answer, write to SeeBuyGet from the help.');
    expect(t('fleet.stopped.detail', { date: 'x', reason: 'y' })).toContain('To answer, write to SeeBuyGet from the help.');
    expect(enHelpApp['help.fleet-stopped.note1']).toContain('is not shown');
    // After a lift: new work at once — and the orders taken back at the stop are not offered again by themselves (the third
    // review of W5; the server never puts them back).
    expect(enHelpApp['help.fleet-stopped.step3']).toContain('Orders taken back while it was stopped do not come back');
    expect(enHelpApp['help.fleet-stopped.step3']).not.toContain('everything opens again');
  });
});
