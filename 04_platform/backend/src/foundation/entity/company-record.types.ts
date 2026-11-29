import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { listOf, number, said, type Said } from '../../modules/pudo/notice-words/say';
import { catalogueEntry } from '../countries/catalogue';
import { PRESENCE_CAPABILITIES, type CapabilityLapse, type PresenceCapability } from '../presence/presence.types';

/**
 * CA3 — WHAT MAKES A COMPANY OF OURS REAL (user, 2026-09-13).
 *
 * Until this, a sister was a name, a country and a currency written in code. A company that can charge
 * customers, hold their money and answer for their goods has a legal form, a registration, people who may
 * sign for it, owners, tax numbers, a bank, licences and insurance — and none of that could be recorded.
 * Entered from the super-admin side when the company is activated; a country we only MATCH holds none of it,
 * because nothing of ours is incorporated there.
 */

export const LEGAL_FORMS = ['private_limited', 'public_limited', 'branch_of_foreign_company', 'partnership', 'sole_proprietorship', 'cooperative', 'other'] as const;
export type LegalForm = (typeof LEGAL_FORMS)[number];

/** Who may bind the company: on their own signature, only together with another, or not at all. */
export const SIGNING_AUTHORITIES = ['alone', 'jointly', 'none'] as const;
export type SigningAuthority = (typeof SIGNING_AUTHORITIES)[number];

export const TAX_KINDS = ['vat', 'corporate_income', 'withholding', 'payroll', 'customs', 'other'] as const;
export type TaxKind = (typeof TAX_KINDS)[number];

export const BANK_PURPOSES = ['payouts', 'collections', 'general'] as const;
export type BankPurpose = (typeof BANK_PURPOSES)[number];

export const LICENCE_KINDS = ['courier', 'postal', 'transport_operator', 'customs_broker', 'money_handling', 'other'] as const;
export type LicenceKind = (typeof LICENCE_KINDS)[number];

export const INSURANCE_KINDS = ['goods_in_transit', 'claims_provision', 'public_liability', 'motor_fleet', 'other'] as const;
export type InsuranceKind = (typeof INSURANCE_KINDS)[number];

/**
 * CA5 — what each kind of licence or policy PERMITS, when nobody says otherwise. When it lapses, these switch off.
 * A courier licence is what lets us sell a delivery; money handling is what lets a float and cash pass through us;
 * a goods-in-transit policy is what pays a claim. The rest support no capability by default, and may be told to.
 */
export const LICENCE_SUPPORTS: Record<LicenceKind, PresenceCapability[]> = {
  courier: ['merchantOfRecord'],
  postal: ['merchantOfRecord'],
  transport_operator: [],
  customs_broker: [],
  money_handling: ['holdFloat', 'cashOnDelivery'],
  other: [],
};
export const INSURANCE_SUPPORTS: Record<InsuranceKind, PresenceCapability[]> = {
  goods_in_transit: ['claims'],
  claims_provision: ['claims'],
  public_liability: [],
  motor_fleet: [],
  other: [],
};

export class CompanyAddress {
  @ApiProperty() line1: string;
  @ApiPropertyOptional() line2?: string;
  @ApiProperty() city: string;
  @ApiPropertyOptional() region?: string;
  @ApiPropertyOptional() postalCode?: string;
  /** ISO-3166 — a registered address may sit in another country (a branch of a foreign company). */
  @ApiProperty() country: string;
}

export class Representative {
  @ApiProperty() name: string;
  @ApiProperty() role: string;
  @ApiProperty({ enum: SIGNING_AUTHORITIES }) signing: SigningAuthority;
}

export class BeneficialOwner {
  @ApiProperty() name: string;
  /** Percentage held, above zero and at most a hundred; all owners together never exceed a hundred. */
  @ApiProperty() sharePct: number;
  @ApiPropertyOptional() nationality?: string;
}

export class TaxRegistration {
  @ApiProperty({ enum: TAX_KINDS }) kind: TaxKind;
  @ApiProperty() number: string;
  @ApiPropertyOptional() authority?: string;
}

