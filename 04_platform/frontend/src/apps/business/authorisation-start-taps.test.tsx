// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { intentOf, withoutIntent } from '../../shared/launch';
import { tap } from '../../shared/taps';
import type { MandateView } from './clearing';
import { MandatesPanel } from './screens/MandatesPanel';
import { authoriseUrl } from './screens/MandateGuide';

// The list of countries comes from the server; here, only what was chosen.
vi.mock('../tower/screens/CountrySelect', () => ({ useCountryAtlas: () => [], CountrySelect: ({ value }: { value: string }) => <span data-country={value} /> }));

/*
 * 2026-12-29 — AN AUTHORISATION STARTS UNDER BUSINESS DETAILS › AUTHORISATIONS (the owner: "From here it is not clear how to obtain an
 * authorization. If there is a way it should get started from here and not a dead end"): tapped through as the trader does it, as its
 * clearing agent does it, and as the one who opens the agent's link does it.
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  document.body.innerHTML = '';
});
const pause = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
const buttons = () => [...document.body.querySelectorAll('button')];
const button = (words: string) => buttons().filter((x) => (x.textContent ?? '').trim().startsWith(words)).slice(-1)[0];
const press = async (words: string) => {
  const b = button(words);
  if (!b) throw new Error(`no button "${words}" in: ${document.body.textContent}`);
  await tap(b);
  await pause();
};
const dialogs = () => [...document.body.querySelectorAll('[role="dialog"]')];
const ok = <T,>(data: T) => ({ data, error: null });

const AGENT = { id: 'ent_a', handle: 'bandari-clearing', name: 'Bandari Clearing', kinds: ['clearing_agent'], country: 'KE', since: '2026-01-01', seen: {}, checks: [] };
const signed = (o: Partial<MandateView> = {}) =>
  ({ mandateId: 'mnd_1', code: 'AUT-001', traderEntityId: 'ent_t', traderName: 'Umoja Ceramics', agentEntityId: 'ent_a', agentName: 'Bandari Clearing', representation: 'direct', scope: 'all', countries: ['KE'], validFrom: '2026-12-29', validUntil: '2027-12-29', signingRule: 'declared', signatures: [{ name: 'Amina Yusuf', at: '2026-12-29T09:00:00Z' }], state: 'awaiting_agent', you: 'trader', ...o }) as unknown as MandateView;

type Over = { activities?: string[]; owner?: boolean; mayAct?: boolean; listed?: unknown[]; given?: MandateView[]; listing?: Record<string, unknown>; asked?: { handle: string; seq: number }; answer?: unknown };
const draw = async (o: Over = {}) => {
  let given = o.given ?? [];
  const client = {
    directory: vi.fn(async () => ok(o.listing ?? { listed: false, eligible: false, kinds: [], handle: 'umoja-ceramics', country: 'KE' })),
    api: { chooseFromDirectory: vi.fn(async (_kind: string) => ok({ items: o.listed ?? [AGENT] })) },
    clearing: {
      mandates: vi.fn(async () => ok({ items: given })),
      mandateAsk: vi.fn(async () => ok({ signers: [], maySign: o.owner ?? true })),
      newMandate: vi.fn(async (_body: unknown) => {
        if (o.answer) return o.answer;
        given = [signed()];
        return ok(given[0]);
      }),
    },
  };
  const onGo = vi.fn();
  const business = { entityId: 'ent_t', name: 'Umoja Ceramics', country: 'KE', activities: o.activities ?? ['importer'], you: { name: 'Amina Yusuf', role: o.owner === false ? 'member' : 'owner' } };
  await act(async () => render(<MandatesPanel client={client as never} business={business as never} owner={o.owner ?? true} mayAct={o.mayAct ?? true} asked={o.asked} onGo={onGo} />, host));
  await pause();
  return { client, onGo };
};
const nextTo = async (step: number) => {
  for (let i = 1; i < step; i += 1) await press(t('common.next'));
};

describe('a company that has its goods cleared', () => {
  it('reads what it is in four steps, tries both questions on the drawing, and signs from the last step', async () => {
    const { client } = await draw();
    expect(host.textContent).toContain(t('business.mandate.none'));
    await press(t('business.mandate.learnMore'));
    const guide = dialogs()[0];
    expect(guide.textContent).toContain(t('screens.learn.stepOf', { at: 1, total: 4 }));
    expect(guide.textContent).toContain(t('business.mandate.guide.what1'));
    await press(t('common.next'));
    // Who answers to customs: the company alone, and with the other kind both — said in words and by the count, never by a colour.
    const answers = () => dialogs()[0].textContent!.split(t('business.mandate.guide.answers')).length - 1;
    expect(answers()).toBe(1);
    await press(t('business.mandate.indirect'));
    expect(answers()).toBe(2);
    expect(guide.textContent).toContain(t('business.mandate.guide.indirect'));
    await press(t('common.next'));
    await press(t('business.mandate.sign'));
    expect(guide.textContent).toContain(t('business.mandate.state.awaiting_agent'));
    await press(t('business.mandate.accept'));
    expect(guide.textContent).toContain(t('business.mandate.state.in_force'));
    // An example only: nothing was signed.
    expect(client.clearing.newMandate).not.toHaveBeenCalled();
    await press(t('common.next'));
    // The way on for a company with no agent at all, and the start itself.
    expect(guide.textContent).toContain(t('business.mandate.guide.noAgent'));
    expect(guide.textContent).not.toContain(t('business.mandate.askClient'));
    await tap([...dialogs()[0].querySelectorAll('button')].find((b) => b.textContent?.trim() === t('business.mandate.new'))!);
    await pause();
    await tap(document.body.querySelector('.crow'));
    await press(t('business.mandate.choose'));
    // Signed in a slide-up that names the agent, in its own country already.
    expect(dialogs()).toHaveLength(1);
    expect(dialogs()[0].textContent).toContain(t('business.mandate.signTitle', { agent: 'Bandari Clearing' }));
    expect(document.body.querySelector('[data-country]')?.getAttribute('data-country')).toBe('KE');
    await press(t('business.mandate.direct'));
    await act(async () => void (dialogs()[0].querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    await press(t('business.mandate.sign'));
    expect(client.clearing.newMandate).toHaveBeenCalledWith({ representation: 'direct', declare: true, countries: ['KE'], agentEntityId: 'ent_a' });
    expect(dialogs()).toHaveLength(0);
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t('business.mandate.signed', { agent: 'Bandari Clearing' }));
    expect(host.textContent).toContain('AUT-001');
  });

  it('is not left in an empty list: a link for its agent to sign up, and the way to ask agents for an offer', async () => {
    const { onGo } = await draw({ listed: [] });
    await press(t('business.mandate.new'));
    expect(dialogs()[0].textContent).toContain(t('tower.pick.empty'));
    await press(t('business.mandate.guide.toTrade'));
    expect(onGo).toHaveBeenCalledWith('trade');
    await press(t('business.mandate.inviteAgent'));
    const sheet = dialogs().slice(-1)[0];
    expect(sheet.textContent).toContain(t('business.mandate.inviteAgent.lede'));
    expect(sheet.textContent).toContain(`${location.origin}/business/`);
  });

  it('says in the slide-up what the server refused, and keeps what was filled in', async () => {
    await draw({ answer: { error: { error: { code: 'VALIDATION_FAILED', message: 'The last valid day is not possible.' } } } });
    await press(t('business.mandate.new'));
    await tap(document.body.querySelector('.crow'));
    await press(t('business.mandate.choose'));
    await press(t('business.mandate.indirect'));
    await act(async () => void (dialogs()[0].querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    await press(t('business.mandate.sign'));
    expect(dialogs()[0].querySelector('[role="alert"]')).not.toBeNull();
    expect(button(t('business.mandate.indirect')).getAttribute('aria-pressed')).toBe('true');
  });

  it('tells whoever is no owner who signs, with the way to the owners', async () => {
    const { onGo } = await draw({ owner: false });
    expect(button(t('business.mandate.new'))).toBeUndefined();
    expect(host.textContent).toContain(t('business.mandate.noneOwner'));
    await press(t('business.mandate.learnMore'));
    await nextTo(4);
    expect(dialogs()[0].textContent).toContain(t('business.mandate.guide.notOwner'));
    await press(t('business.mandate.guide.toPeople'));
    expect(onGo).toHaveBeenCalledWith('people');
  });
});

describe('a clearing agent', () => {
  const LISTED = { listed: true, eligible: true, kinds: ['clearing_agent'], handle: 'bandari-clearing', country: 'KE' };

  it('asks its client with a link that opens the signing on it, from the panel and from the last step', async () => {
    await draw({ activities: ['clearing_agent'], listing: LISTED });
    // It holds authorisations and signs none: no button for that.
    expect(button(t('business.mandate.new'))).toBeUndefined();
    expect(host.textContent).toContain(t('business.mandate.noneAgent'));
    await press(t('business.mandate.learnMore'));
    await nextTo(4);
    expect(dialogs()[0].textContent).toContain(t('business.mandate.guide.ask1'));
    expect(dialogs()[0].textContent).not.toContain(t('business.mandate.guide.start1'));
    await press(t('business.mandate.askClient'));
    const sheet = dialogs().slice(-1)[0];
    expect(sheet.textContent).toContain(authoriseUrl('bandari-clearing'));
    expect(sheet.textContent).toContain(t('business.mandate.ask.lede'));
    expect(authoriseUrl('bandari-clearing', 'https://seebuyget.com')).toBe('https://seebuyget.com/business/?authorise=bandari-clearing');
  });

  it('that no client can choose yet reads why, with the way to its papers or its place in the directory', async () => {
    const { onGo } = await draw({ activities: ['clearing_agent'], listing: { ...LISTED, listed: false, eligible: false } });
    await press(t('business.mandate.askClient'));
    expect(dialogs()[0].textContent).toContain(t('directory.app.whyChecked'));
    expect(dialogs()[0].textContent).not.toContain('?authorise=');
    await press(t('business.invite.toPapers'));
    expect(onGo).toHaveBeenCalledWith('home');
    await draw({ activities: ['clearing_agent'], listing: { ...LISTED, listed: false } });
    await press(t('business.mandate.askClient'));
    expect(dialogs()[0].textContent).toContain(t('directory.app.whyOff'));
    expect(button(t('business.mandate.ask.toDirectory'))).toBeDefined();
  });

  it('that also imports has both ways in', async () => {
    await draw({ activities: ['clearing_agent', 'importer'], listing: LISTED });
    expect(button(t('business.mandate.new'))).toBeDefined();
    expect(button(t('business.mandate.askClient'))).toBeDefined();
    await press(t('business.mandate.learnMore'));
    await nextTo(4);
    expect(dialogs()[0].textContent).toContain(t('business.mandate.guide.asCompany'));
    expect(dialogs()[0].textContent).toContain(t('business.mandate.guide.asAgent'));
  });
});

describe('the agent’s link, opened by its client', () => {
  it('is read from the address, and taken out of it', () => {
    const at = authoriseUrl('bandari-clearing', 'https://seebuyget.com');
    expect(intentOf(at)).toEqual({ authorise: 'bandari-clearing' });
    expect(withoutIntent(at)).toBe('/business/');
    expect(intentOf('https://seebuyget.com/business/?authorise=<script>')).toBeNull();
  });

  it('opens the signing on that agent, with nothing to look for', async () => {
    await draw({ asked: { handle: 'Bandari-Clearing', seq: 1 } });
    expect(dialogs()).toHaveLength(1);
    expect(dialogs()[0].textContent).toContain(t('business.mandate.signTitle', { agent: 'Bandari Clearing' }));
  });

  it('says it where the agent is not in the list, where it has one already, and where the link is the reader’s own', async () => {
    await draw({ asked: { handle: 'nobody', seq: 1 } });
    expect(dialogs()).toHaveLength(0);
    expect(host.textContent).toContain(t('business.mandate.asked.notFound'));
    expect(button(t('business.mandate.new'))).toBeDefined();
    await draw({ asked: { handle: 'bandari-clearing', seq: 2 }, given: [signed({ state: 'in_force' })] });
    expect(dialogs()).toHaveLength(0);
    expect(host.querySelector('.cnote')?.textContent).toContain('AUT-001');
    await draw({ asked: { handle: 'bandari-clearing', seq: 3 }, activities: ['clearing_agent'], listing: { listed: true, eligible: true, kinds: ['clearing_agent'], handle: 'bandari-clearing', country: 'KE' } });
    expect(host.textContent).toContain(t('business.mandate.asked.own'));
  });

  it('shows whoever is no owner that only an owner signs', async () => {
    await draw({ owner: false, asked: { handle: 'bandari-clearing', seq: 1 } });
    expect(dialogs()[0].textContent).toContain(t('business.mandate.ownerOnly', { agent: 'Bandari Clearing' }));
  });
});
