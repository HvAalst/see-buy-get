import moving from './van/van-moving.avif';
import still from './van/van-still.webp';

/**
 * 2026-12-24 — THE SCREEN WHILE AN APP OPENS: our own van, driving (the owner, with the moving picture: "wire in the gif when
 * the apps are loading in place of the large app icon"), and in words what is being opened.
 *
 * The same picture stands in the page itself before any script runs (scripts/boot-shell.mjs, written at build time), so an
 * installed app shows it as soon as the phone has let go of its own icon screen; that one is drawn by the phone from the
 * app's icon and takes no moving picture. The two are the same elements in the same order, so the app takes the page's over
 * and the van does not start again.
 *
 * The owner's GIF was 1.9 MB. As AVIF it is 28 KB for the same thirty frames; a phone that cannot read that, and anybody who
 * asked their phone for less movement, gets the van standing still (12 KB). Nothing waits for the picture: the app opens the
 * moment it can.
 */
export function BootScreen({ text }: { text: string }) {
  return (
    <div class="boot" role="status">
      <picture class="boot__van">
        <source media="(prefers-reduced-motion: reduce)" srcset={still} type="image/webp" />
        <source srcset={moving} type="image/avif" />
        <img src={still} alt="" width="520" height="256" />
      </picture>
      <p>{text}</p>
    </div>
  );
}
