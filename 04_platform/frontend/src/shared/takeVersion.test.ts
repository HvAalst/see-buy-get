// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { IN_PLACE_MOST, pagePartsOf, startApp, takeVersion, takeVersionInPlace, takesInPlace } from './takeVersion';

/**
 * 2026-12-24 — A BOARD THAT FILLS THE SCREEN TAKES A NEW VERSION WITHOUT ITS PAGE BEING LOADED AGAIN (the owner: "fix the nightly
 * update weakness": a page loaded again leaves full screen, and only a press of the remote brings it back).
 */
const page = (script: string, style: string) =>
  `<!doctype html><html><head><script type="module" crossorigin src="${script}"></script><link rel="stylesheet" crossorigin href="${style}"></head><body><div id="app"></div></body></html>`;
const answering = (html: string, status = 200) => {
  const asked: Array<{ url: string; init?: RequestInit }> = [];
  const fetchFn = (async (url: string, init?: RequestInit) => (asked.push({ url, init }), new Response(html, { status }))) as unknown as typeof fetch;
  return { fetchFn, asked };
};
const life = () => window as unknown as { __sbgStopApp?: () => void; __sbgRan?: string[] };
/** This test's page fetches no file: a style sheet put in it counts as come, so the page's own waiting for it is what runs here. */
const filesCome = (window as unknown as { happyDOM: { settings: { handleDisabledFileLoadingAsSuccess: boolean } } }).happyDOM.settings;
/** The page a television has open, on its first version: a document of its own, which fetches nothing by itself. */
let doc: Document;
const full = (on: boolean) => Object.defineProperty(doc, 'fullscreenElement', { configurable: true, get: () => (on ? doc.documentElement : null) });
const sheets = () => Array.from(doc.querySelectorAll('link[rel="stylesheet"]'), (l) => l.getAttribute('href'));
/** An address as the page would fetch it. */
const at = (address: string) => {
  try {
    return new URL(address, doc.baseURI).href;
  } catch {
    return address;
  }
};

beforeEach(() => {
  filesCome.handleDisabledFileLoadingAsSuccess = true;
  doc = new DOMParser().parseFromString(page('/tv/assets/tv-one.js', '/tv/assets/tv-one.css'), 'text/html');
  life().__sbgStopApp = undefined;
  life().__sbgRan = undefined;
  full(false);
});

describe('one version after another on the same page', () => {
  it('the version before is stopped before the next one mounts, and each says how to stop itself', () => {
    const said: string[] = [];
    startApp(() => (said.push('one mounts'), () => said.push('one stops')));
    startApp(() => (said.push('two mounts'), () => said.push('two stops')));
    expect(said).toEqual(['one mounts', 'one stops', 'two mounts']);
    life().__sbgStopApp?.();
    expect(said[said.length - 1]).toBe('two stops');
  });

  it('a version that would not stop is drawn over all the same', () => {
    startApp(() => () => {
      throw new Error('will not stop');
    });
    let mounted = false;
    startApp(() => ((mounted = true), () => undefined));
    expect(mounted).toBe(true);
  });

  it('a version that fails to mount leaves nothing claiming to be on the screen', () => {
    startApp(() => () => undefined);
    expect(() =>
      startApp(() => {
        throw new Error('broken');
      }),
    ).toThrow();
    expect(life().__sbgStopApp).toBeUndefined();
  });
});

describe('the page read for its new version', () => {
  it('names the script it starts from and its styles; a page with no script names nothing', () => {
    expect(pagePartsOf(page('/tv/assets/tv-two.js', '/tv/assets/tv-two.css'))).toEqual({ script: '/tv/assets/tv-two.js', styles: ['/tv/assets/tv-two.css'] });
    expect(pagePartsOf('<html><body>Bad gateway</body></html>')).toBeNull();
  });
});

