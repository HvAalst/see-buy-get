// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, type VNode } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import type { ScannerProps } from '../ui/Scanner';
import type { ProofAnswer } from '../../lib/sbg/personas/archive';
import { DocumentLinkPage } from './DocumentLinkPage';
import { fingerprintIn } from './fingerprint';
import { NoteCheck } from './NoteCheck';

/*
 * 2026-12-10 — "CHECK A CONSIGNMENT NOTE" WITHOUT TYPING (the owner: typing 64 characters "is 64 rooms for error"). The
 * printed note carries a code with the check link; the link lands on the answer, the camera reads the code here, a
 * pasted link or line is read for its fingerprint, and a shared document's page checks its own copy. Typing still works.
 */

/** What the camera reads off a code: the test hands it over the way the real reader would, through onResult. */
let cameraReads = '';
vi.mock('../ui/Scanner', () => ({
  Scanner: (p: ScannerProps) =>
    p.open ? (
      <button
        type="button"
        class="fake-camera"
        onClick={() => {
          p.onResult(cameraReads);
          p.onClose();
        }}
      />
    ) : null,
}));

const SHA = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
const LINK = `https://seebuyget.com/?note=${SHA}`;
const IN_FOURS = SHA.match(/.{4}/g)!.join(' ');
const GENUINE: ProofAnswer = { known: true, says: 'This is copy 2 of consignment note CMR-FRT-010.' };

describe('a fingerprint, out of whatever somebody holds', () => {
  it('takes the bare 64, in capitals or not, in the printed groups of four, out of the link and out of a line of text', () => {
    expect(fingerprintIn(SHA)).toBe(SHA);
    expect(fingerprintIn(SHA.toUpperCase())).toBe(SHA);
    expect(fingerprintIn(IN_FOURS)).toBe(SHA);
    expect(fingerprintIn(`  ${IN_FOURS.toUpperCase()}\n`)).toBe(SHA);
    expect(fingerprintIn(LINK)).toBe(SHA);
    expect(fingerprintIn(`${LINK}&lang=sw`)).toBe(SHA);
    expect(fingerprintIn(`Check this copy: ${LINK}`)).toBe(SHA);
    // A word that ends in letters a fingerprint uses, right before it, is not part of it.
    expect(fingerprintIn(`The code ${IN_FOURS} on the note`)).toBe(SHA);
    expect(fingerprintIn(`CMR-FRT-010\n${IN_FOURS}\nCheck this copy`)).toBe(SHA);
  });

  it('takes only a whole one: a character too many or too few is not a fingerprint, and nothing is cut to fit', () => {
    expect(fingerprintIn(`${SHA}0`)).toBeNull();
    expect(fingerprintIn(`0${SHA}`)).toBeNull();
    expect(fingerprintIn(SHA.slice(1))).toBeNull();
    expect(fingerprintIn(`${IN_FOURS}0`)).toBeNull();
    expect(fingerprintIn('https://seebuyget.com/?note=ab12')).toBeNull();
    expect(fingerprintIn('')).toBeNull();
    expect(fingerprintIn(undefined)).toBeNull();
    expect(fingerprintIn(SHA.replace('9', 'g'))).toBeNull();
  });
});

