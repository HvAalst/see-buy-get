// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { DocumentsScreen, type DocEntry, type DocumentKind, type DocVersion } from './DocumentsScreen';
import { stampDay } from '../stamp';

/*
 * 2026-12-08 — W2, THE SYSTEM'S OWN TEXT BESIDE THE VERSION IN FORCE, TAPPED THROUGH (the owner: "Still many weaknesses,
 * fix them as well"): a release changes the text a new server starts with, never the version in force — and nothing said
 * so. Terms and notices now says it beside that version, shows the difference, and starts a new version from it, written
 * by one member of staff and published by a different one. A draft kept in the browser is never dropped unasked.
 */
const TITLES: Record<DocumentKind, string> = { terms: 'Terms of use', privacy: 'Your data at SeeBuyGet', cookies: 'Cookies', conduct: 'Code of conduct for clearing agents' };
const IN_FORCE = 'Opening words.\n\n## Who you agree with\n\n- An old promise.';
const SYSTEM = { title: 'Terms of use', body: 'Opening words.\n\n## Who you agree with\n\n- A new promise.', since: '2026-12-08T05:00:00.000Z' };

const version = (over: Partial<DocVersion> = {}): DocVersion => ({
  versionId: 'dv_terms1',
  kind: 'terms',
  number: 1,
  title: 'Terms of use',
  body: IN_FORCE,
  changeNote: 'The first version, inserted with the system.',
  askAgain: true,
  status: 'published',
  writtenBy: 'SeeBuyGet (inserted with the system)',
  writtenAt: '2026-10-25T09:00:00.000Z',
  publishedAt: '2026-10-25T09:00:00.000Z',
  source: 'seed',
  agreed: 3,
  ...over,
});
const lineOf = (kind: DocumentKind, over: Partial<DocEntry> = {}): DocEntry => {
  const current = version({ versionId: `dv_${kind}1`, kind, title: TITLES[kind] });
  return { key: kind, kind, path: `/${kind}/`, current, versions: [current], ...over };
};
const waiting = (over: Partial<DocVersion> = {}): DocVersion => ({
  ...version({ versionId: 'dv_terms2', status: 'proposed', number: undefined, source: undefined, agreed: undefined, writtenBy: 'Brian Kamau', writtenAt: '2026-12-08T06:00:00.000Z', publishedAt: undefined, basedOn: 'dv_terms1', changeNote: 'Clearer words', askAgain: false }),
  ...over,
});

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

