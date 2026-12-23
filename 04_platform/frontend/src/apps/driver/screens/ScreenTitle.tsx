import { ReadAloud } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';

/**
 * A screen's name, and the small speaker that reads the screen out beside it (the owner, 2026-12-23: "The read aloud and show the
 * tips are too dominant and in the wrong place"). It was a wide pill in the middle or at the foot of a screen, where the next
 * thing to do should be. A phone that cannot speak shows the name alone.
 */
export function ScreenTitle({ title, aloud }: { title: string; aloud: () => string }) {
  const t = useT();
  return (
    <div class="scr__head">
      <h1 class="scr__title">{title}</h1>
      <ReadAloud compact text={aloud} label={t('driver.readAloud')} />
    </div>
  );
}