describe('the check, on a page', () => {
  let host: HTMLElement;
  const mount = async (node: VNode) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(node, host);
    });
    await settle();
  };
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        await new Promise((done) => setTimeout(done, 5));
      });
    }
  };
  const field = () => document.querySelector<HTMLInputElement>('#verify-fp')!;
  const text = () => document.body.textContent ?? '';
  const restore: Array<() => void> = [];
  const withCamera = (has: boolean) => {
    const before = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: has ? { getUserMedia: () => Promise.reject(new Error('not here')) } : undefined });
    restore.push(() => (before ? Object.defineProperty(navigator, 'mediaDevices', before) : delete (navigator as { mediaDevices?: unknown }).mediaDevices));
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    restore.splice(0).forEach((undo) => undo());
    cameraReads = '';
  });

  it('a link with the fingerprint in it lands on the answer: nothing to press', async () => {
    const check = vi.fn(async () => GENUINE);
    await mount(<NoteCheck check={check} initial={SHA} bare />);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith(SHA);
    expect(text()).toContain(t('verify.genuine'));
    expect(text()).toContain(GENUINE.says);
  });

  it('a link with something else in it asks nothing, and says what a fingerprint is', async () => {
    const check = vi.fn(async () => GENUINE);
    await mount(<NoteCheck check={check} initial="ab12" bare />);
    expect(check).not.toHaveBeenCalled();
    expect(field().value).toBe('ab12');
    expect(text()).toContain(t('verify.notAFingerprint'));
  });

  it('a pasted link, or a line with the fingerprint in it, is checked at once', async () => {
    const check = vi.fn(async () => GENUINE);
    await mount(<NoteCheck check={check} />);
    expect(text()).toContain(t('verify.pasteHint'));
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => `Check this copy: ${LINK}` } });
    await act(async () => {
      field().dispatchEvent(paste);
    });
    await settle();
    expect(paste.defaultPrevented).toBe(true);
    expect(check).toHaveBeenCalledWith(SHA);
    expect(field().value).toBe(SHA);
    expect(text()).toContain(t('verify.genuine'));
  });

  it('typing still works as it did: the printed groups, then the button', async () => {
    const check = vi.fn(async () => ({ known: false, says: 'We have no record of this.' }));
    await mount(<NoteCheck check={check} bare />);
    const button = () => withText(document, 'button', t('verify.check')) as HTMLButtonElement;
    expect(button().disabled).toBe(true);
    await act(async () => {
      field().value = IN_FOURS.toUpperCase();
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(check).not.toHaveBeenCalled();
    expect(button().disabled).toBe(false);
    await tap(button());
    await settle();
    expect(check).toHaveBeenCalledWith(SHA);
    expect(text()).toContain(t('verify.unknown'));
  });

  it('the code scanned here is checked at once', async () => {
    withCamera(true);
    const check = vi.fn(async () => GENUINE);
    await mount(<NoteCheck check={check} bare />);
    expect(document.querySelector('.fake-camera')).toBeNull();
    await tap(withText(document, 'button', t('verify.scan')));
    await settle();
    cameraReads = LINK;
    await tap(document.querySelector('.fake-camera'));
    await settle();
    expect(check).toHaveBeenCalledWith(SHA);
    expect(field().value).toBe(SHA);
    expect(text()).toContain(t('verify.genuine'));
    expect(document.querySelector('.fake-camera')).toBeNull();
  });

  it('a code that is not the one at the foot of the note is said, and nothing is asked', async () => {
    withCamera(true);
    const check = vi.fn(async () => GENUINE);
    await mount(<NoteCheck check={check} bare />);
    await tap(withText(document, 'button', t('verify.scan')));
    await settle();
    cameraReads = 'https://seebuyget.com/send?track=T-1234';
    await tap(document.querySelector('.fake-camera'));
    await settle();
    expect(check).not.toHaveBeenCalled();
    expect(text()).toContain(t('verify.notACheckCode'));
    expect(field()).not.toBeNull();
  });

  it('with no camera to be had, it says so in words and the field stays', async () => {
    withCamera(false);
    const check = vi.fn(async () => GENUINE);
    await mount(<NoteCheck check={check} bare />);
    await tap(withText(document, 'button', t('verify.scan')));
    await settle();
    expect(text()).toContain(t('verify.noCamera'));
    expect(document.querySelector('.fake-camera')).toBeNull();
    expect(field()).not.toBeNull();
  });

  it('fetches the camera only when it is asked for: the page itself carries none of it', () => {
    const src = readFileSync('src/shared/archive/NoteCheck.tsx', 'utf8');
    expect(src).toMatch(/await import\('\.\.\/ui\/Scanner'\)/);
    expect(src).not.toMatch(/^import \{[^}]*\} from '\.\.\/ui\/Scanner'/m);
    expect(src).not.toMatch(/^import \{[^}]*\bScan(ner|Field)\b[^}]*\} from '\.\.\/ui'/m);
  });

  it('a shared document’s page checks its own copy, by its fingerprint', async () => {
    const onVerify = vi.fn();
    const look = vi.fn(async () => ({ view: { state: 'ready' as const, expiresAt: '2026-12-31T00:00:00.000Z', number: 'CMR-FRT-010', sha256: SHA } }));
    await mount(<DocumentLinkPage linkKey={'A'.repeat(43)} look={look} take={async () => null} onVerify={onVerify} />);
    await tap(withText(document, 'button', t('doclink.verifyThis')));
    expect(onVerify).toHaveBeenCalledWith(SHA);
  });
});
