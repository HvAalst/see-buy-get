import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

/*
 * 2026-12-26 — A FORM HALF FILLED IN IS NOT LOST (the owner: "Fix the weaknesses, also for the business app"). A phone short of memory
 * closes an app while it is in the background — for a call, a photograph, the mail — and it starts again at its first screen. The
 * sign-up was kept from 2026-12-25; this is the same for the long forms inside the apps.
 *
 * WHERE. On a phone in the browser's storage, for a day; on a computer, which may be shared, in that tab only. The Business and the Fleet
 * app's are kept by our server for the person who typed them (shared/begunForms.ts), so what is begun on the phone goes on at the
 * office's computer: the Business app's nowhere else, since it keeps nothing of a business on a device; the Fleet app's on the phone as
 * well until our server has it, since a yard may have no signal. A practice round has storage of its own that ends with the page.
 *
 * WHAT IS NEVER KEPT: a PIN, a password, a code, an ID number or a photograph. A form names what it leaves out (`leave`), and what
 * cannot be kept is asked again.
 *
 * GONE when it is sent, when somebody starts again, when it is emptied, at sign-out, and after its day.
 */

/** Where one person's half-filled forms are kept. */
export interface FormStore {
  read: (kind: string) => unknown | Promise<unknown>;
  keep: (kind: string, form: unknown) => void;
  drop: (kind: string) => void;
  /** How long after the last letter it is written: at once on the phone, a moment later to a server. */
  wait: number;
}

export const FORM_KEPT_MS = 24 * 60 * 60 * 1000;
/** Longer than any form is: past it something is in there that does not belong (a file), and it is not kept. */
export const FORM_MOST = 64 * 1024;
const PREFIX = 'sbg-form:';

/** A phone, not a computer: where a page in the background may be thrown away, and where one person uses the device. */
const onAPhone = (): boolean => typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(pointer: coarse)').matches;

function storage(): Storage | null {
  try {
    return (onAPhone() ? globalThis.localStorage : globalThis.sessionStorage) ?? null;
  } catch {
    return null;
  }
}

/** Every form of one app here whose time ran out (or that cannot be read), gone: also the ones nobody opens again. */
function letGo(app: string, over: (raw: string | null) => boolean): void {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      const store = globalThis[name];
      if (!store) continue;
      const mine: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k?.startsWith(`${PREFIX}${app}:`) && over(store.getItem(k))) mine.push(k);
      }
      for (const k of mine) store.removeItem(k);
    } catch {
      /* blocked: nothing was kept */
    }
  }
}

/** What a kept form reads as, or nothing once `most` has passed since it was last written. */
function stillKept(raw: string | null, now: number, most: number): unknown {
  try {
    const kept = raw ? (JSON.parse(raw) as { at?: unknown; form?: unknown } | null) : null;
    const age = typeof kept?.at === 'number' ? now - kept.at : -1;
    return kept && age >= 0 && age <= most ? (kept.form ?? null) : null;
  } catch {
    return null; // unreadable: there is no copy
  }
}

/**
 * The forms one person began in one app, on this phone — quietly nothing where storage is not to be had. `most`: how long; shorter
 * where the next customer is at the counter within the hour.
 */
export function formsHere(app: string, owner: string | undefined, most: number = FORM_KEPT_MS, now: () => number = Date.now): FormStore | null {
  if (!owner) return null;
  letGo(app, (raw) => stillKept(raw, now(), most) === null);
  const key = (kind: string) => `${PREFIX}${app}:${owner}:${kind}`;
  const drop = (kind: string) => {
    try {
      storage()?.removeItem(key(kind));
    } catch {
      /* blocked: nothing was kept */
    }
  };
  return {
    wait: 300,
    drop,
    read: (kind) => {
      try {
        const kept = stillKept(storage()?.getItem(key(kind)) ?? null, now(), most);
        if (kept !== null) return kept;
      } catch {
        /* blocked: nothing was kept */
      }
      drop(kind);
      return null;
    },
    keep: (kind, form) => {
      try {
        storage()?.setItem(key(kind), JSON.stringify({ at: now(), form }));
      } catch {
        /* full, or blocked: the form is still on the screen */
      }
    },
  };
}

/** At sign-out: every form begun in this app here, whoever's — the next person to sign in is somebody else. */
export function forgetForms(app: string): void {
  letGo(app, () => true);
}

/**
 * What was kept, as this version of the form asks it: only the answers the form has, each of the kind it is, whatever an older
 * version wrote. A list whose rows are known is read row by row; an answer that starts as nothing takes what was given.
 */
