import { useCallback, useEffect, useState } from 'preact/hooks';
import { narrow, type NotificationsApi, type SbgError } from '../lib/sbg';
import { disablePush, enablePush, finishQuietly, getPushState, giveLanguageAgain, loadInbox, permissionGranted, sendTestPush, type InboxItem, type PushFailure, type PushState } from './push';
import { t, useLocale } from './i18n';
import { useDebounced } from './useDebounced';

export interface PushFlash {
  tone: 'ok' | 'warn' | 'danger';
  text: string;
}

export type PushBusy = null | 'enable' | 'disable' | 'test';

export interface PushControls {
  /** 'loading' until the first state read resolves, then the live device state. */
  state: PushState | 'loading';
  /** The phone's permission is already given: what is left is ours to finish, and the big ask is not shown again. */
  allowed: boolean;
  /** 2026-12-29 — allowed already, and this app's part is being finished without a question: whether it worked is not known yet. */
  settling: boolean;
  busy: PushBusy;
  flash: PushFlash | null;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
  test: () => Promise<void>;
  clearFlash: () => void;
  // --- inbox / notification centre (N2b) ---
  items: InboxItem[];
  /** Unread count, derived from the loaded items — drives the bell badge. */
  unread: number;
  inboxState: 'idle' | 'loading' | 'ready' | 'error';
  loadInbox: () => Promise<void>;
  /** 2026-11-29 — how many notices there are in all (or match the search): more than `items` while older ones are not loaded. */
  total: number;
  /** The words the bell is searched by — on the server, in the language the reader sees. */
  search: string;
  setSearch: (q: string) => void;
  /** The next page of older notices, added under the ones shown. */
  loadOlder: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  /** 2026-12-25 — how many screens the party has connected: none, and "Show on the screen" is not offered. */
  screens: number;
  /** One notice put on the party's screens: for how many minutes, or why not. */
  showOnScreen: (id: string) => Promise<{ minutes?: number; error?: SbgError }>;
  /** …and taken back off them. */
  takeOffScreen: (id: string) => Promise<{ error?: SbgError }>;
}

/** The user-facing sentence for a failed opt-in — truthful and actionable, never "no signal". */
function failText(reason: PushFailure | undefined): string {
  switch (reason) {
    case 'denied':
      return t('notify.flash.denied');
    case 'dismissed':
      return t('notify.flash.dismissed');
    case 'unsupported':
      return t('notify.push.unsupported');
    case 'no-key':
    case 'save-failed':
      return t('notify.flash.unfinished');
    case 'no-serviceworker':
    case 'subscribe-failed':
      return t('notify.flash.refused');
    default:
      return t('notify.flash.failed');
  }
}

/**
 * The push opt-in state machine for the UI (N1b). Wraps shared/push.ts with local state so a
 * NotificationBell — or, later, a notification centre — can render the right control (turn on /
 * send a test / turn off) and a truthful result line, without each app re-implementing it.
 *
 * `api` is null while the app is signed out (no client); every action no-ops until it arrives.
 */
/*
 * 2026-12-01 — ONE ANSWER FOR THE WHOLE APP. The bell and the card that asks each kept their own copy of "are
 * notifications on?": turned on in the bell, the card went on asking until the app was opened again. The answer is kept
 * here once, and every place that shows it is told when it changes.
 */
let known: PushState | 'loading' = 'loading';
const watchers = new Set<(s: PushState | 'loading', settling: boolean) => void>();
const tell = (s: PushState | 'loading'): void => {
  known = s;
  for (const w of watchers) w(s, settling);
};
/** Finishing quietly is tried once an open, not on every screen that draws a bell. */
let finishing: Promise<void> | null = null;
/** …and while it is being tried, nobody is told that this phone stays silent. */
let settling = false;

/** For tests: as a freshly opened app. */
export function forgetPushState(): void {
  known = 'loading';
  finishing = null;
  settling = false;
  watchers.clear();
}

