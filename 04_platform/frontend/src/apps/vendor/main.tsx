import './english';
import { render } from 'preact';
import '../../shared/tokens.css';
import { App } from './app';
import { Safe } from '../../shared/ui/Safe';
import { vendorConfig } from './api';
import { countSteps } from '../../lib/sbg';
import { initI18n } from '../../shared/i18n';

/**
 * Vendor PWA entry — the merchant console: the parcel MINT (genesis) surface.
 *
 * `tokens.css` is imported first so the token layer (and the self-hosted Inter faces it
 * pulls) is in the document before any component style; `shared/ui` brings its own sheet in
 * via its index, and `app.tsx` brings the screen layout.
 *
 * The service worker is registered from inside App() via `useRegisterSW`, not here: the
 * plugin runs in `prompt` mode with no injected registration, so the update is only ever
 * applied by an explicit tap. A merchant mid-mint never gets the ground moved under them.
 */
const host = document.getElementById('app');
initI18n(); // adopt the saved/device language + stamp <html lang/dir> before first paint
countSteps(vendorConfig()); // how far people get, counted without them (shared/steps.ts)
if (host) render(<Safe><App /></Safe>, host);
