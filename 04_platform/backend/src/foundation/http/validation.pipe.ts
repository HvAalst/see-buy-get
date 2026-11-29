import { ValidationError, ValidationPipe, type ValidationPipeOptions } from '@nestjs/common';
import { GlosError } from './glos-error';
import { said, type Said, type SayValue } from '../../modules/pudo/notice-words/say';
import type { NoticeKey } from '../../modules/pudo/notice-words/catalog';
import { EN_FORM } from '../../modules/pudo/notice-words/en/form';

/**
 * 2026-11-27 — A FORM THE SERVER REFUSES, SAID PLAINLY IN THE APP'S LANGUAGE (the owner: "continue"). A field the server could
 * not take was refused in class-validator's words ("receiverEmail must be an email"), English and technical, whatever the app's
 * language. The refusal is the same as before — the same English, code, status and violations — and now carries a plain
 * sentence for its first problem, which an app asking in another language is told instead (ProblemFilter).
 */
const PLAIN: Record<string, NoticeKey> = {
  isEmail: 'refuse.form.email',
  isNotEmpty: 'refuse.form.missing',
  isDefined: 'refuse.form.missing',
  arrayNotEmpty: 'refuse.form.missing',
  maxLength: 'refuse.form.tooLong',
  arrayMaxSize: 'refuse.form.tooMany',
  minLength: 'refuse.form.tooShort',
  arrayMinSize: 'refuse.form.tooFew',
  isInt: 'refuse.form.number',
  isNumber: 'refuse.form.number',
  isNumberString: 'refuse.form.number',
  min: 'refuse.form.tooSmall',
  max: 'refuse.form.tooLarge',
  isIn: 'refuse.form.choice',
  isEnum: 'refuse.form.choice',
  isDateString: 'refuse.form.date',
  isISO8601: 'refuse.form.date',
  matches: 'refuse.form.format',
  isBoolean: 'refuse.form.yesNo',
};

/** The first problem of a refused form: the field (its path, as the form names it) and what was wrong with it. */
function firstProblem(errors: ValidationError[], path = ''): { field: string; constraint: string } | undefined {
  for (const e of errors) {
    const field = path ? `${path}.${e.property}` : e.property;
    const constraint = e.constraints ? Object.keys(e.constraints)[0] : undefined;
    if (constraint) return { field, constraint };
    const deeper = e.children?.length ? firstProblem(e.children, field) : undefined;
    if (deeper) return deeper;
  }
  return undefined;
}

/**
 * 2026-11-29 — THE FIELD AS A PERSON KNOWS IT (the owner: "go ahead"): a field somebody types, at the top of the form, is named in
 * everyday words ("Receiver’s email address", not `receiverEmail`). Anything else — an id the app fills in, a field inside a
 * list (`items.0.name`) — is named as the form names it, which says exactly where it is.
 */
const FIELD_NAMES = new Map<string, NoticeKey>(
  Object.keys(EN_FORM)
    .filter((k) => k.startsWith('refuse.form.field.'))
    .map((k) => [k.slice('refuse.form.field.'.length), k as NoticeKey]),
);

export function fieldSaid(path: string): SayValue {
  const key = FIELD_NAMES.get(path);
  if (key) return said(key);
  return nestedSaid(path) ?? path;
}

/** A point on a map is named by what it is for: its latitude and longitude are that place, not two fields of their own. */
const POINT_PARTS = new Set(['lat', 'lng']);

/**
 * 2026-11-29 — A FIELD INSIDE A PART OF THE FORM (the owner: "fix the remaining weaknesses"): "UN number (Dangerous goods)",
 * "Name (Items, number 1)", "Size (cm), number 2", the place a pin stands for. Where the field or the part it sits in has no
 * everyday name, nothing: the form's own name for it says exactly where it is.
 */
function nestedSaid(path: string): Said | undefined {
  const parts = path.split('.');
  if (parts.length < 2) return undefined;
  const last = parts[parts.length - 1];
  const numbered = /^\d+$/.test(last);
  // The field and the part around it: the last two names, each with the number of the item it is, where it is one of a list.
  const names = parts.map((p, i) => ({ name: p, n: /^\d+$/.test(parts[i + 1] ?? '') ? Number(parts[i + 1]) + 1 : undefined })).filter((p) => !/^\d+$/.test(p.name));
  const field = names[names.length - 1];
  const part = names[names.length - 2];
  const fieldKey = FIELD_NAMES.get(field.name);
  if (!fieldKey) return undefined;
  if (numbered) return said('refuse.form.path.number', { part: said(fieldKey), n: field.n });
  if (!part) return undefined;
  const partKey = FIELD_NAMES.get(part.name);
  if (!partKey) return undefined;
  if (POINT_PARTS.has(field.name)) return said(partKey);
  return part.n ? said('refuse.form.path.inNumber', { field: said(fieldKey), part: said(partKey), n: part.n }) : said('refuse.form.path.in', { field: said(fieldKey), part: said(partKey) });
}

/** That problem as a plain sentence, the field named as a person knows it. */
export function formRefusalSaid(errors: ValidationError[]): Said | undefined {
  const p = firstProblem(errors);
  return p ? said(PLAIN[p.constraint] ?? 'refuse.form.other', { field: fieldSaid(p.field) }) : undefined;
}

export class GlosValidationPipe extends ValidationPipe {
  constructor(options?: ValidationPipeOptions) {
    super(options);
    // The same refusal as Nest's own (400, VALIDATION_FAILED, the violations joined), with its plain sentence beside it.
    this.exceptionFactory = (errors: ValidationError[]) => {
      const violations = this.flattenValidationErrors(errors);
      const plain = formRefusalSaid(errors);
      return new GlosError('VALIDATION_FAILED', violations.join('; '), { violations }, { status: 400, ...(plain ? { said: plain } : {}) });
    };
  }
}
