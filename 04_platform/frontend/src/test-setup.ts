// The clock moved forward, where a run asks for it (SBG_TEST_DAYS_AHEAD: .github/workflows/clock-ahead.yml); else nothing. First, before
// anything reads the day.
import '../../backend/test/days-ahead';
// Every app's words for the tests: each app's own and the console's, which in a running app each app adds for itself
// (its english.ts).
import './shared/i18n/base';
import { addEnglish } from './shared/i18n';
import { enTowerAll } from './shared/i18n/catalogs/en.tower';
import { enApps } from './shared/i18n/catalogs/en.apps';

addEnglish({ ...enApps, ...enTowerAll });
