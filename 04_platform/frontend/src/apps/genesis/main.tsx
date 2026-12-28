import './english';
import { render } from 'preact';
import '../../shared/tokens.css';
import { App } from './app';
import { Safe } from '../../shared/ui/Safe';
import { sendConfig, sendVisitor } from './api';
import { countSteps } from '../../lib/sbg';
import { signedInHere } from '../../shared/signedInHere';
import { startVisitIn } from '../../shared/visits';
import { initI18n } from '../../shared/i18n';

/**
 * Send PWA entry.
 *
 * NOTE the split identity, on purpose: the app id (source folder, SBG_APP, tsconfig path)
 * is `genesis`; the thing the user installs is "Send" and it ships at `/send/`. Anything
 * user-visible — manifest, title, install prompt — says Send.
 *
 * `tokens.css` is imported first so the token layer (and the self-hosted Inter faces it
 * pulls) is in the document before any component style; `shared/ui` brings its own sheet in
 * via its index, and `app.tsx` brings the screen layout.
 *
 * The service worker is registered from inside App() via `useRegisterSW`, not here: the
 * plugin runs in `prompt` mode with no injected registration, so the update is only ever
 * applied by an explicit tap.
 */
const host = document.getElementById('app');
initI18n(); // adopt the saved/device language + stamp <html lang/dir> before first paint
countSteps(sendConfig()); // how far people get, counted without them (shared/steps.ts)
startVisitIn('send', () => !signedInHere() && sendVisitor()); // a visit to the site that goes on here, or starts here: the poster's code (shared/visits.ts)
// 2026-11-18 — the page arrives with a short summary for readers that run no script (scripts/send-head.mjs): the app takes its place.
if (host) {
  host.textContent = '';
  render(<Safe><App /></Safe>, host);
}
