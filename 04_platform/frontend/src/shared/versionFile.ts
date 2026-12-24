import { useEffect, useState } from 'preact/hooks';

/*
 * 2026-12-10 — A NEW VERSION, LEARNED OF WITHOUT A SERVICE WORKER: the version.json a build writes beside the app (vite.config.ts),
 * read now and then; another version than the page's own is one waiting. For a screen nobody taps: a hub's wall board in a television's
 * browser, and — 2026-12-24, when this moved here from the Hub app — a business's board at seebuyget.com/tv, which keeps no worker.
 */

/** How often a screen asks whether a new version of the app waits. */
export const VERSION_ASK_MS = 60 * 60_000;

/** The app's version.json, as a build writes it: { "version": "…" }. */
export interface AppVersionFile {
  version?: string;
}

/** Is a version newer than the page's own waiting, by the version file? Only a file read whole that names another. */
export function versionFileWaits(own: string, file: AppVersionFile | null): boolean {
  return Boolean(own && file && typeof file.version === 'string' && file.version && file.version !== own);
}

/**
 * Reload on the new version, for a browser with no service worker: only once the app's own page answers (with no signal the browser
 * would show its own error page on the wall, so the reload is not tried: the board stays and it is tried again later).
 */
export async function reloadWithSignal(pageUrl: string, fetchFn: typeof fetch, reload: () => void): Promise<void> {
  const r = await fetchFn(pageUrl, { cache: 'no-store' });
  if (!r.ok) throw new Error(`the page answered ${r.status}`);
  reload();
}

/** The browser's own fetch, one function for every render (an effect's dependency). */
const pageFetch: typeof fetch = (u, i) => fetch(u, i);

/** Whether a new version waits, by the version file, read now and every hour (`on` only where the browser keeps no worker). */
export function useVersionFile(on: boolean, own: string, url: string, fetchFn: typeof fetch = pageFetch, everyMs = VERSION_ASK_MS): boolean {
  const [waits, setWaits] = useState(false);
  useEffect(() => {
    if (!on || !own) return;
    let live = true;
    const ask = async () => {
      try {
        const r = await fetchFn(url, { cache: 'no-store' });
        if (!r.ok) return;
        const file = (await r.json()) as AppVersionFile;
        if (live && versionFileWaits(own, file)) setWaits(true);
      } catch {
        /* no signal, or not the file: asked again within the hour */
      }
    };
    void ask();
    const timer = window.setInterval(() => void ask(), everyMs);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [on, own, url, fetchFn, everyMs]);
  return waits;
}