export function usePush(api: NotificationsApi | null): PushControls {
  const [state, setLocal] = useState<PushState | 'loading'>(known);
  const [settlingNow, setSettlingNow] = useState(settling);
  const setState = tell;
  useEffect(() => {
    const watch = (s: PushState | 'loading', busyWithIt: boolean) => {
      setLocal(s);
      setSettlingNow(busyWithIt);
    };
    watchers.add(watch);
    watch(known, settling);
    return () => void watchers.delete(watch);
  }, []);
  const [busy, setBusy] = useState<PushBusy>(null);
  const [flash, setFlash] = useState<PushFlash | null>(null);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [inboxState, setInboxState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [total, setTotal] = useState(0);
  const [screens, setScreens] = useState(0);
  const [search, setSearch] = useState('');
  const asked = useDebounced(search, 300);

  // Unread is DERIVED from the loaded items, so an optimistic markRead updates the badge with no
  // separate counter to keep in sync (the badge caps at the loaded page — accepted at prototype scale).
  const unread = items.reduce((n, it) => (it.readAt ? n : n + 1), 0);

  useEffect(() => {
    // Read once an open; a second place that shows it takes the answer already known.
    if (known !== 'loading') return;
    void getPushState().then((s) => {
      if (known === 'loading') setState(s);
    });
  }, []);

  // ALLOWED ALREADY, AND NOT ON HERE: finished without asking. The person said yes on this phone — in another of the
  // apps, or before the phone dropped the subscription — and did not turn it off here.
  useEffect(() => {
    if (!api || state !== 'prompt' || !permissionGranted() || finishing) return;
    settling = true;
    tell(known);
    finishing = finishQuietly(api)
      .catch(() => null)
      .then((r) => {
        settling = false;
        tell(r?.ok ? 'on' : known);
      });
  }, [api, state]);

  const loadInboxCb = useCallback(async () => {
    if (!api) return;
    setInboxState('loading');
    const r = await loadInbox(api, { q: asked });
    if (r) {
      setItems(r.items);
      setTotal(r.total);
      setScreens(r.screens);
      setInboxState('ready');
    } else {
      setInboxState('error');
    }
  }, [api, asked]);

  const loadOlder = useCallback(async () => {
    if (!api) return;
    setInboxState('loading');
    const r = await loadInbox(api, { q: asked, offset: items.length });
    if (r) {
      // A notice that arrived meanwhile moved the pages by one: never the same notice twice.
      setItems((xs) => [...xs, ...r.items.filter((n) => !xs.some((x) => x.id === n.id))]);
      setTotal(r.total);
      setInboxState('ready');
    } else {
      setInboxState('error');
    }
  }, [api, asked, items.length]);

  // Load once when a signed-in client arrives, so the bell badge is right before the sheet is opened — and again when the
  // app's language changes (2026-11-26): the server says each notice in the language the app asks in.
  const locale = useLocale();
  useEffect(() => {
    void loadInboxCb();
  }, [loadInboxCb, locale]);

  // 2026-11-26 — a device with notifications on gives its language again, so its phone is pushed in it (push.ts).
  useEffect(() => {
    if (api && state === 'on') void giveLanguageAgain(api, locale);
  }, [api, state, locale]);

  const markRead = useCallback(
    async (id: string) => {
      if (!api) return;
      setItems((xs) => xs.map((x) => (x.id === id && !x.readAt ? { ...x, readAt: new Date().toISOString() } : x)));
      await api.markRead(id).catch(() => undefined);
    },
    [api],
  );

  const showOnScreen = useCallback(
    async (id: string): Promise<{ minutes?: number; error?: SbgError }> => {
      if (!api) return {};
      const r = await api.showOnScreen(id);
      if (r.error) return { error: r.error };
      return { minutes: narrow<{ minutes?: number }>(r.data ?? {}).minutes ?? 0 };
    },
    [api],
  );
  const takeOffScreen = useCallback(
    async (id: string): Promise<{ error?: SbgError }> => {
      if (!api) return {};
      const r = await api.takeOffScreen(id);
      return r.error ? { error: r.error } : {};
    },
    [api],
  );

  const markAllRead = useCallback(async () => {
    if (!api) return;
    setItems((xs) => xs.map((x) => (x.readAt ? x : { ...x, readAt: new Date().toISOString() })));
    await api.markAllRead().catch(() => undefined);
  }, [api]);

  const enable = useCallback(async () => {
    if (!api) return;
    setBusy('enable');
    setFlash(null);
    const r = await enablePush(api);
    setState(r.state);
    // A block or a dismiss is a soft 'warn' (the user chose this, and it's retryable); a real failure is 'danger'.
    const soft = r.reason === 'denied' || r.reason === 'dismissed';
    setFlash(r.ok ? { tone: 'ok', text: t('notify.flash.on') } : { tone: soft ? 'warn' : 'danger', text: failText(r.reason) });
    setBusy(null);
  }, [api]);

  const disable = useCallback(async () => {
    if (!api) return;
    setBusy('disable');
    setFlash(null);
    await disablePush(api);
    setState(await getPushState());
    setFlash({ tone: 'ok', text: t('notify.flash.off') });
    setBusy(null);
  }, [api]);

  const test = useCallback(async () => {
    if (!api) return;
    setBusy('test');
    setFlash(null);
    const r = await sendTestPush(api);
    setFlash(
      r.ok
        ? r.sent > 0
          ? { tone: 'ok', text: t('notify.flash.sent') }
          : { tone: 'warn', text: t('notify.flash.noDevices') }
        : { tone: 'danger', text: t('notify.flash.testFailed') },
    );
    setBusy(null);
  }, [api]);

  const clearFlash = useCallback(() => setFlash(null), []);

  // Read when drawn: the permission can be given in the phone's own settings while the app is open.
  const allowed = state === 'on' || permissionGranted();

  return { state, allowed, settling: settlingNow, busy, flash, enable, disable, test, clearFlash, items, unread, inboxState, loadInbox: loadInboxCb, markRead, markAllRead, total, search, setSearch, loadOlder, screens, showOnScreen, takeOffScreen };
}
