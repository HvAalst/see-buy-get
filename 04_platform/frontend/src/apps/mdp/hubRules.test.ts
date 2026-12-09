import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import * as app from './hubRules';
import { CM, KG } from './carriers';

/*
 * 2026-12-09 — THE APP'S RULES ARE THE SERVER'S (the owner: "Use the same rule the app uses; import it, never a copy"). The app is
 * built from its own folder only (the frontend's Docker build copies 04_platform/frontend, and vite serves nothing outside it), so it
 * cannot import the server's code; it keeps its one module, hubRules.ts, used by its cards and its "Learn more" examples alike. This
 * test holds that module to the server: it reads the server's own source — the medium parcel's band and the standard bag
 * (pudo.config.ts), `carrierHolds` (hub-carrier.service.ts), `hubLevelOf` and `bagPlacesOf` (hub-level.ts) — runs the server's
 * functions as written, and fails the day a number or a rule differs from the app's, over every size and level the app can show.
 */

const backend = (file: string) => readFileSync(join('..', 'backend', 'src', 'modules', 'pudo', file), 'utf8').replace(/\r\n/g, '\n');
const config = backend('pudo.config.ts');
const carrier = backend('hub-carrier.service.ts');
const level = backend('hub-level.ts');

/** A number the server's source declares: `export const NAME = 2_000;`. */
function constOf(src: string, name: string): number {
  const m = new RegExp(`export const ${name}\\s*=\\s*([\\d_]+)\\s*;`).exec(src);
  if (!m) throw new Error(`${name} not found in the server's source`);
  return Number(m[1].replace(/_/g, ''));
}

/** The server's own function, as written in its source, run here with the given names in scope. */
function serverFunction<F>(src: string, name: string, scope: Record<string, unknown>): F {
  const start = src.indexOf(`export function ${name}(`);
  if (start < 0) throw new Error(`${name} not found in the server's source`);
  const end = src.indexOf('\n}\n', start);
  const js = ts.transpileModule(src.slice(start + 'export '.length, end + 2), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const names = Object.keys(scope);
  return new Function(...names, `${js}\nreturn ${name};`)(...names.map((n) => scope[n])) as F;
}

const medium = /\{ size: 'M', maxCm: \[(\d+), (\d+), (\d+)\], maxKg: (\d+) \}/.exec(config);
const BAG = constOf(config, 'BAG_CAPACITY_UNITS');
const MEDIUM_CM3 = medium ? Number(medium[1]) * Number(medium[2]) * Number(medium[3]) : NaN;
const MEDIUM_KG = medium ? Number(medium[4]) : NaN;

describe("the app's hub rules are the server's", () => {
  it('the medium parcel and the standard bag', () => {
    expect(medium).not.toBeNull();
    expect(app.MEDIUM_CM).toEqual([Number(medium![1]), Number(medium![2]), Number(medium![3])]);
    expect(app.MEDIUM_KG).toBe(MEDIUM_KG);
    expect(app.MEDIUM_CM3).toBe(MEDIUM_CM3);
    expect(app.BAG_UNITS).toBe(BAG);
  });

  it('what a carrier holds, over every size the app lets a hub type', () => {
    const server = serverFunction<typeof app.carrierHolds>(carrier, 'carrierHolds', { MEDIUM_CM3, MEDIUM_KG, BAG_CAPACITY_UNITS: BAG });
    const sides = [CM.min, 45, 80, 120, 150, 200, CM.max];
    const kgs = [KG.min, 50, 100, 500, 1000, KG.max];
    for (const lengthCm of sides) for (const widthCm of sides) for (const heightCm of sides) for (const maxKg of kgs) {
      const c = { lengthCm, widthCm, heightCm, maxKg };
      expect(app.carrierHolds(c)).toEqual(server(c));
    }
  });

  it("a hub's level and the places a bag takes, at every edge", () => {
    const names = ['THIN_MOST_PER_DAY', 'THIN_MOST_PEOPLE', 'STANDARD_MOST_PER_DAY', 'STANDARD_MOST_PEOPLE', 'SORT_CENTRE_FROM_DOORS'] as const;
    const scope: Record<string, unknown> = { BAG_CAPACITY_UNITS: BAG };
    for (const n of names) {
      scope[n] = constOf(level, n);
      expect(app[n]).toBe(scope[n]);
    }
    const serverLevel = serverFunction<typeof app.hubLevelOf>(level, 'hubLevelOf', scope);
    const serverPlaces = serverFunction<(units: number | undefined) => number>(level, 'bagPlacesOf', scope);
    for (const sortPerDay of [undefined, 0, 150, 151, 2000, 2001]) for (const people of [0, 2, 3, 10, 11]) for (const doors of [constOf(level, 'DOORS_MIN'), 2, constOf(level, 'DOORS_MAX')]) {
      expect(app.hubLevelOf({ sortPerDay, people, doors })).toBe(serverLevel({ sortPerDay, people, doors }));
    }
    for (let units = 1; units <= 60; units += 1) expect(app.bagPlaces(units)).toBe(serverPlaces(units));
  });
});
