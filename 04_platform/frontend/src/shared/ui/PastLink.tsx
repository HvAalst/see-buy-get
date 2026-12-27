import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useT } from '../i18n';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Sheet } from './Sheet';

export interface PastLinkProps {
  /** What it opens, in the words it had as a heading on the page: the link says them, and so does the sheet. */
  title: string;
  /** How many there are: said behind the words, so nobody opens it to find out. Left out where a number says nothing. */
  count?: number;
  icon?: IconName;
  /** A page made of the console's parts (the Business and Partner apps): its link is one of theirs. */
  look?: 'app' | 'console';
  /** Something outside asks for what is in it (a notice that names one booking): opens by itself, each time this changes to a value. */
  asked?: string | number | null;
  /** What it holds. Drawn only while the sheet is open, so a page asks nothing of the server for what nobody opened. */
  children: ComponentChildren | ((close: () => void) => ComponentChildren);
}

/**
 * 2026-12-27 — WHAT IS OVER, BEHIND A LINK (the owner, of the screens taken off: "Make it a link and a slide up sheet to keep the page
 * navigation clean. See if there is more of this non urgent kind of information that can hide under a link and sheet"). A page keeps
 * what stands now and what waits for somebody. What is over, or is there only to look back at, is one line on it — its name and how
 * many — and opens in a slide-up. Nothing is thrown away and nothing is read differently: it is one tap further.
 *
 * NEVER BEHIND IT: a warning, money still owed, anything that waits for an answer, how something stands now. And never an empty one: a
 * link that opens on nothing is not drawn (`count` of 0).
 */
export function PastLink({ title, count, icon = 'history', look = 'app', asked, children }: PastLinkProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (asked != null && asked !== '') setOpen(true);
  }, [asked]);
  const close = () => setOpen(false);
  if (count === 0) return null;
  const said = count === undefined ? title : `${title} (${count})`;
  return (
    <>
      {look === 'console' ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setOpen(true)}>
          <Icon name={icon} size={14} /> {said}
        </button>
      ) : (
        <Button variant="link" icon={icon} full={false} chevron={false} onClick={() => setOpen(true)}>
          {said}
        </Button>
      )}
      {open ? (
        <Sheet open onClose={close} title={title}>
          {typeof children === 'function' ? children(close) : children}
          <Button variant="link" icon="check" onClick={close}>
            {t('common.done')}
          </Button>
        </Sheet>
      ) : null}
    </>
  );
}
