// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { drain, enqueue, outboxItems, sendAgainWith, type OutboxItem } from '../../shared/outbox';
import { whyStuck } from '../../shared/outboxWhy';
import { OutboxNote, type OutboxFix } from '../../shared/ui/OutboxNote';
import { EndShiftSheet } from './screens/EndShiftSheet';
import { LeftAboardMine } from './screens/EarningsScreen';
import { endPathOf, keptEndRefused, myLeftAboardLine } from './logic';
import { onShift, runDriverApp, settle, standInServer } from './hookHarness';

/*
 * 2026-12-17 (round 6, E13) — A SHIFT ENDED WITH NO SIGNAL, REFUSED WHEN IT WAS SENT, and THE DRIVER'S OWN COUNT.
 *
 * The end of a shift waits on the phone when there is no signal (shared/outbox.ts); sent later with bags aboard and no reason, the
 * server refuses it, and the shift stays on. The driver is told where every refused kept step is told — the outbox's line at the top
 * of the app — and that line opens "End your shift?" on the reasons in one tap, with the server's count; the same kept step goes again
 * with the reason, under its first name and dated when the driver ended it (the practice: a deferred write that fails is surfaced to
 * its author with the way to fix it). And the driver reads, under Earnings, the same count their office and SeeBuyGet staff read.
 */
const DID = 'did:sbg:driver:amos';
const ORIGIN = 'https://api.test';
const ENDED = '2026-12-17T16:00:00.000Z';
const SAID = '2 bags are still aboard (BAG-1, BAG-2). Say why they stay with you before you end your shift.';

const problem = (params: Record<string, unknown>, detail = SAID) =>
  (async () => new Response(JSON.stringify({ code: 'FIELD_REQUIRED', detail, params }), { status: 400 })) as unknown as typeof fetch;

/** A shift ended with no signal, kept on the phone, and refused for bags aboard when it was sent. */
async function aRefusedEnd(params: Record<string, unknown> = { field: 'leftAboard', count: 2, bags: ['BAG-1', 'BAG-2'] }) {
  enqueue({ id: 'ob_end', key: 'key-end', method: 'POST', path: endPathOf(DID), body: { odometerKm: 45210, observedAt: ENDED }, label: 'Shift ended', at: ENDED });
  await drain({ baseUrl: ORIGIN, token: async () => 'tok', fetch: problem(params) });
  return outboxItems().find((i) => i.id === 'ob_end')!;
}

const WORKED = 'Your shift went on after you ended it: you worked a load or a bag at 18:30. End it now.';
/** …and one refused because the driver worked after the moment the phone ended it (round 6). */
async function aWorkedSinceEnd() {
  enqueue({ id: 'ob_end', key: 'key-end', method: 'POST', path: endPathOf(DID), body: { observedAt: ENDED, leftAboard: 'closed' }, label: 'Shift ended', at: ENDED });
  const refuse = (async () => new Response(JSON.stringify({ code: 'INVALID_STATE', detail: WORKED, params: { field: 'observedAt', workedAt: ENDED } }), { status: 400 })) as unknown as typeof fetch;
  await drain({ baseUrl: ORIGIN, token: async () => 'tok', fetch: refuse });
  return outboxItems().find((i) => i.id === 'ob_end')!;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('a kept end refused for bags aboard, as the outbox holds it', () => {
  it('keeps the server’s count and the bags with the refusal, and reads it as the sheet’s answer with the reading typed then', async () => {
    const item = await aRefusedEnd();
    expect(item.state).toBe('blocked');
    expect(item.refusal).toMatchObject({ status: 400, code: 'FIELD_REQUIRED', detail: SAID, params: { field: 'leftAboard', count: 2, bags: ['BAG-1', 'BAG-2'] } });
    expect(keptEndRefused(item, DID, whyStuck(item))).toEqual({ id: 'ob_end', at: ENDED, odometerKm: 45210, answer: { aboard: 2, bags: ['BAG-1', 'BAG-2'], said: SAID } });
    // Another driver's, any other step, a step still waiting: nothing.
    expect(keptEndRefused(item, 'did:sbg:driver:other', 'x')).toBeNull();
    expect(keptEndRefused({ ...item, path: '/v1/sbg/fleet/drivers/x/breakdown' }, DID, 'x')).toBeNull();
    expect(keptEndRefused({ ...item, state: 'pending' }, DID, 'x')).toBeNull();
    expect(keptEndRefused({ ...item, refusal: { code: 'INVALID_STATE' } }, DID, 'x')).toBeNull();
  });

  it('"another reason" without its words is read too; nothing else from a refusal is kept', async () => {
    const item = await aRefusedEnd({ field: 'leftAboardNote', secret: 'x', count: 'many' });
    expect(item.refusal?.params).toEqual({ field: 'leftAboardNote' });
    expect(keptEndRefused(item, DID, 'words')?.answer).toEqual({ needsWords: true, said: 'words' });
  });

  it('goes again with the reason, under its first name and dated when it was made; a field given as nothing is taken out', async () => {
    await aRefusedEnd();
    expect(sendAgainWith('ob_nobody', { leftAboard: 'closed' })).toBe(false);
    expect(sendAgainWith('ob_end', { leftAboard: 'other', leftAboardNote: 'The ferry did not sail', odometerKm: undefined })).toBe(true);
    const again = outboxItems().find((i) => i.id === 'ob_end')!;
    expect(again).toMatchObject({ state: 'pending', attempts: 0, key: 'key-end', at: ENDED, body: { observedAt: ENDED, leftAboard: 'other', leftAboardNote: 'The ferry did not sail' } });
    expect(again.refusal).toBeUndefined();
    expect(again.body).not.toHaveProperty('odometerKm');
    let sent: { key: string | null; queuedAt: string | null; body: unknown } | null = null;
    const ok = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      const h = new Headers(init?.headers);
      sent = { key: h.get('idempotency-key'), queuedAt: h.get('sbg-queued-at'), body: JSON.parse(String(init?.body)) };
      return new Response('{}', { status: 201 });
    }) as unknown as typeof fetch;
    expect(await drain({ baseUrl: ORIGIN, token: async () => 'tok', fetch: ok })).toEqual({ sent: 1, blocked: 0 });
    expect(sent).toEqual({ key: 'key-end', queuedAt: ENDED, body: { observedAt: ENDED, leftAboard: 'other', leftAboardNote: 'The ferry did not sail' } });
    // Only a blocked step is sent again this way: one waiting, or gone, is left as it is.
    expect(sendAgainWith('ob_end', { leftAboard: 'closed' })).toBe(false);
  });
});

