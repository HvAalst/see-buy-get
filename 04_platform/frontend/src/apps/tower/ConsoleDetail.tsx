import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon, Sheet } from '../../shared/ui';
import { useT } from '../../shared/i18n';
import { useWideScreen } from '../../shared/useWideScreen';

/**
 * A DETAIL IS A PANEL ON A DESK AND A SHEET IN A HAND.
 *
 * Pressing "Open" on a row rendered a stack of panels UNDER the table. At a desk that is right: the
 * list stays visible above the thing you opened, which is how somebody compares one row against the
 * next. On a phone it is not a detail view at all — the panels land below twenty rows of table, off
 * the bottom of a screen nobody has scrolled, and the honest report of that is the one we got: press
 * Open and nothing happens.
 *
 * So below the sidebar line it is the shared `Sheet` — the same slide-up this console already uses for
 * its navigation and the seven field apps use for everything. Above it the panels stay where they are
 * and are SCROLLED TO, because "nothing happened" is a fair complaint at any width when the thing that
 * happened is two screens down.
 *
 * `openKey` is what makes the scroll bearable: it fires when a DIFFERENT row is opened, not on every
 * re-render, so typing into the form the panel contains does not keep yanking the page back.
 *
 * 2026-12-24 — AT A DESK THE DETAIL SAYS WHAT IT IS THE DETAIL OF (standard.css; ISO 11064-5, from an overview to a detail without
 * losing the context): the panels used to follow the list with no name over them, so two screens down nobody could tell which row
 * they belonged to. A heading with the record's name, under a dark bar — the mark of the chosen row — and the way back out of it.
 *
 * 2026-12-25 — `page`: the record IS the page (the Business app's Import & export opens one as a view of its own, with its name and
 * the way back above it). No sheet over it on a phone, no second heading at a desk.
 */
export function ConsoleDetail({
  openKey,
  title,
  onClose,
  children,
  page = false,
}: {
  openKey: string;
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  page?: boolean;
}) {
  const t = useT();
  const wide = useWideScreen();
  const top = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!wide || page) return;
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [openKey, wide]);

  if (page) return <div class="twr-detail">{children}</div>;

  if (!wide) {
    return (
      <Sheet open onClose={onClose} title={title}>
        {children}
      </Sheet>
    );
  }

  return (
    <div class="twr-detail" ref={top}>
      <header class="twr-detailhead">
        <h2 class="twr-detailhead__t">{title}</h2>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onClose}>
          <Icon name="close" size={16} />
          {t('common.close')}
        </button>
      </header>
      {children}
    </div>
  );
}
