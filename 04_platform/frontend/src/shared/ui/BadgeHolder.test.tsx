// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { ARTICLE_SPECS } from '../guide/articles';
import { t } from '../i18n';
import { enHelpApp } from '../i18n/catalogs/en.help-app';
import { setNoBsn } from '../idNumbers';
import { BADGE_READ_WAIT_MS, BadgeHolder, passWhole, type BadgeHolderShown, type BadgeIdCheck, type BadgeRead } from './BadgeHolder';

/*
 * 2026-12-04 — WHO A BADGE IS, under the field a counter scans it into, run on a page with a stand-in clock (the owner: "go
 * ahead with your suggestions"): read once a whole pass is in the field — its QR code, or the badge with six digits — and
 * not before; the driver's photo, name and plate; the server's words for a wrong code; no signal said, and asked again
 * when it comes back; an answer about a pass no longer in the field never shown.
 */
const PASS = 'DRV-7CFC59B2-482913';
const QR = `${PASS}:23456789ABCDEFGHJKMNPQRS`;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const amos = (more: Partial<BadgeHolderShown> = {}): BadgeHolderShown => ({ badgeId: 'DRV-7CFC59B2', name: 'Amos Kiprotich', plate: 'KMEA 123B', photo: PNG, ...more });
const ok = (who: BadgeHolderShown) => ({ data: who, error: null });
const err = (code: string, status: number, detail = ''): { data: null; error: SbgError } => ({ data: null, error: { code, status, title: code, detail, retryable: status === 0 } });

describe('which passes are whole enough to ask about', () => {
  it('takes the QR code off the driver’s phone and a badge with six digits — never a badge alone or digits still being typed', () => {
    expect(passWhole(PASS)).toBe(true);
    expect(passWhole(PASS.toLowerCase())).toBe(true);
    expect(passWhole(QR)).toBe(true);
    expect(passWhole(`sbg:badge:${QR}`)).toBe(true);
    expect(passWhole('DRV-7CFC59B2')).toBe(false);
    expect(passWhole('DRV-7CFC59B2-48291')).toBe(false);
    expect(passWhole('DRV-7CFC59B2-4829135')).toBe(false);
    expect(passWhole('BADGE-1A2B3C4D')).toBe(false);
    expect(passWhole('')).toBe(false);
    expect(passWhole(undefined)).toBe(false);
  });
});