describe('the outbox line at the top, with the app’s fix', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => {
      if (host) render(null, host);
    });
    document.body.innerHTML = '';
  });
  const mount = async (fix?: (item: OutboxItem) => OutboxFix | null) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<OutboxNote fix={fix} />, host);
    });
    return host;
  };

  it('says the shift has not ended, with the server’s words, and opens the fix in one tap; letting it go stays', async () => {
    const item = await aRefusedEnd();
    const onClick = vi.fn();
    const box = await mount((i) => (keptEndRefused(i, DID, whyStuck(i)) ? { title: t('driver.endKept.title'), label: t('driver.endKept.fix', { count: 2 }), onClick } : null));
    expect(box.querySelector('[data-outbox-fix]')).toBeTruthy();
    expect(box.textContent).toContain(t('driver.endKept.title'));
    expect(box.textContent).toContain(SAID);
    // Sending it again as it was would be refused the same way: the fix takes that place.
    expect(withText(box, 'button', t('common.outbox.retry'))).toBeFalsy();
    expect(withText(box, 'button', t('common.outbox.discard'))).toBeTruthy();
    await tap(withText(box, 'button', t('driver.endKept.fix', { count: 2 })));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(item.id).toBe('ob_end');
  });

  it('a step the app cannot fix keeps the two choices it always had', async () => {
    await aRefusedEnd();
    const box = await mount(() => null);
    expect(box.querySelector('[data-outbox-fix]')).toBeNull();
    expect(withText(box, 'button', t('common.outbox.retry'))).toBeTruthy();
  });
});

