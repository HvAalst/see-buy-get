// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useState } from 'preact/hooks';
import { runHook } from '../../shared/hookHarness';
import { followLink, linkLeadsTo, onLaunch, resetLaunchForTests, withoutIntent } from '../../shared/launch';
import { useOpenChecklistFromLink, useOpenFromLink, useOpenHubFromLink, useOpenInvoiceDetailsFromLink, useOpenJoiningFromLink, useOpenMovingFromLink, useOpenNamingFromLink, useOpenPayoutFromLink, useOpenNewcomerFromLink, useOpenPartnerMoneyFromLink, useOpenRateFromLink, useOpenStepsFromLink, useOpenStopFromLink } from './openFromLink';

/*
 * 2026-12-05 — A STAFF NOTICE OPENS THE CONSOLE AT ITS SCREEN (the owner: "We need notification of staff when they do not
 * have their console open"): "Open" in the bell, with no page loaded again; a notice tapped on the computer, which opens the
 * console at the screen it names, kept through the sign-in; only a screen this person is offered; and nothing at all once
 * the console is closed. Run with the real launch module (shared/launch.ts), as the console runs it.
 */
describe('a staff notice’s link', () => {
  const clean = () => {
    resetLaunchForTests();
    window.history.replaceState(null, '', '/');
  };
  beforeEach(clean);
  afterEach(clean);

  it('“Open” in the bell opens the screen it names, with no page loaded again', async () => {
    const go = vi.fn();
    const run = await runHook(() => useOpenFromLink(['network', 'cases', 'approvals'], go));
    // The bell offers "Open" only for a link that leads somewhere here.
    expect(linkLeadsTo('/?go=cases')).toBe('go');
    expect(followLink('/?go=cases')).toBe(true);
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith('cases');
    await run.stop();
  });

  it('never opens a screen this person is not offered, and opens nothing in its place', async () => {
    const go = vi.fn();
    const run = await runHook(() => useOpenFromLink(['network', 'cases'], go));
    followLink('/?go=rates');
    followLink('/?go=approvals');
    expect(go).not.toHaveBeenCalled();
    await run.stop();
  });

  it('a console a tapped notice opened before anybody signed in opens that screen once they have — and the address forgets it', async () => {
    window.history.replaceState(null, '', '/?go=approvals');
    // The sign-in screen's own help reads how the console was opened before anybody is signed in.
    const stopHelp = onLaunch('guide', () => undefined);
    expect(window.location.search).toBe('');
    // Signed in: the console's screens are drawn, and with them the link is listened for.
    const go = vi.fn();
    const run = await runHook(() => useOpenFromLink(['network', 'approvals'], go));
    expect(go).toHaveBeenCalledWith('approvals');
    expect(go).toHaveBeenCalledTimes(1);
    stopHelp();
    await run.stop();
  });

  it('with no help read first, the address itself is read once signed in', async () => {
    window.history.replaceState(null, '', '/?go=cases');
    const go = vi.fn();
    const run = await runHook(() => useOpenFromLink(['network', 'cases'], go));
    expect(go).toHaveBeenCalledWith('cases');
    // A reload opens the console where it is, not at the notice's screen again.
    expect(window.location.search).toBe('');
    await run.stop();
  });

  it('follows what the person is offered as it changes, and the latest way to go; closed, it opens nothing', async () => {
    const first = vi.fn();
    const second = vi.fn();
    let offer!: (screens: string[]) => void;
    let swap!: () => void;
    const run = await runHook(() => {
      const [screens, setScreens] = useState<string[]>(['network']);
      const [which, setWhich] = useState(0);
      offer = setScreens;
      swap = () => setWhich(1);
      useOpenFromLink(screens, which === 0 ? first : second);
    });
    followLink('/?go=cases');
    expect(first).not.toHaveBeenCalled();
    // A role given while the console is open: the screen it opens is offered at once.
    await run.act(() => offer(['network', 'cases']));
    followLink('/?go=cases');
    expect(first).toHaveBeenCalledWith('cases');
    // Drawn again with another way to go, what is offered unchanged: the newest is the one used.
    await run.act(() => swap());
    followLink('/?go=network');
    expect(second).toHaveBeenCalledWith('network');
    expect(first).toHaveBeenCalledTimes(1);
    // Closed: nothing listens, and the bell offers no "Open" that would go nowhere.
    await run.stop();
    expect(linkLeadsTo('/?go=cases')).toBeNull();
    expect(followLink('/?go=cases')).toBe(false);
  });

  // 2026-12-16 — a notice of one country's tick list waiting for a second person opens that country's row, in one tap.
  it('a notice about one country’s tick list opens Where we operate at that country — only for somebody offered that screen', async () => {
    const go = vi.fn();
    const open = vi.fn();
    const run = await runHook(() => {
      useOpenFromLink(['presence', 'cases'], go);
      useOpenChecklistFromLink(['presence', 'cases'], go, open);
    });
    expect(linkLeadsTo('/?go=presence&checklist=KE')).toBe('checklist');
    expect(followLink('/?go=presence&checklist=KE')).toBe(true);
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith('presence');
    expect(open).toHaveBeenCalledWith('KE');
    await run.stop();
    const go2 = vi.fn();
    const open2 = vi.fn();
    const run2 = await runHook(() => {
      useOpenFromLink(['cases'], go2);
      useOpenChecklistFromLink(['cases'], go2, open2);
    });
    expect(linkLeadsTo('/?go=presence&checklist=KE')).toBe('go');
    followLink('/?go=presence&checklist=KE');
    expect(go2).not.toHaveBeenCalled();
    expect(open2).not.toHaveBeenCalled();
    await run2.stop();
  });

  // 2026-12-23 — a notice of how many were reminded of their invoice details, or are left, opens who they are, in one tap.
  it('a notice about missing invoice details opens Money at the company that pays them — only for somebody offered Money', async () => {
    const go = vi.fn();
    const open = vi.fn();
    const run = await runHook(() => {
      useOpenFromLink(['money', 'cases'], go);
      useOpenInvoiceDetailsFromLink(['money', 'cases'], go, open);
    });
    expect(followLink('/?go=money&invoices=sbg-nl')).toBe(true);
    expect(go).toHaveBeenCalledWith('money');
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('sbg-nl');
    await run.stop();
    const go2 = vi.fn();
    const open2 = vi.fn();
    const run2 = await runHook(() => {
      useOpenFromLink(['cases'], go2);
      useOpenInvoiceDetailsFromLink(['cases'], go2, open2);
    });
    followLink('/?go=money&invoices=sbg-nl');
    expect(go2).not.toHaveBeenCalled();
    expect(open2).not.toHaveBeenCalled();
    await run2.stop();
    // The console listens with it, and hands the company to Money.
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8');
    expect(app).toMatch(/\n {2}useOpenInvoiceDetailsFromLink\(available, actions\.go, /);
    expect(app).toContain('askedDetails={askedDetails}');
  });

  // 2026-12-31 — a notice that a price card waits for a second person opens the steps at that country's card, in one tap.
  it('a notice that a price card waits opens the steps for that country — only for somebody offered the prices', async () => {
    const go = vi.fn();
    const open = vi.fn();
    const run = await runHook(() => {
      useOpenFromLink(['network', 'zoneprices'], go);
      useOpenStepsFromLink(['network', 'zoneprices'], open);
    });
    expect(linkLeadsTo('/?go=zoneprices&steps=sbg-ke')).toBe('steps');
    expect(followLink('/?go=zoneprices&steps=sbg-ke')).toBe(true);
    expect(open.mock.calls).toEqual([['sbg-ke']]);
    await run.stop();
    const go2 = vi.fn();
    const open2 = vi.fn();
    const run2 = await runHook(() => {
      useOpenFromLink(['cases'], go2);
      useOpenStepsFromLink(['cases'], open2);
    });
    followLink('/?go=zoneprices&steps=sbg-ke');
    expect(go2).not.toHaveBeenCalled();
    expect(open2).not.toHaveBeenCalled();
    await run2.stop();
  });

  // 2027-01-01 — a notice that a partner's bank account or payment key waits opens the steps for its money, in one tap.
  it('a notice that a partner’s account or key waits opens the steps for its money — only for somebody offered the companies', async () => {
    for (const [offered, opens] of [[['companies', 'network'], [['sofia']]], [['cases'], []]] as Array<[string[], string[][]]>) {
      const go = vi.fn();
      const open = vi.fn();
      const run = await runHook(() => {
        useOpenFromLink(offered, go);
        useOpenPartnerMoneyFromLink(offered, open);
      });
      expect(linkLeadsTo('/?go=companies&partnermoney=sofia') === 'partnermoney').toBe(opens.length > 0);
      followLink('/?go=companies&partnermoney=sofia');
      expect(open.mock.calls).toEqual(opens);
      await run.stop();
    }
  });

  // 2027-01-01 — a notice of a new colleague asked for, decided on or come in opens their steps, in one tap.
  it('a notice of a new colleague opens their steps — only for somebody offered the staff page', async () => {
    const link = '/?go=staff&newcomer=9f1c2d3e-0000-4000-8000-000000000001';
    for (const [offered, opens] of [[['staff'], true], [['cases'], false]] as Array<[string[], boolean]>) {
      const go = vi.fn();
      const open = vi.fn();
      const run = await runHook(() => {
        useOpenFromLink(offered, go);
        useOpenNewcomerFromLink(offered, go, open);
      });
      expect(linkLeadsTo(link) === 'newcomer').toBe(opens);
      followLink(link);
      expect(open.mock.calls).toEqual(opens ? [['9f1c2d3e-0000-4000-8000-000000000001']] : []);
      expect(go.mock.calls).toEqual(opens ? [['staff']] : []);
      await run.stop();
    }
  });

  // 2027-01-01 — a notice of an answer to a stop, or of its day to look again, opens that stop, in one tap.
  it('a notice of a stop opens it — only for somebody offered the page of stops', async () => {
    const link = '/?go=stopped&stop=shop~did%3Asbg%3Aagent%3A1';
    for (const [offered, opens] of [[['stopped'], true], [['cases'], false]] as Array<[string[], boolean]>) {
      const go = vi.fn();
      const open = vi.fn();
      const run = await runHook(() => {
        useOpenFromLink(offered, go);
        useOpenStopFromLink(offered, go, open);
      });
      expect(linkLeadsTo(link) === 'stop').toBe(opens);
      followLink(link);
      expect(open.mock.calls).toEqual(opens ? [['shop~did:sbg:agent:1']] : []);
      expect(go.mock.calls).toEqual(opens ? [['stopped']] : []);
      await run.stop();
    }
  });

  // 2027-01-01 — a notice that somebody asks to join, or waits for a second person, opens their steps, in one tap.
  it('a notice of somebody who asks to join opens their steps — only for somebody offered the page, and only for a shop, a hub or a driver', async () => {
    const link = '/?go=approvals&joining=shop~did%3Asbg%3Aagent%3A1';
    for (const [offered, opens] of [[['approvals'], true], [['cases'], false]] as Array<[string[], boolean]>) {
      const go = vi.fn();
      const open = vi.fn();
      const run = await runHook(() => {
        useOpenFromLink(offered, go);
        useOpenJoiningFromLink(offered, go, open);
      });
      expect(linkLeadsTo(link) === 'joining').toBe(opens);
      followLink(link);
      expect(open.mock.calls).toEqual(opens ? [['shop~did:sbg:agent:1']] : []);
      expect(go.mock.calls).toEqual(opens ? [['approvals']] : []);
      await run.stop();
    }
    expect(linkLeadsTo('/?go=approvals&joining=fleet~did%3Asbg%3A1')).not.toBe('joining');
  });

  // 2027-01-02 — a notice about an account somebody wants moved opens its steps, in one tap: to be checked, or for a second person.
  it('a notice about an account to be moved opens its steps — only for somebody offered that page', async () => {
    const link = '/?go=accountmoves&moving=mv_1f2e3d4c';
    for (const [offered, opens] of [[['accountmoves'], true], [['cases'], false]] as Array<[string[], boolean]>) {
      const go = vi.fn();
      const open = vi.fn();
      const run = await runHook(() => {
        useOpenFromLink(offered, go);
        useOpenMovingFromLink(offered, go, open);
      });
      expect(linkLeadsTo(link) === 'moving').toBe(opens);
      followLink(link);
      expect(open.mock.calls).toEqual(opens ? [['mv_1f2e3d4c']] : []);
      expect(go.mock.calls).toEqual(opens ? [['accountmoves']] : []);
      await run.stop();
    }
  });

  // 2027-01-01 — a notice about a payment without a name, or one that waits for a second person, opens its steps, in one tap.
  it('a notice about a payment without a name opens its steps under Money — only for somebody offered that page', async () => {
    const link = '/?go=money&naming=pay_1f2e3d4c';
    for (const [offered, opens] of [[['money'], true], [['cases'], false]] as Array<[string[], boolean]>) {
      const go = vi.fn();
      const open = vi.fn();
      const run = await runHook(() => {
        useOpenFromLink(offered, go);
        useOpenNamingFromLink(offered, go, open);
      });
      expect(linkLeadsTo(link) === 'naming').toBe(opens);
      followLink(link);
      expect(open.mock.calls).toEqual(opens ? [['pay_1f2e3d4c']] : []);
      expect(go.mock.calls).toEqual(opens ? [['money']] : []);
      await run.stop();
    }
  });

  // 2027-01-02 — a notice about a payment we made, where a second person looks, opens what became of it.
  it('a notice about a payment we made opens its steps under Money — only for somebody offered that page', async () => {
    const link = '/?go=money&payout=po_1f2e3d4c';
    for (const [offered, opens] of [[['money'], true], [['cases'], false]] as Array<[string[], boolean]>) {
      const go = vi.fn();
      const open = vi.fn();
      const run = await runHook(() => {
        useOpenFromLink(offered, go);
        useOpenPayoutFromLink(offered, go, open);
      });
      expect(linkLeadsTo(link) === 'payout').toBe(opens);
      followLink(link);
      expect(open.mock.calls).toEqual(opens ? [['po_1f2e3d4c']] : []);
      expect(go.mock.calls).toEqual(opens ? [['money']] : []);
      await run.stop();
    }
  });

  // 2026-12-24 — a notice about an exchange rate that waits for a second person, or that somebody should look at, opens it, in one tap.
  it('a notice about one currency’s rate opens Exchange rates at it — only for somebody offered that screen, and only for a currency’s code', async () => {
    const go = vi.fn();
    const open = vi.fn();
    const run = await runHook(() => {
      useOpenFromLink(['fxrates', 'money'], go);
      useOpenRateFromLink(['fxrates', 'money'], go, open);
    });
    expect(followLink('/?go=fxrates&rate=kes')).toBe(true);
    expect(go).toHaveBeenCalledWith('fxrates');
    expect(open.mock.calls).toEqual([['KES']]);
    followLink('/?go=fxrates&rate=KES<script>');
    expect(open).toHaveBeenCalledTimes(1);
    await run.stop();
    const go2 = vi.fn();
    const open2 = vi.fn();
    const run2 = await runHook(() => {
      useOpenFromLink(['money'], go2);
      useOpenRateFromLink(['money'], go2, open2);
    });
    followLink('/?go=fxrates&rate=KES');
    expect([go2.mock.calls.length, open2.mock.calls.length]).toEqual([0, 0]);
    await run2.stop();
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8');
    expect(app).toMatch(/\n {2}useOpenRateFromLink\(available, actions\.go, /);
    expect(app).toContain('asked={askedRate}');
    // And the address is left clean once read.
    expect(withoutIntent('https://app.test/?go=fxrates&rate=KES&keep=1')).toBe('/?keep=1');
  });

  // 2026-12-09 — w-stop 1: a notice about a hub stopped by staff that has held bags a day opens that hub's card, in one tap.
  it('a notice about one hub opens the network screen and asks it for that hub — only for somebody offered that screen', async () => {
    const go = vi.fn();
    const ask = vi.fn();
    const run = await runHook(() => {
      useOpenFromLink(['network', 'cases'], go);
      useOpenHubFromLink(['network', 'cases'], go, ask);
    });
    expect(linkLeadsTo('/?go=network&hub=mdp_ke')).toBe('hub');
    expect(followLink('/?go=network&hub=mdp_ke')).toBe(true);
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith('network');
    expect(ask).toHaveBeenCalledWith('mdp_ke');
    await run.stop();
    // Somebody not offered the network screen: the link leads only to its screen, which is not theirs — nothing opens.
    const go2 = vi.fn();
    const ask2 = vi.fn();
    const run2 = await runHook(() => {
      useOpenFromLink(['cases'], go2);
      useOpenHubFromLink(['cases'], go2, ask2);
    });
    expect(linkLeadsTo('/?go=network&hub=mdp_ke')).toBe('go');
    followLink('/?go=network&hub=mdp_ke');
    expect(go2).not.toHaveBeenCalled();
    expect(ask2).not.toHaveBeenCalled();
    await run2.stop();
  });

  it('a console a tapped hub notice opened signed out opens that hub once somebody signs in', async () => {
    window.history.replaceState(null, '', '/?go=network&hub=mdp_ke');
    const go = vi.fn();
    const ask = vi.fn();
    const run = await runHook(() => {
      useOpenFromLink(['network'], go);
      useOpenHubFromLink(['network'], go, ask);
    });
    expect(go).toHaveBeenCalledWith('network');
    expect(ask).toHaveBeenCalledWith('mdp_ke');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe('');
    await run.stop();
  });

  it('is what the console listens with, for the screens it offers this person', () => {
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toMatch(/\n {2}useOpenFromLink\(available, actions\.go\);\n/);
    // 2026-12-09 — and the hub a notice names goes to the network screen, which opens its card and then forgets it.
    expect(app).toMatch(/\n {2}useOpenHubFromLink\(available, actions\.go, setAskedHub\);\n/);
    expect(app).toMatch(/<NetworkScreen state=\{state\} actions=\{actions\} askedHub=\{askedHub\} onAskedHubSeen=\{\(\) => setAskedHub\(null\)\}( askedShop=\{askedShop\})? \/>/);
    // One listener for the console's screens, and it is this one.
    expect(app).not.toMatch(/onLaunch\(/);
    // The bell is in the masthead, for whoever has notices: a member of staff, and nobody else.
    expect(app).toMatch(/\n {2}const notices = actions\.notices\(\);\n/);
    expect(app).toMatch(/<div class="twr-mast__end">\s*(\{\/\*[\s\S]*?\*\/\}\s*)?\{notices \? <NotificationBell api=\{notices\} \/> : null\}/);
  });
});
