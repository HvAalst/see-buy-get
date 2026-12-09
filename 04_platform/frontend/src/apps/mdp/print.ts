/*
 * 2026-12-09 — PRINTING IN A BATCH (hub plan part 8; the owner, D10: "a" — the computer's own print screen for batches now, the
 * file for a thermal label printer kept, a print bridge later if asked). Several bag tags in one page, each on a page the size of
 * its label; the bay cards and the load-out lists are made by bays.ts and outOnTime.ts. Printed through the slide-up's Print,
 * which opens the phone's or computer's own print screen.
 */

/**
 * The most tags read and printed at once. 2026-12-09 — read in one call since weakness A2 (GET mdps/:id/bag-tags), whose most is the
 * same 200 (BAG_TAGS_AT_ONCE on the server); before, each was read one after the other, and the most was 50.
 */
export const TAGS_AT_ONCE = 200;

/** A bag's tag as the server drew it: its number, its picture, and the same for a thermal label printer. */
export interface BagTagGot {
  code: string;
  svg: string;
  zpl?: string;
}

/** The server's one answer for a batch of tags (GET mdps/:id/bag-tags): the tags drawn, and the codes not standing at this hub. */
export interface BagTagsRead {
  items?: Array<{ code?: string; svg?: string; zpl?: string }>;
  notHere?: string[];
}

/**
 * 2026-12-09 — THE TAGS OF A BATCH, FROM ONE READ (weakness A2): those drawn, in the order they were chosen; and those left out — not
 * standing at this hub any more, or not drawn — named, so the screen says which.
 */
export function tagsOfBatch(asked: readonly string[], read: BagTagsRead | null | undefined): { got: BagTagGot[]; left: string[] } {
  const drawn = new Map<string, BagTagGot>();
  for (const tag of read?.items ?? []) {
    if (!tag.code || !tag.svg) continue;
    drawn.set(tag.code.toUpperCase(), { code: tag.code, svg: tag.svg, ...(tag.zpl ? { zpl: tag.zpl } : {}) });
  }
  const got: BagTagGot[] = [];
  const left: string[] = [];
  for (const code of asked) {
    const tag = drawn.get(code.toUpperCase());
    if (tag) got.push(tag);
    else left.push(code);
  }
  return { got, left };
}

const ESCAPED: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPED[c]);

/** The size a tag says it is in millimetres (`width="100mm" height="60mm"`), or null where it says none. */
export function tagSizeMm(svg: string): { width: number; height: number } | null {
  const open = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const width = /\bwidth="(\d+(?:\.\d+)?)mm"/i.exec(open)?.[1];
  const height = /\bheight="(\d+(?:\.\d+)?)mm"/i.exec(open)?.[1];
  return width && height ? { width: Number(width), height: Number(height) } : null;
}

/**
 * THE TAGS, ONE A PAGE: each tag as the server drew it, on a page the size of the label it says it is — so a label printer chosen
 * in the print screen prints one tag a label, and a sheet printer one a sheet. The page itself is white with no colour of its own.
 * Nothing to print where no tag came.
 */
export function bagTagsPage(tags: readonly BagTagGot[], title: string, lang: string): string | null {
  if (!tags.length) return null;
  const size = tagSizeMm(tags[0].svg);
  const page = size ? `@page { size: ${size.width}mm ${size.height}mm; margin: 0; }` : '@page { margin: 12mm; }';
  const style =
    `${page} html, body { margin: 0; background: #fff; color: #000; }` +
    ' .tag { break-after: page; page-break-after: always; } .tag:last-child { break-after: auto; page-break-after: auto; } .tag svg { display: block; max-width: 100%; height: auto; }';
  const body = tags.map((tag) => `<section class="tag" data-code="${esc(tag.code)}">${tag.svg}</section>`).join('');
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${style}</style></head><body>${body}</body></html>`;
}

/** The tags for a thermal label printer, one file: each tag's own label, one after the other. Null where none has one. */
export function bagTagsZpl(tags: readonly BagTagGot[]): string | null {
  const labels = tags.map((tag) => tag.zpl?.trim()).filter((z): z is string => Boolean(z));
  return labels.length ? `${labels.join('\n')}\n` : null;
}

/** What is chosen of a list, in the list's own order: a box ticked twice is one, a choice no longer listed is let go. */
export function chosenOf<T>(rows: readonly T[], key: (row: T) => string, chosen: ReadonlySet<string>): T[] {
  return rows.filter((row) => chosen.has(key(row)));
}
