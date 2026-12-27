import './english';
import { render } from 'preact';
import '../../shared/tokens.css';
import { App } from './app';
import { Safe } from '../../shared/ui/Safe';
import { initI18n } from '../../shared/i18n';
import { startApp } from '../../shared/takeVersion';

/**
 * 2026-12-24 — seebuyget.com/tv, the page a television opens (the owner, of their own: "It would be better … to open the sbg app and
 * connect the screen in a smart way"). It keeps no worker and nothing but its key: a screen on a wall is on the building's own line,
 * and a board from memory would say what is no longer so.
 */
const host = document.getElementById('app');
initI18n(); // the television's own language, or the one chosen on it, stamped onto <html> before first paint
// 2026-12-24 — through startApp: a board that fills the screen takes a new version without the page being loaded again, and the
// new version stops this one before it mounts itself (shared/takeVersion.ts).
if (host) {
  startApp(() => {
    render(<Safe byItself={60}><App /></Safe>, host);
    return () => render(null, host);
  });
}
