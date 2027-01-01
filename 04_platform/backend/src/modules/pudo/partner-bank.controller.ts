import { Body, Controller, Get, Header, HttpCode, Optional, Param, Post, StreamableFile, UseGuards } from '@nestjs/common';
import { auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { ToLookAlong } from '../../foundation/auth/looking-along';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { PartnerAccountService } from './partner-account.service';
import { AskLineDto, BankFileDto, BankFileRead, DecidePartnerAccountDto, ExplainLinesDto, GivePartnerAccountDto, PartnerAccountRows, PartnerBankPage, PartnerBankStaffPage } from './partner-bank.types';
import { PartnerBankService } from './partner-bank.service';
import { PartnerContactService } from './partner-contact.service';
import { PartnerMemberService } from './partner-member.service';

/**
 * 2026-12-29 — A PARTNER'S OWN ACCOUNT FOR SEEBUYGET MONEY: given and explained by its own people in the Partner app, checked and read by
 * our staff who keep the money of its country (partner-bank.types.ts). No door here moves money, and staff say nothing for the partner.
 */
@Controller('sbg')
export class PartnerBankController {
  constructor(
    private readonly accounts: PartnerAccountService,
    private readonly bank: PartnerBankService,
    private readonly members: PartnerMemberService,
    // 2027-01-01 — who else of ours can be the second person.
    @Optional() private readonly contacts?: PartnerContactService,
  ) {}

  /* -------------------------------------------------------------------------- the partner's own -- */

  @Roles('partner')
  @Get('partner/me/bank')
  @ToLookAlong()
  mine(@Actor() actor: IntrospectionResult): PartnerBankPage {
    return this.page(this.members.requireReader(actor).entity.entityId);
  }

  /** The account, with a letter of its bank and the company's yes: the first, or another in the place of the one in use. */
  @Roles('partner')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60 * 60)
  @Post('partner/me/bank/account')
  give(@Body() dto: GivePartnerAccountDto, @Actor() actor: IntrospectionResult): PartnerBankPage {
    const { entity, member } = this.members.requireMember(actor);
    this.accounts.give(entity.entityId, dto, { name: member.name, key: actor.personDid as string });
    return this.page(entity.entityId);
  }

  /** A file of the bank: read and shown, and kept only with `keep`. */
  @Roles('partner')
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 60 * 60)
  @HttpCode(200)
  @Post('partner/me/bank/files')
  file(@Body() dto: BankFileDto, @Actor() actor: IntrospectionResult): BankFileRead {
    const { entity, member } = this.members.requireMember(actor);
    return this.bank.read(entity.entityId, dto, member.name);
  }

  /** What one line is, or many at once. */
  @Roles('partner')
  @HttpCode(200)
  @Post('partner/me/bank/lines')
  explain(@Body() dto: ExplainLinesDto, @Actor() actor: IntrospectionResult): PartnerBankPage {
    const { entity, member } = this.members.requireMember(actor);
    this.bank.explain(entity.entityId, dto, member.name);
    return this.page(entity.entityId);
  }

  private page(entityId: string): PartnerBankPage {
    const bank = this.bank.viewFor(entityId, false);
    return { account: this.accounts.viewFor(entityId), ...(bank ? { bank } : {}) };
  }

  /* --------------------------------------------------------------------------------- our staff -- */

  /** Every partner that has to have an account: where it stands, and what on it needs somebody. */
  @Roles('operator')
  @Get('partner-accounts')
  list(): PartnerAccountRows {
    return { items: this.bank.rows() };
  }

  @Roles('operator')
  @Get('entities/:entityId/partner-bank')
  ofPartner(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): PartnerBankStaffPage {
    return this.staffPage(entityId, actor);
  }

  /** The letter of its bank: whoever checks an account reads the paper it is checked against, and no other paper of the company. */
  @Roles('operator')
  @Get('entities/:entityId/partner-bank/:accountId/letter')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  letter(@Param('entityId') entityId: string, @Param('accountId') accountId: string): StreamableFile {
    const file = this.accounts.letterOf(entityId, accountId);
    return new StreamableFile(file.bytes, { type: file.contentType });
  }

  /** Right — the first says so, a different one confirms — or not right, with why. */
  @Roles('operator')
  @HttpCode(200)
  @Post('entities/:entityId/partner-bank/decision')
  decide(@Param('entityId') entityId: string, @Body() dto: DecidePartnerAccountDto, @Actor() actor: IntrospectionResult): PartnerBankStaffPage {
    this.accounts.decide(entityId, dto, { name: auditActor(actor, dto.by), key: actor.revocationKey ?? '' });
    return this.staffPage(entityId, actor);
  }

  /** A question about a line: it stands open again, and the partner is told. */
  @Roles('operator')
  @HttpCode(200)
  @Post('entities/:entityId/partner-bank/lines/:lineId/question')
  ask(@Param('entityId') entityId: string, @Param('lineId') lineId: string, @Body() dto: AskLineDto, @Actor() actor: IntrospectionResult): PartnerBankStaffPage {
    this.bank.ask(entityId, lineId, dto.question, auditActor(actor, dto.by));
    return this.staffPage(entityId, actor);
  }

  private staffPage(entityId: string, actor: IntrospectionResult): PartnerBankStaffPage {
    const bank = this.bank.viewFor(entityId, true);
    return { account: this.accounts.staffView(entityId, { name: actor.actorName ?? '', key: actor.revocationKey }), ...(bank ? { bank } : {}), ...(this.contacts ? { colleagues: this.contacts.otherKeepersOf(entityId, actor.revocationKey) } : {}), ...(this.contacts?.isContact(entityId, actor.revocationKey) ? { readerIsContact: true } : {}) };
  }
}
