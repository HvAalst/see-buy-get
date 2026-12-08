// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import './english';
import { bayCardsPage, bayLine, type HubBayView } from './bays';

/*
 * 2026-12-08 — BAY NAMES (hub plan part 1: "each next stop gets a short place name the hub chooses ("Bay 4"), printed on a
 * card and said in the sort answer. Numbers and words only, never a colour"). Held to here: a card a page for each named bay
 * and none for a stop with no bay; the bay, its stop and the hub said in black on white, with no other colour; what a hub typed
 * printed as text, never run; nothing to print while no bay is named; each stop's line on the bays card.
 */
const stop = (over: Partial<HubBayView> = {}): HubBayView => ({ nextStopId: 'mdp_2', label: 'Nakuru Hub', kind: 'mdp', bags: 2, ...over });

describe('the cards hung at the bays', () => {
  it('one a page for each named bay — its name, the stop its bags go to, the hub — and none for a stop with no bay', () => {
    const page = bayCardsPage([stop({ bay: 'Bay 4' }), stop({ nextStopId: 'did:shop', label: 'Kilima Shop', kind: 'pudo', bay: 'Door 2', bags: 0 }), stop({ nextStopId: 'mdp_3', label: 'Eldoret Hub' })], 'Central Sort', t, 'en')!;
    const doc = new DOMParser().parseFromString(page, 'text/html');
    const cards = [...doc.querySelectorAll('section.card')];
    expect(cards.map((c) => c.querySelector('.bay')?.textContent)).toEqual(['Bay 4', 'Door 2']);
    expect(cards.map((c) => c.querySelector('.to')?.textContent)).toEqual([t('mdp.bays.cardTo', { stop: 'Nakuru Hub' }), t('mdp.bays.cardTo', { stop: 'Kilima Shop' })]);
    expect(cards.every((c) => c.querySelector('.hub')?.textContent === 'Central Sort')).toBe(true);
    expect(page).not.toContain('Eldoret Hub');
    expect(doc.title).toBe(t('mdp.bays.cardsTitle', { hub: 'Central Sort' }));
    expect(doc.documentElement.lang).toBe('en');
  });

  it('in black on white only: never a colour that a colour-blind worker, a faded print or a grey printer would lose', () => {
    const page = bayCardsPage([stop({ bay: 'Bay 4' })], 'Central Sort', t, 'en')!;
    const colours = page.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g) ?? [];
    expect([...new Set(colours)].sort()).toEqual(['#000', '#fff']);
  });

  it('prints what a hub typed as text, never as part of the page', () => {
    const page = bayCardsPage([stop({ bay: 'Bay <4>', label: '<script>alert(1)</script> & Co' })], 'Hub "One"', t, 'en')!;
    expect(page).not.toContain('<script>');
    const doc = new DOMParser().parseFromString(page, 'text/html');
    expect(doc.querySelector('.bay')?.textContent).toBe('Bay <4>');
    expect(doc.querySelector('.to')?.textContent).toContain('<script>alert(1)</script> & Co');
    expect(doc.querySelector('.hub')?.textContent).toBe('Hub "One"');
  });

  it('nothing to print while no bay is named', () => {
    expect(bayCardsPage([stop(), stop({ nextStopId: 'mdp_3' })], 'Central Sort', t, 'en')).toBeNull();
    expect(bayCardsPage([], 'Central Sort', t, 'en')).toBeNull();
  });
});

describe('a stop’s line on the bays card', () => {
  it('says its bay, or that none is named, with its bags here — one, or many', () => {
    expect(bayLine(stop({ bay: 'Bay 4', bags: 1 }), t)).toBe(t('mdp.bays.lineNamed', { bay: 'Bay 4', bags: t('mdp.bays.bags', { count: 1 }) }));
    expect(bayLine(stop({ bags: 3 }), t)).toBe(t('mdp.bays.lineNone', { bags: t('mdp.bays.bags', { count: 3 }) }));
    expect(t('mdp.bays.bags', { count: 1 })).toBe('1 bag here');
    expect(t('mdp.bays.bags', { count: 3 })).toBe('3 bags here');
  });
});
