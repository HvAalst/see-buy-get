// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { ImportsScreen } from '../tower/screens/ImportsScreen';
import { DeskScreen } from './screens/DeskScreen';

/*
 * 2026-12-25 — WHAT MOVED WHEN IMPORTS AND EXPORTS BECAME ONE PAGE: "What you clear", an agent's own line in the public list, stands on
 * its Clearing desk now; and the console's own screen of an import is drawn for one import alone, with no list and no form around it.
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  window.scrollTo = vi.fn() as never;
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});
const pause = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
const press = async (words: string) => {
  const b = [...host.querySelectorAll('button')].filter((x) => (x.textContent ?? '').trim().startsWith(words)).slice(-1)[0];
  if (!b) throw new Error(`no button "${words}" in: ${host.textContent}`);
  await tap(b);
  await pause();
};

describe('“What you clear” on the Clearing desk', () => {
  type Answer = { data?: unknown; error: unknown };
  const makeClient = () => ({
    clearing: {
      desk: vi.fn(async (): Promise<Answer> => ({ data: { rows: [], yours: 0 }, error: null })),
      work: vi.fn(async (): Promise<Answer> => ({ data: { items: [] }, error: null })),
    },
    api: {
      clearanceRecord: vi.fn(async (): Promise<Answer> => ({ data: { record: { appointed: 0 }, handle: 'namanga', offer: { specialisms: ['sea_container'], places: ['Namanga', 'Mombasa'], words: 'Open day and night' } }, error: null })),
      setClearanceOffer: vi.fn(async (_entity: string, _body: unknown): Promise<Answer> => ({ data: {}, error: null })),
    },
  });
  const draw = async (client: ReturnType<typeof makeClient>, act_: boolean) => {
    await act(async () => render(<DeskScreen client={client as never} company={{ entityId: 'ent_agent', name: 'Amina Odhiambo', act: act_ }} onOpen={() => undefined} onGo={() => undefined} />, host));
    await pause();
  };

  it('opens as the public list has it, and is saved from there', async () => {
    const client = makeClient();
    await draw(client, true);
    await press(t('tower.imports.offerTitle'));
    // Each place it named is a line of its own, to be taken off again (2026-12-28); here in its own words, picked on no map.
    expect([...host.querySelectorAll('[role="dialog"] .cselect__chip bdi')].map((x) => x.textContent)).toEqual(['Namanga', 'Mombasa']);
    await press(t('tower.imports.offerSave'));
    expect(client.api.setClearanceOffer).toHaveBeenCalledWith('ent_agent', { specialisms: ['sea_container'], places: ['Namanga', 'Mombasa'], words: 'Open day and night', by: 'Amina Odhiambo' });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelector('[role="status"]')?.textContent).toContain(t('tower.imports.offerSaved'));
  });

  it('refused, stays open and says why in the sheet', async () => {
    const client = makeClient();
    client.api.setClearanceOffer.mockResolvedValue({ error: { code: 'VALIDATION_FAILED', status: 400, title: 'No', detail: 'Say one place at least.', retryable: false } });
    await draw(client, true);
    await press(t('tower.imports.offerTitle'));
    await press(t('tower.imports.offerSave'));
    expect(host.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain('Say one place at least.');
  });

  it('is not offered to whoever only reads', async () => {
    await draw(makeClient(), false);
    expect(host.textContent).not.toContain(t('tower.imports.offerTitle'));
  });
});

describe('one import on a page of its own', () => {
  it('reads that import, and neither the list nor the form of the console stands around it', async () => {
    const api = {
      imports: vi.fn(async () => ({ data: { items: [] }, error: null })),
      clearanceRecord: vi.fn(async () => ({ data: { record: { appointed: 0 } }, error: null })),
      countryCatalogue: vi.fn(async () => ({ data: { items: [{ code: 'KE', name: 'Kenya' }] }, error: null })),
      containerTypes: vi.fn(async () => ({ data: { items: [] }, error: null })),
      importDetail: vi.fn(async (_id: string) => ({ error: { code: 'NOT_FOUND', status: 404, title: 'Not found', detail: 'No such import.', retryable: false } })),
    };
    // One client for as long as somebody is signed in, as the app keeps it.
    const client = { api };
    const onChanged = vi.fn();
    await act(async () =>
      render(<ImportsScreen state={{ who: { mode: 'company', name: 'Amina Odhiambo', entityId: 'ent_kudu' } } as never} actions={{ client: () => client } as never} only={{ id: 'imp_1', onChanged }} />, host),
    );
    await pause();
    expect(api.importDetail).toHaveBeenCalledWith('imp_1');
    expect(api.imports).not.toHaveBeenCalled();
    // Read is not changed: the page around it is told after a write, and only then.
    expect(onChanged).not.toHaveBeenCalled();
    expect(host.textContent).toContain('No such import.');
    expect(host.textContent).not.toContain(t('tower.imports.offerTitle'));
    expect(host.querySelector('h1')).toBeNull();
  });
});
