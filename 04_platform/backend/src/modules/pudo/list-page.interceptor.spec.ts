import { Controller, Get, Query } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { lastValueFrom, of } from 'rxjs';
import { ListPageInterceptor, TOTAL_HEADER, pageAnswer, rowMatches, wordsOfRow } from './list-page.interceptor';
import { MemoryShelf, archiveShelvesForTests } from '../../foundation/store/persistent-map';
import { NotificationService, noticeDoneAt } from './notification.service';
import { OutboxPushSender } from './push-sender';
import { listPage } from './query';

class OwnQueryDto {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsString() status?: string;
}

@Controller('t')
class Lists {
  @Get('bare')
  bare(): unknown {
    return [];
  }

  @Get('named')
  named(@Query('limit') _limit?: string): unknown {
    return [];
  }

  @Get('dto')
  dto(@Query() _q: OwnQueryDto): unknown {
    return [];
  }
}

/** One call through the interceptor: the handler, what was asked, and what the handler answers. */
async function ask(handler: keyof Lists, query: Record<string, unknown>, body: unknown, method = 'GET') {
  const headers: Record<string, string> = {};
  const ctx = {
    getType: () => 'http',
    getHandler: () => Lists.prototype[handler],
    getClass: () => Lists,
    switchToHttp: () => ({ getRequest: () => ({ method, query }), getResponse: () => ({ headersSent: false, setHeader: (k: string, v: string) => void (headers[k] = v) }) }),
  };
  const answer = await lastValueFrom(new ListPageInterceptor().intercept(ctx as never, { handle: () => of(body) }));
  return { answer, headers };
}

const rows = Array.from({ length: 45 }, (_, i) => ({ code: `FRT-${String(i).padStart(3, '0')}`, place: { name: i % 2 ? 'Nairobi' : 'Mombasa' }, kg: 100 + i, phoneHash: `secret-${i}` }));

describe('every list can be searched and asked for by page (2026-11-29)', () => {
  describe('what a row is found by', () => {
    it('its own words and numbers and those of what it holds, two levels deep — never a field that is a secret', () => {
      const words = wordsOfRow({ code: 'FRT-001', kg: 12, place: { name: 'Nairobi', inner: { deep: 'too deep' } }, tags: ['cold', 'fragile'], phoneHash: 'abc', releaseCode: '1234', apiKey: 'k', pin: '1', trackingKey: 'T-1', open: true });
      expect(words.sort()).toEqual(['12', 'FRT-001', 'Nairobi', 'cold', 'fragile']);
    });

    it('every word asked for must be there, in any order and any case', () => {
      expect(rowMatches(rows[1], 'nairobi frt-001')).toBe(true);
      expect(rowMatches(rows[1], 'FRT-001 mombasa')).toBe(false);
      expect(rowMatches(rows[1], '   ')).toBe(true);
      // A search is never a way to guess a secret a letter at a time.
      expect(rowMatches(rows[1], 'secret-1')).toBe(false);
    });
  });

  describe('one answer, searched and paged', () => {
    it('a bare list stays a bare list; a list in `items` keeps its other fields and says the total', () => {
      expect(pageAnswer(rows, { limit: '10', offset: '40' })).toEqual({ body: rows.slice(40, 45), total: 45 });
      const held = pageAnswer({ items: rows, unread: 3 }, { q: 'nairobi', limit: '5' });
      expect(held.total).toBe(22);
      expect(held.body).toEqual({ items: rows.filter((r) => r.place.name === 'Nairobi').slice(0, 5), unread: 3, total: 22 });
    });

    it('searched without a page gives every match; a page is 20 unless asked and 200 at most', () => {
      expect((pageAnswer(rows, { q: 'mombasa' }).body as unknown[]).length).toBe(23);
      expect((pageAnswer(rows, { offset: '0' }).body as unknown[]).length).toBe(20);
      expect((pageAnswer(Array.from({ length: 500 }, (_, i) => i), { limit: '9999' }).body as unknown[]).length).toBe(200);
    });

    it('what is not a list comes back as it was', () => {
      const one = { code: 'FRT-001', items: 'three' };
      expect(pageAnswer(one, { limit: '1' })).toEqual({ body: one });
      expect(pageAnswer('text', { q: 'x' })).toEqual({ body: 'text' });
      expect(pageAnswer(null, { q: 'x' })).toEqual({ body: null });
    });
  });

  describe('on every route', () => {
    it('asked with nothing, a list comes exactly as it always did', async () => {
      const { answer, headers } = await ask('bare', {}, rows);
      expect(answer).toBe(rows);
      expect(headers).toEqual({});
    });

    it('asked with words and a page: the rows of the page, and how many there are in the header', async () => {
      const { answer, headers } = await ask('bare', { q: 'nairobi', limit: '3', offset: '3' }, rows);
      expect((answer as typeof rows).map((r) => r.code)).toEqual(['FRT-007', 'FRT-009', 'FRT-011']);
      expect(headers[TOTAL_HEADER]).toBe('22');
      expect(headers['Access-Control-Expose-Headers']).toBe(TOTAL_HEADER);
    });

    it('a route that reads `limit` itself keeps it to itself — and is still searched', async () => {
      const paged = rows.slice(0, 10);
      expect(((await ask('named', { limit: '2' }, paged)).answer as unknown[]).length).toBe(10);
      expect(((await ask('named', { limit: '2', q: 'nairobi' }, paged)).answer as unknown[]).length).toBe(5);
    });

    it('a route whose query class has `q` keeps its own search — and is still paged', async () => {
      const found = rows.slice(0, 10);
      expect(((await ask('dto', { q: 'no row says this' }, found)).answer as unknown[]).length).toBe(10);
      expect(((await ask('dto', { q: 'no row says this', limit: '4' }, found)).answer as unknown[]).length).toBe(4);
    });

    it('only a read is paged, and only plain words are taken', async () => {
      expect((await ask('bare', { limit: '2' }, rows, 'POST')).answer).toBe(rows);
      expect((await ask('bare', { limit: ['2', '3'] }, rows)).answer).toBe(rows);
    });
  });

  describe('listPage — a route that searches by its own words', () => {
    const words = (r: (typeof rows)[number]) => [r.code, r.place.name];
    it('comes whole when no page is asked, searched or not, with the total', () => {
      expect(listPage(rows, undefined, words)).toEqual({ items: rows, total: 45 });
      expect(listPage(rows, { q: 'Nairobi' }, words).total).toBe(22);
      expect(listPage(rows, { q: 'Nairobi' }, words).items).toHaveLength(22);
    });
    it('by page when one is asked', () => {
      const page = listPage(rows, { q: 'nairobi', limit: '5', offset: '20' }, words);
      expect(page.total).toBe(22);
      expect(page.items.map((r) => r.code)).toEqual(['FRT-041', 'FRT-043']);
    });
  });
});

