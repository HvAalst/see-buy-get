/**
 * 2026-12-22 — EVERY COUNTRY'S PAPERS IN ITS OWN LANGUAGE AND IN ENGLISH (the owner: "it should be standard wired when a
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
  /** 2026-12-26 — our monthly fee to a carrier that sells trips where we only match (carrier-fee.service.ts). */
  'carrierFee.what': {
    en: 'Use of the SeeBuyGet network for trips you sold',
    nl: 'Gebruik van het SeeBuyGet-netwerk voor ritten die je verkocht',
    bg: 'Ползване на мрежата SeeBuyGet за продадените от Вас превози',
    fr: 'Utilisation du réseau SeeBuyGet pour les trajets que vous avez vendus',
    sw: 'Matumizi ya mtandao wa SeeBuyGet kwa safari ulizouza',
    am: 'ለሸጧቸው ጉዞዎች የSeeBuyGet ኔትወርክ አጠቃቀም',
    ar: 'استخدام شبكة SeeBuyGet للرحلات التي بعتها',
  },
  'carrierFee.parcels': { en: 'Parcels', nl: 'Pakketten', bg: 'Пратки', fr: 'Colis (nombre)', sw: 'Vifurushi', am: 'ጥቅሎች', ar: 'الطرود' },
  'carrierFee.sold': { en: 'Sold for', nl: 'Verkocht voor', bg: 'Продадени за', fr: 'Vendus pour', sw: 'Zimeuzwa kwa', am: 'የተሸጡበት', ar: 'بيعت مقابل' },
  'carrierFee.payBy': { en: 'Pay by', nl: 'Betalen vóór', bg: 'Плащане до', fr: 'À payer avant le', sw: 'Lipa kabla ya', am: 'የመክፈያ ቀን', ar: 'الدفع قبل' },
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
  /** The words the law asks on a self-billed invoice: NL art. 35a Wet OB ("factuur uitgereikt door afnemer"), BG art. 114 ЗДДС. */
  'self.label': { en: 'Self-billing', nl: 'Factuur uitgereikt door afnemer', bg: 'Самофактуриране', fr: 'Autofacturation', sw: 'Ankara iliyotolewa na mnunuzi', am: 'በገዢው የተዘጋጀ ደረሰኝ', ar: 'فوترة ذاتية' },
  'self.reference': { en: 'Reference', nl: 'Kenmerk', bg: 'Референция', fr: 'Référence', sw: 'Kumbukumbu', am: 'ማጣቀሻ', ar: 'المرجع' },
  'self.paid': {
    en: 'What we owe you for this month: paid to you, or put on your balance with us, as your app shows.',
    nl: 'Wat we je voor deze maand verschuldigd zijn: aan je betaald, of op je tegoed bij ons gezet, zoals je app laat zien.',
    bg: 'Каквото Ви дължим за този месец: платено на Вас или записано в салдото Ви при нас, както показва приложението Ви.',
    fr: 'Ce que nous vous devons pour ce mois : versé à vous, ou porté sur votre solde chez nous, comme le montre votre application.',
    sw: 'Tunachokudai kwa mwezi huu: umelipwa, au kimewekwa kwenye salio lako kwetu, kama programu yako inavyoonyesha.',
    am: 'ለዚህ ወር የምንከፍልዎ፦ ተከፍሎዎታል ወይም በእኛ ዘንድ ባለዎት ቀሪ ሂሳብ ላይ ተጨምሯል፤ መተግበሪያዎ እንደሚያሳየው።',
    ar: 'ما ندين لك به عن هذا الشهر: دُفع لك، أو أُضيف إلى رصيدك لدينا، كما يظهر تطبيقك.',
  },
  'self.agreement': {
    en: 'We made this invoice on your behalf, under the self-billing agreement in our terms. If anything on it is wrong, tell us within 30 days; after that it counts as accepted. Do not make an invoice of your own for the same work.',
    nl: 'Wij hebben deze factuur namens jou opgemaakt, volgens de afspraak over facturen door afnemer in onze voorwaarden. Klopt er iets niet, laat het ons dan binnen 30 dagen weten; daarna geldt hij als aanvaard. Maak voor hetzelfde werk geen eigen factuur.',
    bg: 'Издадохме тази фактура от Ваше име съгласно споразумението за самофактуриране в нашите условия. Ако нещо в нея не е вярно, уведомете ни в срок от 30 дни; след това тя се счита за приета. Не издавайте собствена фактура за същата работа.',
    fr: 'Nous avons établi cette facture en votre nom, selon l’accord d’autofacturation de nos conditions. Si quelque chose est inexact, dites-le-nous dans les 30 jours ; passé ce délai, elle est réputée acceptée. N’établissez pas votre propre facture pour le même travail.',
    sw: 'Tumetengeneza ankara hii kwa niaba yako, chini ya makubaliano ya ankara za mnunuzi katika masharti yetu. Kama kuna kosa lolote, tuambie ndani ya siku 30; baada ya hapo inahesabiwa kuwa imekubaliwa. Usitengeneze ankara yako mwenyewe kwa kazi hiyo hiyo.',
    am: 'ይህን ደረሰኝ በእርስዎ ስም ያዘጋጀነው በውላችን ውስጥ ባለው በገዢው ደረሰኝ የማዘጋጀት ስምምነት መሠረት ነው። በውስጡ ስህተት ካለ በ30 ቀናት ውስጥ ይንገሩን፤ ከዚያ በኋላ እንደተቀበሉት ይቆጠራል። ለዚሁ ሥራ የራስዎን ደረሰኝ አያዘጋጁ።',
    ar: 'أعددنا هذه الفاتورة نيابة عنك بموجب اتفاق الفوترة الذاتية في شروطنا. إذا كان فيها خطأ، أخبرنا خلال 30 يومًا؛ وبعد ذلك تُعدّ مقبولة. لا تُصدر فاتورة خاصة بك عن العمل نفسه.',
  },
  'self.reverse': {
    en: 'VAT reverse charged: the customer accounts for the VAT.',
    nl: 'Btw verlegd: de afnemer draagt de btw af.',
    bg: 'Обратно начисляване: ДДС се начислява от получателя.',
    fr: 'Autoliquidation : la TVA est due par le preneur.',
    sw: 'VAT inalipwa na mnunuzi (reverse charge).',
    am: 'ተ.እ.ታ በገዢው ይከፈላል።',
    ar: 'احتساب عكسي: يتحمل العميل ضريبة القيمة المضافة.',
  },
  'self.noVat': {
    en: 'No VAT: the supplier has given us no VAT number.',
    nl: 'Geen btw: de leverancier heeft ons geen btw-nummer gegeven.',
    bg: 'Без ДДС: доставчикът не ни е предоставил ДДС номер.',
    fr: 'Pas de TVA : le fournisseur ne nous a pas donné de numéro de TVA.',
    sw: 'Hakuna VAT: msambazaji hajatupa nambari ya VAT.',
    am: 'ተ.እ.ታ የለም፦ አቅራቢው የተ.እ.ታ ቁጥር አልሰጠንም።',
    ar: 'لا ضريبة قيمة مضافة: لم يقدّم المورّد رقمًا ضريبيًا.',
  },
  'self.what.carriage': { en: 'Carriage', nl: 'Vervoer', bg: 'Превоз', fr: 'Transport', sw: 'Usafirishaji', am: 'ማጓጓዝ', ar: 'نقل' },
  'self.what.sorting': { en: 'Sorting', nl: 'Sorteren', bg: 'Сортиране', fr: 'Tri', sw: 'Kupanga', am: 'መለየት', ar: 'فرز' },
  'self.what.receiving': { en: 'Receiving a delivery', nl: 'Een levering ontvangen', bg: 'Приемане на доставка', fr: 'Réception d’une livraison', sw: 'Kupokea mzigo', am: 'ጭነት መቀበል', ar: 'استلام شحنة' },
  'self.what.passing_on': { en: 'Passing a bag on', nl: 'Een zak doorgeven', bg: 'Предаване на чувал', fr: 'Transmission d’un sac', sw: 'Kupitisha mfuko', am: 'ከረጢት ማስተላለፍ', ar: 'تمرير كيس' },
  'self.what.handling': { en: 'Parcel handling', nl: 'Pakketafhandeling', bg: 'Обработка на пратки', fr: 'Manutention de colis', sw: 'Kushughulikia vifurushi', am: 'ጥቅል አያያዝ', ar: 'مناولة الطرود' },
  'self.what.partner_week': { en: 'A week’s work by your shops, hubs and drivers', nl: 'Een week werk van je winkels, hubs en chauffeurs', bg: 'Седмица работа на Вашите магазини, хъбове и шофьори', fr: 'Une semaine de travail de vos boutiques, hubs et chauffeurs', sw: 'Kazi ya wiki ya maduka, vituo na madereva wako', am: 'የሱቆችዎ፣ የማዕከላትዎና የሾፌሮችዎ የአንድ ሳምንት ሥራ', ar: 'عمل أسبوع لمتاجرك ومراكزك وسائقيك' },
  'self.what.taken_back': { en: 'Taken back', nl: 'Teruggenomen', bg: 'Удържано обратно', fr: 'Repris', sw: 'Imerudishwa kwetu', am: 'የተመለሰልን', ar: 'مُسترد' },
  /** 2026-12-27 — a month of a shop's counter, for its bookkeeper (shop-cash-sheet.ts). */
  'cash.sheet': { en: 'Money at the counter', nl: 'Geld aan de balie', bg: 'Пари на гишето', fr: 'Argent au comptoir', sw: 'Pesa za kaunta', am: 'በካውንተሩ የተከፈለ ገንዘብ', ar: 'الأموال عند الكاونتر' },
  'cash.taken': { en: 'Cash taken', nl: 'Contant ontvangen', bg: 'Получени в брой', fr: 'Espèces reçues', sw: 'Taslimu iliyopokelewa', am: 'የተቀበሉት ጥሬ ገንዘብ', ar: 'النقد المستلم' },
  'cash.givenBack': { en: 'Cash given back', nl: 'Contant teruggegeven', bg: 'Върнати в брой', fr: 'Espèces rendues', sw: 'Taslimu iliyorudishwa', am: 'የተመለሰ ጥሬ ገንዘብ', ar: 'النقد المُعاد' },
  'cash.forUs': { en: 'Cash for SeeBuyGet', nl: 'Contant voor SeeBuyGet', bg: 'В брой за SeeBuyGet', fr: 'Espèces pour SeeBuyGet', sw: 'Taslimu ya SeeBuyGet', am: 'ለSeeBuyGet የሆነ ጥሬ ገንዘብ', ar: 'نقد يخص SeeBuyGet' },
  'cash.forCarriers': { en: 'Cash for carriers', nl: 'Contant voor vervoerders', bg: 'В брой за превозвачи', fr: 'Espèces pour les transporteurs', sw: 'Taslimu ya wasafirishaji', am: 'ለትራንስፖርት ድርጅቶች የሆነ ጥሬ ገንዘብ', ar: 'نقد يخص شركات النقل' },
  'cash.own': { en: 'The shop’s own cash', nl: 'Contant van de winkel zelf', bg: 'В брой за магазина', fr: 'Espèces de la boutique', sw: 'Taslimu ya duka lenyewe', am: 'የሱቁ የራሱ ጥሬ ገንዘብ', ar: 'نقد المحل نفسه' },
  'cash.otherwise': { en: 'Paid by phone or QR code', nl: 'Betaald met telefoon of QR-code', bg: 'Платено с телефон или QR код', fr: 'Payé par téléphone ou code QR', sw: 'Kulipwa kwa simu au msimbo wa QR', am: 'በስልክ ወይም በQR ኮድ የተከፈለ', ar: 'المدفوع بالهاتف أو برمز QR' },
  'cash.otherwiseOwn': { en: 'Of that, the shop’s own', nl: 'Daarvan voor de winkel zelf', bg: 'От тях за магазина', fr: 'Dont la part de la boutique', sw: 'Sehemu ya duka lenyewe', am: 'ከዚያ የሱቁ የራሱ', ar: 'منه ما يخص المحل' },
  'cash.toppedUp': { en: 'Topped up this month', nl: 'Opgewaardeerd in deze maand', bg: 'Заредено през този месец', fr: 'Rechargé ce mois-ci', sw: 'Salio lililoongezwa mwezi huu', am: 'በዚህ ወር የተሞላ', ar: 'المبلغ المشحون هذا الشهر' },
  'cash.whose': {
    en: 'The cash for SeeBuyGet and for carriers is not the shop’s: the shop took it for them. The shop’s own part is what it asks above the price of a parcel, and what receivers pay for extra days. Your bookkeeper says how each is booked.',
    nl: 'Het contante geld voor SeeBuyGet en voor vervoerders is niet van de winkel: de winkel nam het voor hen aan. Van de winkel zelf is wat hij boven de prijs van een pakket vraagt, en wat ontvangers voor extra dagen betalen. Je boekhouder zegt hoe elk deel wordt geboekt.',
    bg: 'Парите в брой за SeeBuyGet и за превозвачите не са на магазина: той ги е приел за тях. Негово е онова, което иска над цената на пратката, и онова, което получателите плащат за допълнителните дни. Вашият счетоводител казва как се осчетоводява всяка част.',
    fr: 'Les espèces pour SeeBuyGet et pour les transporteurs ne sont pas à la boutique : elle les a reçues pour eux. Sa part est ce qu’elle demande au-dessus du prix d’un colis, et ce que les destinataires paient pour les jours supplémentaires. Votre comptable vous dit comment comptabiliser chaque partie.',
    sw: 'Pesa taslimu ya SeeBuyGet na ya wasafirishaji si ya duka: duka liliipokea kwa niaba yao. Ya duka lenyewe ni kile linachotoza juu ya bei ya kifurushi, na kile wapokeaji wanacholipa kwa siku za ziada. Mhasibu wako anasema jinsi kila sehemu inavyoandikwa.',
    am: 'ለSeeBuyGet እና ለትራንስፖርት ድርጅቶች የሆነው ጥሬ ገንዘብ የሱቁ አይደለም፦ ሱቁ የተቀበለው ለእነሱ ነው። የሱቁ የራሱ የሆነው ከጥቅሉ ዋጋ በላይ የሚጠይቀው እና ተቀባዮች ለተጨማሪ ቀናት የሚከፍሉት ነው። እያንዳንዱ እንዴት እንደሚመዘገብ የሂሳብ ባለሙያዎ ይነግርዎታል።',
    ar: 'النقد الذي يخص SeeBuyGet وشركات النقل ليس ملكًا للمحل: فقد استلمه نيابة عنهم. أما ما يخص المحل نفسه فهو ما يطلبه فوق سعر الطرد، وما يدفعه المستلمون عن الأيام الإضافية. يخبرك محاسبك كيف يُقيَّد كل جزء.',
  },
  'cash.notHere': {
    en: 'What SeeBuyGet pays the shop for its work is not on this page: it is on the invoices SeeBuyGet makes for the shop.',
    nl: 'Wat SeeBuyGet de winkel voor zijn werk betaalt, staat niet op deze pagina: dat staat op de facturen die SeeBuyGet voor de winkel maakt.',
    bg: 'Онова, което SeeBuyGet плаща на магазина за работата му, не е на тази страница: то е във фактурите, които SeeBuyGet изготвя за магазина.',
    fr: 'Ce que SeeBuyGet paie à la boutique pour son travail ne figure pas sur cette page : c’est sur les factures que SeeBuyGet établit pour la boutique.',
    sw: 'Kile SeeBuyGet inacholipa duka kwa kazi yake hakipo kwenye ukurasa huu: kipo kwenye ankara ambazo SeeBuyGet hulitengenezea duka.',
    am: 'SeeBuyGet ለሱቁ ለሥራው የሚከፍለው በዚህ ገጽ ላይ የለም፦ SeeBuyGet ለሱቁ በሚያዘጋጃቸው ደረሰኞች ላይ ይገኛል።',
    ar: 'ما تدفعه SeeBuyGet للمحل مقابل عمله ليس في هذه الصفحة: بل في الفواتير التي تُعدّها SeeBuyGet للمحل.',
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