describe('“End your shift?” opened on a kept end the server refused', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => {
      if (host) render(null, host);
    });
    document.body.innerHTML = '';
  });
  const state = { busy: null, driver: { did: DID }, vehicle: { plate: 'KDA 123X' }, session: { active: true }, claims: [] };

  it('opens on the reasons with the server’s count, the reading typed then and when it was ended; the reason goes with the kept step', async () => {
    const item = await aRefusedEnd();
    const kept = keptEndRefused(item, DID, whyStuck(item))!;
    const endKept = vi.fn(async () => undefined);
    const endShift = vi.fn(async () => undefined);
    const onClose = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<EndShiftSheet open onClose={onClose} state={state as never} actions={{ endShift, endKept } as never} kept={kept} />, host);
    });
    const sheet = document.querySelector('[data-end-sheet]')!;
    // The phone listed no bag; the server's count and words win.
    expect(sheet.querySelector('[data-end-aboard]')).toBeTruthy();
    expect(sheet.textContent).toContain(t('driver.endAboard.title', { count: 2 }));
    expect(sheet.textContent).toContain(SAID);
    expect(sheet.querySelector('[data-end-kept]')).toBeTruthy();
    expect((sheet.querySelector('#end-odo') as HTMLInputElement).value).toBe('45210');
    const end = withText(sheet, 'button', t('driver.home.endConfirm')) as HTMLButtonElement;
    expect(end.disabled).toBe(true);
    await tap(withText(sheet, 'button', t('driver.endAboard.reason.breakdown')));
    await tap(withText(sheet, 'button', t('driver.home.endConfirm')));
    expect(endKept).toHaveBeenCalledWith('ob_end', { reason: 'breakdown' }, 45210);
    expect(endShift).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('is offered from the outbox line in the app, and shown for a kept end even while the app still believes the shift over', () => {
    const app = readFileSync('src/apps/driver/app.tsx', 'utf8').replace(/\r\n/g, '\n');
    expect(app).toContain('const kept = keptEndRefused(item, state.driver?.did, whyStuck(item));');
    expect(app).toContain('{(onShift && state.vehicle) || endKept ? <EndShiftSheet open={endOpen} onClose={closeEnd} state={state} actions={actions} sbg={sbg} kept={endKept} /> : null}');
  });

  /* 2026-12-17 (round 6) — the kept end refused because the shift went on after it: the sheet ends the shift now instead. */
  it('refused because the shift went on after the kept end: says so, and the next tap ends the shift now, not the kept step', async () => {
    const item = await aRefusedEnd();
    const kept = keptEndRefused(item, DID, whyStuck(item))!;
    const endKept = vi.fn(async () => ({ endNow: true, said: WORKED }));
    const endShift = vi.fn(async () => undefined);
    const onClose = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<EndShiftSheet open onClose={onClose} state={state as never} actions={{ endShift, endKept } as never} kept={kept} />, host);
    });
    const sheet = document.querySelector('[data-end-sheet]')!;
    await tap(withText(sheet, 'button', t('driver.endAboard.reason.closed')));
    await tap(withText(sheet, 'button', t('driver.home.endConfirm')));
    expect(endKept).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheet.textContent).toContain(WORKED);
    // No longer the kept end's moment: it ends now, with the reason and the server's count of bags still asked.
    expect(sheet.querySelector('[data-end-kept]')).toBeNull();
    expect(sheet.textContent).toContain(t('driver.endAboard.title', { count: 2 }));
    await tap(withText(sheet, 'button', t('driver.home.endConfirm')));
    expect(endShift).toHaveBeenCalledWith(45210, { reason: 'closed' });
    expect(endKept).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the outbox line offers “End my shift now” for it, opening the ordinary sheet', async () => {
    const item = await aWorkedSinceEnd();
    expect(keptEndRefused(item, DID, whyStuck(item))?.answer).toEqual({ endNow: true, said: WORKED });
    const app = readFileSync('src/apps/driver/app.tsx', 'utf8').replace(/\r\n/g, '\n');
    expect(app).toMatch(/if \(kept\.answer\.endNow\) \{\n\s+return \{\n\s+title: t\('driver\.endKept\.title'\),\n\s+label: t\('driver\.endKept\.endNow'\),\n\s+onClick: \(\) => \{\n\s+setEndKept\(null\);\n\s+setEndOpen\(true\);/);
  });
});

