// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../lib/sbg';
import { t } from './i18n';
import { withText } from './taps';
import { LoadLabels, type Marking } from './LoadLabels';

/*
 * HOW THE PACKAGES OF A LOAD ARE TOLD APART. 2026-12-22, our label on each (the owner: "I would like to toggle; create a label for this
 * load"); 2026-12-24, one of three ways (the owner: "Common is to write the receiver name on the packages or more advanced that companies
 * put their packing list or even a label per pallet/cage/stack"). Held to here: a choice asks the server and shows at once, our label with
 * the labels to print; a refusal puts it back and is said; the receiver's name is offered only where the load names one; once the goods
 * are taken over there is nothing to choose, only what each package carries; and nothing at all where nobody chose.
 */
describe('how a load’s packages are told apart', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const mount = async (over: { labelled?: boolean; marking?: Marking; receiver?: string; open?: boolean; look?: 'app' | 'console' } = {}, answer: { data?: unknown; error?: unknown } = { data: { labelled: true } }) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const POST = vi.fn(async () => answer);
    const sbg = { request: (run: (c: unknown) => unknown) => run({ POST, GET: vi.fn(async () => ({ data: '<p>labels</p>' })) }) } as unknown as SbgClient;
    const onChanged = vi.fn();
    const draw = (now: typeof over) => act(async () => render(<LoadLabels sbg={sbg} freightId="fr_1" code="FRT-010" onChanged={onChanged} {...now} />, host));
    await draw(over);
    return { POST, onChanged, draw };
  };
  const ways = () => [...host.querySelectorAll('label')].map((l) => l.textContent);
  const box = (words: string) => withText(host, 'label', words)?.querySelector('input') as HTMLInputElement | undefined;
  const chosen = () => host.querySelector('input:checked')?.closest('label')?.textContent;
  const choose = async (words: string) => {
    await act(async () => {
      box(words)!.checked = true;
      box(words)!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
  };
  const printing = () => withText(host, 'button, a', t('loadLabels.print'));

  it('our label asks the server, and the labels to print come with it', async () => {
    const { POST, onChanged } = await mount({ open: true });
    expect(chosen()).toBe(t('loadLabels.none'));
    expect(host.textContent).toContain(t('loadLabels.offHint'));
    expect(printing()).toBeUndefined();
    await choose(t('loadLabels.toggle'));
    expect(POST).toHaveBeenCalledWith('/v1/sbg/dispatch/freight/{id}/labels', { params: { path: { id: 'fr_1' } }, body: { on: true, how: 'labels' } });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(chosen()).toBe(t('loadLabels.toggle'));
    expect(host.textContent).toContain(t('loadLabels.onHint'));
    expect(printing()).toBeTruthy();
  });

  it('the receiver’s name is offered only where the load names one, with nothing of ours to print', async () => {
    const { POST, draw } = await mount({ open: true });
    expect(ways()).toEqual([t('loadLabels.toggle'), t('loadLabels.own'), t('loadLabels.none')]);
    await draw({ open: true, receiver: 'Achieng Otieno' });
    const named = t('loadLabels.name', { name: 'Achieng Otieno' });
    expect(named).toContain('Achieng Otieno');
    expect(ways()).toContain(named);
    await choose(named);
    expect(POST).toHaveBeenCalledWith('/v1/sbg/dispatch/freight/{id}/labels', { params: { path: { id: 'fr_1' } }, body: { on: true, how: 'name' } });
    expect(host.textContent).toContain(t('loadLabels.nameHint'));
    expect(printing()).toBeUndefined();
  });

  it('back to none is said to the server as none', async () => {
    const { POST } = await mount({ open: true, marking: 'own' });
    expect(chosen()).toBe(t('loadLabels.own'));
    expect(host.textContent).toContain(t('loadLabels.ownHint'));
    await choose(t('loadLabels.none'));
    expect(POST).toHaveBeenCalledWith('/v1/sbg/dispatch/freight/{id}/labels', { params: { path: { id: 'fr_1' } }, body: { on: false } });
  });

  it('refused: back as it was, and why', async () => {
    const { onChanged } = await mount({ open: true }, { error: { status: 400, detail: 'The goods were taken over.' } });
    await choose(t('loadLabels.toggle'));
    expect(chosen()).toBe(t('loadLabels.none'));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('taken over');
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('once taken over: nothing to choose, only what each package carries; where nobody chose, nothing at all', async () => {
    const { draw } = await mount({ labelled: true, open: false });
    expect(host.querySelector('input')).toBeNull();
    expect(host.textContent).toContain(t('loadLabels.carried'));
    expect(printing()).toBeTruthy();
    await draw({ marking: 'name', receiver: 'Achieng Otieno', open: false });
    expect(host.textContent).toBe(t('loadLabels.carriedName'));
    await draw({ marking: 'own', open: false });
    expect(host.textContent).toBe(t('loadLabels.carriedOwn'));
    await draw({ open: false });
    expect(host.textContent).toBe('');
  });

  it('what the list says later wins over the choice: changed on another phone', async () => {
    const { draw } = await mount({ open: true });
    await choose(t('loadLabels.toggle'));
    await draw({ open: true, labelled: true, marking: 'labels' });
    expect(chosen()).toBe(t('loadLabels.toggle'));
    await draw({ open: true, marking: 'own' });
    expect(chosen()).toBe(t('loadLabels.own'));
    await draw({ open: true });
    expect(chosen()).toBe(t('loadLabels.none'));
  });
});
