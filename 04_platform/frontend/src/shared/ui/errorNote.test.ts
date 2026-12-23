import { afterEach, describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { saidError, type SbgError, type SbgErrorCode } from '../../lib/sbg';
import { setLocale, t, wordsReady } from '../i18n';
import { en } from '../i18n/catalogs/en';
import { ErrorNote, errorSentence, refusalSentence } from './ErrorNote';

const mk = (code: SbgErrorCode): SbgError => ({ code, status: 400, title: '', detail: '', retryable: false });

const GENERIC = 'Something went wrong. Try again.';

/**
 * Drift guard (S21): a code whose presentation points at a say-key MUST resolve to a real sentence, not
 * the generic fallback. The consumer identity codes were added to errors.ts but their say-keys were
 * missing from the SAY table, so every phone/PIN error rendered as "Something went wrong" — this test
 * pins the fix so the six can never silently fall back again.
 */
describe('errorSentence — identity codes resolve to specific guidance (not the generic fallback)', () => {
  const codes: SbgErrorCode[] = ['AUTH_FAILED', 'DEVICE_NOT_KNOWN', 'PIN_INVALID', 'PIN_LOCKED', 'PIN_WRONG', 'PASSWORD_WRONG', 'SECRET_WRONG', 'PASSWORD_LOCKED', 'PASSWORD_TOO_SHORT', 'PASSWORD_GUESSABLE', 'PIN_GUESSABLE', 'ROLE_NOT_HELD', 'DRIVER_PASS_NEEDED', 'DRIVER_PASS_WRONG', 'VEHICLE_CHECK_NEEDED', 'PHONE_INVALID', 'PHONE_NOT_SERVED', 'SMS_NOT_SENT', 'PHONE_NOT_VERIFIED', 'UNIT_HELD'];
  for (const code of codes) {
    it(`${code} has its own sentence`, () => {
      expect(errorSentence(mk(code))).not.toBe(GENERIC);
    });
  }

  it('a refused sign-in names no credential: the same code answers a PIN, a password, a secret and a code', () => {
    const sentence = errorSentence(mk('AUTH_FAILED')).toLowerCase();
    for (const word of ['pin', 'password', 'secret', 'code']) expect(sentence).not.toContain(word);
    // …while the two refusals that ARE about one thing say which.
    expect(errorSentence(mk('PASSWORD_WRONG')).toLowerCase()).toContain('password');
    expect(errorSentence(mk('SECRET_WRONG')).toLowerCase()).toContain('secret');
  });

  it('a code that could not be texted is said once: the app’s sentence is the server’s, and it is not about what the person typed', () => {
    // The sentences the server sends with each (pudo.controller.ts). Equal, so a screen that shows the detail too shows one line.
    const notSent = { ...mk('SMS_NOT_SENT'), status: 503, retryable: true, detail: 'We could not send the code just now. Try again in a little while.' };
    expect(errorSentence(notSent)).toBe(notSent.detail);
    const abroad = { ...mk('PHONE_NOT_SERVED'), status: 400, detail: 'We cannot send a code to a number in that country yet.' };
    expect(errorSentence(abroad)).toBe(abroad.detail);
    for (const said of [errorSentence(notSent), errorSentence(abroad)]) expect(said.toLowerCase()).not.toMatch(/check|not right|wrong/);
  });

  it('2026-12-23 — where no code can be texted at all, the server’s way on is the message; without one, or for another reason, the app’s own', () => {
    const none = { ...mk('SMS_NOT_SENT'), status: 503, retryable: true, detail: 'We cannot text codes yet. Start from another app.', params: { reason: 'no_texts' } };
    expect(errorSentence(none)).toBe(none.detail);
    const own = errorSentence(mk('SMS_NOT_SENT'));
    expect(errorSentence({ ...none, detail: ' ' })).toBe(own);
    expect(errorSentence({ ...none, params: { reason: 'paused' } })).toBe(own);
  });

  it('a locked password sign-in says how long is left: the server’s sentence is the message, and a bare one still says what to do', () => {
    const locked = { ...mk('PASSWORD_LOCKED'), status: 403, detail: 'Too many wrong passwords. This sign-in is locked: try again in 15 minutes, or reset the password.' };
    expect(errorSentence(locked)).toContain('try again in 15 minutes');
    const bare = errorSentence({ ...mk('PASSWORD_LOCKED'), detail: '' });
    expect(bare).not.toBe(GENERIC);
    expect(bare.toLowerCase()).toContain('locked');
    expect(bare.toLowerCase()).toContain('reset');
    // Nobody else's detail becomes a headline: a refused sign-in keeps the shared sentence.
    expect(errorSentence({ ...mk('AUTH_FAILED'), status: 401, detail: 'Wrong email or password' })).not.toContain('Wrong email');
  });

  it('a password that may not be chosen says why: too short, or what makes it easy to guess', () => {
    expect(errorSentence(mk('PASSWORD_TOO_SHORT'))).toContain('8 characters');
    const guessable = errorSentence(mk('PASSWORD_GUESSABLE')).toLowerCase();
    for (const word of ['common word', 'name', 'digits', '12345678']) expect(guessable).toContain(word);
  });

  it('a PIN is five digits, and a device that is new is told what happens next — not that the PIN was wrong', () => {
    expect(errorSentence(mk('PIN_INVALID'))).toContain('5 digits');
    expect(errorSentence(mk('PIN_GUESSABLE'))).toContain('12345');
    const fresh = errorSentence(mk('DEVICE_NOT_KNOWN')).toLowerCase();
    expect(fresh).toContain('code');
    expect(fresh).not.toContain('wrong');
    expect(fresh).not.toContain('not right');
  });

  it('PIN_LOCKED steers the user to the code recovery, not a dead "try again"', () => {
    const sentence = errorSentence(mk('PIN_LOCKED')).toLowerCase();
    expect(sentence).toContain('pin');
    expect(sentence).toContain('code'); // points at "sign in with a code"
  });

  it('a wrong PIN from somebody signed in says what the next wrong one costs; an easy PIN says what to avoid', () => {
    expect(errorSentence(mk('PIN_WRONG')).toLowerCase()).toContain('lock');
    expect(errorSentence(mk('PIN_GUESSABLE'))).toContain('1234');
  });

  it('the bagging refusals both name the bag — a scanning loop must not say "something went wrong"', () => {
    for (const code of ['WRONG_DESTINATION', 'ALREADY_IN_BAG'] as SbgErrorCode[]) {
      const sentence = errorSentence(mk(code));
      expect(sentence).not.toBe(GENERIC);
      expect(sentence.toLowerCase()).toContain('bag'); // the counter's next move is another bag, and it says so
    }
  });

  it('INCOMPLETE_MANIFEST (S25) resolves to the gate guidance, not the generic fallback', () => {
    const sentence = errorSentence(mk('INCOMPLETE_MANIFEST'));
    expect(sentence).not.toBe(GENERIC);
    expect(sentence.toLowerCase()).toContain('waiting'); // names the parcels still owed to the bus
  });
});

/**
 * A refusal the server wrote for the person reading it IS the message. The shared line for its code said less, above
 * it: "We could not find that. Check the code." over "No driver signs in with that number" — found in a browser.
 */
describe('refusalSentence — the server’s own sentence, when it wrote one', () => {
  const refused = (code: SbgErrorCode, status: number, detail: string): SbgError => ({ code, status, title: '', detail, retryable: false });

  it('says a 4xx refusal in the server’s words', () => {
    expect(refusalSentence(refused('NOT_FOUND', 404, 'No driver signs in with that number.'))).toBe('No driver signs in with that number.');
    expect(refusalSentence(refused('RATE_LIMITED', 429, 'You have made 20 offers in a day — try again tomorrow'))).toContain('20 offers');
  });

  it('keeps the shared wording for what was not written for a person', () => {
    expect(refusalSentence(refused('INTERNAL', 500, 'TypeError: x is undefined'))).toBe(errorSentence(mk('INTERNAL')));
    expect(refusalSentence(refused('NETWORK', 0, 'Failed to fetch'))).toBe(errorSentence(mk('NETWORK')));
    expect(refusalSentence(refused('UNAUTHORIZED', 401, 'Your sign-in has ended on this phone.'))).toBe(errorSentence(mk('UNAUTHORIZED')));
    expect(refusalSentence(refused('NOT_FOUND', 404, '  '))).toBe(errorSentence(mk('NOT_FOUND')));
  });

  /*
   * 2026-12-08 — EVERY SCREEN THAT SHOWED `detail || title` SAYS THIS NOW (a gap found while fixing W1): 268 places in 96 files
   * showed the browser's "Failed to fetch" where there was no signal, and the server's English title where it wrote no
   * sentence. The rule was widened for them: every sentence the server wrote for the person is said — a payment provider that
   * did not answer (503), a sign-in not active yet (401) — and never a title, which is the server's English label for its code.
   */
  it('says every sentence the server wrote for the person, never its title, and the app’s own words where nothing was written', () => {
    expect(refusalSentence(refused('AUTH_NOT_ACTIVE' as SbgErrorCode, 401, 'This fleet is not active yet.'))).toBe('This fleet is not active yet.');
    expect(refusalSentence(refused('PROVIDER_UNAVAILABLE' as SbgErrorCode, 503, 'The payment provider did not answer. Try again in a few minutes.'))).toContain('did not answer');
    // A title is never said: with no sentence, the line for the code.
    const titled = { ...refused('CONFLICT', 409, ''), title: 'Conflict with the current state' };
    expect(refusalSentence(titled)).toBe(t('error.conflict'));
    expect(refusalSentence({ ...refused('BAD_REQUEST', 400, ''), title: 'Bad Request' })).not.toContain('Bad Request');
    // Nothing answered: the app's words, never the browser's.
    const lost = { ...refused('NETWORK', 0, 'Failed to fetch'), title: 'error.offline' };
    expect(refusalSentence(lost)).toBe(errorSentence(mk('NETWORK')));
    expect(refusalSentence(lost)).not.toMatch(/Failed to fetch|error\.offline/);
    expect(refusalSentence(refused('TIMEOUT', 0, 'The operation was aborted.'))).toBe(errorSentence(mk('TIMEOUT')));
    // An app too old to be answered, a server that broke, a sign-in that ended: the app's words too.
    expect(refusalSentence(refused('CLIENT_OUTDATED', 426, 'Upgrade required'))).toBe(errorSentence(mk('CLIENT_OUTDATED')));
    expect(refusalSentence(refused('INTERNAL', 500, 'Something went wrong'))).toBe(errorSentence(mk('INTERNAL')));
    expect(refusalSentence(refused('UNAUTHORIZED', 401, 'Authentication required'))).toBe(errorSentence(mk('UNAUTHORIZED')));
  });

  it('no screen says a refusal as `detail || title` or `detail ?? title` again (2026-12-08)', () => {
    // The one place left: the app client's callers get an Error to throw, and say it through their own note.
    const allowed = new Set(['src/lib/sbg/appclient.ts']);
    const found: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !allowed.has(path)) {
          // Comments may name the old way; code may not show a refusal's title, alone or as a fallback.
          const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
          // `X.detail || X.title`, and the cast way, `(X as T).detail || (X as T).title` — a key ending in .title is not one.
          if (/\.detail\s*(\|\||\?\?)[^;\n]*\.title\b(?![\w'"-])/.test(code) || /\berror\??\.title\b/.test(code)) found.push(path);
          // …nor a refusal's detail with a fallback of its own — `error?.detail ?? ''`, `(r.error as T).detail ?? t(…)`: no signal
          // said "Failed to fetch", or nothing at all (the damage report, a partner's statement, the console's sign-in) — nor a
          // refusal made as a title alone, which refusalSentence cannot read: saidError is the way (lib/sbg/errors.ts).
          else if (/\berror(?: as [^)]*\))?\??\.detail\s*(\|\||\?\?)/.test(code) || /error: \{ title:/.test(code)) found.push(path);
        }
      }
    };
    walk('src');
    expect(found).toEqual([]);
  });

  /*
   * 2026-12-08 — A REFUSAL THE APP MADE ITSELF IS SAID AS IT WAS MADE (the review of this change): the Shop and Hub apps' "this
   * is not a shop's account", a hub no account carries, a price that needs the phone's position. They were made with a code
   * over their sentence, and the note said the code's line — "You are not allowed to do that.", "We could not find that. Check
   * the code." — and never the sentence; an upload's was a title alone, which would have said "Something went wrong".
   */
  it('a refusal the app said itself (saidError) is said as it is, once, on every screen and in every way', () => {
    const own = saidError('This account is a driver’s. Sign in with your shop’s email and password.');
    expect(own).toMatchObject({ code: 'SAID', status: 0, retryable: false });
    expect(errorSentence(own)).toBe('This account is a driver’s. Sign in with your shop’s email and password.');
    expect(refusalSentence(own)).toBe('This account is a driver’s. Sign in with your shop’s email and password.');
    const note = renderToString(h(ErrorNote, { error: own, showDetail: true }));
    expect(note.split('Sign in with your shop’s email and password.')).toHaveLength(2);
    expect(note).not.toContain(t('error.not_allowed'));
    // With nothing in it, the generic line — never an empty note.
    expect(errorSentence(saidError('  '))).toBe(GENERIC);
  });

  /*
   * 2026-12-08 — THE LINE UNDER A REFUSAL IS ONLY EVER A SENTENCE WRITTEN FOR THE PERSON (the review of this change): fifty
   * screens ask for it, and with no signal it was the browser's "Failed to fetch", with a time-out "No answer within 15000 ms.",
   * and with a server that broke its English — under a line that had already said what happened, in the reader's language.
   */
  it('the detail under a refusal is the server’s sentence for the person, and nothing the app or a broken server made', () => {
    const shown = (error: SbgError) => renderToString(h(ErrorNote, { error, showDetail: true }));
    expect(shown(refused('NETWORK', 0, 'Failed to fetch'))).not.toContain('Failed to fetch');
    expect(shown(refused('TIMEOUT', 0, 'No answer within 15000 ms.'))).not.toContain('15000');
    expect(shown(refused('INTERNAL', 500, 'TypeError: x is undefined'))).not.toContain('TypeError');
    expect(shown(refused('UNAUTHORIZED', 401, 'Invalid client credentials'))).not.toContain('Invalid client credentials');
    expect(shown(refused('CLIENT_OUTDATED', 426, 'This app must be updated to continue.'))).not.toContain('must be updated to continue');
    // A refusal the server wrote for the person is shown under its line, as before.
    const written = shown(refused('CONFLICT', 409, 'Bay 4 is taken by KX-1 until 14:00.'));
    expect(written).toContain(t('error.conflict'));
    expect(written).toContain('Bay 4 is taken by KX-1 until 14:00.');
    // And not when nobody asked for it.
    expect(renderToString(h(ErrorNote, { error: refused('CONFLICT', 409, 'Bay 4 is taken by KX-1 until 14:00.') }))).not.toContain('Bay 4');
  });

  /*
   * 2026-12-04 — THE COUNTER SCREENS SAY THE SERVER'S WORDS (the review of 12-04): typing closed for a bag, an old tag scanned,
   * a pass replaced, a bag held. The shared line said "That code is locked. Ask for a new one." — the wrong remedy, as one
   * scan of the QR code opens typing again and nobody can give a new tag to a bag on a bus.
   */
  it('a counter screen’s note says the server’s sentence; another screen keeps the shared line', () => {
    const closed = refused('CODE_LOCKED', 400, 'Typing is closed for bag BAG-7Q2 after five wrong check codes. Scan the QR code on the bag: that opens it again.');
    const counter = renderToString(h(ErrorNote, { error: closed, asSaid: true }));
    expect(counter).toContain('Scan the QR code on the bag: that opens it again.');
    expect(counter).not.toContain('Ask for a new one');
    expect(renderToString(h(ErrorNote, { error: closed }))).toContain('Ask for a new one');
    const oldTag = refused('INVALID_INPUT', 400, 'That is another QR code: a new tag was made for bag BAG-7Q2. Scan the one on the bag.');
    expect(renderToString(h(ErrorNote, { error: oldTag, asSaid: true }))).toContain('a new tag was made for bag BAG-7Q2');
    // No signal, or the server broken: the shared words, on a counter screen too.
    expect(renderToString(h(ErrorNote, { error: refused('NETWORK', 0, 'Failed to fetch'), asSaid: true }))).toContain(errorSentence(mk('NETWORK')));
    // And the server's sentence is said once, not again as the detail.
    const twice = renderToString(h(ErrorNote, { error: { ...refused('SHELF_FULL', 409, 'Shelf B is full.'), detail: 'Shelf B is full.' }, asSaid: true, showDetail: true }));
    expect(twice.split('Shelf B is full.')).toHaveLength(2);
  });

  it('a bag or parcel held is said in the server’s words on every screen, not only those that ask (2026-12-04)', () => {
    // What was found, where, and that it is held: the shared line could only say "this is held".
    const held = refused('UNIT_HELD', 409, 'Bag BAG-7Q2 is held: three wrong seal numbers were read off it at Riverside Corner. Keep it apart, as it is.');
    expect(renderToString(h(ErrorNote, { error: held }))).toContain('three wrong seal numbers were read off it at Riverside Corner');
    // With nothing written by the server, the shared line still says what to do.
    expect(renderToString(h(ErrorNote, { error: refused('UNIT_HELD', 409, '') }))).toContain('Keep it apart, as it is.');
  });

  it('a driver who may take on nothing new is told why in the server’s words, on every screen (2026-12-07)', () => {
    // The driver reads their own reasons, their office the driver by name, a counter only that they cannot: the server wrote
    // each in its reader's voice, and the app says it as written.
    const own = refused('DRIVER_OFF_ROAD', 409, 'You cannot take on a load now: SeeBuyGet staff stopped you from driving on 6 Dec 2026: Not them at the hub.');
    expect(renderToString(h(ErrorNote, { error: own }))).toContain('SeeBuyGet staff stopped you from driving on 6 Dec 2026: Not them at the hub.');
    const office = refused('DRIVER_OFF_ROAD', 409, 'Amos cannot take on a load now: Driving licence lapsed 3 Sep 2026');
    expect(errorSentence(office)).toBe('Amos cannot take on a load now: Driving licence lapsed 3 Sep 2026');
    // None written: a sentence of its own, never the generic one.
    expect(errorSentence(refused('DRIVER_OFF_ROAD', 409, ''))).not.toBe(GENERIC);
  });

  it('the counter screens where a bag or a pass is shown ask for it', () => {
    // 2026-12-04 — and the Hub's sort screen (a parcel or its bag held) and the Shop's bag screen (its tag, renewed).
    for (const [dir, screen] of [['mdp', 'DropScreen'], ['agent', 'ReceiveBagScreen'], ['mdp', 'LoadScreen'], ['agent', 'HandoverScreen'], ['mdp', 'NewToteScreen'], ['mdp', 'SortScreen'], ['agent', 'BagScreen']]) {
      const src = readFileSync(join('src/apps', dir, 'screens', `${screen}.tsx`), 'utf8');
      expect(src, screen).toMatch(/<ErrorNote error=\{state\.error\}.*\basSaid \/>/);
    }
  });
});

