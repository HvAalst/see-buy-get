import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { getMetadataStorage } from 'class-validator';
import type { Request, Response } from 'express';
import { Observable, map } from 'rxjs';
import { pageBounds } from './query';

/**
 * 2026-11-30 — WHERE THIS STANDS AMONG THE OTHERS: it is named FIRST among the interceptors of the module (pudo.module.ts),
 * so it is the last to touch an answer — after a member of staff’s countries have been taken out of the list, and after
 * the words were put in the reader’s language. Named after them it cut the page first: somebody who works in one country
 * got a page of every country’s rows with the others taken out, and a total that counted them.
 */
/** The header that says how many rows a list has in all, when the answer itself is the bare list. */
export const TOTAL_HEADER = 'X-Total-Count';

type Asked = 'q' | 'limit' | 'offset';
const ASKED: Asked[] = ['q', 'limit', 'offset'];

/**
 * What a row is found by, when the route has no search of its own: every word and number the row carries, two levels
 * deep (a row's own fields, and those of what it holds — a place's name, a driver's plate). Never a field whose name
 * says it is a secret: a search must not become a way to guess one a letter at a time.
 */
const SECRET = /[sS]ecret|[sS]alt|[pP]assword|[tT]oken|[hH]ash|[oO]tp|^pin$|Pin$|deliveryCode|releaseCode|codeForReceiver|[kK]ey$/;
export function wordsOfRow(row: unknown, depth = 2): string[] {
  if (row == null) return [];
  if (typeof row === 'string' || typeof row === 'number') return [String(row)];
  if (typeof row !== 'object' || depth <= 0) return [];
  const out: string[] = [];
  for (const [name, value] of Object.entries(row as Record<string, unknown>)) {
    if (SECRET.test(name)) continue;
    if (typeof value === 'string' || typeof value === 'number') out.push(String(value));
    else if (Array.isArray(value)) {
      for (const v of value.slice(0, 20)) if (typeof v === 'string' || typeof v === 'number') out.push(String(v));
    } else if (value && typeof value === 'object') out.push(...wordsOfRow(value, depth - 1));
  }
  return out;
}

/** Whether every word asked for is somewhere in the row's own: any order, any case. */
export function rowMatches(row: unknown, q: string): boolean {
  const asked = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!asked.length) return true;
  const own = wordsOfRow(row).map((w) => w.toLowerCase());
  return asked.every((a) => own.some((w) => w.includes(a)));
}

/**
 * Search and page one answer. A bare list stays a bare list (its count goes in the header); a `{ items }` answer keeps
 * every other field it has and says `total`. Anything else is not a list and is returned as it came.
 */
export function pageAnswer(body: unknown, asked: { q?: string; limit?: string; offset?: string }): { body: unknown; total?: number } {
  const bare = Array.isArray(body);
  const held = !bare && body && typeof body === 'object' && Array.isArray((body as { items?: unknown }).items);
  if (!bare && !held) return { body };
  let rows = bare ? (body as unknown[]) : (body as { items: unknown[] }).items;
  if (asked.q?.trim()) rows = rows.filter((r) => rowMatches(r, asked.q!));
  const total = rows.length;
  if (asked.limit !== undefined || asked.offset !== undefined) {
    const { limit, offset } = pageBounds(asked.limit, asked.offset);
    rows = rows.slice(offset, offset + limit);
  }
  return { body: bare ? rows : { ...(body as object), items: rows, total }, total };
}

/**
 * 2026-11-29 — EVERY LIST THE SERVER GIVES CAN BE SEARCHED AND ASKED FOR BY PAGE (the owner: "apply pagination for every
 * list. Every listing should also have a search functionality"). Any GET that answers with a list — the bare list, or
 * `{ items: [...] }` — may be asked with `q` (words to find), `limit` and `offset` (a page: 20 rows unless asked, 200
 * at most). How many there are in all is `total` in a `{ items }` answer and the X-Total-Count header beside a bare
 * list. Asked for with none of the three, a list comes exactly as it always did: an app already in somebody's pocket,
 * or a company's own system, notices nothing.
 *
 * A route that reads one of the three ITSELF (the registers, the bell, a directory search) keeps that one to itself:
 * found from the route's own parameters, so nobody has to remember to say so. What this saves is what travels to a
 * phone on a thin connection; the list is still made whole on the server (05_engineering/scaling_plan.md, limit D).
 */
@Injectable()
export class ListPageInterceptor implements NestInterceptor {
  private readonly own = new WeakMap<object, Set<Asked>>();

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<Request>();
    if (req.method !== 'GET') return next.handle();
    const own = this.ownOf(ctx);
    const said = (name: Asked): string | undefined => {
      const v = (req.query as Record<string, unknown>)[name];
      return !own.has(name) && typeof v === 'string' && v.length <= 120 ? v : undefined;
    };
    const asked = { q: said('q'), limit: said('limit'), offset: said('offset') };
    if (asked.q === undefined && asked.limit === undefined && asked.offset === undefined) return next.handle();
    return next.handle().pipe(
      map((body) => {
        const answer = pageAnswer(body, asked);
        if (answer.total !== undefined) {
          const res = ctx.switchToHttp().getResponse<Response>();
          if (!res.headersSent) {
            res.setHeader(TOTAL_HEADER, String(answer.total));
            res.setHeader('Access-Control-Expose-Headers', TOTAL_HEADER);
          }
        }
        return answer.body;
      }),
    );
  }

  /** Which of q / limit / offset this route reads itself: by name (`@Query('q')`), or in the class its query is read into. */
  private ownOf(ctx: ExecutionContext): Set<Asked> {
    const handler = ctx.getHandler();
    const known = this.own.get(handler);
    if (known) return known;
    const own = new Set<Asked>();
    const cls = ctx.getClass();
    const args = (Reflect.getMetadata(ROUTE_ARGS_METADATA, cls, handler.name) ?? {}) as Record<string, { index: number; data?: unknown }>;
    const types = (Reflect.getMetadata('design:paramtypes', cls.prototype, handler.name) ?? []) as unknown[];
    for (const [key, arg] of Object.entries(args)) {
      if (Number(key.split(':')[0]) !== RouteParamtypes.QUERY) continue;
      if (typeof arg.data === 'string') {
        if ((ASKED as string[]).includes(arg.data)) own.add(arg.data as Asked);
        continue;
      }
      const type = types[arg.index];
      if (typeof type !== 'function' || type === Object) continue;
      const fields = new Set(getMetadataStorage().getTargetValidationMetadatas(type, '', false, false).map((m) => m.propertyName));
      for (const name of ASKED) if (fields.has(name)) own.add(name);
    }
    this.own.set(handler, own);
    return own;
  }
}
