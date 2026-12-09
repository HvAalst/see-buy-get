// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCreds } from './api';
import { runTowerApp, settle, standInServer } from './hookHarness';
import { placedFromAddress } from './network';
import type { ApprovalRow } from './queues';

/*
 * 2026-12-09 (w5-hub) — A SHOP DROPS ITS OWN PIN WHILE STAFF HAVE "JOINING THE NETWORK" OPEN. Approval waits for that pin
 * (AgentService.decideKyc), so the console must not need a reload to know it is down: the shop's write tells every console
 * "changed" (LiveInterceptor, after any answered write), and the console reads its queues again — and the network list, when
 * that is the screen open. The row then says the pin is down, and "Let them in" is no longer held (placed-and-paid.test.tsx
 * draws the row itself).
 */

/** The live view's stream, written to by the test as the server would. */
function aStream() {
  let ctl!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      ctl = c;
    },
  });
  const enc = new TextEncoder();
  return { body, say: (s: string) => ctl.enqueue(enc.encode(s)) };
}

async function until(pred: () => boolean): Promise<void> {
  for (let i = 0; i < 40 && !pred(); i += 1) await settle(2);
  expect(pred()).toBe(true);
}

describe('Joining the network, told that a shop dropped its pin', () => {
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });

  it('reads the queue again at once: the row says its own pin is down, and approval is no longer held', async () => {
    const stream = aStream();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) =>
        String(url).endsWith('/v1/sbg/live') ? Promise.resolve(new Response(stream.body, { status: 200, headers: { 'content-type': 'text/event-stream' } })) : new Promise(() => undefined),
      ),
    );
    let pinned = false;
    const row = (): ApprovalRow => ({ did: 'did:glos:duka', shopName: 'Duka Jipya', zone: 'Z-A', locatedBy: pinned ? 'pin' : 'address' });
    const shops = () => [{ did: 'did:glos:duka', shopName: 'Duka Jipya', zone: 'Z-A', status: 'KYC_PENDING', locatedBy: pinned ? 'pin' : 'address' }];
    const server = standInServer({ kycQueue: () => ({ data: [row()] }), agents: () => ({ data: shops() }) });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    await until(() => Array.isArray(app.state.approvals) && app.state.approvals.length === 1);
    expect(placedFromAddress(app.state.approvals![0])).toBe(true);
    const queueReads = server.called('kycQueue').length;
    const networkReads = server.called('agents').length;

    // The live view opens; nothing has changed yet, so nothing is read again.
    stream.say('event: live\ndata: {"topics":[]}\n\n');
    await settle();
    expect(server.called('kycQueue').length).toBe(queueReads);

    // The shop drops its own pin in its Shop app: the server tells every console something changed.
    pinned = true;
    stream.say('event: changed\ndata: {"topics":["changed"]}\n\n');
    await until(() => server.called('kycQueue').length > queueReads);
    await until(() => app.state.approvals?.[0]?.locatedBy === 'pin');
    expect(placedFromAddress(app.state.approvals![0])).toBe(false);
    // The network list, the screen a member of staff opens on, read again with it: its row no longer says "Placed from its address".
    expect(app.state.screen).toBe('network');
    await until(() => server.called('agents').length > networkReads);
    await until(() => (app.state.agents as Array<{ locatedBy?: string }> | null)?.[0]?.locatedBy === 'pin');
    await app.stop();
  });
});
