import type { components, Result, SbgClient } from '../../lib/sbg';
import type { Through } from '../../shared/tv/notices';
import type { BusinessActivity } from './api';

/*
 * 2026-12-24 — THE BUSINESS'S SCREENS (the owner: "yes pls, build it"): a television at its dock or in its office that shows, by
 * itself, what comes in and what goes out. Connected here by the code it shows at seebuyget.com/tv; the board itself is that page's
 * (apps/tv/BusinessBoard.tsx).
 */

export type BusinessScreensView = components['schemas']['BusinessScreensView'];
export type BusinessScreenView = components['schemas']['BusinessScreenView'];
export type ScreenShows = BusinessScreenView['shows'];

/** What a screen may be told to show, in the order the choice is offered. */
export const SCREEN_SHOWS: readonly ScreenShows[] = ['both', 'in', 'out'];

/** What it shows and of which place; an empty place is every one. */
export interface ScreenChoice {
  shows: ScreenShows;
  siteId: string;
}

export interface ScreensApi {
  list(): Promise<Result<BusinessScreensView>>;
  connect(input: { code: string; name: string } & ScreenChoice): Promise<Result<BusinessScreenView>>;
  /** 2026-12-25 — and what it says the moment it happens (its ticks and its sound), where they are given. */
  change(screenId: string, choice: ScreenChoice & Partial<Through>): Promise<Result<BusinessScreenView>>;
  remove(screenId: string): Promise<Result<BusinessScreenView>>;
}

export function screensApi(sbg: SbgClient): ScreensApi {
  const call = <T>(fn: Parameters<SbgClient['request']>[0]) => sbg.request(fn) as unknown as Promise<Result<T>>;
  return {
    list: () => call((c) => c.GET('/v1/sbg/business/me/screens')),
    connect: ({ code, name, shows, siteId }) => call((c) => c.POST('/v1/sbg/business/me/screens', { body: { code, name, shows, ...(siteId ? { siteId } : {}) } })),
    change: (screenId, { shows, siteId, topics, sound }) =>
      call((c) => c.PUT('/v1/sbg/business/me/screens/{screenId}', { params: { path: { screenId } }, body: { shows, siteId, ...(topics ? { topics } : {}), ...(sound === undefined ? {} : { sound }) } })),
    remove: (screenId) => call((c) => c.POST('/v1/sbg/business/me/screens/{screenId}/remove', { params: { path: { screenId } } })),
  };
}

/** What a new screen is offered to show first: what this business does — receives, sends, or both. */
export function firstShows(activities: readonly BusinessActivity[]): ScreenShows {
  const receives = activities.includes('receiver');
  const sends = activities.includes('shipper') || activities.includes('expeditor');
  return receives === sends ? 'both' : receives ? 'in' : 'out';
}
