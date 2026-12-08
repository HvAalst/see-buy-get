import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { GlosError } from '../../../foundation/http/glos-error';
import { sayWhyFor } from '../../../foundation/http/problem.filter';
import { inEnglish, refused, whyOf } from './refuse';
import { countryName, said, sayEnglish, sayIn } from './say';

/*
 * 2026-12-08 — A WHY KEPT IN A BATCH'S ANSWER, said in the reader's language. A batch answers 200 with what it refused and
 * why; that why was the English of whatever was thrown. Now a service keeps the phrase (whyOf) and the controller says it in
 * the language the app asks in (sayWhyFor).
 */
describe('a why, said in the reader’s language', () => {
  const fallback = said('refuse.fleetOverflow.couldNotBeOffered');

  it('keeps the phrase of a refusal, the words of a plain 4xx, and the fallback for anything else', () => {
    const e = refused('INVALID_STATE', said('refuse.staffCode.typeTheCode'));
    expect(whyOf(e, fallback)).toEqual(said('refuse.staffCode.typeTheCode'));
    expect(whyOf(new BadRequestException('Plain words'), fallback)).toBe('Plain words');
    expect(whyOf(new InternalServerErrorException('a stack'), fallback)).toBe(fallback);
    expect(whyOf(new Error('anything'), fallback)).toBe(fallback);
  });

  it('says a phrase in the language the app asks in, and plain words as they are', () => {
    const nl = sayWhyFor({ headers: { 'x-sbg-lang': 'nl' } } as never);
    expect(nl(fallback)).toBe(sayIn('nl', fallback));
    expect(nl(fallback)).not.toBe(sayEnglish(fallback));
    expect(nl('Plain words')).toBe('Plain words');
    expect(inEnglish(fallback)).toBe(sayEnglish(fallback));
  });

  it('is a GlosError carrying its phrase, so a batch can say it', () => {
    expect(refused('FORBIDDEN', fallback)).toBeInstanceOf(GlosError);
  });
});

describe('"in the Netherlands", never "in Netherlands" — and never "in the NL"', () => {
  it('puts "the" before a country’s name that takes it, in English only', () => {
    expect(sayEnglish(said('importer.airGap.transit', { country: countryName('Netherlands', 'NL') }))).toBe('the transit release at customs in the Netherlands');
    expect(sayEnglish(said('importer.airGap.transit', { country: countryName('Kenya', 'KE') }))).toBe('the transit release at customs in Kenya');
  });

  it('leaves a bare country code as it is', () => {
    expect(sayEnglish(said('importer.airGap.transit', { country: countryName('NL', 'NL') }))).toBe('the transit release at customs in NL');
  });
});
