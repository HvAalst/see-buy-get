import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * 2026-12-05 — EVERY ID NUMBER TYPED, AND EVERY PHOTO OF AN ID TAKEN, SAYS WHAT THE COUNTRY'S LAW ASKS (the owner: "In the
 * Netherlands it is recommended not to share bsn as it is used for identity fraud. The use of id in combination with names
 * should be minimum for public use in fact"). Under every field where an ID number is typed, <IdNumberNote> — never the
 * citizen service number, and "from another country?" once a number looks like one or was refused as one — and the screen
 * sends that answer; beside every photo of an ID, <BsnCoverNote> — cover it first. Read from the source, as the other guards
 * are: a field or a photo added later without its note fails here.
 */
const SRC = join(__dirname, '..');

function sourcesOf(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sourcesOf(path));
    else if (name.endsWith('.tsx') && !name.endsWith('.test.tsx')) out.push(path);
  }
  return out;
}

const files = [...sourcesOf(join(SRC, 'apps')), ...sourcesOf(join(SRC, 'shared'))].map((path) => ({
  path,
  name: relative(SRC, path).split(sep).join('/'),
  src: readFileSync(path, 'utf8'),
}));
const count = (src: string, re: RegExp) => (src.match(new RegExp(re.source, 'g')) ?? []).length;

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