describe('the bell by page, searched, and its read notices archived (2026-11-29)', () => {
  const DAY = 86_400_000;
  beforeAll(() => archiveShelvesForTests((name) => (name === 'sbg-notifications' ? new MemoryShelf() : undefined)));
  afterAll(() => archiveShelvesForTests(undefined));

  async function bellOf(owner: string, n: number) {
    const svc = new NotificationService(new OutboxPushSender());
    const ids: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const rec = await svc.notify(owner, { kind: 'test', title: `Parcel ${i}`, body: i % 2 ? 'at the shop' : 'on its way', link: '/' }, { push: false });
      ids.push(rec.id);
    }
    return { svc, ids };
  }

  it('gives a page, newest first, and says how many there are', async () => {
    const { svc } = await bellOf('did:person:page', 60);
    const first = svc.inboxPage('did:person:page', { limit: 50 });
    expect(first.items).toHaveLength(50);
    expect(first.total).toBe(60);
    const rest = svc.inboxPage('did:person:page', { limit: 50, offset: 50 });
    expect(rest.items).toHaveLength(10);
    expect(new Set([...first.items, ...rest.items].map((n) => n.id)).size).toBe(60);
    expect(svc.inboxPage('did:person:somebody-else', { limit: 50 })).toEqual({ items: [], total: 0 });
  });

  it('finds a notice by the words the reader sees', async () => {
    const { svc } = await bellOf('did:person:find', 10);
    const found = svc.inboxPage('did:person:find', { q: 'at the SHOP', limit: 3 });
    expect(found.total).toBe(5);
    expect(found.items).toHaveLength(3);
    expect(found.items.every((n) => n.body === 'at the shop')).toBe(true);
  });

  it('a notice read 60 days ago leaves memory — never one not read — and is still there for whoever pages back or searches', async () => {
    const { svc, ids } = await bellOf('did:person:old', 6);
    for (const id of ids.slice(0, 4)) svc.markRead('did:person:old', id);
    expect(noticeDoneAt({})).toBeUndefined();
    expect(svc.archiveNow(Date.now() + 59 * DAY)).toBe(0);
    expect(svc.archiveNow(Date.now() + 61 * DAY)).toBe(4);
    expect(svc.unreadCount('did:person:old')).toBe(2);
    expect(svc.inboxFor('did:person:old')).toHaveLength(2);
    // The first page is what is in memory; the count is all of them; the next page reaches the archive.
    const first = svc.inboxPage('did:person:old', { limit: 2 });
    expect(first.total).toBe(6);
    expect(first.items.every((n) => !n.readAt)).toBe(true);
    const all = svc.inboxPage('did:person:old', { limit: 50 });
    expect(all.items.map((n) => n.id).sort()).toEqual([...ids].sort());
    expect(svc.inboxPage('did:person:old', { q: 'parcel 0', limit: 50 }).items.map((n) => n.id)).toEqual([ids[0]]);
  });
});
