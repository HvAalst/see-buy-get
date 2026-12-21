import { addEnglish } from '.';
import { en } from './catalogs/en';

/**
 * 2026-12-21 — THE COMMON ENGLISH, ADDED BY EACH APP THAT SHOWS IT (its english.ts imports this first). It used to come with
 * shared/i18n itself, so every app carried all of it in its first download (182 KB before compression). The front door
 * carries only the words its first screen shows (apps/home/startWords.ts) and fetches the rest straight after
 * (restOfEnglish); every other app adds the whole catalogue here, as before.
 */
addEnglish(en);
