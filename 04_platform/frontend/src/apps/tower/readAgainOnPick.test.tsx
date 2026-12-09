// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ReadAgainOnPick } from './readAgainOnPick';
import { clearCreds } from './api';
import { runTowerApp, standInServer } from './hookHarness';

/*
 * 2026-12-09 — EVERY SCREEN READS AGAIN WHEN A COUNTRY IS PICKED (C1). A screen that reads its own list when it opens reads it
 * again on a pick, for the country now picked — and not on any other redraw; the console's shell draws every screen under the
 * pick; and the console's own lists read when a screen first opened are read again too.
 */

/** A screen as the console's screens are: it reads its list once, when it opens. */
function Lines({ read }: { read: () => void }) {
  const [opened] = useState(() => Date.now());
  useEffect(() => {
    read();
  }, []);
  return <p data-opened={opened}>lines</p>;
}

describe('a screen that reads its own list, under the country picked', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
  });

  it('reads again when another country is picked, and when all of them are again — never on a redraw under the same pick', () => {
    const read = vi.fn();
    const draw = (picked: string | null, extra = 0) =>
      act(() => {
        render(
          <ReadAgainOnPick picked={picked}>
            <Lines read={read} />
            <span>{extra}</span>
          </ReadAgainOnPick>,
          host,
        );
      });
    draw(null);
    expect(read).toHaveBeenCalledTimes(1);
    // Anything else on the console redrawing it is not a pick: nothing read again.
    draw(null, 1);
    draw(null, 2);
    expect(read).toHaveBeenCalledTimes(1);
    draw('KE');
    expect(read).toHaveBeenCalledTimes(2);
    draw('KE', 3);
    expect(read).toHaveBeenCalledTimes(2);
    draw('NL');
    expect(read).toHaveBeenCalledTimes(3);
    draw(null);
    expect(read).toHaveBeenCalledTimes(4);
  });
});

describe('the console’s shell draws every screen under the country picked', () => {
  const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8');

  it('every screen in the work area is inside the one key, keyed by the pick', () => {
    const from = app.indexOf('<main class="cons__main">');
    const main = app.slice(from, app.indexOf('</main>', from));
    expect(main.length).toBeGreaterThan(0);
    const open = main.indexOf('<ReadAgainOnPick picked={state.picked}>');
    const close = main.indexOf('</ReadAgainOnPick>');
    expect(open).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(open);
    const screens = [...main.matchAll(/<([A-Z][A-Za-z]*Screen)\b/g)];
    // The 38 and more of them: every one drawn in the work area.
    expect(screens.length).toBeGreaterThan(38);
    for (const s of screens) {
      const at = s.index ?? -1;
      expect({ screen: s[1], inside: at > open && at < close }).toEqual({ screen: s[1], inside: true });
    }
  });
});

describe('the console’s own lists read when a screen first opened, read again on a pick', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });

  it('corridors and where we operate, once read, are read again for the country picked; never read lists stay unread', async () => {
    const server = standInServer({ corridors: { data: [] }, couplings: { data: [] }, agents: { data: [] }, hubs: { data: [] } });
    const tower = await runTowerApp(server, { countries: ['KE', 'NL'] });
    await tower.act((a) => a.go('corridors'));
    expect(server.called('corridors')).toHaveLength(1);
    expect(server.called('movers')).toHaveLength(0);
    await tower.act((a) => a.pickCountry('NL'));
    expect(tower.state.picked).toBe('NL');
    expect(server.called('corridors')).toHaveLength(2);
    // Never opened: not read for the pick either.
    expect(server.called('movers')).toHaveLength(0);
    await tower.stop();
  });
});
