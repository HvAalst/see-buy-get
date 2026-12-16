// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { Papers, SetUp } from './screens/HomeScreen';
import type { AgentView } from './types';
import type { SetUpItem } from './logic';

/*
 * 2026-12-09 (w2-shop) — FINISH SETTING UP YOUR SHOP, tapped through on a page. A shop staff put on the network sets its own pin,
 * hours and shelf: what is left is listed on My shop (a live fact, with no way to dismiss it), each row opening where it is set,
 * and the papers' send is held, with the reason said, while the hours or the shelf are missing. The pin never holds the papers
 * (the address already placed the shop); its line says it is needed before the shop is approved.
 */
const shop = (over: Partial<AgentView> = {}): AgentView => ({
  agentId: 'ag_1',
  did: 'did:glos:agent:1',
  shopName: 'Mama Njeri',
  zone: 'Z-A',
  openState: 'open',
  pricePerParcel: 1.5,
  status: 'DRAFT',
  balance: null,
  setUpLeast: { days: 5, dayHours: 8, slots: 6 },
  ...over,
});

/** A row holds its title and the line under it: found by its title. */
const row = (selector: string, text: string) => [...document.querySelectorAll(selector)].find((el) => (el.textContent ?? '').includes(text));

describe('finishing setting up a shop, tapped', () => {
  let host: HTMLElement;
  const opened: SetUpItem[] = [];
  const mount = async (node: preact.ComponentChild) => {
    opened.length = 0;
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(node, host);
    });
  };
  // Nothing leaves the page: a photo field or a picture asks for nothing over the network here.
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('lists what is left, each row opening its own setting in one tap', async () => {
    await mount(<SetUp agent={shop({ setUpLeft: ['shelf', 'pin', 'hours'] })} onOpen={(i) => void opened.push(i)} />);
    const card = document.body.textContent ?? '';
    expect(card).toContain(t('agent.setUp.title'));
    expect(card).toContain(t('agent.setUp.pinSub'));
    // The pin is needed before approval, and the line says so (in English: 'Needed before your shop is approved').
    expect(t('agent.setUp.pinSub')).toMatch(/before your shop is approved/);
    expect(card).toContain(t('agent.setUp.hoursSub', { days: 5, hours: 8 }));
    expect(card).toContain(t('agent.setUp.shelfSub', { n: 6 }));
    // A live fact: nothing on it puts it away; its only buttons are its three rows.
    expect(document.querySelectorAll('button').length).toBe(3);
    await tap(row('button', t('agent.setUp.pin')));
    await tap(row('button', t('agent.setUp.hours')));
    await tap(row('button', t('agent.setUp.shelf')));
    expect(opened).toEqual(['pin', 'hours', 'shelf']);
  });

  it('one left is still said, on its own', async () => {
    await mount(<SetUp agent={shop({ setUpLeft: ['pin'] })} onOpen={() => undefined} />);
    expect(document.body.textContent ?? '').toContain(t('agent.setUp.title'));
    expect(document.body.textContent ?? '').toContain(t('agent.setUp.pin'));
    expect(document.body.textContent ?? '').not.toContain(t('agent.setUp.hours'));
  });

  it('is gone once all three are set', async () => {
    await mount(<SetUp agent={shop({ setUpLeft: [] })} onOpen={() => undefined} />);
    expect(document.body.textContent ?? '').not.toContain(t('agent.setUp.title'));
  });

  const papers = (agent: AgentView) => (
    <Papers
      state={{ agent, busy: null, error: null } as never}
      actions={{ unsentPapers: async () => ({ idCopy: 'm_id', licence: 'm_lic', shopFront: 'm_shop' }), uploadPaper: async () => 'm', sendPapers: async () => true } as never}
      onSetUp={(i) => void opened.push(i)}
    />
  );
  const submit = () => withText(document, 'button', t('agent.papers.submit')) as HTMLButtonElement | undefined;

  it('the send is held while the hours and the shelf are missing, with the reason, and each a tap from where it is set', async () => {
    await mount(papers(shop({ setUpLeft: ['pin', 'hours', 'shelf'] })));
    await tap(withText(document, 'button', t('agent.papers.send')));
    expect(document.body.textContent ?? '').toContain(t('agent.papers.waitBoth'));
    expect(submit()?.disabled).toBe(true);
    // The pin is not what the papers wait for: only the hours and the shelf are offered here.
    expect(row('.sheet button', t('agent.setUp.pin'))).toBeUndefined();
    await tap(row('.sheet button', t('agent.setUp.hours')));
    expect(opened).toEqual(['hours']);
    expect(document.querySelector('.sheet')).toBeNull();
  });

  it('one missing names that one; a pin still to drop holds nothing', async () => {
    await mount(papers(shop({ setUpLeft: ['shelf'] })));
    await tap(withText(document, 'button', t('agent.papers.send')));
    expect(document.body.textContent ?? '').toContain(t('agent.papers.waitShelf'));
    expect(submit()?.disabled).toBe(true);
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';

    await mount(papers(shop({ setUpLeft: ['pin'] })));
    await tap(withText(document, 'button', t('agent.papers.send')));
    expect(document.body.textContent ?? '').not.toContain(t('agent.papers.waitShelf'));
    expect(document.body.textContent ?? '').not.toContain(t('agent.papers.waitHours'));
    expect(submit()?.disabled).toBe(false);
  });
});