describe('who a badge is, on a page', () => {
  let host: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.useRealTimers();
  });
  const show = async (shown: string, read: BadgeRead) => {
    await act(async () => {
      render(<BadgeHolder shown={shown} read={read} />, host);
    });
  };
  const wait = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };
  const text = () => host.textContent ?? '';

  it('reads a whole pass once the typing stops, and shows the photo, the name and the plate with the question to ask', async () => {
    const read = vi.fn<BadgeRead>(async () => ok(amos()));
    // Typed digit by digit: nothing is asked until six are there and the typing has stopped.
    for (const shown of ['DRV-7CFC59B2', 'DRV-7CFC59B2-4829', 'DRV-7CFC59B2-48291']) await show(shown, read);
    await wait(BADGE_READ_WAIT_MS * 2);
    expect(read).not.toHaveBeenCalled();
    expect(host.innerHTML).toBe('');
    await show(PASS, read);
    await wait(BADGE_READ_WAIT_MS - 100);
    expect(read).not.toHaveBeenCalled();
    await wait(200);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(PASS);
    const img = host.querySelector<HTMLImageElement>('.badgeholder img');
    expect(img?.getAttribute('src')).toBe(PNG);
    expect(img?.getAttribute('alt')).toBe(t('common.badgeHolder.photoAlt', { name: 'Amos Kiprotich' }));
    expect(text()).toContain('Amos Kiprotich');
    expect(text()).toContain(t('common.badgeHolder.vehicle', { plate: 'KMEA 123B' }));
    expect(text()).toContain(t('common.badgeHolder.check'));
    expect(text()).not.toContain(t('common.badgeHolder.noPhoto'));
    // A seventh digit: no whole pass any more, nothing shown.
    await show(`${PASS}7`, read);
    expect(host.querySelector('.badgeholder')).toBeNull();
  });

  it('says so in words when no badge photo was added, and says a bus driver on the route’s list as such', async () => {
    await show(QR, async () => ok(amos({ photo: undefined })));
    await wait(BADGE_READ_WAIT_MS);
    expect(host.querySelector('.badgeholder img')).toBeNull();
    expect(text()).toContain(t('common.badgeHolder.noPhoto'));
    await show(`${PASS.slice(0, -1)}4`, async () => ok({ badgeId: 'BUS-1', name: 'Bus Read', corridor: true }));
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).toContain(t('common.badgeHolder.corridor'));
    expect(text()).not.toContain(t('common.badgeHolder.noPhoto'));
    // A picture that is no picture carried in the answer is not shown.
    await show(`${PASS.slice(0, -1)}5`, async () => ok(amos({ photo: 'https://elsewhere.example/face.png' })));
    await wait(BADGE_READ_WAIT_MS);
    expect(host.querySelector('.badgeholder img')).toBeNull();
  });

  it('says a wrong code in the server’s words, before anything is handed', async () => {
    const said = 'That is not the code on the driver’s phone.';
    await show(PASS, async () => err('DRIVER_PASS_WRONG', 403, said));
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).toContain(said);
    expect(host.querySelector('.badgeholder')).toBeNull();
  });

  it('says there is no signal, and asks again when it comes back', async () => {
    let signal = false;
    const read = vi.fn<BadgeRead>(async () => (signal ? ok(amos()) : err('NETWORK', 0)));
    await show(PASS, read);
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).toContain(t('common.badgeHolder.noSignal'));
    signal = true;
    await act(async () => {
      globalThis.dispatchEvent(new Event('online'));
    });
    await wait(0);
    expect(read).toHaveBeenCalledTimes(2);
    expect(text()).toContain('Amos Kiprotich');
    expect(text()).not.toContain(t('common.badgeHolder.noSignal'));
    // Shown: signal coming back again asks nothing more.
    await act(async () => {
      globalThis.dispatchEvent(new Event('online'));
    });
    await wait(0);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('shows nothing for a busy door: the hand-over says its own answer', async () => {
    await show(PASS, async () => err('RATE_LIMITED', 429, 'Too many tries.'));
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).not.toContain('Too many tries.');
    expect(text()).not.toContain(t('common.badgeHolder.noSignal'));
  });

  it('never shows an answer about a pass no longer in the field', async () => {
    let answer: (v: { data: unknown; error: SbgError | null }) => void = () => undefined;
    const slow = vi.fn<BadgeRead>(() => new Promise((resolve) => (answer = resolve)));
    await show(PASS, slow);
    await wait(BADGE_READ_WAIT_MS);
    expect(slow).toHaveBeenCalledTimes(1);
    expect(text()).toContain(t('common.badgeHolder.reading'));
    // The field moves on to another driver's pass before the first answer comes.
    const other = vi.fn<BadgeRead>(async () => ok(amos({ name: 'Wanjiru Njeri', photo: undefined })));
    await show('DRV-11AA22BB-135790', other);
    await act(async () => answer(ok(amos())));
    // The first answer comes while the second pass waits to be read: it is not shown, not even for a moment (the page drawn
    // again, the second pass's wait not yet run out).
    await wait(0);
    expect(slow).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(text()).not.toContain('Amos Kiprotich');
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).toContain('Wanjiru Njeri');
    expect(text()).not.toContain('Amos Kiprotich');
  });
});

/*
 * 2026-12-06 — THE NUMBER ON THE DRIVER'S CARD, WHERE NO BADGE PHOTO IS SHOWN (the owner: "we can ask the number on the id
 * document for dutch nationals"): the counter types the number on the ID card or passport the driver signed up with and is
 * told only whether it is the number on record; in the Netherlands the card's own number, and a BSN never leaves the phone.
 */
