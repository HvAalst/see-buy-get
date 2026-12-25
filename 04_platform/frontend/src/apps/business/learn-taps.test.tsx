// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import type { BusinessView, MemberRow } from './api';
import { HomeScreen } from './screens/HomeScreen';
import { PeopleScreen } from './screens/PeopleScreen';

/*
 * 2026-12-25 — LEARN IN THE BUSINESS APP, TAPPED THROUGH (the owner: "We need training for business like how it is integrated in
 * hubs"). On the overview a panel opens the app's lessons, asked of the server as the person signed in; a practice round coming
 * back (`?lesson=<id>`) opens it by itself; and under People the owner reads "Trained" and the lessons beside a person's name, in
 * words beside a tick, never the tick alone. Made-up names and businesses only.
 */
const member = (over: Partial<MemberRow> = {}): MemberRow => ({ memberId: 'mem_1', name: 'Amina Odhiambo', role: 'owner', state: 'joined', phoneEnds: '5678', invitedBy: 'Amina Odhiambo', invitedAt: '2026-11-02T08:00:00.000Z', you: true, ...over });
const business = (over: Partial<BusinessView> = {}): BusinessView => ({
  entityId: 'ent_kudu',
  name: 'Kudu Traders Ltd',
  country: 'NL',
  currency: 'EUR',
  activities: ['shipper'],
  registrationNo: 'PVT-2026-0042',
  check: { state: 'verified', missing: [] },
  createdAt: '2026-11-02T08:00:00.000Z',
  you: member(),
  ...over,
});
const LESSON = { id: 'business.loads', audience: 'business', version: 1, lang: 'en', title: 'Sending a load: an example lesson', summary: 'An example.', minutes: 8, state: 'new', open: true, required: false, practice: { app: 'business', lesson: 'loads' } };

/** The server, as far as the lessons ask it: which doors were knocked on, and the one list they get. */
function aClient(asked: string[]) {
  const doors = { GET: (path: string) => path, POST: (path: string) => path };
  return {
    api: { companyRecord: async () => ({ data: { documents: [] }, error: null }) },
    client: {
      sbg: {
        request: async (fn: (c: typeof doors) => string) => {
          const path = fn(doors);
          asked.push(path);
          return path === '/v1/sbg/training/modules' ? { data: { items: [LESSON] }, error: null } : { data: null, error: { code: 'NOT_FOUND', message: 'Not in this test.' } };
        },
      },
    },
  };
}

let host: HTMLElement | null = null;
async function draw(node: preact.ComponentChild) {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    render(node, host!);
  });
  await settle();
}
const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
const actions = { go: () => undefined, say: () => undefined, readAgreement: async () => ({ data: { needed: false } }) } as never;
const button = (word: string) => [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === word);

afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = null;
});

describe('Learn in the Business app', () => {
  it('opens the app’s lessons from the overview, asked of the server only once it is opened', async () => {
    const asked: string[] = [];
    await draw(h(HomeScreen, { business: business(), actions, client: aClient(asked) as never }));
    expect(host!.textContent).toContain(t('learn.title'));
    expect(host!.textContent).toContain(t('learn.rowSub'));
    // Read when opened, never at the start of the app.
    expect(asked).toEqual([]);
    expect(document.body.textContent).not.toContain(LESSON.title);

    await tap(button(t('learn.open')));
    await settle();
    expect(asked).toEqual(['/v1/sbg/training/modules']);
    expect(document.body.textContent).toContain(LESSON.title);
  });

  it('a practice round coming back opens the lessons by itself', async () => {
    const asked: string[] = [];
    await draw(h(HomeScreen, { business: business(), actions, client: aClient(asked) as never, lessonAsk: { id: 'business.loads', practised: true, at: 1 } as never }));
    await settle();
    expect(asked[0]).toBe('/v1/sbg/training/modules');
  });

  it('with no sign-in to ask with, it offers nothing rather than a button that fails', async () => {
    await draw(h(HomeScreen, { business: business(), actions, client: null }));
    expect(button(t('learn.open'))).toBeUndefined();
  });

  it('says “Trained” and the lessons beside a person’s name, in words beside a tick; nothing where none was passed', async () => {
    const rows: MemberRow[] = [
      member(),
      member({ memberId: 'mem_2', name: 'Daniel Kiprop', role: 'booker', you: false, trained: [{ moduleId: 'business.loads', title: 'Sending a load' }, { moduleId: 'business.borders', title: 'Goods across a border' }] }),
      member({ memberId: 'mem_3', name: 'Wanjiru Njeri', role: 'viewer', you: false, state: 'invited' }),
    ];
    const client = { members: async () => ({ data: { items: rows }, error: null }) };
    await draw(h(PeopleScreen, { business: business(), actions, client: client as never }));
    const row = (name: string) => [...host!.querySelectorAll('.crow')].find((r) => r.querySelector('.crow__name')?.textContent?.includes(name));
    const said = row('Daniel Kiprop')?.querySelector('.biz-people__trained');
    expect(said?.textContent?.trim()).toBe(t('business.people.trained', { lessons: 'Sending a load, Goods across a border' }));
    // The tick is a picture beside the words, never in their place.
    expect(said?.querySelector('svg')).not.toBeNull();
    expect(row('Amina Odhiambo')?.querySelector('.biz-people__trained')).toBeNull();
    expect(row('Wanjiru Njeri')?.querySelector('.biz-people__trained')).toBeNull();
  });
});
