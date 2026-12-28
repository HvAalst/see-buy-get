// 2026-12-14 — FIRST, before the app's words and before anything reads what the phone keeps: a practice round, when the address
// asks for one, puts its stand-ins in place here (./learn/boot.ts). In the app as it is every day this does nothing.
import { practice } from './learn/boot';
import './english';
import { render } from 'preact';
import '../../shared/tokens.css';
import { App } from './app';
import { Safe } from '../../shared/ui/Safe';
import { agentConfig, shopVisitor } from './api';
import { countSteps } from '../../lib/sbg';
import { initI18n } from '../../shared/i18n';
import { signedInHere } from '../../shared/signedInHere';
import { startVisitIn } from '../../shared/visits';

/**
 * Agent PWA entry.
 *
 * `tokens.css` is imported first so the token layer (and the self-hosted Inter faces it
 * pulls) is in the document before any component style; `shared/ui` brings its own sheet in
 * via its index, and `app.tsx` brings the screen layout.
 *
 * The service worker is registered from inside App() via `useRegisterSW`, not here: the
 * plugin runs in `prompt` mode with no injected registration, so the update is only ever
 * applied by an explicit tap. A shopkeeper mid-queue never gets the ground moved under them.
 */
const host = document.getElementById('app');
initI18n(); // adopt the saved/device language + stamp <html lang/dir> before first paint
if (!practice) countSteps(agentConfig()); // how far people get, counted without them (shared/steps.ts)
if (!practice) startVisitIn('shop', () => !signedInHere() && shopVisitor()); // a visit that starts here: the poster's code (shared/visits.ts)
// A practice round that could not put its stand-ins in place does not start: said in place of the app, and no call is answered.
if (host && practice && !practice.safe) void import('../../shared/learn/PracticeCoach').then((m) => render(<m.PracticeBlocked />, host));
else if (host) render(<Safe><App /></Safe>, host);
// The strip that says each step of the round, over the app (fetched only for a round).
const round = practice;
if (round?.safe) void import('./learn/coach').then((m) => m.startCoach(round));
