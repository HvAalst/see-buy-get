// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { ConsoleBar } from './ConsoleBar';
import { figuresMatching, readsAsQuestion, searchable, type BarHit, type HitKind } from './bar';
import type { FigureView } from './figures';
import type { Screen } from './useTowerApp';

/*
 * 2026-12-21 — THE CONSOLE'S ONE BAR (the owner: one box at the top, Search and Ask). Tapped through: Ctrl+K opens it; Search asks
 * the server and opens what it found where it lives; pages are found by name; a question suggests Ask; Ask offers the figures whose
 * names hold the words and opens the one chosen.
 */
const fig = (id: string, name: string, state: FigureView['state'] = 'built_in'): FigureView => ({ figure: { id, name, measure: 'count', filters: {}, split: [], period: 'month' }, state, builtIn: state === 'built_in', mine: false });
const FIGURES = [fig('f-bike', 'Bike deliveries in capitals'), fig('f-paid', 'Money paid per country'), fig('f-old', 'Bike deliveries last year', 'withdrawn')];
const EMPTY = { customers: [], parcels: [], loads: [], bags: [], vehicles: [], drivers: [], shops: [], hubs: [], cases: [], companies: [], byPhone: false };

describe('the console bar', () => {
  let host: HTMLElement;
  let searched: string[];
  let opened: Array<[HitKind, BarHit]>;
  let pages: Screen[];
  let figures: string[];
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    searched = [];
    opened = [];
    pages = [];
    figures = [];
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });
  const settle = (ms = 30) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const client = {
    api: {
      consoleSearch: async (q: string) => {
        searched.push(q);
        if (q === 'FRT-12') return { data: { ...EMPTY, q, loads: [{ id: 'frt_1', label: 'FRT-12', line: 'Nairobi → Mombasa', screen: 'support', open: 'FRT-12' }] } };
        if (q === '+254712345678') return { data: { ...EMPTY, q, byPhone: true, drivers: [{ id: 'did:drv:1', label: 'Driver A.', screen: 'papers', open: 'did:drv:1' }] } };
        if (q === '0799000111') return { data: { ...EMPTY, q, byPhone: true, customers: [{ id: 'P-301', label: '…0111', sent: 1, received: 2, screen: 'support', open: 'P-301' }], parcels: [{ id: 'P-301', label: 'P-301', line: 'AT_DEST', screen: 'support', open: 'P-301' }] } };
        return { data: { ...EMPTY, q } };
      },
      figures: async () => ({ data: { items: FIGURES, wishes: [] } }),
    },
  };
  const names: Partial<Record<Screen, string>> = { figures: 'Figures', support: 'Find a parcel', cases: 'Cases' };
  const mount = async (asks = true) => {
    await act(async () =>
      render(
        <ConsoleBar
          client={client as never}
          offered={['support', 'cases', 'figures']}
          nameOf={(s) => names[s] ?? s}
          onOpenHit={(k, h) => opened.push([k, h])}
          onOpenPage={(s) => pages.push(s)}
          onOpenFigure={(id) => figures.push(id)}
          asks={asks}
        />,
        host,
      ),
    );
  };
  const input = () => document.querySelector('[data-bar-input]') as HTMLInputElement;
  const type = async (text: string) => {
    await act(async () => {
      input().value = text;
      input().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle(320);
  };
  const button = (words: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === words) as HTMLButtonElement | undefined;

  it('Ctrl+K opens it; a code is searched and opens where it lives; nothing is asked under three letters', async () => {
    await mount();
    expect(input()).toBeNull();
    await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })));
    expect(input()).not.toBeNull();
    await type('F');
    expect(searched).toEqual([]);
    expect(document.body.textContent).toContain(t('tower.bar.tooShort'));
    await type('FRT-12');
    expect(searched).toEqual(['FRT-12']);
    expect(document.querySelector('[data-bar-kind="loads"]')?.textContent).toContain(t('tower.bar.kind.loads'));
    await act(async () => (document.querySelector('[data-bar-kind="loads"] button') as HTMLButtonElement).click());
    expect(opened.map(([k, h]) => [k, h.open])).toEqual([['loads', 'FRT-12']]);
    expect(input()).toBeNull(); // closed once opened
  });

  it('a whole phone number: the person found, and the reader told the search is noted', async () => {
    await mount();
    await act(async () => button(t('tower.bar.open'))!.click());
    await type('+254712345678');
    expect(document.querySelector('[data-bar-kind="drivers"]')).not.toBeNull();
    expect(document.body.textContent).toContain(t('tower.bar.phoneNoted'));
  });

  it('a customer by their number: first, what they sent and received, opening their latest parcel (2026-12-21)', async () => {
    await mount();
    await act(async () => button(t('tower.bar.open'))!.click());
    await type('0799000111');
    const group = document.querySelector('[data-bar-kind="customers"]')!;
    expect(group).not.toBeNull();
    expect(document.querySelector('[data-bar-kind]')).toBe(group);
    expect(group.textContent).toContain(t('tower.bar.customerLine', { sent: 1, received: 2 }));
    await act(async () => (group.querySelector('button') as HTMLButtonElement).click());
    expect(opened.map(([k, h]) => [k, h.open])).toEqual([['customers', 'P-301']]);
  });

  it('a page by its name; Enter opens the first thing found', async () => {
    await mount();
    await act(async () => button(t('tower.bar.open'))!.click());
    await type('figu');
    expect(document.querySelector('[data-bar-pages]')?.textContent).toContain('Figures');
    await act(async () => void input().form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(pages).toEqual(['figures']);
  });

  it('a question suggests Ask; Ask offers the figures in use whose names hold the words, and opens the one chosen', async () => {
    await mount();
    await act(async () => button(t('tower.bar.open'))!.click());
    await type('how many bike deliveries in capitals?');
    await act(async () => (document.querySelector('[data-suggest-ask]') as HTMLButtonElement).click());
    await settle(50);
    expect(document.body.textContent).toContain(t('tower.bar.askNoAi'));
    const offered = [...document.querySelectorAll('[data-bar-figures] button')].map((b) => b.textContent?.trim());
    expect(offered).toEqual(['Bike deliveries in capitals']);
    await act(async () => (document.querySelector('[data-bar-figures] button') as HTMLButtonElement).click());
    expect(figures).toEqual(['f-bike']);
  });

  it('without the Figures screen there is no Ask', async () => {
    await mount(false);
    await act(async () => button(t('tower.bar.open'))!.click());
    expect(button(t('tower.bar.modeAsk'))).toBeUndefined();
  });

  it('the rules underneath: what is searched, what reads as a question, which figures are offered', () => {
    expect(searchable('ab')).toBe(false);
    expect(searchable('P1')).toBe(true);
    expect(readsAsQuestion('share of bike deliveries')).toBe(true);
    expect(readsAsQuestion('KDA 123A')).toBe(false);
    expect(figuresMatching('money paid', FIGURES).map((v) => v.figure.id)).toEqual(['f-paid']);
    expect(figuresMatching('bike', FIGURES).map((v) => v.figure.id)).toEqual(['f-bike']);
  });
});
