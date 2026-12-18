// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from './i18n';
import { tap, withText } from './taps';
import { RecordDeclarationCard } from './RecordDeclarationCard';
import type { RecordOwner } from './recordDeclaration';

/*
 * 2026-12-16 — THE DECLARATION THE COUNTRY NOW ASKS, on a shop's or a hub's home (RecordDeclarationCard.tsx): shown only while it is
 * missing, one tick then one tap, sent to the owner's own door; gone once declared.
 */
let missing = true;
// 2026-12-18 (L95) — asked again after the country's months, and no new work meanwhile.
let extra: Record<string, unknown> = {};
const calls: Array<{ method: string; path: string; body?: unknown }> = [];
const sbg = {
  request: async (fn: (c: unknown) => unknown) =>
    fn({
      GET: async (path: string) => (calls.push({ method: 'GET', path }), { data: { missing, ...extra } }),
      POST: async (path: string, init: { body?: unknown }) => {
        calls.push({ method: 'POST', path, body: init.body });
        missing = false;
        return { data: { missing } };
      },
    }),
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
let root: HTMLDivElement;
const draw = async (who: RecordOwner) => {
  root = document.createElement('div');
  document.body.appendChild(root);
  await act(async () => render(<RecordDeclarationCard sbg={sbg as never} who={who} />, root));
  await settle();
};
afterEach(() => {
  render(null, root);
  root.remove();
  calls.length = 0;
});

describe('the declaration the country now asks', () => {
  it('2026-12-18 (L95) — asked again, and no new work until it is sent: the card says both', async () => {
    missing = true;
    extra = { again: true, holds: true };
    await draw({ kind: 'shop', did: 'did:glos:shop1' });
    expect(root.textContent).toContain(t('common.recordDeclaration.again'));
    expect(root.textContent).toContain(t('common.recordDeclaration.held'));
    expect(root.textContent).not.toContain(t('common.recordDeclaration.goesOn'));
    extra = {};
  });

  it('nothing missing: nothing shown', async () => {
    missing = false;
    await draw({ kind: 'hub', id: 'mdp_1' });
    expect(calls).toEqual([{ method: 'GET', path: '/v1/sbg/mdps/mdp_1/record-declaration' }]);
    expect(root.textContent).toBe('');
  });

  it('missing: one tick, then one tap, sent to the shop’s own door — and thanked', async () => {
    missing = true;
    await draw({ kind: 'shop', did: 'did:glos:shop1' });
    expect(root.textContent).toContain(t('common.recordDeclaration.title'));
    expect(root.textContent).toContain(t('common.recordDeclaration.goesOn'));
    const send = withText(root, 'button', t('common.recordDeclaration.send')) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect(root.textContent).toContain(t('common.recordDeclaration.tick'));
    await tap(root.querySelector('.checkgate__item'));
    expect((withText(root, 'button', t('common.recordDeclaration.send')) as HTMLButtonElement).disabled).toBe(false);
    await tap(withText(root, 'button', t('common.recordDeclaration.send')));
    await settle();
    expect(calls[calls.length - 1]).toEqual({ method: 'POST', path: `/v1/sbg/agents/${encodeURIComponent('did:glos:shop1')}/record-declaration`, body: { declare: true } });
    expect(root.textContent).toContain(t('common.recordDeclaration.thanks'));
  });
});