/*
 * 2026-12-08 — A REFUSAL IN THE READER'S LANGUAGE (the second review of W1; the owner: "Still many weaknesses, fix them as
 * well"). ErrorNote's sentences were English in the component itself, to every reader of every app whatever language they had
 * chosen, and two say-keys the presentation gives had no sentence at all, so they said "Something went wrong". They are words
 * now (catalogs/en.ts, `error.*`), in five languages.
 */
describe('a refusal is said in the reader’s language', () => {
  afterEach(() => setLocale('en'));
  // Each code with the say-key it is presented with (lib/sbg/errors.ts), read from the source so a new code is in it at once.
  const presented = [...readFileSync(join('src/lib/sbg/errors.ts'), 'utf8').matchAll(/^\s+([A-Z_]+): \{[^}]*\bsay: '(error\.[a-z_]+)'/gm)].map((m) => [m[1] as SbgErrorCode, m[2]] as const);

  it('every say-key a code is presented with has a word of its own, and the code says it: none says the generic line by being forgotten', () => {
    expect(presented.length).toBeGreaterThan(60);
    for (const [code, key] of presented) {
      expect(Object.keys(en), key).toContain(key);
      if (key !== 'error.generic') expect(errorSentence(mk(code)), code).not.toBe(GENERIC);
    }
    // The two that had none: a load too big for shops and hubs, and a price that moved since it was shown.
    expect(errorSentence(mk('CARGO_REQUIRES_DEDICATED'))).toContain('freight');
    expect(errorSentence(mk('PRICE_CHANGED'))).toContain('price');
  });

  for (const l of ['nl', 'sw', 'am', 'bg', 'fr', 'ar'] as const) {
    it(`in ${l}: the shared line, a code's own line, the generic line and "Try again" are their words`, async () => {
      const english = { conflict: errorSentence(mk('CONFLICT')), notFound: errorSentence(mk('NOT_FOUND')), generic: errorSentence(mk('SOMETHING_NEW' as SbgErrorCode)) };
      setLocale(l);
      await wordsReady(l);
      // A code's own line (OVERRIDE) and a say-key's.
      expect(errorSentence(mk('CONFLICT'))).toBe(t('error.conflict'));
      expect(errorSentence(mk('CONFLICT'))).not.toBe(english.conflict);
      expect(errorSentence(mk('NOT_FOUND'))).toBe(t('error.not_found'));
      expect(errorSentence(mk('NOT_FOUND'))).not.toBe(english.notFound);
      // A code with no presentation of its own: the generic line, in their words too.
      expect(errorSentence(mk('SOMETHING_NEW' as SbgErrorCode))).toBe(t('error.generic'));
      expect(t('error.generic')).not.toBe(english.generic);
      // The note itself, with the way to try again.
      const html = renderToString(h(ErrorNote, { error: { ...mk('NETWORK'), status: 0, retryable: true }, onRetry: () => undefined }));
      expect(html).toContain(t('common.retry'));
      expect(html).not.toContain('Try again');
      // A screen's own label still wins.
      expect(renderToString(h(ErrorNote, { error: { ...mk('NETWORK'), status: 0, retryable: true }, onRetry: () => undefined, retryLabel: 'X-label' }))).toContain('X-label');
    });
  }
});
