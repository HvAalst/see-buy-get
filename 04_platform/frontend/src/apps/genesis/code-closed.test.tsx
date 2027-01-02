// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { CodeClosed } from './screens/CodeClosed';

/*
 * 2027-01-02 — A CODE CLOSED BY TOO MANY WRONG ONES, in the Send app: it is said where the code would be, and a new one is a tap away. The dead
 * code was shown there as if it worked, and only one of us could give another.
 */
describe('a code that was closed at the counter', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (sent: boolean, take: () => Promise<string | null>) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<CodeClosed sent={sent} take={take} />, host));
  };

  it('says that it is closed, to whoever it is for and to whoever sent it, and asks for a new one in one tap', async () => {
    const take = vi.fn(async () => null);
    await mount(false, take);
    expect(host.textContent).toContain(t('send.parcels.codeClosed.title'));
    expect(host.textContent).toContain(t('send.parcels.codeClosed.received'));
    await tap(withText(host, 'button', t('send.parcels.codeClosed.get')));
    expect(take).toHaveBeenCalledTimes(1);
    await act(async () => render(<CodeClosed sent take={take} />, host));
    expect(host.textContent).toContain(t('send.parcels.codeClosed.sent'));
  });

  it('a refusal stands beside the button, and it can be asked again', async () => {
    await mount(false, async () => 'It is no longer waiting at a shop.');
    await tap(withText(host, 'button', t('send.parcels.codeClosed.get')));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    expect(host.textContent).toContain('It is no longer waiting at a shop.');
    expect((withText(host, 'button', t('send.parcels.codeClosed.get')) as HTMLButtonElement).disabled).toBe(false);
  });

  it('stands in the person’s own parcel, in place of a code that no longer works', () => {
    expect(readFileSync('src/apps/genesis/screens/MyParcelsScreen.tsx', 'utf8')).toMatch(/\{parcel\.codeClosed \? <CodeClosed/);
  });
});
