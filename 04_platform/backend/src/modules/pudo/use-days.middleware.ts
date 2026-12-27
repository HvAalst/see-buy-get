import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { UseDaysService } from './use-days.service';

/** What the app's own switch in Settings sends once it is turned off ("Help improve the app"). */
export const USE_OFF_HEADER = 'x-sbg-count';

/**
 * 2026-12-27 — EVERY REQUEST, SEEN AS IT ENDS (use-days.service.ts). A middleware and not an interceptor: a refusal at the door — no sign-in, not
 * theirs, too many — never reaches an interceptor, and those are the ones people meet. By the time it ends the route is known as it is written,
 * and the refusal carries its code (problem.filter.ts). The answer has gone by then: counting costs the person nothing.
 */
@Injectable()
export class UseDaysMiddleware implements NestMiddleware {
  constructor(private readonly counts: UseDaysService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    res.on('finish', () => this.ended(req, res));
    next();
  }

  private ended(req: Request, res: Response): void {
    try {
      this.counts.seen({
        method: req.method,
        route: (req.route as { path?: string } | undefined)?.path,
        status: res.statusCode,
        code: (res.locals as { problemCode?: string } | undefined)?.problemCode,
        client: req.header('x-sbg-client'),
        userAgent: req.header('user-agent'),
        lang: req.header('x-sbg-lang'),
        readCountry: req.header('cf-ipcountry'),
        off: req.header(USE_OFF_HEADER) === 'off',
        auth: (req as { auth?: IntrospectionResult }).auth,
      });
    } catch {
      /* a count is never worth an error in the log of a request that went well */
    }
  }
}
