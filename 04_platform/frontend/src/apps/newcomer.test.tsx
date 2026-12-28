// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentChildren } from 'preact';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../shared/i18n';
import './agent/english';
import './genesis/english';
import { tap, withText } from '../shared/taps';
import { saveDid as saveShop, saveEmail, shopVisitor } from './agent/api';
import { rememberKey, savePhone } from './genesis/api';
import { ShopDoor } from './agent/screens/ShopWelcome';
import { EMPTY_DIMS } from './genesis/logic';
import { SendScreen } from './genesis/screens/SendScreen';

/*
 * 2026-12-28 — WHO SCANNED THE POSTER. Its two codes open /send/ and /agent/. Held to here: somebody new reads what it is before anything is
 * asked of them, and somebody who was here before never meets it.
 */
let host: HTMLElement;
const Shop = () => <ShopDoor visitor={shopVisitor()} actions={{ readEmail: () => '' } as never} error={null} busy={false} />;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const mount = async (what: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(what, host));
  await settle();
};
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }));
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.unstubAllGlobals();
});

describe('the Shop app, opened by somebody new', () => {
  it('says what a shop earns and leads to the sign-up; the sign-in is one tap away, and Back returns', async () => {
    await mount(<Shop />);
    expect(host.querySelector('h1')?.textContent).toBe(t('agent.welcome.title'));
    expect(host.querySelector('#password')).toBeNull();
    expect(host.querySelector('a.btn--primary')?.getAttribute('href')).toContain('?join=pudo');
    await tap(withText(host, 'button', t('agent.welcome.signIn')));
    await settle();
    expect(host.querySelector('#password')).not.toBeNull();
    await act(async () => {
      history.back();
      await new Promise((done) => setTimeout(done, 50));
    });
    expect(host.querySelector('#password')).toBeNull();
  });

  it('opens on the sign-in where a shop signed in before', async () => {
    saveEmail('shop@example.com');
    await mount(<Shop />);
    expect(host.querySelector('#password')).not.toBeNull();
    localStorage.clear();
    expect(shopVisitor()).toBe(true);
    saveShop('did:shop:a');
    expect(shopVisitor()).toBe(false);
  });
});

describe('the Send app, opened by somebody new', () => {
  const send = (over: Record<string, unknown> = {}) =>
    mount(<SendScreen state={{ step: 'parcel', dims: { ...EMPTY_DIMS }, points: [{ did: 'a' }], pointsState: 'ready', identity: null, restoring: false, carried: { from: null, to: null }, ...over } as never} actions={{ loadPoints: () => undefined, setDims: () => undefined } as never} />);
  const said = () => host.textContent?.includes(t('send.welcome.title'));

  it('says what it is above the first step, with one h1, and its button puts them in the first box', async () => {
    await send();
    expect([...host.querySelectorAll('h1')].map((h) => h.textContent)).toEqual([t('send.welcome.title')]);
    await tap(withText(host, 'button', t('send.welcome.start')));
    expect(document.activeElement?.id).toBe('send-dim-l');
  });

  it('promises no price where no shop is open yet', async () => {
    await send({ points: [] });
    expect(said()).toBe(true);
    expect(host.textContent).not.toContain(t('send.welcome.start'));
  });

  it('stays away from who signed in, was here before, began a parcel or saw a price on the front page', async () => {
    const away = async (over: Record<string, unknown>) => {
      await send(over);
      expect(said()).toBe(false);
      expect(host.querySelector('h1')?.textContent).toBe(t('send.parcel.title'));
      await act(async () => render(null, host));
      host.remove();
    };
    await away({ identity: { personId: 'p' } });
    await away({ dims: { ...EMPTY_DIMS, l: '20' } });
    await away({ carried: { from: 'nairobi', to: 'kisumu' } });
    rememberKey('T-1');
    await away({});
    localStorage.clear();
    savePhone('+254700000001');
    await away({});
  });
});
