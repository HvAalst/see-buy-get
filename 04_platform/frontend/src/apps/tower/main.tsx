// First: the console's own words, which no other app carries — before any module that may read one is evaluated.
import './english';
import { render } from 'preact';
import '../../shared/tokens.css';
import { App } from './app';
import { initI18n } from '../../shared/i18n';
import { listenForInstall } from '../../shared/install';
import { registerNoticeWorker } from './noticeWorker';

/**
 * Operator console entry.
 *
 * Same first two lines as every other app — the token layer before any component style, the locale
 * adopted and stamped onto <html> before first paint. Its worker (2026-12-05) is for notices only: it shows a notice
 * and opens a window, and handles no request — an operator acts on a queue, and a cached queue is a queue that lies.
 * Its update path is the browser's own reload. The browser's offer to install it is held from the moment it loads, for
 * the Install button in a member of staff's Settings.
 */
const host = document.getElementById('app');
initI18n();
listenForInstall();
registerNoticeWorker();
if (host) render(<App />, host);
