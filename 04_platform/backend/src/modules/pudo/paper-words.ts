/**
 * 2026-12-23 — EVERY COUNTRY'S PAPERS IN ITS OWN LANGUAGE AND IN ENGLISH (the owner: "it should be standard wired when a
 * country is switched on, local and english language"). An invoice, a credit invoice or a statement made by a company of
 * ours is printed in the language of the company's country, with the English beside each phrase, as the Dutch ones always
 * were. A country whose main language the apps do not speak gets English.
 * Nothing to set when a country is switched on: the country says the language.
 */

import { mainLanguageOf } from '../../foundation/countries/app-languages';

/** The languages a paper can be printed in: the apps' own. */
export const PAPER_LANGS = ['en', 'nl', 'bg', 'fr', 'sw', 'am', 'ar'] as const;
export type PaperLang = (typeof PAPER_LANGS)[number];

/**
 * The language of a country's papers: its main language, the first its catalogue line lists, the same one a company of
 * ours must be able to speak before it is switched on (company-readiness). A country whose main language the apps do not
 * speak, or is English, gets English alone.
 */
export function paperLangOf(country: string | undefined): PaperLang {
  const main = mainLanguageOf((country ?? '').toUpperCase());
  return main && (PAPER_LANGS as readonly string[]).includes(main) ? (main as PaperLang) : 'en';
}

/** How each language writes a number and a month: Arabic with the digits 0 to 9, as in the apps. */
const LOCALE: Readonly<Record<PaperLang, string>> = { en: 'en-GB', nl: 'nl-NL', bg: 'bg-BG', fr: 'fr-FR', sw: 'sw-KE', am: 'am-ET', ar: 'ar-u-nu-latn' };

type Said = Record<PaperLang, string>;