export function fitForm<T>(blank: T, kept: unknown): T {
  if (blank === null || blank === undefined) return (kept === undefined ? blank : kept) as T;
  if (Array.isArray(blank)) return (Array.isArray(kept) ? (blank.length ? kept.map((row) => fitForm(blank[0], row)) : kept) : blank) as T;
  if (typeof blank === 'object') {
    if (!kept || typeof kept !== 'object' || Array.isArray(kept)) return blank;
    // A form whose answers are named as they come (a record by code) has none to hold the kept ones against: taken as it was.
    if (Object.keys(blank).length === 0) return kept as T;
    const out = { ...blank } as Record<string, unknown>;
    for (const k of new Set([...Object.keys(blank), ...Object.keys(kept)])) {
      const was = (kept as Record<string, unknown>)[k];
      if (k in out) out[k] = fitForm(out[k], was);
    }
    return out as T;
  }
  return (typeof kept === typeof blank ? kept : blank) as T;
}

export interface KeptForm {
  /** What was filled in before is on the screen again: said, with the way to start again. */
  back: boolean;
  /** Sent, or left on purpose: nothing of it is kept, whatever becomes of the screen. */
  done: () => void;
}

/**
 * One form, kept while it is filled in and put back by itself. `blank` is the form as it opens, so a form nobody touched is never kept,
 * and one that is emptied is forgotten. `live`: false while there is nobody signed in to keep it for.
 */
export function useKeptForm<T extends object>({ store, kind, form, blank, put, live = true, leave = [] }: { store: FormStore | null; kind: string; form: T; blank: T; put: (form: T) => void; live?: boolean; leave?: ReadonlyArray<keyof T> }): KeptForm {
  const [back, setBack] = useState(false);
  const [reads, setReads] = useState(0);
  const bare = (f: T): T => {
    if (!leave.length) return f;
    const out = { ...f };
    for (const k of leave) out[k] = blank[k];
    return out;
  };
  const text = JSON.stringify(bare(form));
  const empty = text === JSON.stringify(bare(blank));
  const now = useRef({ form, blank, put, text, empty, bare });
  now.current = { form, blank, put, text, empty, bare };
  /** What is being kept, once what was kept before has been read: before that, nothing is written over it. */
  const keeping = useRef<{ store: FormStore; kind: string; something: boolean; read: number } | null>(null);
  const count = useRef(0);
  const left = useRef<string | null>(null);
  const waiting = useRef<(() => void) | null>(null);

  useEffect(() => {
    setBack(false);
    if (!store || !live) return;
    let away = false;
    const take = (kept: unknown) => {
      if (away) return;
      const at = now.current;
      const read = ++count.current;
      keeping.current = { store, kind, something: Boolean(kept), read };
      if (kept && at.empty) {
        const fitted = at.bare(fitForm(at.blank, kept));
        if (JSON.stringify(fitted) !== JSON.stringify(at.bare(at.blank))) {
          // What it leaves out stays as the screen has it.
          for (const k of leave) fitted[k] = at.form[k];
          at.put(fitted);
          setBack(true);
        }
      }
      setReads(read);
    };
    const kept = store.read(kind);
    if (kept instanceof Promise) void kept.then(take, () => take(null));
    else take(kept);
    return () => {
      away = true;
      // Left within a moment of the last letter: that letter is written too.
      waiting.current?.();
      // Another form, or none for now: read again when it comes back, never written over by what is on the screen in between.
      keeping.current = null;
    };
  }, [store, kind, live]);

  useEffect(() => {
    const at = keeping.current;
    // Not before the screen has what was read: the form as it opened is empty, and would throw the kept one away.
    if (!at || at.kind !== kind || at.read !== reads) return;
    if (now.current.empty) {
      if (at.something) at.store.drop(at.kind);
      at.something = false;
      setBack(false);
      return;
    }
    if (!live || text === left.current || text.length > FORM_MOST) return;
    const write = () => {
      if (waiting.current !== write) return;
      waiting.current = null;
      clearTimeout(timer);
      at.something = true;
      at.store.keep(at.kind, JSON.parse(text));
    };
    const timer = setTimeout(write, at.store.wait);
    waiting.current = write;
    return () => {
      clearTimeout(timer);
      if (waiting.current === write) waiting.current = null;
    };
  }, [text, reads, live, kind]);

  // The app goes to the background: the last letters are written now, since it may be closed there without a word.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const away = () => {
      if (document.visibilityState === 'hidden') waiting.current?.();
    };
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, []);

  const done = useCallback(() => {
    const at = keeping.current;
    left.current = now.current.text;
    waiting.current = null;
    setBack(false);
    if (!at) return;
    at.store.drop(at.kind);
    at.something = false;
  }, []);

  return { back, done };
}
