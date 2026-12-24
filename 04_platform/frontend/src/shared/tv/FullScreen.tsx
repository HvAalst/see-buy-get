import { useEffect, useState } from 'preact/hooks';
import { useT } from '../i18n';
import { Icon } from '../ui';
import './connect.css';

/**
 * 2026-12-24 — THE WHOLE SCREEN, FOR A BOARD (a television's browser keeps its address bar over the page): offered where the browser
 * can, gone once it is so, back when it is left. A page may not take the whole screen by itself — it needs one press of the remote —
 * so it is a button, and the one thing on a board that can be pressed.
 */
export function FullScreen() {
  const t = useT();
  const [on, setOn] = useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenElement));
  useEffect(() => {
    const said = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', said);
    return () => document.removeEventListener('fullscreenchange', said);
  }, []);
  if (on || typeof document === 'undefined' || !document.fullscreenEnabled) return null;
  return (
    <button type="button" class="tvfull" onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined)}>
      <Icon name="expand" size={20} />
      <span>{t('screens.fullScreen')}</span>
    </button>
  );
}