describe('the Driver app, run, with a kept end the server refuses', () => {
  let app: Awaited<ReturnType<typeof runDriverApp>> | null = null;
  afterEach(async () => {
    await app?.stop();
    app = null;
    vi.unstubAllGlobals();
  });

  it('reads the shift again when the end is refused, and ends it with the reason as the driver ended it', async () => {
    const server = standInServer(onShift());
    app = await runDriverApp(server, DID);
    server.clear();
    await aRefusedEnd();
    await settle();
    // Refused: the shift is still on at the server, so the app reads it again.
    expect(server.called('session').length).toBeGreaterThan(0);
    // The driver taps why: the same kept step goes, with the reason, and the shift is said closed.
    (server.make() as unknown as { client: { session: { getToken?: () => Promise<string> } } }).client.session.getToken = async () => 'tok';
    const bodies: unknown[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).endsWith(endPathOf(DID))) bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ assignmentId: 'as_1', endedAt: ENDED, leftAboard: ['BAG-1', 'BAG-2'] }), { status: 201 });
    });
    let answer: unknown = 'unset';
    await app.act(async (a) => {
      answer = await a.endKept('ob_end', { reason: 'closed' }, 45210);
    });
    await settle();
    expect(answer).toBeUndefined();
    expect(bodies).toEqual([{ odometerKm: 45210, observedAt: ENDED, leftAboard: 'closed' }]);
    expect(outboxItems()).toEqual([]);
    expect(app.state.toasts[app.state.toasts.length - 1]?.title).toBe(t('driver.toast.shiftClosed'));
  });

  it('a shift ended anew from the bar settles the refused kept end: the line goes', async () => {
    const server = standInServer(onShift({ endSession: { data: { assignmentId: 'as_1', endedAt: ENDED } } }));
    app = await runDriverApp(server, DID);
    await aRefusedEnd();
    await settle();
    await app.act(async (a) => {
      await a.endShift(undefined, { reason: 'breakdown' });
    });
    expect(server.called('endSession')).toEqual([[DID, undefined, { reason: 'breakdown' }]]);
    expect(outboxItems()).toEqual([]);
  });

  it('refused again with a new count: back to the sheet with it, the step kept for the driver', async () => {
    const server = standInServer(onShift());
    app = await runDriverApp(server, DID);
    await aRefusedEnd();
    await settle();
    (server.make() as unknown as { client: { session: { getToken?: () => Promise<string> } } }).client.session.getToken = async () => 'tok';
    vi.stubGlobal('fetch', problem({ field: 'leftAboard', count: 3, bags: ['BAG-1', 'BAG-2', 'BAG-3'] }, '3 bags'));
    let answer: unknown;
    await app.act(async (a) => {
      answer = await a.endKept('ob_end', { reason: 'closed' });
    });
    expect(answer).toEqual({ aboard: 3, bags: ['BAG-1', 'BAG-2', 'BAG-3'], said: '3 bags' });
    expect(outboxItems()[0]?.state).toBe('blocked');
  });

  it('refused because the shift went on after it: answered “end it now”, and the shift then ended now settles the kept step', async () => {
    const server = standInServer(onShift({ endSession: { data: { assignmentId: 'as_1', endedAt: ENDED } } }));
    app = await runDriverApp(server, DID);
    await aRefusedEnd();
    await settle();
    (server.make() as unknown as { client: { session: { getToken?: () => Promise<string> } } }).client.session.getToken = async () => 'tok';
    vi.stubGlobal('fetch', (async () => new Response(JSON.stringify({ code: 'INVALID_STATE', detail: WORKED, params: { field: 'observedAt', workedAt: ENDED } }), { status: 400 })) as unknown as typeof fetch);
    let answer: unknown;
    await app.act(async (a) => {
      answer = await a.endKept('ob_end', { reason: 'closed' });
    });
    expect(answer).toEqual({ endNow: true, said: WORKED });
    expect(outboxItems()[0]?.state).toBe('blocked');
    await app.act(async (a) => {
      await a.endShift(undefined, { reason: 'closed' });
    });
    expect(server.called('endSession')).toHaveLength(1);
    expect(outboxItems()).toEqual([]);
  });
});

describe('the driver’s own count, under Earnings', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => {
      if (host) render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('says how many of their shifts in the last 30 days ended with bags aboard, by reason in the order they tap them', () => {
    const line = myLeftAboardLine({ days: 30, shifts: 3, reasons: { several_days: 1, breakdown: 2 } }, t);
    expect(line).toBe(
      t('driver.leftAboard.mine', {
        count: 3,
        days: 30,
        reasons: [t('driver.leftAboard.reason', { count: 1, reason: t('driver.leftAboard.why.several_days') }), t('driver.leftAboard.reason', { count: 2, reason: t('driver.leftAboard.why.breakdown') })].join(', '),
      }),
    );
    expect(line).toBe('3 of your shifts in the last 30 days ended with bags aboard: a run over several days (1 shift), a breakdown (2 shifts)');
    expect(myLeftAboardLine({ days: 30, shifts: 1, reasons: { staff: 1 } }, t)).toContain('ended by SeeBuyGet staff (1 shift)');
    expect(myLeftAboardLine({ days: 30, shifts: 0, reasons: {} }, t)).toBeNull();
    expect(myLeftAboardLine(undefined, t)).toBeNull();
  });

  it('shows it with who else reads it: their office where they drive for a fleet; nothing where there were none', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const leftAboard = { days: 30, shifts: 2, reasons: { closed: 2 } };
    await act(async () => {
      render(<LeftAboardMine state={{ driver: { did: DID, managerDid: 'did:fleet:kilima', leftAboard } } as never} />, host);
    });
    expect(host.querySelector('[data-left-aboard-mine]')?.textContent).toBe(myLeftAboardLine(leftAboard, t));
    expect(host.textContent).toContain(t('driver.leftAboard.whoReadsFleet'));
    await act(async () => {
      render(<LeftAboardMine state={{ driver: { did: DID, leftAboard } } as never} />, host);
    });
    expect(host.textContent).toContain(t('driver.leftAboard.whoReadsOwn'));
    await act(async () => {
      render(<LeftAboardMine state={{ driver: { did: DID } } as never} />, host);
    });
    expect(host.textContent).toBe('');
  });

  it('is on the Earnings screen, read from the driver’s own record', () => {
    const screen = readFileSync('src/apps/driver/screens/EarningsScreen.tsx', 'utf8').replace(/\r\n/g, '\n');
    expect(screen).toContain('<LeftAboardMine state={state} />');
    expect(screen).toContain('const line = myLeftAboardLine(state.driver?.leftAboard, t);');
  });
});
