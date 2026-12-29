import { useState } from 'preact/hooks';
import { Button } from './ui';

/**
 * 2026-11-15 — A KEY, AN ID OR A LINK, COPIED IN ONE TAP (the owner: "it also misses a 'copy this key' button"). Copies the
 * text and says so for two seconds; with `share`, a phone that can share opens its share sheet instead (a link to send a
 * developer), with `words` before the link where the reader should know what it is. Never anything but the text it is given. A button
 * whose words are the code itself is said by what it does (`say`), and set in the letters codes are read in (`mono`).
 */
export function CopyButton({ text, label, copied, share = false, words, withWords = false, say, mono = false, variant = 'outline' }: { text: string; label: string; copied: string; share?: boolean; words?: string; /** 2026-12-29 — where nothing can be shared, the words are copied too: they are the message, the link only its end. */ withWords?: boolean; say?: string; mono?: boolean; variant?: 'outline' | 'link' | 'primary' }) {
  const [done, setDone] = useState(false);
  const run = async () => {
    try {
      const nav = globalThis.navigator as Navigator | undefined;
      if (share && nav?.share) {
        await nav.share(words ? { text: words, ...(text ? { url: text } : {}) } : { url: text });
        return;
      }
      await nav?.clipboard?.writeText(withWords && words ? [words, text].filter(Boolean).join(' ') : text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      // Dismissed, or no clipboard here: the text stays on the screen to copy by hand.
    }
  };
  return (
    <Button variant={variant} icon={done ? 'check' : share ? 'send' : 'copy'} full={false} chevron={false} class={mono && !done ? 'mono-t' : undefined} aria-label={done ? undefined : say} onClick={() => void run()}>
      {done ? copied : label}
    </Button>
  );
}
