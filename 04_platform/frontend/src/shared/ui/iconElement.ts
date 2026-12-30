import type { ComponentChildren, VNode } from 'preact';
import { Icon, type IconName } from './Icon';

/**
 * 2026-12-30 — ONE OF OUR SIGNS AS AN ELEMENT OF THE PAGE, for a mark on a map, which is drawn by Leaflet and not by the app.
 *
 * It was drawn with a `render()` of its own, inside the map's effect. Where the map is drawn again before that effect has run — a tap on a
 * mark whose panel changes the map's size does it — the effect runs in the middle of the app's own drawing. The live build stands that; the
 * one on a developer's machine, which checks how it is used (preact/debug), went down to "Open again". So the sign is made by hand from the
 * same drawing (Icon.tsx), with no renderer at all.
 */
export function iconElement(name: IconName, size: number): Element {
  return element(Icon({ name, size }) as VNode<Record<string, unknown>>)[0];
}

function element(node: ComponentChildren): Element[] {
  if (Array.isArray(node)) return node.flatMap(element);
  if (!node || typeof node !== 'object' || !('type' in node)) return [];
  const { type, props } = node as VNode<Record<string, unknown>>;
  const children = props.children as ComponentChildren;
  // A fragment: what is in it.
  if (typeof type !== 'string') return element(children);
  const el = document.createElementNS('http://www.w3.org/2000/svg', type);
  for (const [k, v] of Object.entries(props)) if (k !== 'children' && v !== undefined && v !== null && v !== false) el.setAttribute(k, String(v));
  el.append(...element(children));
  return [el];
}
