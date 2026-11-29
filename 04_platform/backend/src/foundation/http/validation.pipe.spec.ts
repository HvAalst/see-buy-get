import { ArgumentsHost } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { fieldSaid, GlosValidationPipe } from './validation.pipe';
import { ProblemFilter } from './problem.filter';
import { GlosError } from './glos-error';
import { NOTICE_TRANSLATIONS } from '../../modules/pudo/notice-words/catalog';
import { codeSaid } from '../../modules/pudo/notice-words/codes';
import { sayEnglish, sayIn, type Said } from '../../modules/pudo/notice-words/say';

/*
 * 2026-11-27 — A FORM THE SERVER REFUSES, SAID PLAINLY (the owner: "continue"). The refusal is Nest's own as before — 400,
 * VALIDATION_FAILED, the validator's English, every violation — and an app asking in another language is told its first problem
 * in a plain sentence of its language. And a code said back in a refusal is said in words.
 */
class ItemDto {
  @IsString() name!: string;
}
class FormDto {
  @IsOptional() @IsEmail() receiverEmail?: string;
  @IsOptional() @MaxLength(5) receiverName?: string;
  @IsOptional() @IsIn(['S', 'M']) size?: string;
  @IsOptional() @ValidateNested({ each: true }) @Type(() => ItemDto) items?: ItemDto[];
}

const pipe = new GlosValidationPipe({ whitelist: true, transform: true });
const refusalOf = async (body: unknown): Promise<GlosError> => {
  try {
    await pipe.transform(body, { type: 'body', metatype: FormDto });
  } catch (e) {
    return e as GlosError;
  }
  throw new Error('not refused');
};
const rendered = (e: unknown, headers: Record<string, string> = {}) => {
  const sent: { status: number; body: Record<string, unknown> } = { status: 0, body: {} };
  const res = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(body: Record<string, unknown>) {
      sent.body = body;
    },
  };
  new ProblemFilter().catch(e, { switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({ url: '/v1/x', headers }) }) } as unknown as ArgumentsHost);
  return sent;
};

describe('a form the server refuses', () => {
  it('is refused as before: 400, VALIDATION_FAILED, the validator’s English and every violation', async () => {
    const e = await refusalOf({ receiverEmail: 'not-an-email', receiverName: 'Achieng Otieno' });
    expect(e).toBeInstanceOf(GlosError);
    const { status, body } = rendered(e);
    expect(status).toBe(400);
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.detail).toBe('receiverEmail must be an email; receiverName must be shorter than or equal to 5 characters');
    expect(body.params).toEqual({ violations: ['receiverEmail must be an email', 'receiverName must be shorter than or equal to 5 characters'] });
  });

  it('an app asking in another language is told its first problem plainly, the field named as a person knows it', async () => {
    const e = await refusalOf({ receiverEmail: 'not-an-email' });
    expect((e.said as Said).key).toBe('refuse.form.email');
    // 2026-11-29 — the field a person types, in everyday words of their language; never the form's own name for it.
    expect(sayEnglish(e.said as Said)).toBe('Enter a valid email address: Receiver’s email address.');
    const nl = rendered(e, { 'x-sbg-lang': 'nl' }).body.detail;
    expect(nl).toBe(NOTICE_TRANSLATIONS.nl['refuse.form.email']!.replace('{field}', NOTICE_TRANSLATIONS.nl['refuse.form.field.receiverEmail']!));
    expect(nl).not.toContain('receiverEmail');
    expect(((await refusalOf({ size: 'XL' })).said as Said).key).toBe('refuse.form.choice');
    expect(((await refusalOf({ receiverName: 'Achieng Otieno' })).said as Said).key).toBe('refuse.form.tooLong');
    // A field nobody types (here `size`, with no everyday name): as the form names it. A field inside a list (2026-11-29): by the
    // list and its number, in words — and in the reader's words.
    expect(sayEnglish((await refusalOf({ size: 'XL' })).said as Said)).toBe('Not one of the choices: size.');
    const inList = (await refusalOf({ items: [{ name: 3 }] })).said as Said;
    expect(sayEnglish(inList)).toBe('Something in the form is not right: Name (Items, number 1).');
    expect(rendered(new GlosError('VALIDATION_FAILED', 'x', undefined, { status: 400, said: inList }), { 'x-sbg-lang': 'bg' }).body.detail).not.toMatch(/items|Name|Items/);
  });

  it('names only the fields it knows, and nothing for a name every object has', () => {
    expect(fieldSaid('receiverName')).toEqual({ key: 'refuse.form.field.receiverName' });
    expect(fieldSaid('constructor')).toBe('constructor');
    expect(fieldSaid('toString')).toBe('toString');
    expect(fieldSaid('constructor.name')).toBe('constructor.name');
  });

  it('names a field inside a part of the form by the part, and an item of a list by its number', () => {
    const say = (path: string) => {
      const s = fieldSaid(path);
      return typeof s === 'object' && s && 'key' in s ? sayEnglish(s) : s;
    };
    expect(say('dangerousGoods.unNumber')).toBe('UN number (Dangerous goods)');
    expect(say('items.2.name')).toBe('Name (Items, number 3)');
    expect(say('dimensionsCm.1')).toBe('Size (cm), number 2');
    // A pin's latitude is the place it stands for.
    expect(say('pickupLocation.lat')).toBe('Where it is collected');
    expect(say('location.lng')).toBe('Place on the map');
    // Nothing known: the form's own name, which says where.
    expect(say('requirements.0.kind')).toBe('requirements.0.kind');
    expect(say('items.0.colour')).toBe('items.0.colour');
  });

  it('is the pipe the server checks every request with', () => {
    expect(readFileSync(join(__dirname, '..', '..', 'main.ts'), 'utf8')).toMatch(/useGlobalPipes\(new GlosValidationPipe\(/);
  });
});

describe('a code said back in a refusal', () => {
  it('is the code itself in English, and words in another language; a code with no words is said as it is', () => {
    expect(sayEnglish({ key: 'refuse.loadPay.loadIs', vars: { status: codeSaid('freight', 'in_transit') } } as Said)).toBe('The load is in_transit');
    expect(sayIn('nl', { key: 'refuse.loadPay.loadIs', vars: { status: codeSaid('freight', 'in_transit') } } as Said)).not.toContain('in_transit');
    expect(codeSaid('freight', 'teleported')).toBe('teleported');
    expect(codeSaid('payout', undefined)).toBeUndefined();
  });
});