export class BankAccount {
  @ApiProperty() bankName: string;
  @ApiProperty() accountName: string;
  @ApiProperty() accountNumber: string;
  @ApiProperty() currency: string;
  @ApiProperty({ enum: BANK_PURPOSES }) purpose: BankPurpose;
}

export class CompanyLicence {
  @ApiProperty({ enum: LICENCE_KINDS }) kind: LicenceKind;
  @ApiProperty() number: string;
  @ApiProperty() issuer: string;
  /** YYYY-MM-DD. A licence with no expiry is not accepted: the watch cannot guard what it cannot date. */
  @ApiProperty() expiresAt: string;
  @ApiProperty({ enum: PRESENCE_CAPABILITIES, isArray: true }) supports: PresenceCapability[];
}

export class InsurancePolicy {
  @ApiProperty({ enum: INSURANCE_KINDS }) kind: InsuranceKind;
  @ApiProperty() insurer: string;
  @ApiProperty() policyNumber: string;
  @ApiPropertyOptional() coverAmount?: number;
  @ApiPropertyOptional() currency?: string;
  @ApiProperty() expiresAt: string;
  @ApiProperty({ enum: PRESENCE_CAPABILITIES, isArray: true }) supports: PresenceCapability[];
}

/** CA8 — a local obligation met: which one (the catalogue's key) and the reference it was met under. */
export class ObligationRecord {
  @ApiProperty() key: string;
  @ApiProperty() reference: string;
  @ApiPropertyOptional() registeredAt?: string;
}

export class CompanyRecord {
  @ApiPropertyOptional() legalName?: string;
  @ApiPropertyOptional() tradingName?: string;
  @ApiPropertyOptional({ enum: LEGAL_FORMS }) legalForm?: LegalForm;
  @ApiPropertyOptional() registrationNumber?: string;
  @ApiPropertyOptional() registrationDate?: string;
  @ApiPropertyOptional() registeredAddress?: CompanyAddress;
  @ApiPropertyOptional() operatingAddress?: CompanyAddress;
  @ApiProperty({ type: [Representative] }) representatives: Representative[];
  @ApiProperty({ type: [BeneficialOwner] }) beneficialOwners: BeneficialOwner[];
  @ApiProperty({ type: [TaxRegistration] }) taxRegistrations: TaxRegistration[];
  @ApiProperty({ type: [BankAccount] }) bankAccounts: BankAccount[];
  @ApiProperty({ type: [CompanyLicence] }) licences: CompanyLicence[];
  @ApiProperty({ type: [InsurancePolicy] }) insurance: InsurancePolicy[];
  @ApiProperty({ type: [ObligationRecord] }) obligations: ObligationRecord[];
}

export function emptyRecord(): CompanyRecord {
  return { representatives: [], beneficialOwners: [], taxRegistrations: [], bankAccounts: [], licences: [], insurance: [], obligations: [] };
}

/* ------------------------------------------------------------------ validation -- */

/**
 * A company edits its own record, so what is refused is said in the language the app asks in (2026-11-29): a label is a
 * phrase ("Legal name"), a numbered one is "{section} {n}", a part of one "{of} {field}" — the English as it always was.
 */
