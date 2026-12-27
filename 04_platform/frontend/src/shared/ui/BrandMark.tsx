import { PALETTE } from '../palette';

/** The three letters of the tile, on a ground of 100 by 100, each drawn upside down as a font's outline is. Drawn on a picture too (shared/numbers/recapPicture.ts). */
export const BRAND_LETTERS = [
  { fill: PALETTE.navy, x: 7.078, y: 75.430, scale: 0.044695, d: 'M328 -14Q263 -14 211.5 -1.5Q160 11 123.5 36.5Q87 62 66.5 100.5Q46 139 43 189L169 230Q171 185 191.5 155.0Q212 125 250.0 111.0Q288 97 335 97Q380 97 411.0 108.0Q442 119 458.0 137.5Q474 156 474 178Q474 204 454.0 220.0Q434 236 399.5 247.0Q365 258 321 268Q272 279 224.5 293.0Q177 307 138.5 329.0Q100 351 77.5 386.0Q55 421 55 474Q55 535 85.5 579.5Q116 624 175.0 649.0Q234 674 317 674Q401 674 460.5 649.5Q520 625 553.0 580.5Q586 536 589 475L459 439Q459 470 449.0 493.0Q439 516 421.0 531.5Q403 547 376.5 555.0Q350 563 316 563Q277 563 248.5 553.0Q220 543 205.5 526.0Q191 509 191 486Q191 459 213.5 441.5Q236 424 273.5 413.0Q311 402 356 392Q399 383 443.5 369.5Q488 356 526.5 334.5Q565 313 588.5 276.5Q612 240 612 185Q612 125 580.0 80.0Q548 35 484.5 10.5Q421 -14 328 -14Z' },
  { fill: PALETTE.sand, x: 19.362, y: 75.430, scale: 0.060106, d: 'M73 0V660H347Q408 660 456.0 649.5Q504 639 538.5 618.0Q573 597 591.5 563.5Q610 530 610 484Q610 445 593.5 416.0Q577 387 542.5 369.0Q508 351 452 344V329Q547 322 591.5 281.5Q636 241 636 173Q636 116 606.5 77.5Q577 39 518.0 19.5Q459 0 372 0ZM210 116H370Q434 116 465.0 135.5Q496 155 496 196Q496 243 457.0 266.5Q418 290 339 290H210ZM210 380H318Q396 380 432.5 401.5Q469 423 469 465Q469 507 436.0 526.5Q403 546 335 546H210Z' },
  { fill: '#FFFFFF', x: 39.601, y: 75.430, scale: 0.077059, d: 'M334 -14Q253 -14 188.5 23.5Q124 61 86.5 135.5Q49 210 49 323Q49 406 70.5 470.5Q92 535 133.5 580.5Q175 626 236.0 650.0Q297 674 377 674Q437 674 486.0 660.0Q535 646 571.0 620.0Q607 594 627.5 557.5Q648 521 650 475L514 433Q512 475 492.5 502.0Q473 529 441.5 542.5Q410 556 371 556Q317 556 278.5 531.5Q240 507 220.0 456.5Q200 406 200 329Q200 270 211.5 227.5Q223 185 246.0 157.0Q269 129 301.0 115.5Q333 102 375 102Q419 102 451.5 116.5Q484 131 503.5 161.5Q523 192 525 239H400V343H667V222V0H567L569 169H551Q535 109 508.0 68.5Q481 28 438.5 7.0Q396 -14 334 -14Z' },
] as const;

/**
 * The SeeBuyGet tile, inline.
 *
 * Inline rather than an `<img>` for the reason every icon in this system is inline: it is on the
 * first screen of every app, and a header that pops in after a round trip is a header that flickers
 * on the connections these apps are built for. It is also the same art as `brand/svg/tile.svg` — the
 * identity's own file — rather than a redrawing of it.
 *
 * Decorative by default: the app's name is already beside it as real text, so announcing the logo
 * again would make a screen reader say the same thing twice. Pass a `title` only where the mark
 * stands ALONE and has to carry the name itself.
 */
export interface BrandMarkProps {
  size?: number;
  /** Accessible name. Omit wherever the name is already written next to it — which is most places. */
  title?: string;
}

export function BrandMark({ size = 30, title }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : 'true'}
      focusable="false"
    >
      <rect width="100" height="100" rx="20" fill={PALETTE.org} />
      {BRAND_LETTERS.map((l) => (
        <path key={l.d} fill={l.fill} transform={`translate(${l.x},${l.y}) scale(${l.scale},${-l.scale})`} d={l.d} />
      ))}
    </svg>
  );
}
