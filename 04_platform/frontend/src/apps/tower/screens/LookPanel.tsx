import { useT } from '../../../shared/i18n';
import { ConsolePick } from '../ConsolePick';
import { setLook, useLook, type LookChoice } from '../look';

/**
 * 2026-12-25 — LIGHT OR DARK in Settings, beside the text size, for staff and companies alike (the owner: "for the staff console, make
 * sure there is a dark modus"). Changes the console at once; kept on this computer (look.ts). The start is "as this computer is set".
 */
export function LookPanel() {
  const t = useT();
  const choice = useLook();
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.look.title')}</span>
      </div>
      <p class="cons__lede">{t('tower.look.lede')}</p>
      <ConsolePick
        label={t('tower.look.title')}
        value={choice}
        onChange={(v) => setLook(v as LookChoice)}
        options={[
          { value: 'auto', label: t('tower.look.auto') },
          { value: 'light', label: t('tower.look.light') },
          { value: 'dark', label: t('tower.look.dark') },
        ]}
      />
    </section>
  );
}
