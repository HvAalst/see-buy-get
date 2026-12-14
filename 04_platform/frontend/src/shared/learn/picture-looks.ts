import ui from '../ui/ui.css?inline';
import screens from '../screens.css?inline';

/**
 * 2026-12-14 — the looks an app's picture is drawn with where that app's sheets are not loaded (the console's To check): the
 * shared components' sheet and the apps' screens sheet, as text for a shadow root, so they reach the picture and nothing
 * else. Loaded only when such a picture is shown.
 */
export const PICTURE_LOOKS = `${ui}\n${screens}`;
