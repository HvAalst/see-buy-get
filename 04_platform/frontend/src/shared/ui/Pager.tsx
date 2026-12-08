import { Icon } from './Icon';
import { formatNumber, useT } from '../i18n';
import { hasNextPage, hasPrevPage, pageSpan } from '../register';

export interface PagerProps {
  offset: number;
  limit: number;
  total: number;
  onOffset: (offset: number) => void;
  /** While a page is in flight, disable both arrows so a second tap can't skip a page. */
  busy?: boolean;
}

/**
 * Prev / "21–40 of 143" / Next. Renders nothing when everything fits on one page.
 *
 * 2026-12-08 — in the reader's language, the line between the arrows and what a screen reader says of each (the second
 * review of W1: "21–40 of 143", "Previous page" and "Next page" were English to every reader of every list).
 */
export function Pager({ offset, limit, total, onOffset, busy }: PagerProps) {
  const t = useT();
  if (total <= limit) return null;
  const prev = hasPrevPage(offset);
  const next = hasNextPage(offset, limit, total);
  const span = pageSpan(offset, limit, total);
  return (
    <nav class="pager" aria-label={t('common.pager.pages')}>
      <button type="button" class="pager__btn" disabled={!prev || busy} aria-label={t('common.pager.previous')} onClick={() => onOffset(Math.max(0, offset - limit))}>
        <Icon name="chevronLeft" size={22} />
      </button>
      <span class="pager__label" aria-live="polite">
        {span ? t('common.pager.span', { start: formatNumber(span.start), end: formatNumber(span.end), total: formatNumber(span.total) }) : null}
      </span>
      <button type="button" class="pager__btn" disabled={!next || busy} aria-label={t('common.pager.next')} onClick={() => onOffset(offset + limit)}>
        <Icon name="chevronRight" size={22} />
      </button>
    </nav>
  );
}
