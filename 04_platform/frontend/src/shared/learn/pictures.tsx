import { render, type ComponentChildren, type JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useT, wordsReady } from '../i18n';

/**
 * 2026-12-14 — A PICTURE ON A LESSON'S PAGE (the owner: "include images when that is helpful"): the screen a page is about,
 * drawn by the app itself from its own cards, buttons and notes, with example data and in the reader's language. So a
 * picture is never out of date with the app, never needs translating, and never names a colour: it is the app's own look.
 * It shows; it does nothing: it cannot be tapped or reached by the keyboard, and a screen reader is given the page's words,
 * which say the same.
 *
 * A picture's id is `<group>.<name>`; each group is its own file under ./pictures and loaded only when a page shows one of
 * its pictures. Each app adds the groups it shows (addPictureGroup): a phone app its own, the console all of them, because a
 * phone app's service worker keeps every file the app is built with, and a group brings its app's words.
 */
export type PictureSet = Record<string, () => JSX.Element>;

const GROUPS: Record<string, () => Promise<{ PICTURES: PictureSet }>> = {};

/** A group of pictures an app shows, added by that app; a picture of a group not added is not one. */
export function addPictureGroup(group: string, load: () => Promise<{ PICTURES: PictureSet }>): void {
  GROUPS[group] = load;
}

/** The group and the name of a picture's id; null for one that is not a picture. */
export function pictureOf(id: string): { group: string; name: string } | null {
  const m = /^([a-z]+)\.([a-zA-Z][a-zA-Z0-9]*)$/.exec(id);
  return m && Object.prototype.hasOwnProperty.call(GROUPS, m[1]) ? { group: m[1], name: m[2] } : null;
}

/**
 * A picture on a page. `apart`: drawn in a shadow root with the apps' own looks, for a screen that does not load them (the
 * console's To check reads the Shop, Hub, Driver and Fleet lessons); the console's own staff pictures need no such thing.
 */
export function LessonPicture({ id, apart = false }: { id: string; apart?: boolean }) {
  const t = useT();
  const [set, setSet] = useState<PictureSet | null>(null);
  const of = pictureOf(id);
  useEffect(() => {
    if (!of) return;
    let live = true;
    GROUPS[of.group]()
      // A group brings its app's words (its own file says so), fetched in the reader's language before it is drawn.
      .then(async (m) => {
        await wordsReady();
        if (live) setSet(m.PICTURES);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [of?.group]);
  const draw = of && set ? set[of.name] : undefined;
  if (!draw) return null;
  const figure = (
    <figure class="train__pic" aria-hidden="true" inert>
      {draw()}
      <figcaption class="train__piccap">{t('learn.page.example')}</figcaption>
    </figure>
  );
  return apart && of ? <Apart group={of.group}>{figure}</Apart> : figure;
}

/** What it holds, drawn in a shadow root with the apps' looks: they reach it, and nothing around it. */
function Apart({ group, children }: { group: string; children: JSX.Element }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    let live = true;
    void import('./picture-looks').then(({ looksFor }) => {
      if (live) render(<><style>{looksFor(group)}</style>{children}</>, root as unknown as Element);
    });
    return () => {
      live = false;
    };
  });
  useEffect(() => {
    // Held here: by the time a closed sheet unmounts it, the ref no longer points at the box.
    const el = host.current;
    return () => {
      if (el?.shadowRoot) render(null, el.shadowRoot as unknown as Element);
    };
  }, []);
  return <div class="train__apart keeps-light" ref={host} />;
}

/** A phone's screen, around what a picture shows. */
export function Screen({ children }: { children: ComponentChildren }) {
  return <div class="train__screen">{children}</div>;
}