/** Every phrase on a paper, in every language. The Dutch and the English are the words the Dutch papers always had. */
export const PAPER_WORDS = {
  invoice: { en: 'Invoice', nl: 'Factuur', bg: 'Фактура', fr: 'Facture', sw: 'Ankara', am: 'ደረሰኝ', ar: 'فاتورة' },
  creditInvoice: { en: 'Credit invoice', nl: 'Creditfactuur', bg: 'Кредитно известие', fr: 'Facture d’avoir', sw: 'Hati ya marejesho', am: 'የተመላሽ ማስታወሻ', ar: 'إشعار دائن' },
  testInvoice: {
    en: 'TEST INVOICE: no real money was paid.',
    nl: 'TESTFACTUUR: er is geen echt geld betaald.',
    bg: 'ТЕСТОВА ФАКТУРА: не е платено с истински пари.',
    fr: 'FACTURE DE TEST : aucun argent réel n’a été payé.',
    sw: 'ANKARA YA MAJARIBIO: hakuna pesa halisi iliyolipwa.',
    am: 'የሙከራ ደረሰኝ፦ እውነተኛ ገንዘብ አልተከፈለም።',
    ar: 'فاتورة تجريبية: لم تُدفع أي أموال حقيقية.',
  },
  invoiceDate: { en: 'Invoice date', nl: 'Factuurdatum', bg: 'Дата на издаване', fr: 'Date de facture', sw: 'Tarehe ya ankara', am: 'የደረሰኙ ቀን', ar: 'تاريخ الفاتورة' },
  period: { en: 'Period', nl: 'Periode', bg: 'Период', fr: 'Période', sw: 'Kipindi', am: 'ወቅት', ar: 'الفترة' },
  /** The day the supply is complete, where it is not the invoice's own date: a month's last day for a month's invoice. */
  taxPoint: { en: 'Date of supply', nl: 'Leverdatum', bg: 'Дата на данъчното събитие', fr: 'Date de la prestation', sw: 'Tarehe ya huduma', am: 'አገልግሎቱ የተሰጠበት ቀን', ar: 'تاريخ التوريد' },
  from: { en: 'From', nl: 'Van', bg: 'Доставчик', fr: 'De', sw: 'Kutoka', am: 'አቅራቢ', ar: 'من' },
  to: { en: 'To', nl: 'Aan', bg: 'Получател', fr: 'À', sw: 'Kwa', am: 'ተቀባይ', ar: 'إلى' },
  forHolder: { en: 'For', nl: 'Voor', bg: 'За', fr: 'Pour', sw: 'Kwa ajili ya', am: 'የሂሳቡ ባለቤት', ar: 'صاحب الحساب' },
  day: { en: 'Date', nl: 'Datum', bg: 'Дата', fr: 'Date', sw: 'Tarehe', am: 'ቀን', ar: 'التاريخ' },
  description: { en: 'Description', nl: 'Omschrijving', bg: 'Описание', fr: 'Description', sw: 'Maelezo', am: 'መግለጫ', ar: 'الوصف' },
  parcel: { en: 'Parcel', nl: 'Pakket', bg: 'Пратка', fr: 'Colis', sw: 'Kifurushi', am: 'ጥቅል', ar: 'الطرد' },
  beforeTax: { en: 'Excl.', nl: 'Excl.', bg: 'Без данък', fr: 'HT', sw: 'Bila kodi', am: 'ያለ ታክስ', ar: 'بدون ضريبة' },
  total: { en: 'Total', nl: 'Totaal', bg: 'Общо', fr: 'Total', sw: 'Jumla', am: 'ጠቅላላ', ar: 'الإجمالي' },
  /** Followed by the tax's name and its rate: "Amount excl. VAT 21%". */
  amountBefore: { en: 'Amount excl.', nl: 'Bedrag excl.', bg: 'Сума без', fr: 'Montant hors', sw: 'Kiasi bila', am: 'መጠን ያለ', ar: 'المبلغ بدون' },
  paidFromBalance: {
    en: 'Paid: taken from your balance with us.',
    nl: 'Voldaan: betaald uit je tegoed bij ons.',
    bg: 'Платено: удържано от салдото Ви при нас.',
    fr: 'Payé : prélevé sur votre solde chez nous.',
    sw: 'Imelipwa: imetolewa kwenye salio lako kwetu.',
    am: 'ተከፍሏል፦ ከእኛ ጋር ካለዎት ቀሪ ሂሳብ ተቀንሷል።',
    ar: 'مدفوعة: خُصمت من رصيدك لدينا.',
  },
  putBack: { en: 'Put back on your balance.', nl: 'Teruggezet op je tegoed.', bg: 'Върнато в салдото Ви.', fr: 'Remis sur votre solde.', sw: 'Imerudishwa kwenye salio lako.', am: 'ወደ ቀሪ ሂሳብዎ ተመልሷል።', ar: 'أُعيد إلى رصيدك.' },
  registration: { en: 'Company registration', nl: 'KvK-nummer', bg: 'ЕИК', fr: 'N° d’immatriculation', sw: 'Nambari ya usajili', am: 'የምዝገባ ቁጥር', ar: 'رقم التسجيل' },
  vatNumber: { en: 'VAT number', nl: 'Btw-nummer', bg: 'ДДС номер', fr: 'N° de TVA', sw: 'Nambari ya VAT', am: 'የተ.እ.ታ ቁጥር', ar: 'الرقم الضريبي' },
  statement: { en: 'Statement', nl: 'Overzicht', bg: 'Извлечение', fr: 'Relevé', sw: 'Taarifa', am: 'መግለጫ', ar: 'كشف' },
  statementOfAccount: { en: 'Statement of account', nl: 'Rekeningoverzicht', bg: 'Извлечение по сметка', fr: 'Relevé de compte', sw: 'Taarifa ya akaunti', am: 'የሂሳብ መግለጫ', ar: 'كشف حساب' },
  madeOn: { en: 'Made on', nl: 'Gemaakt op', bg: 'Изготвено на', fr: 'Établi le', sw: 'Imetengenezwa tarehe', am: 'የተዘጋጀበት ቀን', ar: 'أُعدّ في' },
  opening: { en: 'Opening balance', nl: 'Beginsaldo', bg: 'Начално салдо', fr: 'Solde d’ouverture', sw: 'Salio la mwanzo', am: 'የመነሻ ቀሪ ሂሳብ', ar: 'الرصيد الافتتاحي' },
  closing: { en: 'Closing balance', nl: 'Eindsaldo', bg: 'Крайно салдо', fr: 'Solde de clôture', sw: 'Salio la mwisho', am: 'የመዝጊያ ቀሪ ሂሳብ', ar: 'الرصيد الختامي' },
  moneyIn: { en: 'In', nl: 'Bij', bg: 'Постъпления', fr: 'Entrées', sw: 'Iliyoingia', am: 'የገባ', ar: 'وارد' },
  moneyOut: { en: 'Out', nl: 'Af', bg: 'Плащания', fr: 'Sorties', sw: 'Iliyotoka', am: 'የወጣ', ar: 'صادر' },
  balance: { en: 'Balance', nl: 'Saldo', bg: 'Салдо', fr: 'Solde', sw: 'Salio', am: 'ቀሪ ሂሳብ', ar: 'الرصيد' },
  nothingMoved: { en: 'Nothing moved this month.', nl: 'Geen bewegingen in deze maand.', bg: 'Няма движения през този месец.', fr: 'Aucun mouvement ce mois-ci.', sw: 'Hakuna kilichosogea mwezi huu.', am: 'በዚህ ወር ምንም እንቅስቃሴ የለም።', ar: 'لا حركة في هذا الشهر.' },
  notAnInvoice: {
    en: 'This statement is not an invoice: the invoices are in the app, one a month.',
    nl: 'Dit overzicht is geen factuur: de facturen staan per maand in de app.',
    bg: 'Това извлечение не е фактура: фактурите са в приложението, по една на месец.',
    fr: 'Ce relevé n’est pas une facture : les factures sont dans l’application, une par mois.',
    sw: 'Taarifa hii si ankara: ankara ziko kwenye programu, moja kila mwezi.',
    am: 'ይህ መግለጫ ደረሰኝ አይደለም፤ ደረሰኞቹ በመተግበሪያው ውስጥ በወር አንድ ናቸው።',
    ar: 'هذا الكشف ليس فاتورة: الفواتير في التطبيق، واحدة كل شهر.',
  },
  'what.shipment': { en: 'Shipment', nl: 'Verzending', bg: 'Превоз', fr: 'Expédition', sw: 'Usafirishaji', am: 'ጭነት መላክ', ar: 'شحن' },
  'what.holding': { en: 'Holding', nl: 'Bewaren', bg: 'Съхранение', fr: 'Garde', sw: 'Uhifadhi', am: 'ማቆየት', ar: 'حفظ' },
  'what.hub_receiving': { en: 'Hub receiving', nl: 'Ontvangst in de hub', bg: 'Приемане в хъба', fr: 'Réception au hub', sw: 'Kupokelewa kituoni', am: 'በማዕከሉ መቀበል', ar: 'الاستلام في المركز' },
  'what.top_up_fee': { en: 'Top-up fee', nl: 'Kosten opwaarderen', bg: 'Такса за зареждане', fr: 'Frais de recharge', sw: 'Ada ya kuongeza salio', am: 'የመሙያ ክፍያ', ar: 'رسوم تعبئة الرصيد' },
  'what.rebate': { en: 'Given back', nl: 'Teruggegeven', bg: 'Върнато', fr: 'Remboursé', sw: 'Imerudishwa', am: 'የተመለሰ', ar: 'مُعاد' },
  'type.TOP_UP': { en: 'Top-up', nl: 'Opwaardering', bg: 'Зареждане', fr: 'Recharge', sw: 'Kuongeza salio', am: 'መሙላት', ar: 'تعبئة الرصيد' },
  'type.BILLING': { en: 'Paid', nl: 'Betaald', bg: 'Платено', fr: 'Payé', sw: 'Imelipwa', am: 'ተከፍሏል', ar: 'مدفوع' },
  'type.CLAIM': { en: 'Damage payout', nl: 'Schadevergoeding', bg: 'Обезщетение за щета', fr: 'Indemnité de dommage', sw: 'Fidia ya uharibifu', am: 'የጉዳት ካሳ', ar: 'تعويض عن ضرر' },
  'fee.what': {
    en: 'Fee for server costs on payments by Mollie',
    nl: 'Vergoeding voor serverkosten op betalingen via Mollie',
    bg: 'Такса за сървърни разходи по плащания чрез Mollie',
    fr: 'Frais de serveur sur les paiements par Mollie',
    sw: 'Ada ya gharama za seva kwa malipo kupitia Mollie',
    am: 'በMollie ለሚደረጉ ክፍያዎች የሰርቨር ወጪ ክፍያ',
    ar: 'رسوم تكاليف الخادم على المدفوعات عبر Mollie',
  },
  'fee.paid': { en: 'Paid', nl: 'Betaald', bg: 'Платено', fr: 'Payé', sw: 'Imelipwa', am: 'የተከፈለበት', ar: 'تاريخ الدفع' },
  'fee.load': { en: 'Load', nl: 'Lading', bg: 'Товар', fr: 'Chargement', sw: 'Mzigo', am: 'ጭነት', ar: 'الحمولة' },
  'fee.fee': { en: 'Fee', nl: 'Vergoeding', bg: 'Такса', fr: 'Frais', sw: 'Ada', am: 'ክፍያ', ar: 'الرسوم' },
  'fee.amountExclVat': { en: 'Amount excl. VAT', nl: 'Bedrag excl. btw', bg: 'Сума без ДДС', fr: 'Montant HT', sw: 'Kiasi bila VAT', am: 'መጠን ያለ ተ.እ.ታ', ar: 'المبلغ بدون ضريبة القيمة المضافة' },
  'fee.vat': { en: 'VAT', nl: 'Btw', bg: 'ДДС', fr: 'TVA', sw: 'VAT', am: 'ተ.እ.ታ', ar: 'ضريبة القيمة المضافة' },
  'fee.settled': {
    en: 'Paid: taken by Mollie from the payments above.',
    nl: 'Voldaan: ingehouden door Mollie op de betalingen hierboven.',
    bg: 'Платено: удържано от Mollie от плащанията по-горе.',
    fr: 'Payé : prélevé par Mollie sur les paiements ci-dessus.',
    sw: 'Imelipwa: imekatwa na Mollie kutoka kwenye malipo yaliyo juu.',
    am: 'ተከፍሏል፦ Mollie ከላይ ካሉት ክፍያዎች ቀንሶታል።',
    ar: 'مدفوعة: اقتطعتها Mollie من المدفوعات أعلاه.',
  },
} satisfies Record<string, Said>;