describe('Terms and notices: the system’s own text beside the version in force', () => {
  let host: HTMLElement;
  let items: DocEntry[];
  let proposeDocument: ReturnType<typeof vi.fn>;
  const mount = async (lines: DocEntry[]) => {
    items = lines;
    proposeDocument = vi.fn(async (_kind: string, body: { title: string; body: string; changeNote: string }) => {
      // What the server answers next: the version proposed now waits for a second person.
      const pending = waiting({ title: body.title, body: body.body, changeNote: body.changeNote, writtenBy: 'Amina Otieno', mine: true });
      items = items.map((l) => (l.key === 'terms' ? { ...l, pending, versions: [pending, ...l.versions] } : l));
      return { data: pending };
    });
    const api = {
      documents: async () => ({ data: { items } }),
      countryCatalogue: async () => ({ data: { items: [{ code: 'KE', name: 'Kenya' }] } }),
      proposeDocument,
    };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<DocumentsScreen state={{ who: { mode: 'operator', name: 'Amina Otieno' } } as never} actions={{ client: () => ({ api }) } as never} />, host);
    });
    await settle();
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    globalThis.localStorage?.clear();
  });
  const panel = (kind: DocumentKind) => [...host.querySelectorAll('section.docs__panel')].find((s) => s.querySelector('.cons__panelt')?.textContent === TITLES[kind]) as HTMLElement;
  const button = (where: ParentNode, key: Parameters<typeof t>[0]) => withText(where, 'button', t(key)) as HTMLButtonElement | undefined;
  const field = (where: ParentNode, key: Parameters<typeof t>[0]) =>
    [...where.querySelectorAll('label.cfield')].find((l) => l.querySelector('.cfield__label')?.textContent === t(key))?.querySelector('input, textarea') as HTMLInputElement | HTMLTextAreaElement | undefined;
  const type = async (el: HTMLInputElement | HTMLTextAreaElement | undefined, value: string) => {
    if (!el) throw new Error('nothing to type in');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const words = (where: ParentNode, selector: string) => [...where.querySelectorAll(selector)].map((e) => e.textContent ?? '').join(' ');
  const withSystem = () => [lineOf('terms', { system: SYSTEM }), lineOf('privacy'), lineOf('cookies')];

  it('says it on the general line whose version in force reads otherwise — with since when — and on no other', async () => {
    await mount(withSystem());
    const terms = panel('terms');
    expect(terms.querySelector('.docs__system')?.textContent).toContain(t('tower.docs.systemTag'));
    expect(terms.textContent).toContain(t('tower.docs.systemDiffers', { number: 1 }));
    expect(terms.textContent).toContain(t('tower.docs.systemSince', { when: stampDay(SYSTEM.since) }));
    expect(terms.textContent).toContain(t('tower.docs.systemWhy'));
    // Said in words, never by its look alone.
    expect(terms.querySelector('.docs__system .ctag')?.textContent).toBe(t('tower.docs.systemTag'));
    expect(panel('privacy').querySelector('.docs__system')).toBeNull();
    expect(panel('cookies').querySelector('.docs__system')).toBeNull();
    // "Write a new version" stays the one main button.
    expect(button(terms, 'tower.docs.systemStart')?.className).not.toContain('cbtn--primary');
    expect(button(terms, 'tower.docs.write')?.className).toContain('cbtn--primary');
  });

  it('says "For everybody" over the general texts, and nothing where the reader is handed none', async () => {
    await mount(withSystem());
    expect(host.textContent).toContain(t('tower.docs.generalTitle'));
    await act(async () => {
      render(null, host);
    });
    await mount([lineOf('terms', { key: 'terms@KE', country: 'KE' })]);
    expect(host.textContent).not.toContain(t('tower.docs.generalTitle'));
    expect(host.textContent).toContain(t('tower.docs.countriesTitle'));
    expect(panel('terms')).toBeTruthy();
  });

  it('shows the difference on request — struck through in the version in force, underlined in the system’s — and closes again', async () => {
    await mount(withSystem());
    const terms = panel('terms');
    const compare = button(terms, 'tower.docs.systemCompare')!;
    expect(compare.getAttribute('aria-pressed')).toBe('false');
    await tap(compare);
    expect(compare.getAttribute('aria-pressed')).toBe('true');
    expect(terms.textContent).toContain(t('tower.docs.systemKey', { number: 1 }));
    expect(terms.querySelector('.docs__system .tdiff')?.getAttribute('aria-label')).toBe(t('tower.docs.systemCompareLabel', { number: 1 }));
    expect(words(terms, '.docs__system .tdiff del')).toContain('old');
    expect(words(terms, '.docs__system .tdiff ins')).toContain('new');
    await tap(compare);
    expect(terms.querySelector('.docs__system .tdiff')).toBeNull();
    // Open again, then write a version of one's own: the editor's "What changed" compares with the version in force, alone.
    await tap(button(terms, 'tower.docs.systemCompare'));
    await tap(button(terms, 'tower.docs.write'));
    expect(terms.querySelector('.docs__editor')).not.toBeNull();
    expect(terms.querySelector('.docs__system .tdiff')).toBeNull();
    expect(terms.textContent).toContain(t('tower.docs.systemDiffers', { number: 1 }));
  });

  it('starts a new version from it: the editor holds the system’s text, the note is the writer’s, and it then waits for a second person', async () => {
    await mount(withSystem());
    const terms = panel('terms');
    await tap(button(terms, 'tower.docs.systemStart'));
    expect(field(terms, 'tower.docs.f.title')?.value).toBe(SYSTEM.title);
    expect(field(terms, 'tower.docs.f.body')?.value).toBe(SYSTEM.body);
    expect(terms.textContent).toContain(t('tower.docs.fromSystem', { number: 1 }));
    // Nothing is written for them: no note, no "Propose it".
    expect(field(terms, 'tower.docs.f.note')?.value).toBe('');
    const propose = button(terms, 'tower.docs.propose')!;
    expect(propose.disabled).toBe(true);
    // While writing, the line stays: no second way to start, and no comparing beside the editor.
    expect(button(terms, 'tower.docs.systemStart')).toBeUndefined();
    expect(button(terms, 'tower.docs.systemCompare')).toBeUndefined();
    await type(field(terms, 'tower.docs.f.note'), 'What the system does now');
    expect(propose.disabled).toBe(false);
    await tap(propose);
    await settle();
    expect(proposeDocument).toHaveBeenCalledWith('terms', { title: SYSTEM.title, body: SYSTEM.body, changeNote: 'What the system does now', askAgain: false, by: 'Amina Otieno' });
    const after = panel('terms');
    expect(after.textContent).toContain(t('tower.docs.systemIsWaiting'));
    expect(after.textContent).not.toContain(t('tower.docs.systemDiffers', { number: 1 }));
    expect(button(after, 'tower.docs.systemStart')).toBeUndefined();
    expect(button(after, 'tower.docs.systemCompare')).toBeUndefined();
  });

  it('with another version waiting, starts none — the server would refuse it — but still shows the difference', async () => {
    const pending = waiting();
    await mount([lineOf('terms', { system: SYSTEM, pending, versions: [pending, version()] }), lineOf('privacy'), lineOf('cookies')]);
    const terms = panel('terms');
    expect(terms.textContent).toContain(t('tower.docs.systemDiffers', { number: 1 }));
    expect(terms.textContent).toContain(t('tower.docs.systemWaits'));
    expect(button(terms, 'tower.docs.systemStart')).toBeUndefined();
    await tap(button(terms, 'tower.docs.systemCompare'));
    expect(terms.textContent).toContain(t('tower.docs.systemKey', { number: 1 }));
  });

  it('never drops a draft kept in this browser unasked: open it, or drop it and start from the system’s text', async () => {
    const DRAFT = 'sbg-document-draft:terms';
    globalThis.localStorage.setItem(DRAFT, JSON.stringify({ title: 'Terms of use', body: 'My own words.', changeNote: 'Mine', askAgain: false }));
    await mount(withSystem());
    const terms = panel('terms');
    await tap(button(terms, 'tower.docs.systemStart'));
    expect(terms.textContent).toContain(t('tower.docs.systemDraftKept'));
    expect(terms.querySelector('.docs__editor')).toBeNull();
    // Open it: the draft, as it was kept.
    await tap(button(terms, 'tower.docs.openDraft'));
    expect(field(terms, 'tower.docs.f.body')?.value).toBe('My own words.');
    expect(terms.textContent).not.toContain(t('tower.docs.fromSystem', { number: 1 }));
    await tap(button(terms.querySelector('.docs__editor')!, 'tower.docs.cancel'));
    expect(globalThis.localStorage.getItem(DRAFT)).not.toBeNull();
    // Asked again; Cancel changes nothing.
    await tap(button(terms, 'tower.docs.systemStart'));
    await tap(button(terms.querySelector('.docs__system')!, 'tower.docs.cancel'));
    expect(terms.textContent).not.toContain(t('tower.docs.systemDraftKept'));
    expect(globalThis.localStorage.getItem(DRAFT)).not.toBeNull();
    // Drop it: the editor holds the system's text, and the draft is gone.
    await tap(button(terms, 'tower.docs.systemStart'));
    await tap(button(terms, 'tower.docs.systemDropDraft'));
    expect(field(terms, 'tower.docs.f.body')?.value).toBe(SYSTEM.body);
    expect(globalThis.localStorage.getItem(DRAFT)).toBeNull();
  });

  it('opens at once a kept draft that is the system’s text, its note with it', async () => {
    globalThis.localStorage.setItem('sbg-document-draft:terms', JSON.stringify({ title: SYSTEM.title, body: SYSTEM.body, changeNote: 'Kept note', askAgain: false }));
    await mount(withSystem());
    const terms = panel('terms');
    await tap(button(terms, 'tower.docs.systemStart'));
    expect(terms.textContent).not.toContain(t('tower.docs.systemDraftKept'));
    expect(field(terms, 'tower.docs.f.body')?.value).toBe(SYSTEM.body);
    expect(field(terms, 'tower.docs.f.note')?.value).toBe('Kept note');
  });
});
