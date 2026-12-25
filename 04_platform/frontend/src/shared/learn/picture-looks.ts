import ui from '../ui/ui.css?inline';
import screens from '../screens.css?inline';
import consoleLooks from '../console.css?inline';
import tower from '../../apps/tower/tower.css?inline';
import business from '../../apps/business/business.css?inline';

/**
 * 2026-12-14 — the looks an app's picture is drawn with where that app's sheets are not loaded (the console's To check): the
 * shared components' sheet and the apps' screens sheet, as text for a shadow root, so they reach the picture and nothing
 * else. Loaded only when such a picture is shown.
 */
export const PICTURE_LOOKS = `${ui}\n${screens}`;

/**
 * 2026-12-25 — the Business app is drawn in the console's own classes (cons__panel, crow, ctag, cbtn …): its pictures also
 * get the sheets the Business app loads for them. Added for that group only, so no other picture carries their weight.
 */
export function looksFor(group: string): string {
  return group === 'business' ? `${PICTURE_LOOKS}\n${consoleLooks}\n${tower}\n${business}` : PICTURE_LOOKS;
}
