import { useEffect, useState } from 'preact/hooks';

/**
 * 2026-12-10 — THE BROWSER'S INSTALL OFFER, KEPT FROM THE FIRST MOMENT (the coordinator's round 15).
 *
 * Chrome, Edge and Samsung's browser offer an install once, early (`beforeinstallprompt`), and an offer nobody is listening
 * for is gone. So this is the one part of installing in a page's first download: it keeps the offer, and its own little bar
 * away, from the moment the page's code runs — and nothing else. The call to install, its steps, its pictures and its sheet
 * (install.ts, InstallBar.tsx) are fetched later, and on the front page only where it could be offered at all: an offer was
 * kept, or this is a phone (Android, an iPhone or iPad) not already running installed. A desk browser with no offer fetches
 * none of it.
 */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let kept: InstallPromptEvent | null = null;
let installedHere = false;
let listening = false;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());

/** The offer the browser made, if it made one and it is not spent. */
export const keptOffer = (): InstallPromptEvent | null => kept;
/** The offer is spent (asked once, whatever the answer): the browser makes a new one later if it can. */
export function spendOffer(): void {
  kept = null;
  tell();
}
/** Installed from the browser while this page was open (`appinstalled`). */
export const installedNow = (): boolean => installedHere;
/** Told when an offer comes, or the app is installed. */
export function watchOffer(w: () => void): () => void {
  watchers.add(w);
  return () => void watchers.delete(w);
}

/** Keep the browser's install offer from the moment the code runs. Safe to call more than once. */
export function keepInstallOffer(win: Window | undefined = globalThis.window): void {
  if (listening || !win?.addEventListener) return;
  listening = true;
  win.addEventListener('beforeinstallprompt', (e) => {
    // Its own mini bar stays away: ours explains first, and installs only when asked to.
    e.preventDefault();
    kept = e as InstallPromptEvent;
    tell();
  });
  win.addEventListener('appinstalled', () => {
    kept = null;
    installedHere = true;
    tell();
  });
}
keepInstallOffer();

/**
 * Whether installing could be offered here, asked before any of its code is fetched: an offer kept, or a phone that is not
 * running installed (the same two questions as frontDoor's isInstalledApp and install.ts's platformOf, asked small).
 */
export function mayOfferInstall(nav: (Navigator & { standalone?: boolean }) | undefined = globalThis.navigator, standalone = Boolean(globalThis.matchMedia?.('(display-mode: standalone)').matches)): boolean {
  const phone = /android|iphone|ipad|ipod/i.test(nav?.userAgent ?? '') || (/macintosh/i.test(nav?.userAgent ?? '') && (nav?.maxTouchPoints ?? 0) > 1);
  return Boolean(kept) || (phone && !standalone && !nav?.standalone);
}

/** The same, kept up to date: an offer that comes later turns it on. */
export function useMayOfferInstall(): boolean {
  const [, seen] = useState(0);
  useEffect(() => watchOffer(() => seen((n) => n + 1)), []);
  return mayOfferInstall();
}
