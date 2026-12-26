import type { SbgClient } from '../lib/sbg';
import type { FormStore } from './keptForm';

/*
 * 2026-12-26 — A FORM BEGUN AND NOT SENT, KEPT BY OUR SERVER FOR WHOEVER TYPED IT (shared/keptForm.ts; the owner: "Fix the weaknesses, also
 * for the business app", then "build the same for fleet"). For three days, in the business or the fleet they typed it for, so what is
 * begun on the phone goes on at the office's computer. Nobody else reads it: no colleague, and nobody of ours.
 *
 * It says nothing when it does not work: with no signal the form is still on the screen.
 */
export interface BegunStore extends FormStore {
  /** What is kept, and since when; nothing where there is none, or where it could not be asked. */
  saved: (kind: string) => Promise<{ form: unknown; savedAt: string } | null>;
  /** As `keep`, and says so once our server has it. */
  put: (kind: string, form: unknown, there?: () => void) => void;
}

/** The two families of doors are one shape: the paths differ, what goes through them does not. */
const PATHS = { business: '/v1/sbg/business/me/begun/{kind}', fleet: '/v1/sbg/fleet/me/begun/{kind}' } as const;
type Path = (typeof PATHS)['business'];

/**
 * One write at a time for each form, and only the newest waits: on a slow connection a letter typed later never arrives before one typed
 * earlier, and a form that is sent is not kept again by a write that was still on its way. A read waits until they are done.
 */
function oneAtATime() {
  const lines = new Map<string, { idle: Promise<void>; next: (() => Promise<unknown>) | null; busy: boolean }>();
  return {
    write(kind: string, act: () => Promise<unknown>): void {
      const line = lines.get(kind) ?? { idle: Promise.resolve(), next: null, busy: false };
      lines.set(kind, line);
      line.next = act;
      if (line.busy) return;
      line.busy = true;
      line.idle = (async () => {
        while (line.next) {
          const now = line.next;
          line.next = null;
          await now().catch(() => undefined);
        }
        line.busy = false;
      })();
    },
    idle: (kind: string): Promise<void> => lines.get(kind)?.idle ?? Promise.resolve(),
  };
}

export function begunAt(sbg: SbgClient, where: keyof typeof PATHS): BegunStore {
  const path = PATHS[where] as Path;
  const of = (kind: string) => ({ params: { path: { kind } } });
  const line = oneAtATime();
  const saved: BegunStore['saved'] = async (kind) => {
    await line.idle(kind);
    const r = await sbg.request((c) => c.GET(path, of(kind))).catch(() => null);
    return r?.data?.begun ?? null;
  };
  const put: BegunStore['put'] = (kind, form, there) =>
    line.write(kind, async () => {
      const r = await sbg.request((c) => c.PUT(path, { ...of(kind), body: { form: form as Record<string, never> } }));
      if (!r.error) there?.();
    });
  return {
    // A pause in the typing, not a letter: it is a call each time.
    wait: 1500,
    saved,
    put,
    read: async (kind) => (await saved(kind))?.form ?? null,
    keep: (kind, form) => put(kind, form),
    drop: (kind) => line.write(kind, () => sbg.request((c) => c.DELETE(path, of(kind)))),
  };
}

/** With a copy on this phone, our server is waited for this long and no longer: the copy is what they typed. */
const WAIT_FOR_SERVER_MS = 3000;

/**
 * 2026-12-26 — ON THIS PHONE UNTIL OUR SERVER HAS IT, for an app that works with no signal (Fleet): what is typed is written here at once,
 * and the copy goes the moment our server says it is kept there. So the server's is the one everybody reads, a phone in a yard with
 * no signal loses nothing, and what never left it is sent when it opens again. The newer of the two is the one that comes back.
 */
export function hereUntilThere(here: FormStore, there: BegunStore, now: () => number = Date.now): FormStore {
  const turns = new Map<string, number>();
  const turn = (kind: string): number => {
    const n = (turns.get(kind) ?? 0) + 1;
    turns.set(kind, n);
    return n;
  };
  const send = (kind: string, form: unknown) => {
    const n = turn(kind);
    there.put(kind, form, () => {
      if (turns.get(kind) === n) here.drop(kind);
    });
  };
  return {
    wait: 1000,
    keep: (kind, form) => {
      here.keep(kind, { at: now(), form });
      send(kind, form);
    },
    drop: (kind) => {
      turn(kind);
      here.drop(kind);
      there.drop(kind);
    },
    read: async (kind) => {
      const mine = copyOf(await here.read(kind));
      if (!mine) return (await there.saved(kind))?.form ?? null;
      const theirs = await Promise.race([there.saved(kind), new Promise<null>((done) => setTimeout(() => done(null), WAIT_FOR_SERVER_MS))]);
      if (theirs && Date.parse(theirs.savedAt) > mine.at) {
        here.drop(kind);
        return theirs.form;
      }
      send(kind, mine.form);
      return mine.form;
    },
  };
}

/** The copy on this phone. One written before 2026-12-26 is the form itself, with no time of its own: older than anything our server has. */
function copyOf(kept: unknown): { at: number; form: unknown } | null {
  if (!kept || typeof kept !== 'object') return null;
  const k = kept as { at?: unknown; form?: unknown };
  return typeof k.at === 'number' && 'form' in k ? { at: k.at, form: k.form } : { at: 0, form: kept };
}
