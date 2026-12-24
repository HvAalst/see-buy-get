// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { contactHash } from '../../shared/guide/ask';
import { tap, withText } from '../../shared/taps';
import { ContactScreen } from './screens/ContactScreen';

/*
 * 2026-12-24 — A QUESTION OUR PAGES DID NOT ANSWER COMES WITH ITS READER to "Write to us": behind the #, which no server is sent, and in the
 * message field already, so nobody types it twice.
 */
describe('writing to us with a question the help did not answer', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    globalThis.location.hash = '';
  });
  const message = async () => {
    await act(async () => render(<ContactScreen />, host));
    await tap(withText(host, 'button', t('help.contact.topic.other')));
    return host.querySelector<HTMLTextAreaElement>('#contact-message')!.value;
  };

  it('has it in the message field', async () => {
    globalThis.location.hash = contactHash('Do you carry horses & carts?');
    expect(await message()).toBe('Do you carry horses & carts?');
  });
  it('and an empty field without one', async () => {
    globalThis.location.hash = '#somewhere';
    expect(await message()).toBe('');
  });
});