/** An upload of a photo of an ID, by its kind; the Business app's representative's ID; the console's fleet papers (fleets.ts). */
const ID_PHOTO = /upload\w*\(\s*'kyc_id'/;
const EXTRA_PHOTOS: Record<string, RegExp> = {
  'apps/business/screens/ChooseScreen.tsx': /paperStep\('representative_id'\)/,
  // 2026-12-25 — the check's papers moved off the start screen into the sheet it opens, and the note went with them.
  'apps/business/screens/BusinessCheck.tsx': /CHECK_PAPERS\.map/,
  'apps/tower/screens/FleetsPanel.tsx': /FLEET_PAPERS\.map/,
};

/** A field an ID number is typed in: bound to one by name, the front door's own field() for it, or one of these by its id. */
const ID_FIELD = /<input\b[^>]*\bvalue=\{[\w.?]*(?:nationalId|NationalId|idNumber)\}/;
const EXTRA_FIELDS: Record<string, RegExp> = {
  'apps/home/screens/JoinScreen.tsx': /field\('fleet-owner-id'/,
  'apps/tower/screens/FleetsPanel.tsx': /field\('ownerNationalId'\)/,
  'shared/account/IdDisputeCase.tsx': /id="id-own"/,
  'apps/tower/screens/IdDisputesScreen.tsx': /t\('tower\.ids\.readLabel'\)/,
};

/** Where a screen's answer is sent, where it is not the screen itself; and how, where it is not by name. */
const SENT_FROM: Record<string, string> = {
  'apps/home/screens/JoinScreen.tsx': 'apps/home/logic.ts',
  'apps/fleet/screens/DriversScreen.tsx': 'apps/fleet/useFleetApp.ts',
  'apps/tower/screens/FleetsPanel.tsx': 'apps/tower/fleets.ts',
};
const SENT_AS: Record<string, RegExp[]> = {
  // The card read: the answer handed from the row's form to its read, and from there to the server.
  'apps/tower/screens/IdDisputesScreen.tsx': [/onRead\(number\.trim\(\), foreign\)/, /readIdCard\([^)]*\bforeign\)/],
  // 2026-12-06 — the number on a driver's card at a counter: handed to the screen's check, which both apps send (below).
  'shared/ui/BadgeHolder.tsx': [/check\(pass, number, foreign\)/],
};
/** The console and the Business app are drawn in the console's look; the front door and the account screens load no short forms. */
const CONSOLE_LOOK = /^apps\/(tower|business)\//;
const PLAIN = /^(apps\/home\/|shared\/account\/)/;

const photos = files
  .map((f) => ({ ...f, sites: count(f.src, ID_PHOTO) + (EXTRA_PHOTOS[f.name]?.test(f.src) ? 1 : 0), notes: count(f.src, /<BsnCoverNote\b/) }))
  .filter((f) => f.sites > 0);
const fields = files
  .map((f) => ({ ...f, sites: count(f.src, ID_FIELD) + (EXTRA_FIELDS[f.name]?.test(f.src) ? 1 : 0), notes: count(f.src, /<IdNumberNote\b/) }))
  .filter((f) => f.sites > 0);

describe('every ID number typed, and every photo of an ID, says what the country’s law asks', () => {
  it('beside every photo of an ID: cover the citizen service number', () => {
    for (const f of photos) expect(f.notes, `${f.name}: ${f.sites} photo(s) of an ID, ${f.notes} <BsnCoverNote>`).toBeGreaterThanOrEqual(f.sites);
    // The photos of 2026-12-05: the front door's three, the Driver app's four, the Fleet app's two, the Shop's, the Hub's,
    // the Business app's two and the console's fleet papers. One that disappears from this list was renamed, not covered.
    expect(photos.map((f) => f.name).sort()).toEqual(
      [
        'apps/agent/screens/HomeScreen.tsx',
        'apps/business/screens/BusinessCheck.tsx',
        'apps/business/screens/ChooseScreen.tsx',
        'apps/driver/screens/BadgePhotoSheet.tsx',
        'apps/driver/screens/FleetSheet.tsx',
        'apps/driver/screens/HomeScreen.tsx',
        'apps/driver/screens/IdPhotoCard.tsx',
        'apps/fleet/screens/BadgePhotoSheet.tsx',
        'apps/fleet/screens/DriversScreen.tsx',
        'apps/home/screens/JoinScreen.tsx',
        'apps/mdp/screens/HomeScreen.tsx',
        'apps/tower/screens/FleetsPanel.tsx',
      ].sort(),
    );
    expect(photos.find((f) => f.name === 'apps/home/screens/JoinScreen.tsx')?.notes).toBeGreaterThanOrEqual(3);
    // The dispute's photograph of the card covers it too, under the country of the reader's own number.
    expect(files.find((f) => f.name === 'shared/account/IdDisputeCase.tsx')?.src).toMatch(/<BsnCoverNote plain country=\{status\.idCountry\} \/>/);
  });

  it('under every field an ID number is typed in: never the citizen service number, and the answer sent', () => {
    for (const f of fields) {
      expect(f.notes, `${f.name}: ${f.sites} ID number field(s), ${f.notes} <IdNumberNote>`).toBeGreaterThanOrEqual(f.sites);
      const sender = SENT_FROM[f.name] ? readFileSync(join(SRC, SENT_FROM[f.name]), 'utf8') : f.src;
      for (const sent of SENT_AS[f.name] ?? [/[fF]oreignDocument: true/]) expect(sender, `${f.name}: the answer "from another country" is never sent`).toMatch(sent);
    }
    // The front door has two fields (a driver's or a shop's ID number, a fleet owner's) and the question on the steps after
    // them, where the server's refusal of a BSN is read: one that disappears was removed, not moved. A dispute opened from
    // that refusal carries the answer given there.
    const frontDoor = files.find((f) => f.name === 'apps/home/screens/JoinScreen.tsx')!;
    expect(count(frontDoor.src, /<IdNumberNote\b/)).toBeGreaterThanOrEqual(3);
    expect(frontDoor.src).toMatch(/<IdDisputeOpen\b[^>]*preset=\{\{[^}]*\bforeignDocument: state\.form\.foreignDocument\b/);
    expect(fields.map((f) => f.name).sort()).toEqual(
      [
        'apps/fleet/screens/DriversScreen.tsx',
        'apps/home/screens/JoinScreen.tsx',
        'apps/tower/screens/FleetsPanel.tsx',
        'apps/tower/screens/IdDisputesScreen.tsx',
        'apps/tower/screens/QueuesScreen.tsx',
        'shared/account/IdDisputeCase.tsx',
        'shared/account/IdDisputeOpen.tsx',
        'shared/account/TroubleSheet.tsx',
        // 2026-12-06 — a counter with no badge photo checks the number on the driver's card (the Shop and Hub apps).
        'shared/ui/BadgeHolder.tsx',
      ].sort(),
    );
    // Both counter apps send the answer "from another country" with that check.
    for (const persona of ['agent', 'mdp']) {
      expect(readFileSync(join(SRC, `lib/sbg/personas/${persona}.ts`), 'utf8'), `${persona}: the check of a card's number never says "from another country"`).toMatch(
        /checkBadgeId:[^;]*foreignDocument \? \{ foreignDocument: true \}/,
      );
    }
    // A number shaped like a BSN, where the BSN is kept out, never leaves the counter's phone unless the card is from elsewhere.
    expect(files.find((f) => f.name === 'shared/ui/BadgeHolder.tsx')?.src).toMatch(/const heldBack = !foreign && noBsnIn\(country\) && looksLikeBsn\(number\);/);
    expect(files.find((f) => f.name === 'shared/ui/BadgeHolder.tsx')?.src).toMatch(/if \(!number \|\| heldBack \|\| busy\) return;/);
  });

  it('each note in its screen’s look, in words its app has loaded, and told what is typed where the country is known', () => {
    for (const f of files) {
      for (const note of [...elements(f.src, 'IdNumberNote'), ...elements(f.src, 'BsnCoverNote')]) {
        if (CONSOLE_LOOK.test(f.name)) expect(note, `${f.name}: ${note}`).toMatch(/\blook="console"/);
        else expect(note, `${f.name}: ${note}`).not.toMatch(/\blook=/);
        if (PLAIN.test(f.name)) expect(note, `${f.name}: ${note}`).toMatch(/\bplain\b/);
        if (note.startsWith('<IdNumberNote') && /\bcountry=/.test(note)) expect(note, `${f.name}: ${note}`).toMatch(/\btyped=\{/);
      }
    }
  });
});
