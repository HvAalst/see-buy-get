import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { BottomNav, Icon, Sheet } from '../../shared/ui';
import { useT } from '../../shared/i18n';
import { SCREEN_META, activeGroupKey, firstScreen, groupBadge, opensSheet, type NavGroup } from './nav';
import type { Screen } from './useTowerApp';

/**
 * The console's navigation, in its two shapes.
 *
 * ONE set of groups (nav.ts), rendered twice: a sidebar where there is room for one, and a bottom bar
 * plus a slide-up sheet where there is not. They are different COMPONENTS rather than one component
 * restyled, because the two answer differently — a sidebar shows every destination at once, a bottom
 * bar shows four and asks for a second tap. A rail turned sideways, which is what this replaced, does
 * neither: it hides destinations off the edge of a strip nobody thinks to scroll.
 *
 * The counts passed in are the queue lengths. What is done with them differs by shape and is decided in
 * nav.ts, not here: the sidebar puts a number beside each queue, the bottom bar sums the group.
 */
export interface ConsoleNavProps {
  groups: NavGroup[];
  screen: Screen;
  counts: Partial<Record<Screen, number | null>>;
  onGo: (screen: Screen) => void;
  /**
   * 2026-12-25 — ONE COMPANY'S OWN SIDEBAR (nav.ts, COMPANY_GROUPS): while a company is open the groups are its pages, and this
   * says whose they are and where the way back is. `name` names the list to a screen reader; `onBack` leads back to the
   * companies (absent for somebody who reaches one company alone); `head` is drawn over the pages in the sidebar.
   */
  company?: { name: string; backLabel: string; onBack?: () => void; head?: ComponentChildren };
}

/**
 * The sidebar (≥1100px).
 *
 * A group of several screens gets a heading with its screens beneath it; a group holding ONE screen is
 * drawn as a plain item, because a heading over a single row is a label for a list that is not a list.
 * The item wears its SCREEN's name: since staff hold roles (round 38) a group can be cut down to any one
 * of its screens, and "Setup" over a vetting member's only screen there would not say it is the company
 * record. Where group and screen share a name (Money) nothing changes.
 */
/*
 * 2026-12-20 — ONE GROUP OPEN AT A TIME (the owner: "the side bar is very crowded, fold it into a few categories under
 * icons; when the category is clicked, only these links open"). Each group of several screens is a row with its icon;
 * pressing it opens that group's screens beneath it and closes the one that was open. Opening a group does not move you:
 * it shows where you can go. The group holding the open screen starts open, and follows when a screen elsewhere is
 * opened (from a notice or a link). A work group shows its summed count while it is closed, so nothing waiting is hidden.
 */
