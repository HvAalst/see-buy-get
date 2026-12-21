import { Controller, Get, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { ConsoleSearchService } from './console-search.service';
import { ConsoleSearchResult } from './console-search.types';

/** 2026-12-21 — THE CONSOLE'S ONE SEARCH (console-search.service.ts): for every working role, each finding what its roles open. */
@Controller('sbg/console')
export class ConsoleSearchController {
  constructor(private readonly search: ConsoleSearchService) {}

  /** Exact matches: a code or number, a name from three letters, a person by their full phone number (noted). */
  @Roles('operator')
  @Get('search')
  @ApiQuery({ name: 'q', required: true })
  find(@Query('q') q: string, @Actor() actor?: IntrospectionResult): ConsoleSearchResult {
    return this.search.search(q, actor);
  }
}
