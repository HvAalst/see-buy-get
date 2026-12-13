// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from '../i18n';
import { FORBIDDEN_GOODS, ForbiddenGoods } from './ForbiddenGoods';

/*
 * 2026-12-13 — GOODS WE NEVER CARRY (backend forbidden-goods.ts). One list, shown where a person makes a parcel: the sender
 * ticks it in the Send app; at a walk-up the counter asks the sender and ticks that they said so. The server refuses either
 * unsaid, so both apps send it, and neither sends without it.
 */
describe('the goods we never carry', () => {
  it('lists every kind, and asks the sender in their own words', () => {
    const html = renderToString(<ForbiddenGoods said={false} onChange={() => undefined} />);
    for (const key of FORBIDDEN_GOODS) expect(html).toContain(t(key).replace(/&/g, '&amp;'));
    expect(html).toContain(t('common.forbidden.none'));
    expect(html).not.toContain(t('common.forbidden.asked'));
  });

  it('at a counter, says the counter asked', () => {
    const html = renderToString(<ForbiddenGoods asker="counter" said={false} onChange={() => undefined} />);
    expect(html).toContain(t('common.forbidden.asked'));
  });

  it('is asked in the Send app’s booking and at the counter’s walk-up, and both send the word', () => {
    const send = readFileSync('src/apps/genesis/screens/SendScreen.tsx', 'utf8');
    expect(send).toContain('<ForbiddenGoods said={state.nothingForbidden}');
    expect(readFileSync('src/apps/genesis/useSendApp.ts', 'utf8')).toContain('nothingForbidden: stateRef.current.nothingForbidden');
    const counter = readFileSync('src/apps/agent/screens/AcceptScreen.tsx', 'utf8');
    expect(counter).toContain('<ForbiddenGoods asker="counter" said={f.nothingForbidden}');
    expect(readFileSync('src/apps/agent/useAgentApp.ts', 'utf8')).toContain('nothingForbidden: f.nothingForbidden,');
  });
});

describe('the tick, tapped', () => {
  it('tells the screen it was said, and taken back', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const onChange = vi.fn();
    const show = (said: boolean) => act(() => render(<ForbiddenGoods said={said} onChange={onChange} />, host));
    const tick = () => host.querySelector<HTMLButtonElement>('[role="checkbox"]')!;
    await show(false);
    expect(tick().getAttribute('aria-checked')).toBe('false');
    await act(async () => tick().click());
    expect(onChange).toHaveBeenLastCalledWith(true);
    await show(true);
    expect(tick().getAttribute('aria-checked')).toBe('true');
    await act(async () => tick().click());
    expect(onChange).toHaveBeenLastCalledWith(false);
    render(null, host);
    host.remove();
  });
});