export function ConsoleRail({ groups, screen, counts, onGo, company }: ConsoleNavProps) {
  const t = useT();
  const active = activeGroupKey(groups, screen);
  const [openKey, setOpenKey] = useState<NavGroup['key'] | null>(active);
  // Follow the screen into its group when it changes from outside the rail.
  useEffect(() => {
    setOpenKey(active);
  }, [active]);
  return (
    <nav class="cons__rail cons__rail--folds" aria-label={company ? company.name : t('tower.rail.heading')}>
      {/* The way back first, then whose pages these are: a sidebar that changed must say what it changed to. */}
      {company?.onBack ? (
        <button type="button" class="cons__railitem twr-railback" onClick={company.onBack}>
          <Icon name="arrowLeft" size={18} />
          <span>{company.backLabel}</span>
        </button>
      ) : null}
      {company?.head ?? null}
      {groups.map((g) =>
        // A company's pages are few, and all of them are shown: nothing about the open company is behind a second press.
        company ? (
          <div class="cons__railgroup" key={g.key}>
            {g.screens.map((s) => (
              <RailItem key={s} screen={s} label={t(SCREEN_META[s].labelKey)} icon={SCREEN_META[s].icon} count={counts[s] ?? null} on={screen === s} onGo={onGo} />
            ))}
          </div>
        ) : opensSheet(g) ? (
          <div class="cons__railgroup" key={g.key}>
            <button
              type="button"
              class={`cons__railfold${active === g.key ? ' cons__railfold--here' : ''}`}
              aria-expanded={openKey === g.key}
              onClick={() => setOpenKey(openKey === g.key ? null : g.key)}
            >
              <Icon name={g.icon} size={20} />
              <span>{t(g.labelKey)}</span>
              {openKey !== g.key && groupBadge(g, counts) !== null ? <span class="cons__railcount">{groupBadge(g, counts)}</span> : null}
              <span class="cons__railchev">
                <Icon name={openKey === g.key ? 'chevronUp' : 'chevronDown'} size={16} />
              </span>
            </button>
            {openKey === g.key ? (
              <div class="cons__raillinks">
                {g.screens.map((s) => (
                  <RailItem key={s} screen={s} label={t(SCREEN_META[s].labelKey)} icon={SCREEN_META[s].icon} count={counts[s] ?? null} on={screen === s} onGo={onGo} />
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div class="cons__railgroup" key={g.key}>
            <RailItem
              screen={firstScreen(g)}
              label={t(SCREEN_META[firstScreen(g)].labelKey)}
              icon={SCREEN_META[firstScreen(g)].icon}
              count={counts[firstScreen(g)] ?? null}
              on={screen === firstScreen(g)}
              onGo={onGo}
            />
          </div>
        ),
      )}
    </nav>
  );
}

function RailItem({
  screen,
  label,
  icon,
  count,
  on,
  onGo,
}: {
  screen: Screen;
  label: string;
  icon: NavGroup['icon'];
  count: number | null;
  on: boolean;
  onGo: (s: Screen) => void;
}) {
  return (
    <button type="button" class={`cons__railitem${on ? ' cons__railitem--on' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => onGo(screen)}>
      <Icon name={icon} size={18} />
      <span>{label}</span>
      {/* null while unread: a blank count reads as zero, and zero is a different answer. */}
      {count === null ? null : <span class="cons__railcount">{count}</span>}
    </button>
  );
}

/**
 * The bottom bar and its sheet (<1100px) — the same two components the seven field apps use, so a
 * console on a tablet behaves like everything else this network puts in somebody's hand.
 *
 * Tapping a group of several screens opens the sheet; tapping a group of one goes straight there. The
 * sheet closes on the way out, so nobody arrives at a screen with a menu still over it.
 */
/** The bar's own key for the way back to the companies: no group's. */
const BACK = '__back';

export function ConsolePhoneNav({ groups, screen, counts, onGo, company }: ConsoleNavProps) {
  const t = useT();
  const [openKey, setOpenKey] = useState<NavGroup['key'] | null>(null);
  const active = activeGroupKey(groups, screen);
  const open = groups.find((g) => g.key === openKey) ?? null;

  const select = (key: NavGroup['key'] | typeof BACK) => {
    if (key === BACK) return company?.onBack?.();
    const group = groups.find((g) => g.key === key);
    if (!group) return;
    if (opensSheet(group)) setOpenKey(key);
    else onGo(firstScreen(group));
  };

  const go = (s: Screen) => {
    setOpenKey(null);
    onGo(s);
  };

  return (
    <>
      {/* ICONS ALONE. Four one-word labels under four icons, on a surface somebody works in all day:
          after the first morning the words are not read and are still taking the room. The label is now
          the button's accessible name, so nothing is lost to a screen reader. */}
      <BottomNav
        labels={false}
        items={[
          // 2026-12-25 — a company's pages: the way back to the companies is the bar's first place.
          ...(company?.onBack ? [{ key: BACK as NavGroup['key'] | typeof BACK, label: company.backLabel, icon: 'arrowLeft' as const, badge: undefined as number | undefined }] : []),
          ...groups.map((g) => ({
          key: g.key as NavGroup['key'] | typeof BACK,
          label: t(g.labelKey),
          icon: g.icon,
          // groupBadge returns null until something has been read, and BottomNav draws nothing for a
          // zero — between them, "up to date" and "not looked yet" both stay silent rather than both
          // showing a 0 that only one of them means.
          badge: groupBadge(g, counts) ?? undefined,
        })),
        ]}
        active={active ?? groups[0]?.key}
        onSelect={select}
      />
      <Sheet open={open !== null} onClose={() => setOpenKey(null)} title={open ? t(open.labelKey) : ''}>
        <div class="cons__sheetlist">
          {open?.screens.map((s) => {
            const count = counts[s] ?? null;
            const on = screen === s;
            return (
              <button key={s} type="button" class={`cons__sheetitem${on ? ' cons__sheetitem--on' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => go(s)}>
                <Icon name={SCREEN_META[s].icon} size={22} />
                <span>{t(SCREEN_META[s].labelKey)}</span>
                {count === null ? null : <span class="cons__sheetcount">{count}</span>}
              </button>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}