describe('the number on the driver’s card, checked where no badge photo is shown', () => {
  let host: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    setNoBsn(null);
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.useRealTimers();
    setNoBsn(null);
  });
  const noPhoto = (more: Partial<BadgeHolderShown> = {}) => amos({ photo: undefined, idCheck: true, workCountry: 'KE', ...more });
  const show = async (shown: string, who: BadgeHolderShown, checkId: BadgeIdCheck | null | undefined, inForm?: () => void) => {
    await act(async () => {
      const holder = <BadgeHolder shown={shown} read={async () => ok(who)} checkId={checkId} />;
      render(
        inForm ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              inForm();
            }}
          >
            {holder}
          </form>
        ) : (
          holder
        ),
        host,
      );
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(BADGE_READ_WAIT_MS);
    });
  };
  const field = () => host.querySelector<HTMLInputElement>('.badgeholder__idcheck input');
  const button = () => [...host.querySelectorAll<HTMLButtonElement>('.badgeholder__idcheck button')].find((b) => b.textContent?.includes(t('common.badgeHolder.idCheck')));
  const type = async (value: string) => {
    await act(async () => {
      const input = field()!;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const tap = async (el: HTMLElement | null | undefined) => {
    await act(async () => {
      el?.click();
      await vi.advanceTimersByTimeAsync(0);
    });
  };
  const text = () => host.textContent ?? '';

  it('says to compare the face and the name with their ID, and says only whether the number typed is the one on record', async () => {
    let answer: { data: unknown; error: SbgError | null } = ok({ matches: true } as never);
    const check = vi.fn<BadgeIdCheck>(async () => answer);
    await show(PASS, noPhoto(), check);
    expect(text()).toContain(t('common.badgeHolder.noPhoto'));
    // The field, labelled; the line that nothing is kept; nothing to check until a number is typed.
    const input = field()!;
    expect(host.querySelector(`label[for="${input.id}"]`)?.textContent).toBe(t('common.badgeHolder.idNumber'));
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('name')).toBeNull();
    expect(text()).toContain(t('common.badgeHolder.idNotKept'));
    expect(button()?.disabled).toBe(true);
    await type('   ');
    expect(button()?.disabled).toBe(true);
    // Typed as people type it: sent as typed, the spaces around it aside, with the pass in the field.
    await type(' ke 30001 ');
    await tap(button());
    expect(check).toHaveBeenCalledWith(PASS, 'ke 30001', false);
    expect(text()).toContain(t('common.badgeHolder.idMatches', { name: 'Amos Kiprotich' }));
    expect(text()).not.toContain(t('common.badgeHolder.idDiffers'));
    // Typing another number forgets the answer: it was about the number before.
    await type('KE-39999');
    expect(text()).not.toContain(t('common.badgeHolder.idMatches', { name: 'Amos Kiprotich' }));
    answer = ok({ matches: false } as never);
    await tap(button());
    expect(text()).toContain(t('common.badgeHolder.idDiffers'));
    expect(text()).toContain(t('common.badgeHolder.idDiffersWhat'));
    // The answer never says the number back.
    expect(host.querySelector('.badgeholder__idcheck .note')?.textContent).not.toContain('KE-39999');
    // An answer that says nothing of a match, or anything but yes, is no match.
    answer = ok({} as never);
    await type('KE-39998');
    await tap(button());
    expect(text()).toContain(t('common.badgeHolder.idDiffers'));
    answer = ok({ matches: 'false' } as never);
    await type('KE-39997');
    await tap(button());
    expect(text()).toContain(t('common.badgeHolder.idDiffers'));
    expect(text()).not.toContain(t('common.badgeHolder.idMatches', { name: 'Amos Kiprotich' }));
  });

  it('offers no number where a photo is shown, for a bus driver, where the server offers none, or where the screen cannot check', async () => {
    const check = vi.fn<BadgeIdCheck>(async () => ok({ matches: true } as never));
    await show(PASS, amos({ idCheck: true, workCountry: 'KE' }), check);
    expect(field()).toBeNull();
    await show(`${PASS.slice(0, -1)}4`, { badgeId: 'BUS-1', name: 'Bus Read', corridor: true, idCheck: true }, check);
    expect(field()).toBeNull();
    await show(`${PASS.slice(0, -1)}5`, noPhoto({ idCheck: undefined }), check);
    expect(field()).toBeNull();
    expect(text()).toContain(t('common.badgeHolder.noPhoto'));
    await show(`${PASS.slice(0, -1)}6`, noPhoto(), undefined);
    expect(field()).toBeNull();
    expect(text()).toContain(t('common.badgeHolder.noPhoto'));
    expect(check).not.toHaveBeenCalled();
  });

  it('in the Netherlands: the card’s own number said under the field, and a BSN never sent unless the card is from another country', async () => {
    const check = vi.fn<BadgeIdCheck>(async () => ok({ matches: false } as never));
    await show(PASS, noPhoto({ workCountry: 'NL' }), check);
    expect(text()).toContain('never the citizen service number');
    // Nine digits passing the eleven-test: held on the phone, the question asked at once.
    await type('1234.56.782');
    expect(button()?.disabled).toBe(true);
    await act(async () => {
      field()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    expect(check).not.toHaveBeenCalled();
    const tick = host.querySelector<HTMLElement>('[role="checkbox"]');
    expect(tick?.textContent).toContain(t('common.idNumber.foreign'));
    await tap(tick);
    expect(button()?.disabled).toBe(false);
    await tap(button());
    expect(check).toHaveBeenCalledWith(PASS, '1234.56.782', true);
    // The card's own number needs no tick, and the tick taken back holds a BSN again.
    await tap(host.querySelector<HTMLElement>('[role="checkbox"]'));
    await type('NP3333333');
    await tap(button());
    expect(check).toHaveBeenLastCalledWith(PASS, 'NP3333333', false);
    // Where the server's list leaves the Netherlands out, nothing is held back and nothing said.
    setNoBsn([]);
    await show(`${PASS.slice(0, -1)}4`, noPhoto({ workCountry: 'NL' }), check);
    expect(text()).not.toContain('never the citizen service number');
    await type('123456782');
    expect(button()?.disabled).toBe(false);
  });

  it('says no signal, and a refusal in the server’s words; Enter checks the number and never sends the screen’s form', async () => {
    const said = 'Counters see this driver’s badge photo: compare that face with the person in front of you';
    let answer: { data: unknown; error: SbgError | null } | null = err('NETWORK', 0);
    const check = vi.fn<BadgeIdCheck>(async () => answer);
    const submitted = vi.fn();
    await show(PASS, noPhoto(), check, submitted);
    await type('KE-30001');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    await act(async () => {
      field()!.dispatchEvent(enter);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(check).toHaveBeenCalledTimes(1);
    // The browser's own Enter (sending the form around the field) held back.
    expect(enter.defaultPrevented).toBe(true);
    expect(submitted).not.toHaveBeenCalled();
    expect(text()).toContain(t('common.badgeHolder.idNoSignal'));
    answer = null;
    await tap(button());
    expect(text()).toContain(t('common.badgeHolder.idNoSignal'));
    answer = err('INVALID_STATE', 409, said);
    await tap(button());
    expect(text()).toContain(said);
    expect(text()).not.toContain(t('common.badgeHolder.idNoSignal'));
    expect(text()).not.toContain(t('common.badgeHolder.idDiffers'));
  });

  it('never shows an answer about a pass no longer in the field, and forgets the number typed for the driver before', async () => {
    let answer: (v: { data: unknown; error: SbgError | null }) => void = () => undefined;
    const slow = vi.fn<BadgeIdCheck>(() => new Promise((resolve) => (answer = resolve)));
    await show(PASS, noPhoto(), slow);
    await type('KE-30001');
    await tap(button());
    expect(slow).toHaveBeenCalledTimes(1);
    // Another driver's pass in the field before the answer comes.
    await show('DRV-11AA22BB-135790', noPhoto({ name: 'Wanjiru Njeri' }), slow);
    await act(async () => answer(ok({ matches: true } as never)));
    expect(text()).toContain('Wanjiru Njeri');
    expect(text()).not.toContain(t('common.badgeHolder.idMatches', { name: 'Amos Kiprotich' }));
    expect(text()).not.toContain(t('common.badgeHolder.idMatches', { name: 'Wanjiru Njeri' }));
    expect(field()?.value).toBe('');
  });

  it('the moment another pass is in the field, the number typed for the driver before is gone, before the new pass is read', async () => {
    const check = vi.fn<BadgeIdCheck>(async () => ok({ matches: true } as never));
    await show(PASS, noPhoto(), check);
    await type('KE-30001');
    expect(field()?.value).toBe('KE-30001');
    // Drawn at once, nothing waited for: the frame before the card makes way for the new pass's reading.
    render(<BadgeHolder shown="DRV-11AA22BB-135790" read={async () => ok(noPhoto({ name: 'Wanjiru Njeri' }))} checkId={check} />, host);
    expect(field()?.value ?? '').toBe('');
    expect(check).not.toHaveBeenCalled();
  });

  it('the help says so in every language: the counters’ round naming the button as it shows, and the driver told to carry that card', async () => {
    // Listed under their articles: the Hub's round, the Shop's bus and bags, the Driver's badge photo.
    const notesOf = (id: string) => ARTICLE_SPECS.find((a) => a.id === id)?.notes;
    expect(notesOf('hub-floor-round')).toEqual(['note', 'note', 'note', 'careful']);
    // 2026-12-13 — the fifth: what stayed at the counter after a hand-over, each with why.
    // 2026-12-13 — the sixth: a bus driver's printed card, scanned or its badge and code typed.
    // 2026-12-13 — the seventh: the hand-over lists under Records, what the driver said, and the shop's answer.
    expect(notesOf('bus-and-bags')).toEqual(['note', 'careful', 'note', 'careful', 'note', 'note', 'note']);
    // 2026-12-06 — the fourth: stopped by SeeBuyGet staff while they look into a badge (the owner: "fix all as recommended").
    expect(notesOf('badge-photo')).toEqual(['careful', 'why', 'note', 'note']);
    const said = [{ lang: 'en', help: enHelpApp as Record<string, string>, button: t('common.badgeHolder.idCheck') }];
    for (const lang of ['nl', 'sw', 'am', 'bg', 'fr', 'ar']) {
      const help = ((await import(`../i18n/words/${lang}/help-app.ts`)) as { words: Record<string, string> }).words;
      const base = ((await import(`../i18n/words/${lang}/base.ts`)) as { words: Record<string, string> }).words;
      said.push({ lang, help, button: base['common.badgeHolder.idCheck'] });
    }
    for (const { lang, help, button } of said) {
      expect(button, lang).toBeTruthy();
      expect(help['help.hub-floor-round.note4'], lang).toContain(`“${button}”`);
      expect(help['help.bus-and-bags.note4'], lang).toContain(`“${button}”`);
      expect(help['help.badge-photo.note3'], lang).toBeTruthy();
    }
  });
});
