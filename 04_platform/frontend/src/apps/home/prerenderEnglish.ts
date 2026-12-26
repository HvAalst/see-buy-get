import './english';
import { addEnglish, loadRestOfEnglish } from '../../shared/i18n';
import { enHelp } from '../../shared/i18n/catalogs/en.help';
import { en } from '../../shared/i18n/catalogs/en';
import { enHome } from '../../shared/i18n/catalogs/en.home';
import { enFront } from '../../shared/i18n/catalogs/en.front';
import { enPages } from '../../shared/i18n/catalogs/en.pages';
import { enForPartners } from '../../shared/i18n/catalogs/en.for-partners';
import { enPrivacy } from '../../shared/i18n/catalogs/en.privacy';
import { enEnergy } from '../../shared/i18n/catalogs/en.energy';

// 2026-12-21 — a visitor's first download carries only the first screen's words (english.ts); the built pages carry them all.
addEnglish({ ...en, ...enHome, ...enFront, ...enPages, ...enForPartners, ...enPrivacy, ...enEnergy });
void loadRestOfEnglish();

/** At build time every page is rendered, the help's among them: the front door's words and the help's, before any of it. */
addEnglish(enHelp);
