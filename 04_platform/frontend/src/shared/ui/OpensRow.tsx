import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from './Icon';

export interface OpensRowProps {
  icon: IconName;
  title: string;
  /** What is behind it, or how it stands now. */
  sub: ComponentChildren;
  /** How many, where that says something. */
  count?: number;
  /** The line under the title asks for something to be done: said in heavier letters, never by colour alone. */
  asks?: boolean;
  onOpen: () => void;
}

/**
 * One thing on a page of settings that opens (2026-12-23, the Send app's account; 2026-12-24, the Store app's store): its sign, its name,
 * what is behind it or how it stands, and the arrow that says it opens. Rows go in a `rows`, a `rows` in a `sect` under its heading.
 */
export function OpensRow({ icon, title, sub, count, asks, onOpen }: OpensRowProps) {
  return (
    <button type="button" class="row" onClick={onOpen}>
      <span class="row__ic">
        <Icon name={icon} size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{title}</span>
        <span class={asks ? 'row__s row__s--warn' : 'row__s'}>{sub}</span>
      </span>
      <span class="row__end">
        {count ? <span class="row__count">{count}</span> : null}
        <Icon name="chevronRight" size={22} />
      </span>
    </button>
  );
}
