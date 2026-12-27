// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readFileSync } from 'node:fs';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { sizeWords } from '../../shared/upload';
import '../agent/english';
import { MaterialsSheet, materialLine, ownLanguageFirst } from './screens/MaterialsSheet';

/*
 * 2026-12-13 — POSTERS AND GUIDES IN THE SHOP APP, TAPPED THROUGH (the staff library, step 3). The shop is shown what two
 * members of staff approved for the shops of its country: what to hang up first, then what to read. Nothing is asked of
 * the server until the sheet is opened; one tap asks for one file, by the shop's own address; an empty list says so.
 */
const MATERIALS = [
  { fileId: 'sf_poster', folder: 'marketing', title: 'Shop poster', language: 'am', kind: 'poster', contentType: 'application/pdf', bytes: 2 * 1024 * 1024, fileName: 'seebuyget-shop-poster-am-v2.pdf', at: '2026-12-13T10:00:00.000Z' },
  { fileId: 'sf_guide', folder: 'training', title: 'Counter guide', language: 'en', kind: 'guide', note: 'For new people at the counter', contentType: 'application/pdf', bytes: 300 * 1024, fileName: 'seebuyget-counter-guide-en-v1.pdf', at: '2026-12-13T10:00:00.000Z' },
];

function standIn(items: unknown[] = MATERIALS) {
  const sent: Array<{ path: string; params?: unknown; parseAs?: string }> = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string, init: { params?: unknown; parseAs?: string }) => {
      sent.push({ path, params: init?.params, ...(init?.parseAs ? { parseAs: init.parseAs } : {}) });
      return path.endsWith('/content') ? ok(new Blob(['%PDF-1.4'], { type: 'application/pdf' })) : ok({ items });
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
}

describe('one line under a material', () => {
  const big = sizeWords(2 * 1024 * 1024);
  it('says what it is, the language it is in and how big the file is; a picture with no words names no language', () => {
    expect(materialLine({ kind: 'poster', language: 'am', bytes: 2 * 1024 * 1024 }, t)).toBe(`${t('agent.materials.kind.poster')} · አማርኛ · ${big}`);
    expect(materialLine({ kind: 'picture', language: 'none', bytes: 2 * 1024 * 1024 }, t)).toBe(`${t('agent.materials.kind.picture')} · ${big}`);
    // A kind with no word of its own (“other”) is left out rather than shown as a code.
    expect(materialLine({ kind: 'other', language: 'en', bytes: 2 * 1024 * 1024 }, t)).toBe(`English · ${big}`);
  });
});

describe('the same poster in several languages', () => {
  type Written = Parameters<typeof ownLanguageFirst>[0][number];
  const written = (words: string) => words.split(' ').map((language) => ({ language }) as Written);
  const said = (list: Written[]) => list.map((m) => m.language).join(' ');
  it('puts the reader’s own language first, then what has no words, then the rest as the server gave them; none is left out', () => {
    const all = written('en nl none fr am');
    expect(said(ownLanguageFirst(all, 'fr'))).toBe('fr none en nl am');
    expect(said(ownLanguageFirst(all, 'sw'))).toBe('none en nl fr am');
    // The list it was given stays as it was.
    expect(said(all)).toBe('en nl none fr am');
  });
});

describe('a shop opens its posters and guides', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = () =>
    act(async () => {
      await new Promise((done) => setTimeout(done, 5));
    });
  const draw = async (stand: ReturnType<typeof standIn>, open: boolean) => {
    await act(async () => render(<MaterialsSheet open={open} onClose={() => undefined} sbg={stand.sbg} did="did:shop" />, host));
    await settle();
  };
  const rows = () => [...document.body.querySelectorAll('button.row')];

  it('asks nothing until the sheet is opened, then lists what to hang up before what to read', async () => {
    const stand = standIn();
    await draw(stand, false);
    expect(stand.sent).toEqual([]);
    await draw(stand, true);
    expect(stand.sent).toEqual([{ path: '/v1/sbg/agents/{did}/materials', params: { path: { did: 'did:shop' } } }]);
    const text = document.body.textContent ?? '';
    expect(text.indexOf(t('agent.materials.group.marketing'))).toBeGreaterThanOrEqual(0);
    expect(text.indexOf(t('agent.materials.group.marketing'))).toBeLessThan(text.indexOf(t('agent.materials.group.training')));
    expect(rows().map((r) => r.querySelector('.row__t')?.textContent)).toEqual(['Shop poster', 'Counter guide']);
    expect(rows()[1].querySelector('.row__s')?.textContent).toContain('For new people at the counter');
  });

  it('shows the English poster on top to a shop that reads English, though the Amharic one came first', async () => {
    const stand = standIn([MATERIALS[0], { ...MATERIALS[0], fileId: 'sf_poster_en', language: 'en' }, MATERIALS[1]]);
    await draw(stand, true);
    expect(rows().map((r) => r.querySelector('.row__s')?.textContent)).toEqual([expect.stringContaining('English'), expect.stringContaining('አማርኛ'), expect.stringContaining('English')]);
    await tap(rows()[0]);
    await settle();
    expect(stand.sent[1]).toMatchObject({ params: { path: { fileId: 'sf_poster_en' } } });
  });

  it('opens one on a tap: that file is asked for, as bytes, by the shop’s own address', async () => {
    const stand = standIn();
    await draw(stand, true);
    await tap(rows()[0]);
    await settle();
    expect(stand.sent[1]).toEqual({ path: '/v1/sbg/agents/{did}/materials/{fileId}/content', params: { path: { did: 'did:shop', fileId: 'sf_poster' } }, parseAs: 'blob' });
  });

  it('says so when there is nothing yet', async () => {
    const stand = standIn([]);
    await draw(stand, true);
    expect(document.body.textContent).toContain(t('agent.materials.none'));
    expect(rows()).toEqual([]);
  });

  it('is on the home screen for the owner and the counter alike, outside the owner’s settings', () => {
    const home = readFileSync('src/apps/agent/screens/HomeScreen.tsx', 'utf8');
    const row = home.indexOf("t('agent.materials.row')");
    const ownerCard = home.indexOf("{staff ? null : <Card title={t('agent.home.shopSettings')}>");
    expect(ownerCard).toBeGreaterThan(0);
    // After the owner's card has closed: the card's own closing is before the row.
    expect(row).toBeGreaterThan(home.indexOf('</Card>}', ownerCard));
    expect(home).toContain("<MaterialsSheet open={sheet === 'materials'}");
  });
});
