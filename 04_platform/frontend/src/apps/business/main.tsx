// 2026-12-25 — FIRST, before the app's words and before anything reads what the phone keeps: a practice round, when the address
// asks for one, puts its stand-ins in place here (./learn/boot.ts). In the app as it is every day this does nothing.
import { practice } from './learn/boot';
import './english';
import { render } from 'preact';
import '../../shared/tokens.css';
import { keepNoReads } from '../../shared/readcache';
import { App } from './app';
import { Safe } from '../../shared/ui/Safe';
import { businessConfig } from './api';
import { countSteps } from '../../lib/sbg';
import { carryOnVisit } from '../../shared/visits';
import { initI18n } from '../../shared/i18n';

/**
 * Business app entry.
 *
 * The token layer before any component style, the locale stamped onto <html> before first paint.
 *
 * 2026-11-02 — it installs now, and still keeps no copy of its data: this app shows papers and containers somebody is
 * about to act on, and a cached copy is a copy that lies. Its service worker (registered in app.tsx, as every app's is)
 * keeps only the app itself; and the read cache that answers the other apps' reads in a dead spot is turned off for this
 * page before anything is asked — see vite.config.ts, its `business` entry.
 */
keepNoReads();
const host = document.getElementById('app');
initI18n();
if (!practice) countSteps(businessConfig()); // how far people get, counted without them (shared/steps.ts)
if (!practice) carryOnVisit(); // a visit to the site that goes on here (shared/visits.ts)
// A practice round that could not put its stand-ins in place does not start: said in place of the app, and no call is answered.
if (host && practice && !practice.safe) void import('../../shared/learn/PracticeCoach').then((m) => render(<m.PracticeBlocked />, host));
else if (host) render(<Safe><App /></Safe>, host);
// The strip that says each step of the round, over the app (fetched only for a round).
const round = practice;
if (round?.safe) void import('./learn/coach').then((m) => m.startCoach(round));