describe('a new version taken in place', () => {
  it('fetches the page past whatever keeps pages, puts the new styles in, runs the new script and takes the old styles out', async () => {
    startApp(() => () => undefined);
    const { fetchFn, asked } = answering(page('/tv/assets/tv-two.js', '/tv/assets/tv-two.css'));
    const ran: string[] = [];
    const during: Array<Array<string | null>> = [];
    const load = async (script: string) => {
      during.push(sheets());
      ran.push(script);
      startApp(() => () => undefined);
    };
    expect(await takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn, load })).toBe('taken');
    expect(asked[0].url).toMatch(/^\/tv\/\?fresh=\d+$/);
    expect(asked[0].init?.cache).toBe('no-store');
    expect(ran).toEqual([at('/tv/assets/tv-two.js')]);
    // While the new script is fetched the old board still shows, so both sets of styles are in the page.
    expect(during[0]).toEqual(['/tv/assets/tv-one.css', at('/tv/assets/tv-two.css')]);
    expect(sheets()).toEqual([at('/tv/assets/tv-two.css')]);
  });

  it('never goes back to a version this page has run: the page it opened with, or one taken since', async () => {
    startApp(() => () => undefined);
    let loads = 0;
    const load = async () => {
      loads += 1;
      startApp(() => () => undefined);
    };
    // Something answered with the page it had kept: the one this page was opened with.
    expect(await takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn: answering(page('/tv/assets/tv-one.js', '/tv/assets/tv-one.css')).fetchFn, load })).toBe('same');
    expect(await takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn: answering(page('/tv/assets/tv-two.js', '/tv/assets/tv-two.css')).fetchFn, load })).toBe('taken');
    // The same version waiting the next night, and the first one answered again the night after.
    expect(await takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn: answering(page('/tv/assets/tv-two.js', '/tv/assets/tv-two.css')).fetchFn, load })).toBe('same');
    expect(await takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn: answering(page('/tv/assets/tv-one.js', '/tv/assets/tv-one.css')).fetchFn, load })).toBe('same');
    expect(loads).toBe(1);
    expect(sheets()).toEqual([at('/tv/assets/tv-two.css')]);
  });

  it('with no signal nothing changes: the old board, its styles and its version stay, and it says so', async () => {
    let stopped = false;
    startApp(() => () => void (stopped = true));
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn: offline })).rejects.toThrow();
    await expect(takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn: answering('', 503).fetchFn })).rejects.toThrow();
    await expect(takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn: answering('<html><body>Bad gateway</body></html>').fetchFn })).rejects.toThrow();
    expect(stopped).toBe(false);
    expect(sheets()).toEqual(['/tv/assets/tv-one.css']);
  });

  it('a script that does not come leaves the old board with its own styles only', async () => {
    let stopped = false;
    let reloads = 0;
    startApp(() => () => void (stopped = true));
    const load = async () => {
      throw new TypeError('Failed to fetch dynamically imported module');
    };
    await expect(takeVersionInPlace('/tv/', { doc, reload: () => void (reloads += 1), fetchFn: answering(page('/tv/assets/tv-two.js', '/tv/assets/tv-two.css')).fetchFn, load })).rejects.toThrow();
    expect(stopped).toBe(false);
    expect(reloads).toBe(0);
    expect(sheets()).toEqual(['/tv/assets/tv-one.css']);
    expect(life().__sbgRan).toBeUndefined();
  });

  it('styles that do not come stop it before the script is fetched', async () => {
    startApp(() => () => undefined);
    let loads = 0;
    const noSheet = async () => {
      throw new Error('the styles did not come');
    };
    await expect(takeVersionInPlace('/tv/', { doc, reload: () => undefined, fetchFn: answering(page('/tv/assets/tv-two.js', '/tv/assets/tv-two.css')).fetchFn, load: async () => void (loads += 1), sheet: noSheet })).rejects.toThrow();
    expect(loads).toBe(0);
  });

  it('a new version that stopped the old one and then broke: the page is loaded again, the one way back from an empty screen', async () => {
    startApp(() => () => undefined);
    let reloads = 0;
    const load = async () => {
      startApp(() => {
        throw new Error('broken');
      });
    };
    await takeVersionInPlace('/tv/', { doc, reload: () => void (reloads += 1), fetchFn: answering(page('/tv/assets/tv-two.js', '/tv/assets/tv-two.css')).fetchFn, load });
    expect(reloads).toBe(1);
  });
});

describe('which way a board takes its new version', () => {
  const taking = () => {
    let reloads = 0;
    let loads = 0;
    const how = {
      doc,
      reload: () => void (reloads += 1),
      fetchFn: (async () => new Response(page(`/tv/assets/tv-${loads + 2}.js`, '/tv/assets/tv-one.css'))) as unknown as typeof fetch,
      load: async () => {
        loads += 1;
        startApp(() => () => undefined);
      },
    };
    return { how, count: () => ({ reloads, loads }) };
  };

  it('filling the screen: in place, and the page is not loaded again', async () => {
    startApp(() => () => undefined);
    full(true);
    const { how, count } = taking();
    await takeVersion('/tv/', how);
    expect(count()).toEqual({ reloads: 0, loads: 1 });
  });

  it('not filling the screen: the page is loaded again, as before', async () => {
    startApp(() => () => undefined);
    const { how, count } = taking();
    await takeVersion('/tv/', how);
    expect(count()).toEqual({ reloads: 1, loads: 0 });
  });

  it('only so many in one page’s life, then the page is loaded again', async () => {
    startApp(() => () => undefined);
    full(true);
    const { how, count } = taking();
    for (let n = 0; n < IN_PLACE_MOST; n += 1) await takeVersion('/tv/', how);
    expect(count()).toEqual({ reloads: 0, loads: IN_PLACE_MOST });
    expect(takesInPlace(doc)).toBe(false);
    await takeVersion('/tv/', how);
    expect(count()).toEqual({ reloads: 1, loads: IN_PLACE_MOST });
  });
});
