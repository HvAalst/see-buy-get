import { makeConfig, publicRequest, type components, type Result } from '../../lib/sbg';

export type TvAskedView = components['schemas']['TvAskedView'];
export type TvCollectedView = components['schemas']['TvCollectedView'];
export type BusinessBoardView = components['schemas']['BusinessBoardView'];
export type BusinessBoardSide = components['schemas']['BusinessBoardSide'];
export type BusinessBoardRow = components['schemas']['BusinessBoardRow'];

/** The three calls this page makes, none with anybody's sign-in: a code to show, whether it was connected, and a business's board. */
export function tvApi(doFetch?: typeof fetch) {
  const config = makeConfig('tv', '1.0.0');
  const post = <T>(path: string, body: unknown): Promise<Result<T>> => publicRequest<T>(config, path, { body, ...(doFetch ? { fetch: doFetch } : {}) });
  return {
    ask: () => post<TvAskedView>('/v1/sbg/tv/ask', {}),
    collect: (secret: string) => post<TvCollectedView>('/v1/sbg/tv/collect', { secret }),
    board: (key: string) => post<BusinessBoardView>('/v1/sbg/tv/board', { key }),
  };
}
export type TvApi = ReturnType<typeof tvApi>;
