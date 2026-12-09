import type { components } from '../../lib/sbg';
import { getLocale, type Translate } from '../../shared/i18n';
import { countryNameIn } from '../../shared/documents/documents';
import { heldLine, heldWhen } from '../../shared/tamper';
import { moveLine, movesFromServer } from './keptSort';

/*
 * 2026-12-08 — NEEDS ATTENTION (hub plan part 6): the hub's one list, as the server keeps it (GET mdps/:id/attention), said. Each
 * row says what it is, since when, and the act that clears it: a move made, a label printed, a short or extra parcel seen to, a
 * parcel sorted, a bag loaded — or, for a bag or parcel held under the tamper protocol, kept apart until SeeBuyGet operations
 * release it (nothing here releases it), and for a bag waiting for room, nothing: it goes on by itself.
 *
 * 2026-12-09 (the owner's answer H5) — two more: a return load's parcel waiting to be handed to a driver (the hand-over on the Sort
 * screen once a driver has taken the load; until then, who acts is the driver, and no button), and a parcel set aside for abroad
 * (handed to its carrier on the Sort screen). The country is said in the reader's own language, from its code.
 */

export type HubAttentionView = components['schemas']['HubAttentionView'];
export type HubAttentionRow = components['schemas']['HubAttentionRow'];

/** A row's key, the same for the same parcel or bag on every read. */
export function attentionKey(r: HubAttentionRow): string {
  return `${r.kind}:${r.parcelId ?? ''}:${r.bag ?? ''}:${r.move?.moveId ?? ''}`;
}

/** What the row is, in a line: the parcel or the bag, and what is the matter with it. */
export function attentionLine(r: HubAttentionRow, t: Translate): string {
  const parcel = r.parcelId ?? '';
  const bag = r.bag ?? '';
  switch (r.kind) {
    case 'held':
      return r.parcelId ? t('mdp.attention.heldParcel', { parcel }) : t('mdp.attention.heldBag', { bag });
    case 'move': {
      const move = r.move ? movesFromServer({ items: [r.move] })?.[0] : undefined;
      return move ? moveLine(move, t) : t('mdp.attention.moveOwed');
    }
    case 'relabel':
      return t('mdp.attention.relabel', { parcel, old: r.oldId ?? '' });
    case 'short':
      return t('mdp.attention.short', { parcel, bag });
    case 'extra':
      return t('mdp.attention.extra', { parcel, bag });
    case 'late':
      return t('mdp.attention.late', { parcel });
    case 'driver':
      return t('mdp.attention.driver', { bag });
    case 'room':
      return t('mdp.attention.room', { bag, hub: r.to ?? '' });
    case 'handover':
      return t('mdp.attention.handover', { parcel, load: r.load ?? '' });
    case 'abroad':
      return t('mdp.attention.abroad', { parcel, country: r.to ? countryNameIn(r.to, getLocale()) : '', carrier: r.carrier ?? '' });
  }
}

/** What to do about it, and the facts that go with it, a line each. */
export function attentionHints(r: HubAttentionRow, t: Translate, when: (iso: string) => string = heldWhen): string[] {
  switch (r.kind) {
    case 'held':
      return [...(r.held ? [heldLine(r.held, t)] : []), t('mdp.attention.heldAct')];
    case 'move':
      return [...(r.move?.bay ? [t('mdp.sort.atBay', { bay: r.move.bay })] : []), ...(r.move?.why ? [r.move.why] : [])];
    case 'relabel':
      return [t('mdp.attention.relabelAct')];
    case 'short':
      return [...(r.fromPlace ? [t('mdp.attention.closedAt', { place: r.fromPlace })] : []), t('mdp.attention.shortAct')];
    case 'extra':
      return [...(r.fromPlace ? [t('mdp.attention.closedAt', { place: r.fromPlace })] : []), t('mdp.attention.extraAct')];
    case 'late':
      return [r.bag ? t('mdp.attention.lateInBag', { bag: r.bag }) : t('mdp.attention.lateAct')];
    case 'driver':
      return [...(r.to ? [t('mdp.attention.goesTo', { to: r.to })] : []), t('mdp.attention.driverAct')];
    case 'room':
      return [...(r.opensAt ? [t('mdp.attention.opens', { hub: r.to ?? '', when: when(r.opensAt) })] : []), t('mdp.attention.roomAct')];
    case 'handover':
      return [r.act === 'hand' ? t('mdp.attention.handoverHand') : t('mdp.attention.handoverWait', { load: r.load ?? '' })];
    case 'abroad':
      return [t('mdp.attention.abroadAct')];
  }
}

/** Since when, in the reader's own time. */
export function attentionSince(r: HubAttentionRow, t: Translate, when: (iso: string) => string = heldWhen): string {
  return t('mdp.attention.since', { when: when(r.since) });
}
