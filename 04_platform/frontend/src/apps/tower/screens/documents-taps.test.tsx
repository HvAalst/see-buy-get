// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { startsOnAfter, type DocEntry, type DocumentKind, type DocVersion } from '../documentSteps';
import { stampDay } from '../stamp';
import type { TowerActions, TowerState } from '../useTowerApp';
import { CountryTextSteps, DocumentsScreen } from './DocumentsScreen';

/*
 * TERMS AND NOTICES, TAPPED THROUGH BY TWO OF US (2026-12-08, the system's own text beside the version in force; 2026-12-28, published as it is;
 * 2027-01-01, step by step: the owner, "after the push continue with publishing terms"). A small server that keeps the texts, and each act seen
 * in what comes back to the other. Held here is what walking it found: nobody was made to read what they published; "everybody must agree" was
 * a small tick at the foot of a form; a figure the system does not keep to went unseen; where a text came from was asked nowhere; a version
 * could only start the moment it was published; and whoever wrote it could be the one it waited for.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const TITLES: Record<DocumentKind, string> = { terms: 'Terms of use', privacy: 'Your data at SeeBuyGet', cookies: 'Cookies', conduct: 'Code of conduct for clearing agents' };
const IN_FORCE = 'Opening words.\n\n## What waits\n\n- A parcel waits at the shop for 3 days at no charge.\n\n## Money\n\n- A payment goes out after a person approved it.';
const NEW = `${IN_FORCE}\n- It is shown in your app on the same day.`;
const SYSTEM = { title: 'Terms of use', body: NEW, since: '2026-12-08T05:00:00.000Z', reads: 'text-of-today', news: { changeNote: 'New: a payment is shown in your app.', askAgain: true } };

const version = (over: Partial<DocVersion> = {}): DocVersion => ({ versionId: 'dv_terms1', kind: 'terms', number: 1, title: 'Terms of use', body: IN_FORCE, changeNote: 'The first version, inserted with the system.', askAgain: true, status: 'published', writtenBy: 'SeeBuyGet (inserted with the system)', writtenAt: '2026-10-25T09:00:00.000Z', publishedAt: '2026-10-25T09:00:00.000Z', source: 'seed', agreed: 3, ...over });
const lineOf = (kind: DocumentKind, over: Partial<DocEntry> = {}): DocEntry => {
  const current = version({ versionId: `dv_${kind}1`, kind, title: TITLES[kind] });
  return { key: kind, kind, path: `/${kind}/`, current, people: 731, agreedEver: 34, versions: [current], ...over };
};

describe('terms and notices, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let items: DocEntry[];
  let staff: string[];
  let calls: Array<[string, ...unknown[]]>;
  let refuse: string | null;
  /** A release since the page was opened: what the server says once, and the line as it reads from then on. */
  let released: (() => void) | null;
  let draftOfRecord: unknown;
  let actions: TowerActions;
  let who: Partial<NonNullable<TowerState['who']>>;

  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const mine = (v?: DocVersion) => (v ? { ...v, mine: v.writtenBy === me } : undefined);
  /** As the server hands it to whoever reads: what is theirs, and who of ours could be the second person. */
  const handed = () => items.map((e) => ({ ...e, pending: mine(e.pending), seconds: staff.filter((s) => s !== me) }));
  const change = (key: string, over: Partial<DocEntry>) => void (items = items.map((e) => (e.key === key ? { ...e, ...over } : e)));
  const find = (versionId: string) => items.find((e) => e.pending?.versionId === versionId || e.next?.versionId === versionId)!;
  const wait = (key: string, over: Partial<DocVersion>) => {
    const e = items.find((x) => x.key === key)!;
    const pending = version({ versionId: 'dv_new', kind: e.kind, country: e.country, number: undefined, source: undefined, agreed: undefined, publishedAt: undefined, status: 'proposed', writtenBy: me, writtenAt: '2027-01-01T06:00:00.000Z', basedOn: e.current?.versionId, ...over });
    change(key, { pending, versions: [pending, ...e.versions] });
    return { data: pending };
  };

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    who = {};
    staff = [AMINA, BRIAN];
    calls = [];
    refuse = null;
    released = null;
    draftOfRecord = {};
    items = [lineOf('terms'), lineOf('privacy'), lineOf('cookies')];
    const does =
      (name: string, done: (...args: never[]) => unknown) =>
      async (...args: unknown[]) => {
        calls.push([name, ...args]);
        if (released) {
          released();
          released = null;
          return { error: { code: 'CONFLICT', detail: 'A release changed the system’s text since this page was opened.', status: 409, retryable: false } };
        }
        if (refuse) return { error: { code: 'INVALID_STATE', detail: refuse, status: 409, retryable: false } };
        return done(...(args as never[])) ?? { data: {} };
      };
    const api: Record<string, unknown> = {
      documents: async () => ({ data: { items: handed(), companies: [{ country: 'KE', names: ['SeeBuyGet Kenya Limited'] }, { country: 'TZ', names: ['SeeBuyGet Tanzania Limited'] }] } }),
      countryCatalogue: async () => ({ data: { items: [{ code: 'KE', name: 'Kenya' }] } }),
      termsDraft: async () => ({ data: draftOfRecord }),
      proposeDocument: does('propose', (kind: DocumentKind, b: Partial<DocVersion> & { country?: string }) => wait(b.country ? `${kind}@${b.country}` : kind, { title: b.title, body: b.body, changeNote: b.changeNote, askAgain: b.askAgain, from: b.from, link: b.link, noticeDays: b.noticeDays })),
      proposeSystemText: does('system', (kind: DocumentKind, reads: string, _by: string, noticeDays?: number) => {
        const s = items.find((e) => e.key === kind)!.system!;
        return wait(kind, { title: s.title, body: s.body, changeNote: s.news!.changeNote, askAgain: s.news!.askAgain, system: reads, noticeDays });
      }),
      publishDocument: does('publish', (versionId: string) => {
        const e = find(versionId);
        const p = e.pending!;
        const number = (e.current?.number ?? 0) + 1;
        const v: DocVersion = { ...p, number, status: p.noticeDays ? 'announced' : 'published', decidedBy: me, decidedAt: '2027-01-01T07:00:00.000Z', ...(p.noticeDays ? { startsOn: startsOnAfter(p.noticeDays) } : { publishedAt: '2027-01-01T07:00:00.000Z', agreed: 0 }) };
        change(e.key, { pending: undefined, system: undefined, versions: [v, ...e.versions.slice(1)], ...(p.noticeDays ? { next: v } : { current: v }) });
      }),
      declineDocument: does('decline', (versionId: string, reason: string) => {
        const e = find(versionId);
        const v: DocVersion = { ...(e.pending ?? e.next)!, status: 'declined', decidedBy: me, decidedAt: '2027-01-01T07:00:00.000Z', reason };
        change(e.key, { pending: undefined, next: undefined, versions: [v, ...e.versions.slice(1)] });
      }),
    };
    const client = { api: new Proxy({}, { get: (_o, k) => api[k as string] ?? (() => new Promise(() => undefined)) }) };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    globalThis.localStorage?.clear();
  });

  const state = () => ({ who: { mode: 'operator', name: me, ...who } }) as unknown as TowerState;
  /** The page as one of us opens it: from the menu, or at a text from the notice they have. */
  const as = async (name: string, key?: string) => {
    await act(async () => render(null, host));
    me = name;
    await act(async () => render(<DocumentsScreen state={state()} actions={actions} asked={key ? { key, seq: 1 } : null} />, host));
    await settle();
  };
  const button = (key: Parameters<typeof t>[0], vars?: Record<string, unknown>, where: ParentNode = host) => withText(where, 'button', t(key, vars as never)) as HTMLButtonElement | undefined;
  const press = async (key: Parameters<typeof t>[0], vars?: Record<string, unknown>) => {
    const b = button(key, vars);
    if (!b) throw new Error(`no button “${t(key, vars as never)}”; here: ${[...host.querySelectorAll('button')].map((x) => x.textContent).join(' | ')}`);
    expect(b.disabled, `“${b.textContent}” cannot be pressed`).toBe(false);
    await tap(b);
    await settle();
  };
  const row = (key: string) => host.querySelector(`[data-text="${key}"]`)!;
  const openRow = async (key: string) => {
    await tap(row(key).querySelector('button.cbtn'));
    await settle();
  };
  const said = () => host.querySelector('.twr-steps__body')!.textContent ?? '';
  const at = () => host.querySelector('.twr-steps__head h2')?.textContent;
  const type = async (id: string, value: string) => {
    const el = host.querySelector(`#${id}`) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el) throw new Error(`no field ${id}`);
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const tick = async (id: string) => {
    const el = host.querySelector(`#${id}`) as HTMLInputElement;
    await act(async () => {
      el.checked = !el.checked;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const choose = async (key: Parameters<typeof t>[0], vars?: Record<string, unknown>) => {
    const c = [...host.querySelectorAll('.twr-choice')].find((x) => x.querySelector('.twr-choice__t')?.textContent === t(key, vars as never));
    await tap(c);
  };
  const next = () => press('common.next');
  const last = () => calls[calls.length - 1];

  it('each text has one row and one button that says what waits there; a country’s colleague is handed no general texts and no heading over nothing', async () => {
    items = [lineOf('terms', { system: SYSTEM }), lineOf('privacy'), lineOf('terms', { key: 'terms@KE', country: 'KE', path: '/terms/?country=KE' })];
    await as(AMINA);
    expect(row('terms').textContent).toContain(t('tower.docs.systemTag'));
    expect(row('terms').textContent).toContain(t('tower.dt.system.since', { day: stampDay(SYSTEM.since) }));
    expect(row('terms').querySelector('button.cbtn')?.textContent).toBe(t('tower.dt.row.system'));
    expect(row('privacy').textContent).not.toContain(t('tower.docs.systemTag'));
    expect(row('privacy').querySelector('button.cbtn')?.textContent).toBe(t('tower.docs.write'));
    expect(host.textContent).toContain(t('tower.docs.generalTitle'));
    items = items.slice(2);
    await as(AMINA);
    expect(host.textContent).not.toContain(t('tower.docs.generalTitle'));
    expect(row('terms@KE')).toBeTruthy();
  });

  // 2026-12-28 — the owner: "I actually just want to publish the system version, but don't see that option."
  it('the system’s text as it is: read, with what people read of it and who agrees, from a day that is chosen, and published by another', async () => {
    items = [lineOf('terms', { system: SYSTEM }), lineOf('privacy')];
    await as(AMINA);
    await openRow('terms');
    expect(at()).toBe(t('tower.dt.look'));
    expect(said()).toContain(SYSTEM.news.changeNote);
    await press('tower.dt.as.system.go');
    expect(at()).toBe(t('tower.dt.text'));
    // What it changes is in sight at once, and nothing in it can be typed over.
    expect(host.querySelector('.tdiff ins')?.textContent).toContain('shown in your app');
    expect(host.querySelector('#dt-body')).toBeNull();
    expect(said()).toContain(t('tower.dt.found.none'));
    await next();
    expect(said()).toContain(t('tower.dt.say.system'));
    expect(said()).toContain(SYSTEM.news.changeNote);
    await next();
    expect(said()).toContain(t('tower.docs.systemPublishAsks'));
    // Nothing is chosen for them: from which day is asked.
    expect(button('tower.docs.systemSend')?.disabled).toBe(true);
    await choose('tower.dt.when.now');
    expect(said()).toContain(t('tower.dt.doubt.early'));
    await choose('tower.dt.when.ahead', { n: 15 });
    expect(said()).not.toContain(t('tower.dt.doubt.early'));
    expect(said()).toContain(t('tower.dt.b.toldSecond', { names: BRIAN }));
    await press('tower.docs.systemSend');
    // Which text was shown, and nothing of its words: those are the server's own.
    expect(last()).toEqual(['system', 'terms', 'text-of-today', AMINA, 15]);
    expect(at()).toBe(t('tower.dt.second'));
    expect(said()).toContain(t('tower.dt.sent'));
    // Whoever wrote it is not asked to say yes to it.
    expect(button('tower.dt.announce', { number: 2 })).toBeUndefined();

    await as(BRIAN, 'terms');
    expect(at()).toBe(t('tower.dt.second'));
    expect(said()).toContain(t('tower.dt.from.system'));
    expect(button('tower.dt.announce', { number: 2 })?.disabled).toBe(true);
    await tick('dt-read');
    await press('tower.dt.announce', { number: 2 });
    expect(at()).toBe(t('tower.dt.use'));
    expect(said()).toContain(t('tower.dt.comes.until', { number: 2, day: stampDay(startsOnAfter(15)), current: 1 }));
    await press('tower.steps.leave');
    expect(row('terms').textContent).toContain(t('tower.dt.row.comes', { day: stampDay(startsOnAfter(15)) }));
  });

  it('words of our own: a figure the system does not keep to is shown beside it and looked at, the source is asked, and the note has to say what changes', async () => {
    await as(AMINA, 'terms');
    await press('tower.dt.as.own.go', { number: 1 });
    expect(said()).toContain(t('tower.docs.nothingChanged'));
    await type('dt-body', IN_FORCE.replace('3 days', '5 days'));
    const check = host.querySelector('[data-found="figure"]')!;
    expect([check.querySelector('del')?.textContent, check.querySelector('ins')?.textContent]).toEqual(['3', '5']);
    expect(button('common.next')?.disabled).toBe(true);
    await tick('dt-looked');
    expect(said()).toContain(t('tower.dt.wants.from'));
    await type('dt-from', 'Our own decision of 30 December');
    await type('dt-link', 'www.example.com');
    expect(button('common.next')?.disabled).toBe(true);
    await type('dt-link', 'https://www.example.com/decision');
    await next();
    await type('dt-note', 'Clearer words about waiting.');
    expect(host.querySelector('[data-unsaid]')?.textContent).toContain(t('tower.dt.unsaid'));
    await type('dt-note', 'A parcel now waits 5 days at no charge.');
    expect(host.querySelector('[data-unsaid]')).toBeNull();
    await next();
    // Said with how many people it stops, before it is chosen.
    expect(said()).toContain(t('tower.dt.asks.yes.is', { n: 34 }));
    await choose('tower.dt.asks.no');
    expect(host.querySelector('[data-doubt="figures"]')).not.toBeNull();
    await choose('tower.dt.asks.yes');
    expect(host.querySelector('[data-doubt="figures"]')).toBeNull();
    await choose('tower.dt.when.ahead', { n: 30 });
    await press('tower.docs.systemSend');
    expect(last()).toEqual(['propose', 'terms', { title: 'Terms of use', body: IN_FORCE.replace('3 days', '5 days'), changeNote: 'A parcel now waits 5 days at no charge.', askAgain: true, from: 'Our own decision of 30 December', link: 'https://www.example.com/decision', noticeDays: 30, by: AMINA }]);
    // Sent, it is not kept here any more.
    expect(globalThis.localStorage.getItem('sbg-document-draft:terms')).toBeNull();

    await as(BRIAN, 'terms');
    expect(said()).toContain('Our own decision of 30 December');
    expect((host.querySelector('a[href="https://www.example.com/decision"]') as HTMLAnchorElement).target).toBe('_blank');
    expect(host.querySelector('[data-found="figure"]')).not.toBeNull();
    // Both, before it can be published: read, and held against where it comes from.
    await tick('dt-read');
    expect(button('tower.dt.announce', { number: 2 })?.disabled).toBe(true);
    await tick('dt-held');
    expect(button('tower.dt.announce', { number: 2 })?.disabled).toBe(false);
  });

  it('a place left open and lists that came without their marks cannot be sent; the lists are mended with one press', async () => {
    await as(AMINA, 'terms');
    await press('tower.dt.as.own.go', { number: 1 });
    await type('dt-from', 'A lawyer, 30 December');
    await type('dt-body', `${IN_FORCE.replace('- A parcel', '• A parcel')}\n- Write to [address].`);
    expect([...host.querySelectorAll('[data-found]')].map((x) => x.getAttribute('data-found'))).toEqual(['open', 'lists']);
    expect(host.querySelector('#dt-looked')).toBeNull();
    expect(button('common.next')?.disabled).toBe(true);
    await press('tower.dt.found.lists.go');
    await type('dt-body', (host.querySelector('#dt-body') as HTMLTextAreaElement).value.replace('[address]', 'the office'));
    expect(host.querySelector('[data-found]')).toBeNull();
    expect(button('common.next')?.disabled).toBe(false);
  });

  it('given back with what has to change, and gone on with by whoever wrote it, every word kept', async () => {
    change('terms', {});
    wait('terms', { body: NEW, changeNote: 'A payment is shown.', from: 'Our own decision' });
    await as(BRIAN, 'terms');
    await press('tower.dt.giveBack');
    const go = () => [...host.querySelectorAll('.twr-panelend button')].find((b) => b.textContent === t('tower.dt.giveBack')) as HTMLButtonElement;
    expect(go().disabled).toBe(true);
    await type('whynot', 'Say where it is shown');
    await tap(go());
    await settle();
    expect(last()).toEqual(['decline', 'dv_new', 'Say where it is shown', BRIAN]);
    expect(said()).toContain(t('tower.dt.gaveBack', { by: AMINA }));

    await as(AMINA, 'terms');
    expect(said()).toContain('Say where it is shown');
    await press('tower.dt.as.back.go');
    expect((host.querySelector('#dt-body') as HTMLTextAreaElement).value).toBe(NEW);
    expect((host.querySelector('#dt-from') as HTMLInputElement).value).toBe('Our own decision');
  });

  it('taken back by whoever wrote it: nobody was told, and it lies open again as it was sent', async () => {
    wait('terms', { body: NEW, changeNote: 'A payment is shown.', from: 'Our own decision', askAgain: false });
    await as(AMINA, 'terms');
    expect(said()).toContain(t('tower.pm.seconds', { names: BRIAN }));
    await press('tower.docs.withdraw');
    await type('whynot', 'A word is missing');
    await tap([...host.querySelectorAll('.twr-panelend button')].find((b) => b.textContent === t('tower.docs.withdraw')));
    await settle();
    expect(at()).toBe(t('tower.dt.text'));
    expect((host.querySelector('#dt-body') as HTMLTextAreaElement).value).toBe(NEW);
    expect(said()).toContain(t('tower.dt.tookBack'));
  });

  it('one that was announced can still be taken back before its day, with a reason', async () => {
    const announced = version({ versionId: 'dv_next', number: 2, body: NEW, status: 'announced', noticeDays: 15, startsOn: '2027-01-17', writtenBy: AMINA, decidedBy: BRIAN, decidedAt: '2027-01-01T07:00:00.000Z', publishedAt: undefined, source: undefined });
    change('terms', { next: announced, versions: [announced, version()] });
    await as(BRIAN, 'terms');
    expect(at()).toBe(t('tower.dt.use'));
    await press('tower.dt.takeBack');
    expect(said()).toContain(t('tower.dt.why.coming'));
    await type('whynot', 'A court says otherwise');
    await tap([...host.querySelectorAll('.twr-panelend button')].find((b) => b.textContent === t('tower.dt.takeBack')));
    await settle();
    expect(last()).toEqual(['decline', 'dv_next', 'A court says otherwise', BRIAN]);
    expect(said()).toContain(t('tower.dt.notComing'));
  });

  it('a page left open over a release is told so in the server’s own sentence, and shows the newer text to be read before it is sent', async () => {
    items = [lineOf('terms', { system: SYSTEM })];
    await as(AMINA, 'terms');
    await press('tower.dt.as.system.go');
    await next();
    await next();
    await choose('tower.dt.when.ahead', { n: 15 });
    released = () => change('terms', { system: { ...SYSTEM, body: `${NEW}\n- Opening days are shown.`, reads: 'text-of-tomorrow', news: { changeNote: 'New: opening days.', askAgain: true } } });
    await press('tower.docs.systemSend');
    expect(said()).toContain('A release changed the system’s text');
    expect(said()).not.toContain(t('error.conflict'));
    await press('tower.dt.text');
    await press('tower.dt.system.again');
    expect(said()).toContain('Opening days are shown.');
    await next();
    expect(said()).toContain('New: opening days.');
    await next();
    await press('tower.docs.systemSend');
    expect(last()).toEqual(['system', 'terms', 'text-of-tomorrow', AMINA, 15]);
    // Done by a colleague meanwhile: seen on coming back to the page, with no reload.
    change('terms', { pending: undefined, system: undefined });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await settle();
    expect(said()).toContain(t('tower.dt.second.none'));
  });

  it('never drops a text begun in this browser unasked: gone on with, or thrown away after one more question', async () => {
    const DRAFT = 'sbg-document-draft:terms';
    globalThis.localStorage.setItem(DRAFT, JSON.stringify({ title: 'Terms of use', body: 'My own words.', changeNote: 'Mine', askAgain: false }));
    items = [lineOf('terms', { system: SYSTEM })];
    await as(AMINA);
    expect(row('terms').querySelector('button.cbtn')?.textContent).toBe(t('tower.zp.goOn'));
    await openRow('terms');
    expect((host.querySelector('#dt-body') as HTMLTextAreaElement).value).toBe('My own words.');
    await press('common.back');
    expect(button('tower.dt.as.system.go')).toBeUndefined();
    await press('tower.dt.kept.drop');
    await press('tower.dt.kept.keep');
    expect(globalThis.localStorage.getItem(DRAFT)).not.toBeNull();
    await press('tower.dt.kept.drop');
    await press('tower.dt.kept.sure');
    expect(globalThis.localStorage.getItem(DRAFT)).toBeNull();
    expect(button('tower.dt.as.system.go')).toBeTruthy();
  });

  it('who may not publish is told so before they press, and with nobody else who may, it is said that it would wait for good', async () => {
    wait('terms', { body: NEW });
    who = { roles: ['admin'], countries: ['KE'] } as never;
    await as(BRIAN, 'terms');
    expect(said()).toContain(t('tower.dt.notYours'));
    expect(button('tower.docs.publish', { number: 2 })).toBeUndefined();
    who = {};
    staff = [AMINA];
    await as(AMINA, 'terms');
    expect(said()).toContain(t('tower.dt.nobody'));
  });

  it('a country’s first terms start from the record of its company; its first version counts for everybody there, and another country’s company is seen', async () => {
    draftOfRecord = { title: 'Terms of use in Kenya', body: '## Who you agree with\n\n- In Kenya you agree with SeeBuyGet Tanzania Limited.', changeNote: 'The first terms for Kenya.', company: 'SeeBuyGet Kenya Limited' };
    items = [lineOf('terms')];
    const onLeave = vi.fn();
    await act(async () => render(<CountryTextSteps state={state()} actions={actions} country="KE" onLeave={onLeave} />, host));
    await settle();
    // The record is asked for once the steps stand there.
    await settle();
    await press('tower.dt.as.record.go');
    expect([...host.querySelectorAll('[data-found]')].map((x) => x.getAttribute('data-found'))).toEqual(['company', 'noCompany']);
    await type('dt-body', '## Who you agree with\n\n- In Kenya you agree with SeeBuyGet Kenya Limited.');
    expect(said()).toContain(t('tower.dt.found.none'));
    await type('dt-from', 'The record of our company');
    await next();
    await next();
    expect(said()).toContain(t('tower.docs.firstAsks', { country: 'Kenya' }));
    await choose('tower.dt.when.now');
    // Kenya is not in the European Union: no word on 15 days.
    expect(said()).not.toContain(t('tower.dt.doubt.early'));
    items = [...items, { key: 'terms@KE', kind: 'terms', country: 'KE', path: '/terms/?country=KE', versions: [] }];
    await press('tower.docs.systemSend');
    expect(last()[2]).toMatchObject({ country: 'KE', askAgain: true, from: 'The record of our company' });
    await press('tower.steps.leave');
    expect(onLeave).toHaveBeenCalled();
  });

  it('every version there was can be read, and compared with the one before it', async () => {
    const two = version({ versionId: 'dv_terms2', number: 2, body: NEW, source: undefined, writtenBy: AMINA, decidedBy: BRIAN, publishedAt: '2026-12-01T09:00:00.000Z' });
    change('terms', { current: two, versions: [two, version()] });
    await as(AMINA, 'terms');
    await tap(host.querySelectorAll('.twr-steps__item')[5]);
    const versions = host.querySelector('.docs__versions')!;
    await tap(button('tower.docs.compare', undefined, versions));
    expect(versions.querySelector('.tdiff ins')?.textContent).toContain('shown in your app');
    await tap(button('tower.docs.read', undefined, versions));
    expect(versions.querySelector('.md')?.textContent).toContain('A payment goes out');
  });
});
