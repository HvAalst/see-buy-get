import { describe, expect, it } from 'vitest';
import type { SbgClient } from '../../lib/sbg';
import { screensApi } from './screens';

/**
 * 2026-12-25 — WHAT THE BUSINESS APP SENDS WHEN A SCREEN IS CHANGED. The ticks for what comes through on a screen, and its
 * sound, travel with the one "Change" a business already has — and only when they were given: a change of what the screen shows
 * alone must not wipe the ticks somebody made, and a sound turned OFF is `false`, which is not the same as not said.
 */
function standIn() {
  const sent: Array<{ path: string; body: unknown }> = [];
  const door = (path: string, opts: { body?: unknown }) => {
    sent.push({ path, body: opts?.body });
    return Promise.resolve({ data: {}, error: null, status: 200 });
  };
  const sbg = { request: (fn: (c: unknown) => unknown) => fn({ GET: door, POST: door, PUT: door }) } as unknown as SbgClient;
  return { api: screensApi(sbg), sent };
}

describe('the Business app changes a connected screen', () => {
  it('sends the ticks and the sound with the change — a sound turned off is sent as off', async () => {
    const { api, sent } = standIn();
    await api.change('scr_1', { shows: 'both', siteId: '', topics: ['goods', 'message'], sound: false });
    expect(sent).toEqual([{ path: '/v1/sbg/business/me/screens/{screenId}', body: { shows: 'both', siteId: '', topics: ['goods', 'message'], sound: false } }]);
  });

  it('sends no ticks and no sound when none were given: what was ticked before stays', async () => {
    const { api, sent } = standIn();
    await api.change('scr_1', { shows: 'in', siteId: 'site_9' });
    expect(sent[0].body).toEqual({ shows: 'in', siteId: 'site_9' });
    expect(Object.keys(sent[0].body as object)).not.toContain('topics');
    expect(Object.keys(sent[0].body as object)).not.toContain('sound');
  });

  it('sends an empty list when every tick was taken away: nothing comes through, which is a choice', async () => {
    const { api, sent } = standIn();
    await api.change('scr_1', { shows: 'both', siteId: '', topics: [], sound: true });
    expect(sent[0].body).toMatchObject({ topics: [], sound: true });
  });
});