const fail = (s: Said): never => {
  throw refused('VALIDATION_FAILED', s);
};
/** What a field is called: nothing (a field that may be left out is never refused for lack of a name). */
type Label = Said | '';
const LABELS = {
  legalName: 'refuse.companyRecord.label.legalName',
  tradingName: 'refuse.companyRecord.label.tradingName',
  legalForm: 'refuse.companyRecord.label.legalForm',
  registrationNumber: 'refuse.companyRecord.label.registrationNumber',
  registrationDate: 'refuse.companyRecord.label.registrationDate',
  registeredAddress: 'refuse.companyRecord.label.registeredAddress',
  operatingAddress: 'refuse.companyRecord.label.operatingAddress',
} as const;
const SECTIONS = {
  representative: 'refuse.companyRecord.section.representative',
  owner: 'refuse.companyRecord.section.owner',
  tax: 'refuse.companyRecord.section.tax',
  bank: 'refuse.companyRecord.section.bank',
  licence: 'refuse.companyRecord.section.licence',
  insurance: 'refuse.companyRecord.section.insurance',
  obligation: 'refuse.companyRecord.section.obligation',
} as const;
const WORDS = {
  name: 'refuse.companyRecord.word.name',
  role: 'refuse.companyRecord.word.role',
  signing: 'refuse.companyRecord.word.signing',
  kind: 'refuse.companyRecord.word.kind',
  number: 'refuse.companyRecord.word.number',
  currency: 'refuse.companyRecord.word.currency',
  bank: 'refuse.companyRecord.word.bank',
  accountName: 'refuse.companyRecord.word.accountName',
  purpose: 'refuse.companyRecord.word.purpose',
  issuer: 'refuse.companyRecord.word.issuer',
  expiry: 'refuse.companyRecord.word.expiry',
  supports: 'refuse.companyRecord.word.supports',
  insurer: 'refuse.companyRecord.word.insurer',
  reference: 'refuse.companyRecord.word.reference',
  firstLine: 'refuse.companyRecord.word.firstLine',
  city: 'refuse.companyRecord.word.city',
  country: 'refuse.companyRecord.word.country',
  cover: 'refuse.companyRecord.word.cover',
} as const;
const label = (k: keyof typeof LABELS): Said => said(LABELS[k]);
/** "Representative 2" */
const item = (section: keyof typeof SECTIONS, i: number): Said => said('refuse.companyRecord.numbered', { section: said(SECTIONS[section]), n: number(String(i + 1), i + 1) });
/** "Representative 2 name" */
const part = (of: Said, field: keyof typeof WORDS): Said => said('refuse.companyRecord.part', { of, field: said(WORDS[field]) });

