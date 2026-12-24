/*
 * THE FILES KEPT ON THE PHONE (2026-12-24, the owner: "fix that weakness") — beside the papers of keptPapers.ts.
 *
 * The packing list a sender attached to a load is a file: a PDF, or a photograph, of up to 8 MB. At a checkpoint, or at a dock behind a
 * steel door, it is asked for where there is no signal, and the consignment note beside it opened while it did not. So the driver's app
 * keeps it from the moment the load is theirs, as it keeps the note. Not in the storage the note is in, which holds a few MB for the
 * whole app: in the browser's own store for files, where the photographs shared into the app wait too (sharedFiles.ts).
 *
 * Fetched once, and again only when its sender changed it: the driver pays for the megabytes. Forgotten with the load, and at sign-out.
 */

const KEPT_CACHE = 'sbg-kept-files';
const AT = 'x-kept-at';
const MARK = 'x-kept-mark';

export interface KeptFile {
  blob: Blob;
  keptAt: string;
}

type Caches = Pick<CacheStorage, 'open'>;

function cachesHere(): Caches | undefined {
  try {
    return globalThis.caches;
  } catch {
    return undefined;
  }
}

const folder = (owner: string) => `/__kept/${encodeURIComponent(owner)}/`;
const nameOf = (owner: string, ref: string) => `${folder(owner)}${encodeURIComponent(ref)}`;

/** Keep a file, and which one it is (`mark`: when its sender attached it). True once it is on the phone. */
export async function keepFile(owner: string, ref: string, blob: Blob, mark: string, now: number = Date.now(), caches: Caches | undefined = cachesHere()): Promise<boolean> {
  if (!caches || !owner || !ref || !blob.size) return false;
  try {
    const cache = await caches.open(KEPT_CACHE);
    await cache.put(nameOf(owner, ref), new Response(blob, { headers: { 'content-type': blob.type || 'application/octet-stream', [AT]: new Date(now).toISOString(), [MARK]: mark } }));
    return true;
  } catch {
    return false; // full, or blocked: tried again the next time there is signal
  }
}

/** The file kept for this load, and when — or null. */
export async function keptFile(owner: string, ref: string, caches: Caches | undefined = cachesHere()): Promise<KeptFile | null> {
  if (!caches || !owner || !ref) return null;
  try {
    const kept = await (await caches.open(KEPT_CACHE)).match(nameOf(owner, ref));
    const keptAt = kept?.headers.get(AT);
    return kept && keptAt ? { blob: await kept.blob(), keptAt } : null;
  } catch {
    return null;
  }
}

/** Which file is kept, without reading it. */
export async function keptFileMark(owner: string, ref: string, caches: Caches | undefined = cachesHere()): Promise<string | null> {
  if (!caches || !owner || !ref) return null;
  try {
    return (await (await caches.open(KEPT_CACHE)).match(nameOf(owner, ref)))?.headers.get(MARK) ?? null;
  } catch {
    return null;
  }
}

/** Forget every file this owner keeps but those named: the loads that are still theirs and still have one. */
export async function forgetFiles(owner: string, keep: string[] = [], caches: Caches | undefined = cachesHere()): Promise<void> {
  if (!caches || !owner) return;
  try {
    const stay = new Set(keep.map((ref) => nameOf(owner, ref)));
    const cache = await caches.open(KEPT_CACHE);
    for (const k of await cache.keys()) {
      const name = new URL(k.url, 'https://phone.invalid').pathname;
      if (name.startsWith(folder(owner)) && !stay.has(name)) await cache.delete(k);
    }
  } catch {
    /* the browser clears its caches in its own time */
  }
}
