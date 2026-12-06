import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * 2026-12-04 — EVERY COUNTER FIELD A DRIVER'S PASS IS SCANNED INTO SHOWS WHO THE PASS IS (the owner: "go ahead with your
 * suggestions only"): the driver's badge photo, name and plate under it (shared/ui/BadgeHolder), so whoever hands a parcel,
 * a bag or a hub's carriers over sees who they hand them to. Read from the source, as the other guards are: a pass field
 * added to the Shop or the Hub app later without it fails here, and so does a card given no way to read the badge by the
 * screen it is on. The Driver app's take-over at a breakdown is one driver's to another, not a counter's. 2026-12-06 — and each
 * is given the way to check the number on the driver's card where no badge photo is shown (the owner: "we can ask the number
 * on the id document for dutch nationals").
 */
const COUNTER_APPS = ['agent', 'mdp'];

function screensOf(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...screensOf(path));
    else if (name.endsWith('.tsx') && !name.endsWith('.test.tsx')) out.push(path);
  }
  return out;
}

/** Every self-closing `<Name … />` in a source, as written (a prop may hold an arrow, so not cut at its `>`). */
function elements(src: string, name: string): string[] {
  const out: string[] = [];
  const open = new RegExp(`<${name}\\b`, 'g');
  for (let m = open.exec(src); m; m = open.exec(src)) {
    const end = src.indexOf('/>', m.index);
    if (end > 0) out.push(src.slice(m.index, end + 2));
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const files = COUNTER_APPS.flatMap((app) => screensOf(join(__dirname, app)));

/** Every pass field of the counter apps, with the BadgeHolder under it (or none) and how it reads. */
function passFields() {
  return files.flatMap((file) => {
    const src = readFileSync(file, 'utf8');
    return elements(src, 'ScanField')
      .filter((field) => /\bexpect="badge"/.test(field))
      .map((field) => {
        const value = /\bvalue=\{([^}]+)\}/.exec(field)?.[1]?.trim() ?? '';
        const holder = value ? new RegExp(`<BadgeHolder\\s+shown=\\{${escape(value)}\\}\\s+read=\\{([^}]+)\\}\\s+checkId=\\{([^}]+)\\}\\s*/>`).exec(src) : null;
        return { file, value, read: holder?.[1]?.trim(), checkId: holder?.[2]?.trim() };
      });
  });
}

describe('a counter field for a driver’s pass shows who the pass is', () => {
  it('has who the pass is under every pass field in the Shop and Hub apps, read from what is in that field', () => {
    const fields = passFields();
    for (const f of fields) {
      expect(f.value, `${basename(f.file)}: a pass field with no value`).toBeTruthy();
      expect(f.read, `${basename(f.file)}: the pass field for ${f.value} shows nobody (<BadgeHolder shown={${f.value}} read={…} checkId={…} />)`).toBeTruthy();
      expect(['undefined', 'null'], `${basename(f.file)}: who the pass is is never read`).not.toContain(f.read);
      expect(f.checkId, `${basename(f.file)}: the pass field for ${f.value} cannot check the number on the driver’s card`).toBeTruthy();
      expect(['undefined', 'null'], `${basename(f.file)}: the number on the driver’s card is never checked`).not.toContain(f.checkId);
    }
    // The six of 2026-12-04: the Shop's hand-over to the bus and to a business's driver; the Hub's loading, hand-over of a
    // called-off box, its carriers sent with a driver, and a bag taken over from another country.
    expect(fields.map((f) => basename(f.file))).toEqual(
      expect.arrayContaining(['CarrierMovesCard.tsx', 'DoorHandoverCard.tsx', 'HandoverCard.tsx', 'HandoverScreen.tsx', 'LoadScreen.tsx', 'TransferFields.tsx']),
    );
  });

  it('gives a card that is handed its way of reading the badge that way, wherever the card is used', () => {
    const cards = passFields().filter((f) => f.read === 'readBadge');
    expect(cards.map((f) => basename(f.file)).sort()).toEqual(['DoorHandoverCard.tsx', 'TransferFields.tsx']);
    for (const { file, checkId } of cards) {
      expect(checkId, `${basename(file)}: the card checks the number some other way than it is handed`).toBe('checkBadgeId');
      const name = basename(file, '.tsx');
      const uses = files.filter((f) => f !== file).flatMap((f) => elements(readFileSync(f, 'utf8'), name).map((jsx) => ({ in: basename(f), jsx })));
      expect(uses.length, `${name} is used nowhere`).toBeGreaterThan(0);
      for (const use of uses) {
        expect(use.jsx, `${use.in}: <${name}> is not given readBadge={…}`).toMatch(/\breadBadge=\{(?!undefined\})[^}]+\}/);
        expect(use.jsx, `${use.in}: <${name}> is not given checkBadgeId={…}`).toMatch(/\bcheckBadgeId=\{(?!undefined\})[^}]+\}/);
      }
    }
  });
});
