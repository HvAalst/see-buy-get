import { LOCALE_ENDONYMS, getLocale, localesWithWords, setLocale, useLocale, useT, type Locale } from '../../../shared/i18n';
import { ConsolePick } from '../ConsolePick';

/**
 * 2026-12-17 — THE CONSOLE'S LANGUAGE (the owner: "an operations staff member can not change it's language settings, can you put a
 * language picker there as well?"). Every phone app has its language in Settings (shared/ui/LanguageSwitcher.tsx); the console had
 * none, so a member of staff or a company read it in whatever language the browser guessed. Here, in Settings for both: every
 * language with words written in, each named in itself, picked with the console's own picker (never a native list). The choice
 * flips the console at once and is remembered on this computer, as in the apps; the server answers in it too (the language
 * travels with every request). Staff help stays in English, and the panel says so.
 */
export function LanguagePanel() {
  const t = useT();
  useLocale(); // drawn again when the language changes
  const written = localesWithWords();
  if (written.length < 2) return null;
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('common.language')}</span>
      </div>
      <p class="cons__lede">{t('tower.settings.languageLede')}</p>
      <ConsolePick label={t('common.language')} value={getLocale()} onChange={(l) => setLocale(l as Locale)} options={written.map((l) => ({ value: l, label: LOCALE_ENDONYMS[l] }))} />
    </section>
  );
}
