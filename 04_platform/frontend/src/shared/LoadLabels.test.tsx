// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../lib/sbg';
import { t } from './i18n';
import { withText } from './taps';
import { LoadLabels } from './LoadLabels';

/*
 * 2026-12-22 — OUR LABEL ON EACH PACKAGE OF A LOAD, switched on by the sender (the owner: "I would like to toggle; create a label
 * for this load"). Held to here: a tick asks the server and shows at once, with the labels to print; a refusal puts it back and is
 * said; once the goods are taken over there is nothing to switch, only the word that they are on; and nothing at all where there
 * never were any.
 */
describe('a load’s labels', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const mount = async (over: { labelled?: boolean; open?: boolean; look?: 'app' | 'console' } = {}, answer: { data?: unknown; error?: unknown } = { data: { labelled: true } }) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const POST = vi.fn(async () => answer);
    const sbg = { request: (run: (c: unknown) => unknown) => run({ POST, GET: vi.fn(async () => ({ data: '<p>labels</p>' })) }) } as unknown as SbgClient;
    const onChanged = vi.fn();
    const draw = (now: typeof over) => act(async () => render(<LoadLabels sbg={sbg} freightId="fr_1" code="FRT-010" onChanged={onChanged} {...now} />, host));
    await draw(over);
    return { POST, onChanged, draw };
  };
  const box = () => host.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
  const tick = async (on: boolean) => {
    await act(async () => {
      box()!.checked = on;
      box()!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
  };
  const printing = () => withText(host, 'button, a', t('loadLabels.print'));

  it('a tick asks the server, and the labels to print come with it', async () => {
    const { POST, onChanged } = await mount({ open: true });
    expect(box()?.checked).toBe(false);
    expect(host.textContent).toContain(t('loadLabels.offHint'));
    expect(printing()).toBeUndefined();
    await tick(true);
    expect(POST).toHaveBeenCalledWith('/v1/sbg/dispatch/freight/{id}/labels', { params: { path: { id: 'fr_1' } }, body: { on: true } });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(box()?.checked).toBe(true);
    expect(host.textContent).toContain(t('loadLabels.onHint'));
    expect(printing()).toBeTruthy();
  });

  it('refused: back as it was, and why', async () => {
    const { onChanged } = await mount({ open: true }, { error: { status: 400, detail: 'The goods were taken over.' } });
    await tick(true);
    expect(box()?.checked).toBe(false);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('taken over');
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('once taken over: nothing to switch, the labels still to print; where there were none, nothing at all', async () => {
    const { draw } = await mount({ labelled: true, open: false });
    expect(box()).toBeNull();
    expect(host.textContent).toContain(t('loadLabels.carried'));
    expect(printing()).toBeTruthy();
    await draw({ labelled: false, open: false });
    expect(host.textContent).toBe('');
  });

  it('what the list says later wins over the tick: switched off on another phone', async () => {
    const { draw } = await mount({ open: true });
    await tick(true);
    await draw({ open: true, labelled: true });
    expect(box()?.checked).toBe(true);
    await draw({ open: true, labelled: false });
    expect(box()?.checked).toBe(false);
  });
});