export type PaperWord = keyof typeof PAPER_WORDS;

/** What a page needs to speak a country's language beside English. */
export interface Paper {
  lang: PaperLang;
  /** The phrase in the country's language with the English beside it; the English alone where the two are one. */
  w(word: PaperWord): string;
  /** A month, "oktober 2026 / October 2026". */
  period(month: string): string;
  /** A day, as the invoice's date is written: the ISO day, the same in every language. */
  day(iso: string): string;
  /** An amount with its currency, written the country's way. */
  amount(n: number, currency: string): string;
  /** The page's own language, and right to left for Arabic. */
  htmlAttrs: string;
}

const monthIn = (locale: string, month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

export function paperFor(country: string | undefined): Paper {
  const lang = paperLangOf(country);
  const both = (local: string, en: string) => (lang === 'en' || local === en ? en : `${local} / ${en}`);
  return {
    lang,
    w: (word) => both(PAPER_WORDS[word][lang], PAPER_WORDS[word].en),
    period: (month) => both(monthIn(LOCALE[lang], month), monthIn(LOCALE.en, month)),
    day: (iso) => iso.slice(0, 10),
    amount: (n, currency) => `${currency} ${n.toLocaleString(LOCALE[lang], { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    htmlAttrs: `lang="${lang}"${lang === 'ar' ? ' dir="rtl"' : ''}`,
  };
}

/** The last day of a month, YYYY-MM-DD: a month's supply is complete on it. */
export function lastDayOf(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