const text = (value: unknown, what: Label, required = true): string | undefined => {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s && required) fail(said('refuse.companyRecord.isRequired', { what }));
  return s || undefined;
};
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], what: Said): T => {
  if (typeof value !== 'string' || !allowed.includes(value as T)) fail(said('refuse.companyRecord.mustBeOneOf', { what, allowed: listOf(allowed) }));
  return value as T;
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const date = (value: unknown, what: Label, required = true): string | undefined => {
  const s = text(value, what, required);
  if (!s) return undefined;
  if (!DATE_RE.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) fail(said('refuse.companyRecord.mustBeADate', { what }));
  return s;
};
const list = (value: unknown, section: keyof typeof SECTIONS): Record<string, unknown>[] => {
  if (!Array.isArray(value)) fail(said('refuse.companyRecord.mustBeAList', { what: said(SECTIONS[section]) }));
  return (value as unknown[]).map((entry, i) => {
    if (!entry || typeof entry !== 'object') fail(said('refuse.companyRecord.isNotARecord', { what: item(section, i) }));
    return entry as Record<string, unknown>;
  });
};
const supportsOf = (value: unknown, fallback: PresenceCapability[], what: Said): PresenceCapability[] => {
  if (value == null) return [...fallback];
  if (!Array.isArray(value)) fail(said('refuse.companyRecord.mustBeAListOfCapabilities', { what }));
  return [...new Set((value as unknown[]).map((c) => oneOf(c, PRESENCE_CAPABILITIES, what)))];
};

function address(value: unknown, what: Said, home: string): CompanyAddress {
  if (!value || typeof value !== 'object') return fail(said('refuse.companyRecord.isNotAnAddress', { what }));
  const a = value as Record<string, unknown>;
  const country = (text(a.country, part(what, 'country'), false) ?? home).toUpperCase();
  if (!catalogueEntry(country)) fail(said('refuse.companyRecord.notInCatalogue', { what, country }));
  return {
    line1: text(a.line1, part(what, 'firstLine'))!,
    ...(text(a.line2, '', false) ? { line2: text(a.line2, '', false) } : {}),
    city: text(a.city, part(what, 'city'))!,
    ...(text(a.region, '', false) ? { region: text(a.region, '', false) } : {}),
    ...(text(a.postalCode, '', false) ? { postalCode: text(a.postalCode, '', false) } : {}),
    country,
  };
}

/**
 * Check and tidy the sections a caller sent. Each section given REPLACES the one on record — a record is edited
 * the way a form is saved, and a partial merge of lists is how a deleted representative quietly survives.
 */
export function normaliseRecordPatch(patch: Record<string, unknown>, home: { jurisdiction: string }): Partial<CompanyRecord> {
  const out: Partial<CompanyRecord> = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(patch, k) && patch[k] !== undefined;

  if (has('legalName')) out.legalName = text(patch.legalName, label('legalName'));
  if (has('tradingName')) out.tradingName = text(patch.tradingName, label('tradingName'), false);
  if (has('legalForm')) out.legalForm = oneOf(patch.legalForm, LEGAL_FORMS, label('legalForm'));
  if (has('registrationNumber')) out.registrationNumber = text(patch.registrationNumber, label('registrationNumber'));
  if (has('registrationDate')) out.registrationDate = date(patch.registrationDate, label('registrationDate'));
  if (has('registeredAddress')) out.registeredAddress = address(patch.registeredAddress, label('registeredAddress'), home.jurisdiction);
  if (has('operatingAddress')) out.operatingAddress = address(patch.operatingAddress, label('operatingAddress'), home.jurisdiction);

  if (has('representatives')) {
    out.representatives = list(patch.representatives, 'representative').map((r, i) => ({
      name: text(r.name, part(item('representative', i), 'name'))!,
      role: text(r.role, part(item('representative', i), 'role'))!,
      signing: oneOf(r.signing, SIGNING_AUTHORITIES, part(item('representative', i), 'signing')),
    }));
  }
  if (has('beneficialOwners')) {
    out.beneficialOwners = list(patch.beneficialOwners, 'owner').map((o, i) => {
      const share = Number(o.sharePct);
      if (!Number.isFinite(share) || share <= 0 || share > 100) fail(said('refuse.companyRecord.mustHoldMoreThan', { what: item('owner', i) }));
      return { name: text(o.name, part(item('owner', i), 'name'))!, sharePct: Math.round(share * 100) / 100, ...(text(o.nationality, '', false) ? { nationality: text(o.nationality, '', false)!.toUpperCase() } : {}) };
    });
    const total = out.beneficialOwners.reduce((s, o) => s + o.sharePct, 0);
    if (total > 100.0001) fail(said('refuse.companyRecord.ownersTogether', { total: number(String(Math.round(total * 100) / 100), Math.round(total * 100) / 100) }));
  }
  if (has('taxRegistrations')) {
    const seen = new Set<string>();
    out.taxRegistrations = list(patch.taxRegistrations, 'tax').map((t, i) => {
      const reg = { kind: oneOf(t.kind, TAX_KINDS, part(item('tax', i), 'kind')), number: text(t.number, part(item('tax', i), 'number'))!, ...(text(t.authority, '', false) ? { authority: text(t.authority, '', false) } : {}) };
      const key = `${reg.kind}:${reg.number.toUpperCase()}`;
      if (seen.has(key)) fail(said('refuse.companyRecord.listedTwice', { number: reg.number }));
      seen.add(key);
      return reg;
    });
  }
  if (has('bankAccounts')) {
    out.bankAccounts = list(patch.bankAccounts, 'bank').map((b, i) => {
      const currency = text(b.currency, part(item('bank', i), 'currency'))!.toUpperCase();
      if (!/^[A-Z]{3}$/.test(currency)) fail(said('refuse.companyRecord.mustBeThreeLetters', { what: part(item('bank', i), 'currency') }));
      return {
        bankName: text(b.bankName, part(item('bank', i), 'bank'))!,
        accountName: text(b.accountName, part(item('bank', i), 'accountName'))!,
        accountNumber: text(b.accountNumber, part(item('bank', i), 'number'))!,
        currency,
        purpose: b.purpose == null ? 'general' : oneOf(b.purpose, BANK_PURPOSES, part(item('bank', i), 'purpose')),
      };
    });
  }
  if (has('licences')) {
    out.licences = list(patch.licences, 'licence').map((l, i) => {
      const kind = oneOf(l.kind, LICENCE_KINDS, part(item('licence', i), 'kind'));
      return {
        kind,
        number: text(l.number, part(item('licence', i), 'number'))!,
        issuer: text(l.issuer, part(item('licence', i), 'issuer'))!,
        expiresAt: date(l.expiresAt, part(item('licence', i), 'expiry'))!,
        supports: supportsOf(l.supports, LICENCE_SUPPORTS[kind], part(item('licence', i), 'supports')),
      };
    });
  }
  if (has('insurance')) {
    out.insurance = list(patch.insurance, 'insurance').map((p, i) => {
      const kind = oneOf(p.kind, INSURANCE_KINDS, part(item('insurance', i), 'kind'));
      const cover = p.coverAmount == null || p.coverAmount === '' ? undefined : Number(p.coverAmount);
      if (cover !== undefined && (!Number.isFinite(cover) || cover < 0)) fail(said('refuse.companyRecord.mustBePositive', { what: part(item('insurance', i), 'cover') }));
      return {
        kind,
        insurer: text(p.insurer, part(item('insurance', i), 'insurer'))!,
        policyNumber: text(p.policyNumber, part(item('insurance', i), 'number'))!,
        ...(cover !== undefined ? { coverAmount: cover } : {}),
        ...(text(p.currency, '', false) ? { currency: text(p.currency, '', false)!.toUpperCase() } : {}),
        expiresAt: date(p.expiresAt, part(item('insurance', i), 'expiry'))!,
        supports: supportsOf(p.supports, INSURANCE_SUPPORTS[kind], part(item('insurance', i), 'supports')),
      };
    });
  }
  if (has('obligations')) {
    out.obligations = list(patch.obligations, 'obligation').map((o, i) => ({
      key: text(o.key, item('obligation', i))!,
      reference: text(o.reference, part(item('obligation', i), 'reference'))!,
      ...(date(o.registeredAt, '', false) ? { registeredAt: date(o.registeredAt, '', false) } : {}),
    }));
  }
  return out;
}

/* --------------------------------------------------------------- CA5: expiry -- */

/** The day a licence or policy stops counting: it is good THROUGH its expiry date, gone the day after. */
export function lapsesAt(expiresAt: string): number {
  return Date.parse(`${expiresAt}T00:00:00Z`) + 86_400_000;
}

/** Every licence and policy on a record, with what it supports and when it lapses. */
export function datedItemsOf(record: CompanyRecord | undefined): Array<{ source: 'licence' | 'insurance'; kind: string; reference: string; expiresAt: string; supports: PresenceCapability[] }> {
  if (!record) return [];
  return [
    ...record.licences.map((l) => ({ source: 'licence' as const, kind: l.kind, reference: l.number, expiresAt: l.expiresAt, supports: l.supports })),
    ...record.insurance.map((p) => ({ source: 'insurance' as const, kind: p.kind, reference: p.policyNumber, expiresAt: p.expiresAt, supports: p.supports })),
  ];
}

/** What a company's lapsed licences and policies switch off, each naming the document that did it. */
export function lapsesOf(entityId: string, record: CompanyRecord | undefined, now: number): CapabilityLapse[] {
  const lapses: CapabilityLapse[] = [];
  for (const item of datedItemsOf(record)) {
    if (lapsesAt(item.expiresAt) > now) continue;
    for (const capability of item.supports) {
      lapses.push({ capability, entityId, source: item.source, kind: item.kind, reference: item.reference, expiredAt: item.expiresAt });
    }
  }
  return lapses;
}
