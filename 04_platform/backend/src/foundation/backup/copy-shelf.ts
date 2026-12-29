import { signRequest } from '../outbound/sigv4';
import type { CopySettings } from './backup-settings';
import { CopyError } from './backup.types';

/** Where copies rest: object storage on a server, memory in the tests. */
export interface CopyShelf {
  put(name: string, body: Buffer): Promise<void>;
  get(name: string): Promise<Buffer>;
  /** Everything whose name begins so. */
  list(prefix: string): Promise<Array<{ name: string; size: number }>>;
  remove(name: string): Promise<void>;
}

const TRIES = 3;
/** A piece is sixteen megabytes at most: two minutes is a line nobody could work with. */
const PATIENCE_MS = 120_000;

/**
 * Object storage that speaks S3 (DigitalOcean Spaces, and every other of its kind), with the signature this server already has
 * (outbound/sigv4.ts). The storage checks each piece against the fingerprint signed with it, so what it says it took is what
 * was sent. Names are ours alone: letters, figures, dashes and slashes, nothing that has to be written another way.
 */
export class SpaceShelf implements CopyShelf {
  constructor(
    private readonly to: Pick<CopySettings, 'url' | 'region' | 'keyId' | 'keySecret' | 'folder'>,
    private readonly wait: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
  ) {}

  async put(name: string, body: Buffer): Promise<void> {
    await this.ask('PUT', `/${this.to.folder}/${name}`, body);
  }

  async get(name: string): Promise<Buffer> {
    return Buffer.from(await (await this.ask('GET', `/${this.to.folder}/${name}`)).arrayBuffer());
  }

  async remove(name: string): Promise<void> {
    await this.ask('DELETE', `/${this.to.folder}/${name}`);
  }

  async list(prefix: string): Promise<Array<{ name: string; size: number }>> {
    const out: Array<{ name: string; size: number }> = [];
    const within = `${this.to.folder}/`;
    let next = '';
    do {
      const query = new URLSearchParams({ 'list-type': '2', prefix: within + prefix, ...(next ? { 'continuation-token': next } : {}) });
      const xml = await (await this.ask('GET', `/?${query}`)).text();
      for (const [, one] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
        const key = plain(/<Key>([\s\S]*?)<\/Key>/.exec(one)?.[1] ?? '');
        if (key.startsWith(within)) out.push({ name: key.slice(within.length), size: Number(/<Size>(\d+)<\/Size>/.exec(one)?.[1] ?? 0) });
      }
      next = /<IsTruncated>\s*true/i.test(xml) ? plain(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1] ?? '') : '';
    } while (next);
    return out;
  }

  /** One request, asked again where the storage did not answer or had an error of its own; a refusal is final. */
  private async ask(method: string, path: string, body: Buffer = Buffer.alloc(0)): Promise<Response> {
    let last: CopyError | undefined;
    for (let n = 1; n <= TRIES; n += 1) {
      if (last) await this.wait(2_000 * (n - 1));
      const signed = signRequest({
        method,
        url: this.to.url + path,
        body,
        accessKeyId: this.to.keyId,
        secretAccessKey: this.to.keySecret,
        region: this.to.region,
        ...(method === 'PUT' ? { headers: { 'content-type': 'application/octet-stream' } } : {}),
      });
      let res: Response;
      try {
        res = await fetch(signed.url, { method, headers: signed.headers, ...(method === 'PUT' ? { body: new Uint8Array(body) } : {}), signal: AbortSignal.timeout(PATIENCE_MS), redirect: 'error' });
      } catch (err) {
        last = new CopyError('unreachable', `the storage did not answer (${(err as Error).name})`);
        continue;
      }
      if (res.ok) return res;
      // The storage names what it did not like in a word of its own (AccessDenied, NoSuchBucket): that word, never the whole answer.
      const code = /<Code>([A-Za-z]{1,60})<\/Code>/.exec(await res.text().catch(() => ''))?.[1] ?? '';
      const said = `the storage answered ${res.status}${code ? ` ${code}` : ''} to ${method}`;
      if (res.status === 401 || res.status === 403) throw new CopyError('refused', said);
      if (res.status === 404) throw new CopyError(code === 'NoSuchKey' ? 'broken' : 'nospace', said);
      if (res.status < 500 && res.status !== 408 && res.status !== 429) throw new CopyError('other', said);
      last = new CopyError('unreachable', said);
    }
    throw last!;
  }
}

/** XML's five written characters. */
function plain(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

/** A shelf in memory, for the tests. */
export class MemoryShelf implements CopyShelf {
  readonly held = new Map<string, Buffer>();
  async put(name: string, body: Buffer): Promise<void> {
    this.held.set(name, body);
  }
  async get(name: string): Promise<Buffer> {
    const got = this.held.get(name);
    if (!got) throw new CopyError('broken', `${name} is not there`);
    return got;
  }
  async list(prefix: string): Promise<Array<{ name: string; size: number }>> {
    return [...this.held].filter(([name]) => name.startsWith(prefix)).map(([name, body]) => ({ name, size: body.length }));
  }
  async remove(name: string): Promise<void> {
    this.held.delete(name);
  }
}
