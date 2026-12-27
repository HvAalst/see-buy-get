// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { pastLink, tap, withText } from '../taps';
import { PastLink } from './PastLink';

/*
 * 2026-12-27 — WHAT IS OVER, BEHIND A LINK (the owner: "Make it a link and a slide up sheet to keep the page navigation clean").
 * Held to here: the link says how many; nothing behind it is drawn before it is opened; a link that would open on nothing is not
 * there; what is in it can close it; and a notice that names something in it opens it, once.
 */
describe('the link to what is over', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const sheet = () => host.querySelector('[role="dialog"]');

  it('says its name and how many, draws nothing before the tap, opens under the same name, and closes', async () => {
    let drawn = 0;
    const Inside = () => {
      drawn += 1;
      return <p>Counter, taken off</p>;
    };
    await act(async () => render(<PastLink title="Taken off" count={3}><Inside /></PastLink>, host));
    expect(host.textContent).toBe('Taken off (3)');
    expect(pastLink(host, 'Taken off')?.querySelectorAll('svg')).toHaveLength(1);
    expect(drawn).toBe(0);
    await tap(pastLink(host, 'Taken off'));
    expect(sheet()?.textContent).toContain('Taken off');
    expect(sheet()?.textContent).toContain('Counter, taken off');
    await tap(withText(sheet()!, 'button', t('common.done')));
    expect(sheet()).toBeNull();
  });

  it('is not there when there is nothing behind it; without a number it says its name alone', async () => {
    await act(async () => render(<PastLink title="Taken off" count={0}>nothing</PastLink>, host));
    expect(host.textContent).toBe('');
    await act(async () => render(<PastLink title="Last week">seven days</PastLink>, host));
    expect(host.textContent).toBe('Last week');
  });

  it('in the console’s dress it is one of the console’s links, and opens the same sheet', async () => {
    await act(async () => render(<PastLink look="console" title="Earlier" count={2}>older</PastLink>, host));
    expect(pastLink(host, 'Earlier')?.className).toBe('cbtn cbtn--ghost cbtn--sm');
    await tap(pastLink(host, 'Earlier'));
    expect(sheet()?.textContent).toContain('older');
  });

  it('a row in it closes it before it opens its own', async () => {
    const opened: string[] = [];
    await act(async () =>
      render(
        <PastLink title="Over" count={1}>
          {(close) => (
            <button type="button" onClick={() => (close(), opened.push('SB-1'))}>
              SB-1
            </button>
          )}
        </PastLink>,
        host,
      ),
    );
    await tap(pastLink(host, 'Over'));
    await tap(withText(host, 'button', 'SB-1'));
    expect(opened).toEqual(['SB-1']);
    expect(sheet()).toBeNull();
  });

  it('asked for something in it, it opens by itself, and stays closed once closed', async () => {
    const show = (asked: string | null) => act(async () => render(<PastLink title="Over" count={1} asked={asked}>SB-1</PastLink>, host));
    await show(null);
    expect(sheet()).toBeNull();
    await show('SB-1');
    expect(sheet()?.textContent).toContain('SB-1');
    await tap(withText(sheet()!, 'button', t('common.done')));
    await show('SB-1');
    expect(sheet()).toBeNull();
  });
});
