/**
 * THE DESIGN SYSTEM'S COLOURS, FOR CODE THAT CANNOT READ A STYLESHEET (2026-12-03 — the owner: "make the changes as
 * recommended", after a lane on the map was found drawn in an orange, a blue and a brown of its own).
 *
 * A line on a map (the map takes its colour as a value), a page printed in a window of its own, the brand mark, a drawing
 * in the help: none of them reads tokens.css. Each colour here is the value tokens.css sets for the setting of the same
 * name, and src/shared/colours.test.ts fails the moment one drifts from it. A colour code written anywhere else in the
 * code is refused by the same test, so a new one comes here, or into tokens.css, first.
 */
export const PALETTE = {
  navy: '#000963',
  blue: '#4c46e0',
  org: '#fb6200',
  sand: '#ffb98c',
  signal: '#afafb0',
  tx: '#14181f',
  tx2: '#4a5261',
  tx3: '#69707d',
  bd: '#c9cfd7',
  ok: '#2e7d32',
  dang: '#dc2626',
  'warn-ink': '#8a3b00',
} as const;

/**
 * A shelf's ten column colours (SHELF_COLORS in shelfSlot.ts), as tokens.css sets them (--shelf-red, --shelf-red-tint …):
 * the ink of the band on the printed label and of the rail in the help's drawing, and the tint of the places under it.
 */
export const SHELF: Readonly<Record<string, { ink: string; tint: string }>> = {
  Red: { ink: '#d93a3f', tint: '#fde2e1' },
  Orange: { ink: '#ee8130', tint: '#fde6d2' },
  Amber: { ink: '#f0bd1f', tint: '#fdf1cc' },
  Green: { ink: '#2f9e5b', tint: '#d9f2e0' },
  Teal: { ink: '#1d9a94', tint: '#d2f0ee' },
  Blue: { ink: '#2f6fdc', tint: '#dbe8fd' },
  Indigo: { ink: '#4b46c8', tint: '#e4e2fb' },
  Violet: { ink: '#8a45cf', tint: '#eddcfb' },
  Pink: { ink: '#d9488f', tint: '#fbdcec' },
  Brown: { ink: '#8a5a33', tint: '#ece0d6' },
};

/**
 * Colours for DATA on a map, and only there: no screen and no sheet takes them, so tokens.css has none of them.
 * Things the design system has a colour for (a near hub is --ok, one too far is --dang) take that colour instead.
 */
export const CHART = {
  /** Between near (green) and too far (red): far, but served. */
  amber: '#f9a825',
  /** How much is sent from a zone, least to most: five steps from pale blue to deep blue. */
  demand: ['#e3e7f7', '#b8c2ec', '#8796db', '#5566c4', '#2d3c9e'],
  /** Groups of zones told apart on one map: eight that read against the map and against each other. */
  groups: ['#2f6fb0', '#3f8f5a', '#b5651d', '#7b4fa0', '#a8323e', '#2a8c8c', '#8a7a1e', '#5a5f7a'],
} as const;
