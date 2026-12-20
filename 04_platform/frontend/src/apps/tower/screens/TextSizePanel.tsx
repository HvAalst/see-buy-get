import { useT } from '../../../shared/i18n';
import { ConsolePick } from '../ConsolePick';
import { setTextSize, useTextSize, type TextSize } from '../textSize';

/**
 * 2026-12-20 — TEXT SIZE in Settings, beside the language, for staff and companies alike. Changes the console at once; kept on this
 * computer (textSize.ts).
 */
export function TextSizePanel() {
  const t = useT();
  const size = useTextSize();
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.textSize.title')}</span>
      </div>
      <p class="cons__lede">{t('tower.textSize.lede')}</p>
      <ConsolePick
        label={t('tower.textSize.title')}
        value={size}
        onChange={(v) => setTextSize(v as TextSize)}
        options={[
          { value: 'standard', label: t('tower.textSize.standard') },
          { value: 'larger', label: t('tower.textSize.larger') },
        ]}
      />
    </section>
  );
}
