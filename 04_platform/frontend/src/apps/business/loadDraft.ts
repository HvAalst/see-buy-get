import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { cleanLines, emptyLine } from '../../shared/packageLines';
import { cleanWorkForm } from '../../shared/loadWork';
import type { BegunStore } from '../../shared/begunForms';
import { EMPTY_POST, type PostForm, type PostStep } from './postLoad';

/*
 * A HALF-FILLED LOAD IS NOT LOST. 2026-11-03: a phone call does not lose it (the owner's brief). 2026-12-26: it was kept on the phone, the
 * one form of this app that was — it names the goods, their receiver and a phone number — and it could not be finished at the office's
 * computer. It is kept by our server now, as the app's other forms are (begunForms.ts): for whoever typed it, for three days.
 *
 * Only what the person typed and where they were: never anything the server said. A receiving point's name is looked up again by its
 * code when the load is carried on. Dropped once posted and once started again.
 */
export interface LoadDraft {
  step: PostStep;
  form: PostForm;
  /** Delivered to another business by the code it gave, and the code as typed. */
  toReceiver: boolean;
  typedCode: string;
  savedAt: number;
}
export type Draft = Omit<LoadDraft, 'savedAt'>;

export const LOAD_KIND = 'load';
const STEPS: readonly PostStep[] = ['carrier', 'route', 'goods', 'when', 'value', 'day', 'check'];

/** Something was typed or chosen: a load nobody has started is not kept. */
export function draftTouched(d: Pick<LoadDraft, 'form' | 'toReceiver' | 'typedCode'>, start: PostForm): boolean {
  if (d.toReceiver || d.typedCode.trim()) return true;
  return (Object.keys(start) as Array<keyof PostForm>).some((k) => d.form[k] !== start[k]);
}

/** What is kept of it: the receiving point's code as the person typed it; what it named is asked again. */
export const keptOf = (d: Draft): Draft => ({ step: d.step, form: { ...d.form, receivingPoint: '' }, toReceiver: d.toReceiver, typedCode: d.typedCode });

/**
 * The load our server kept, as this version asks it: only its own answers, each of the kind it is, so one kept by an older version
 * opens with what still fits.
 */
export function draftOf(saved: { form: unknown; savedAt: string } | null): LoadDraft | null {
  const d = saved?.form as Partial<Draft> | null | undefined;
  const savedAt = Date.parse(saved?.savedAt ?? '');
  if (!d || typeof d !== 'object' || !d.form || typeof d.form !== 'object' || !Number.isFinite(savedAt)) return null;
  const form = { ...EMPTY_POST };
  for (const k of Object.keys(EMPTY_POST) as Array<keyof PostForm>) {
    const v = (d.form as unknown as Record<string, unknown>)[k];
    if (typeof v === typeof EMPTY_POST[k]) (form as unknown as Record<string, unknown>)[k] = v;
  }
  if (form.commitMode !== 'negotiate' && form.commitMode !== 'instant') form.commitMode = 'negotiate';
  form.receivingPoint = '';
  // 2026-11-13 — what it takes to move it, and 2026-12-24 its packages, line by line: read back only as this version asks them.
  form.work = cleanWorkForm(form.work);
  form.lines = cleanLines(form.lines, emptyLine());
  return { step: STEPS.includes(d.step as PostStep) ? (d.step as PostStep) : 'route', form, toReceiver: d.toReceiver === true, typedCode: typeof d.typedCode === 'string' ? d.typedCode : '', savedAt };
}

export interface LoadDraftKept {
  /** The load begun and not posted; null where there is none. */
  kept: LoadDraft | null;
  /** The same, once our server has answered: what a tap in the first second waits for. */
  asked: () => Promise<LoadDraft | null>;
  /** As it is typed; null while nothing is. */
  keep: (d: Draft | null) => void;
  /** Posted, or started again. */
  forget: () => void;
}

/**
 * The load this person began here. `begun` is null in a practice round, and then it lasts as long as the screen. What is typed is written
 * after a pause — and at once when the load is left for now, or the app goes to the background, where a phone may close it without a word.
 */
export function useLoadDraft(begun: BegunStore | null, mayPost: boolean): LoadDraftKept {
  const [kept, setKept] = useState<LoadDraft | null>(null);
  const asking = useRef<Promise<void>>(Promise.resolve());
  const newest = useRef<LoadDraft | null>(null);
  /** Something typed here since it was asked: that is the newer one. */
  const typed = useRef(false);
  const waiting = useRef<{ d: Draft; timer: ReturnType<typeof setTimeout> } | null>(null);

  const show = (d: LoadDraft | null) => {
    newest.current = d;
    setKept(d);
  };
  const write = useCallback(() => {
    const w = waiting.current;
    if (!w) return;
    waiting.current = null;
    clearTimeout(w.timer);
    begun?.keep(LOAD_KIND, keptOf(w.d));
  }, [begun]);

  useEffect(() => {
    if (!begun || !mayPost) return;
    let away = false;
    asking.current = begun.saved(LOAD_KIND).then((saved) => {
      if (!away && !typed.current) show(draftOf(saved));
    });
    return () => {
      away = true;
    };
  }, [begun, mayPost]);

  useEffect(() => {
    if (typeof document === 'undefined') return write;
    const hidden = () => {
      if (document.visibilityState === 'hidden') write();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      write();
    };
  }, [write]);

  const stop = () => {
    if (waiting.current) clearTimeout(waiting.current.timer);
    waiting.current = null;
  };
  const forget = () => {
    stop();
    typed.current = true;
    if (newest.current) begun?.drop(LOAD_KIND);
    show(null);
  };
  return {
    kept,
    asked: () => asking.current.then(() => newest.current),
    keep: (d) => {
      if (!d) return forget();
      stop();
      typed.current = true;
      show({ ...d, savedAt: Date.now() });
      waiting.current = { d, timer: setTimeout(write, begun?.wait ?? 0) };
    },
    forget,
  };
}

/** What an earlier version kept of a load on this phone goes as the app opens: nothing of a business stays on a device. */
export function forgetPhoneLoads(): void {
  try {
    const store = globalThis.localStorage;
    const mine: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith('sbg-load-draft:')) mine.push(k);
    }
    for (const k of mine) store.removeItem(k);
  } catch {
    /* blocked: nothing was kept */
  }
}
