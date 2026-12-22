/**
 * The drop-in shipping-quote widget — everything about it that is not the DOM.
 *
 * This code runs on somebody else's product page, which changes what "correct" means. It cannot assume our
 * fonts, our CSS, our framework or our error conventions are present, and it must not drag any of them in:
 * a merchant should not pay for a UI runtime to render one price. So the widget is a custom element around
 * these pure functions, and the functions are where the thinking lives.
 *
 * Kept separate from the element for the ordinary reason — a shadow-DOM component is awkward to assert
 * against, and none of the decisions below need a DOM to be checked.
 */

/** What the merchant configured, read off the element's attributes. All strings, as HTML gives them. */
export interface WidgetAttrs {
  api?: string | null;
  /** A PUBLISHABLE key (`pk_…`). Optional — the quote works without one. */
  key?: string | null;
  fromPoint?: string | null;
  fromCountry?: string | null;
  fromArea?: string | null;
  /** Where the CONSUMER site lives, for the store-reputation link. A different origin from the API. */
  site?: string | null;
  /** This merchant's store id, so the chip can link to their public page. */
  store?: string | null;
  weightKg?: string | null;
  lengthCm?: string | null;
  widthCm?: string | null;
  heightCm?: string | null;
  size?: string | null;
}

/** Where the buyer said they want it — a country, and whatever they typed in the box. */
export interface Destination {
  country: string;
  /** Their own words: an area we serve, or a street and a town. One box covers both. */
  where: string;
}

export interface QuoteEndpointBody {
  pointId?: string;
  address?: string;
  country?: string;
  area?: string;
}

export interface QuoteRequestBody {
  from: QuoteEndpointBody;
  to: QuoteEndpointBody;
  dimensionsCm?: { l: number; w: number; h: number };
  weightKg?: number;
  size?: 'S' | 'M' | 'L';
}

/** The shape the public API answers with — the fields this widget reads, and no more. */
export interface QuoteResponse {
  to: { name: string; area: string; country: string; landmark?: string; distanceKm?: number; matchedPlace?: string };
  parcel: { size: string; weightKg: number };
  price: { currency: string; amount: number; minimum: number };
  eta: { readyAt: string; hours: number; arrivesWhileOpen: boolean };
  route: { hops: string[]; km: number; crossesBorder: boolean };
  /** 2026-12-18 — what waiting at the collection point costs; absent where a day costs nothing there. */
  waiting?: { freeDays: number; perDay: number; currency: string; maxDays: number };
  requires: string[];
  expiresAt?: string;
}

/** RFC 9457, as the API sends it. `code` is the stable part; `detail` is for a log. */
export interface Problem {
  code?: string;
  title?: string;
  detail?: string;
  status?: number;
}

const num = (v?: string | null): number | undefined => {
  const n = Number((v ?? '').trim());
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** The API root this widget talks to. Baked at build time, overridable per embed. */
export function apiBase(attrs: WidgetAttrs, baked: string): string {
  const raw = (attrs.api ?? '').trim() || baked;
  return raw.replace(/\/+$/, '');
}

/**
 * Where the shopper-facing site lives — the store profile is a page there, not an API response.
 *
 * Its own attribute rather than derived from `api`, because they are genuinely different origins: the
 * API answers quotes, the site serves people. Deriving one from the other would work in a sandbox where
 * both are localhost and break on the first real deployment.
 */
export function siteBase(attrs: WidgetAttrs): string {
  return (attrs.site ?? '').trim().replace(/\/+$/, '');
}

/**
 * WHERE A BUYER SIGNS UP TO FOLLOW THEIR PARCEL — the Send app on the consumer site, or nowhere.
 *
 * A receiver is not texted: a text carries a sign-in code and nothing about a parcel. So the one moment a buyer can be
 * told how they WILL hear about theirs is here, on the shop's own page, when they have just been shown what delivery
 * costs. A parcel a store sends to a phone number belongs to whoever holds an account on that number, whether they
 * signed up before it was sent or after — which is what makes the invitation true.
 *
 * The site is the merchant's `site` attribute, else the address this build was made for. With neither there is no
 * link, and so no invitation: a button to nowhere on somebody's checkout is worse than no button.
 *
 * It carries NOTHING about the buyer, the basket or the price. Whoever follows it arrives as anybody would.
 */
export function followLink(attrs: WidgetAttrs, bakedSite: string): string | null {
  const site = siteBase(attrs) || (bakedSite ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^/]/i.test(site) ? `${site}/send/?follow=1` : null;
}

/**
 * WHEN the invitation is shown: once a price is on screen, and not before.
 *
 * Asked for with nothing calculated it is a sign-up form in the way of a price; beside an error it is a pitch to
 * somebody whose question was not answered. So it needs a quote, no error — and somewhere to lead.
 */
export function invitationFor(panel: { quote: unknown; error: string | null }, attrs: WidgetAttrs, bakedSite: string): string | null {
  return panel.quote && !panel.error ? followLink(attrs, bakedSite) : null;
}

/**
 * What the merchant still has to put on the tag, as a sentence a developer reads in their console.
 *
 * Configuration errors are shown to the DEVELOPER, never to the buyer: a shopper who sees "from-area is
 * missing" learns nothing and distrusts the shop. The widget renders nothing at all until it is set up.
 */
export function configProblem(attrs: WidgetAttrs): string | null {
  const key = attrs.key?.trim();
  // A SECRET key in a page is not a configuration preference, it is a credential published to the world.
  // Refusing to render is the only response that cannot be ignored — and the console says to revoke it,
  // because by the time a developer reads this the key is already in somebody's browser history.
  if (key?.startsWith('sk_')) return 'that is a SECRET key and it is now public — revoke it and use the pk_ key instead';
  if (key && !key.startsWith('pk_')) return `"${key.slice(0, 8)}…" is not a publishable key — it should start with pk_`;
  if (attrs.fromPoint?.trim()) return null;
  if (attrs.fromCountry?.trim() && attrs.fromArea?.trim()) return null;
  return 'set from-point, or both from-country and from-area — the widget cannot guess where you ship from';
}

/** The headers every call carries. The key rides in a header, never a query string — those reach logs. */
export function headers(attrs: WidgetAttrs): Record<string, string> {
  const key = attrs.key?.trim();
  return { accept: 'application/json', ...(key?.startsWith('pk_') ? { 'x-sbg-key': key } : {}) };
}

/** Where the shipment starts, in the shape the API takes. */
export function origin(attrs: WidgetAttrs): QuoteEndpointBody {
  const pointId = attrs.fromPoint?.trim();
  if (pointId) return { pointId };
  return { country: (attrs.fromCountry ?? '').trim().toUpperCase(), area: (attrs.fromArea ?? '').trim() };
}

/**
 * The request body for one quote.
 *
 * Measurements win over `size` when both are given, because the API derives the tier from them anyway —
 * sending both and hoping they agree is how a quote and the shipment it becomes end up different sizes.
 */
export function quoteRequest(attrs: WidgetAttrs, to: Destination): QuoteRequestBody {
  const l = num(attrs.lengthCm);
  const w = num(attrs.widthCm);
  const h = num(attrs.heightCm);
  const measured = l !== undefined && w !== undefined && h !== undefined;
  const size = (attrs.size ?? '').trim().toUpperCase();
  return {
    from: origin(attrs),
    // Sent as an ADDRESS, whatever they wrote. The server places it, and falls back to reading it as the
    // name of an area we serve — so "Kisumu" and "12 Oginga Odinga St, Kisumu" both work from one box,
    // which is the only arrangement a person filling in a form should have to understand.
    to: { country: to.country, address: to.where.trim() },
    ...(measured ? { dimensionsCm: { l: l!, w: w!, h: h! } } : {}),
    ...(num(attrs.weightKg) !== undefined ? { weightKg: num(attrs.weightKg)! } : {}),
    ...(!measured && (size === 'S' || size === 'M' || size === 'L') ? { size: size as 'S' | 'M' | 'L' } : {}),
  };
}

/* ------------------------------------------------------------------ copy -- */

/**
 * Every word the widget can say.
 *
 * One object rather than strings scattered through the render, so a merchant can localise it without a
 * build: `window.SBG_QUOTE_STRINGS = { cta: 'Bereken verzendkosten' }` before the script loads. It is not
 * wired to the network's own i18n catalogues on purpose — pulling a translation runtime into somebody
 * else's product page to render six labels is a cost they did not ask for.
 */
export interface Strings {
  /** The link to this store's measured shipping record. */
  reputation: string;
  cta: string;
  panelTitle: string;
  country: string;
  area: string;
  areaHint: string;
  notPlaced: string;
  choose: string;
  submit: string;
  working: string;
  collectAt: string;
  readyBy: string;
  asLowAs: string;
  crossesBorder: string;
  /** 2026-12-18 — the days free at the collection point, and what a day costs after them. */
  waitingFree: string;
  waitingAfter: string;
  noAreas: string;
  offline: string;
  retry: string;
  close: string;
  /** The invitation under a price: its heading, what signing up gets them, and the words on the link. */
  followTitle: string;
  followBody: string;
  follow: string;
  /** When a price cannot be had: no point there, every point full, too big, a route not priced, too many asks, anything else. */
  noPoint: string;
  full: string;
  tooBig: string;
  cannotPrice: string;
  busy: string;
  problem: string;
}

export const EN: Strings = {
  // Framed as the SHOP's record rather than as "reviews", because what is on the other end is mostly
  // measurement and a page promising reviews would under-deliver on its most valuable half.
  reputation: 'See this shop’s delivery record',
  cta: 'Calculate your shipping fee',
  panelTitle: 'Where should we send it?',
  country: 'Country',
  area: 'Town or address',
  areaHint: 'A town, an area, or a street — whatever you would tell a friend.',
  notPlaced: 'We could not find that place. Try the town on its own.',
  choose: 'Choose…',
  submit: 'Get the price',
  working: 'Working it out…',
  collectAt: 'Collect at',
  readyBy: 'Ready by',
  asLowAs: 'as little as {amount} if the seller picks the route',
  crossesBorder: 'Crosses a border — a contents list and value are needed to send it.',
  waitingFree: 'Days free at the collection point: {days}.',
  waitingAfter: 'After that, {rate} for each day it waits, paid at the counter by whoever collects it — at most {max} days, never more than the shipping.',
  noAreas: 'We do not deliver anywhere yet.',
  offline: 'We could not reach the shipping service. Check your connection.',
  retry: 'Try again',
  close: 'Close',
  // Said as what THEY get, and with the one thing they have to do right: the same number they give the shop.
  followTitle: 'Want to follow your parcel?',
  followBody: 'Sign up with the phone number you give this shop. Once it is sent, your parcel shows in your account: where it is, and when to collect it.',
  follow: 'Sign up to follow it',
  noPoint: 'We have no collection point there yet — try a nearby area.',
  full: 'Every collection point there is full right now — try a nearby area.',
  tooBig: 'This is too big for our pick-up network. The seller can arrange freight for it.',
  cannotPrice: 'We cannot price that route yet. Please ask the seller.',
  busy: 'One moment — too many requests just now. Try again shortly.',
  problem: 'We could not work out the price. Try again, or ask the seller.',
};

/**
 * The languages the widget itself ships.
 *
 * NOT the network's own catalogues, and that is deliberate. Those hold roughly two and a half thousand
 * English keys against about twenty stubs in everything else — wiring this to them would dress a stub up
 * as a translation on somebody's checkout. Seventeen short strings is a set that can actually be
 * translated and checked, which is why the widget keeps its own.
 *
 * The network's languages (2026-12-08; it was Swahili alone, and a checkout in Amsterdam or Sofia read
 * English): Kiswahili, Dutch, Amharic and Bulgarian beside the English; French and Arabic since 2026-12-22 (an Arabic
 * checkout sets its page right to left, and the widget, inside it, follows). Anything else falls back to English
 * rather than guessing, and a merchant who needs another language, or other words, supplies them through
 * SBG_QUOTE_STRINGS — the same door, first-class and documented.
 *
 * TO REVIEW BEFORE A REAL LAUNCH: a native speaker should read each pack, as the apps' words are reviewed per
 * country.
 */
export const PACKS: Record<string, Partial<Strings>> = {
  sw: {
    reputation: 'Ona rekodi ya usafirishaji ya duka hili',
    cta: 'Kokotoa gharama ya usafirishaji',
    panelTitle: 'Tukupelekee wapi?',
    country: 'Nchi',
    area: 'Mji au anwani',
    areaHint: 'Mji, eneo, au barabara — kama vile ungemwambia rafiki.',
    notPlaced: 'Hatukupata mahali hapo. Jaribu jina la mji peke yake.',
    choose: 'Chagua…',
    submit: 'Pata bei',
    working: 'Tunahesabu…',
    collectAt: 'Chukua kutoka',
    readyBy: 'Itakuwa tayari',
    asLowAs: 'hadi {amount} ikiwa muuzaji atachagua njia',
    crossesBorder: 'Inavuka mpaka — orodha ya vitu na thamani yake inahitajika.',
    waitingFree: 'Siku za bure kwenye kituo cha kuchukulia: {days}.',
    waitingAfter: 'Baada ya hapo, {rate} kwa kila siku kinachosubiri, kinacholipwa kaunta na anayekichukua — siku zisizozidi {max}, kamwe si zaidi ya usafirishaji.',
    noAreas: 'Bado hatupeleki mahali popote.',
    offline: 'Hatukuweza kufikia huduma ya usafirishaji. Angalia mtandao wako.',
    retry: 'Jaribu tena',
    close: 'Funga',
    followTitle: 'Unataka kufuatilia kifurushi chako?',
    followBody: 'Jisajili kwa nambari ya simu utakayompa muuzaji huyu. Kikishatumwa, kifurushi chako kitaonekana kwenye akaunti yako: kilipo, na lini ukichukue.',
    follow: 'Jisajili ili ukifuatilie',
    noPoint: 'Bado hatuna kituo cha kuchukulia hapo — jaribu eneo la karibu.',
    full: 'Vituo vyote vya kuchukulia hapo vimejaa sasa hivi — jaribu eneo la karibu.',
    tooBig: 'Hiki ni kikubwa mno kwa mtandao wetu wa vituo. Muuzaji anaweza kupanga usafiri wa mizigo.',
    cannotPrice: 'Bado hatuwezi kuweka bei ya njia hiyo. Tafadhali muulize muuzaji.',
    busy: 'Subiri kidogo — maombi ni mengi mno sasa hivi. Jaribu tena baada ya muda mfupi.',
    problem: 'Hatukuweza kupata bei. Jaribu tena, au muulize muuzaji.',
  },
  nl: {
    reputation: 'Bekijk hoe deze winkel bezorgt',
    cta: 'Bereken je verzendkosten',
    panelTitle: 'Waar moeten we het heen sturen?',
    country: 'Land',
    area: 'Plaats of adres',
    areaHint: 'Een plaats, een wijk of een straat — wat je ook aan een vriend zou zeggen.',
    notPlaced: 'We konden die plek niet vinden. Probeer alleen de plaatsnaam.',
    choose: 'Kies…',
    submit: 'Bekijk de prijs',
    working: 'Even rekenen…',
    collectAt: 'Ophalen bij',
    readyBy: 'Klaar op',
    asLowAs: 'vanaf {amount} als de verkoper de route kiest',
    crossesBorder: 'Gaat over een grens — een lijst van de inhoud en de waarde zijn nodig om het te versturen.',
    waitingFree: 'Gratis dagen bij het afhaalpunt: {days}.',
    waitingAfter: 'Daarna {rate} voor elke dag dat het wacht, te betalen aan de balie door wie het ophaalt — hoogstens {max} dagen, nooit meer dan de verzending.',
    noAreas: 'We bezorgen nog nergens.',
    offline: 'We konden de verzendservice niet bereiken. Controleer je verbinding.',
    retry: 'Probeer opnieuw',
    close: 'Sluiten',
    followTitle: 'Wil je je pakket volgen?',
    followBody: 'Meld je aan met het telefoonnummer dat je aan deze winkel geeft. Zodra het verstuurd is, staat je pakket in je account: waar het is en wanneer je het kunt ophalen.',
    follow: 'Aanmelden om het te volgen',
    noPoint: 'We hebben daar nog geen afhaalpunt — probeer een plaats in de buurt.',
    full: 'Alle afhaalpunten daar zijn nu vol — probeer een plaats in de buurt.',
    tooBig: 'Dit is te groot voor ons netwerk van afhaalpunten. De verkoper kan er vrachtvervoer voor regelen.',
    cannotPrice: 'We kunnen die route nog niet prijzen. Vraag het de verkoper.',
    busy: 'Een moment — er komen nu te veel verzoeken binnen. Probeer het zo opnieuw.',
    problem: 'We konden de prijs niet berekenen. Probeer het opnieuw of vraag het de verkoper.',
  },
  am: {
    reputation: 'የዚህን ሱቅ የማድረስ መዝገብ ይመልከቱ',
    cta: 'የመላኪያ ክፍያዎን ያስሉ',
    panelTitle: 'ወዴት እንላክልዎ?',
    country: 'አገር',
    area: 'ከተማ ወይም አድራሻ',
    areaHint: 'ከተማ፣ አካባቢ ወይም መንገድ — ለጓደኛ እንደሚነግሩት።',
    notPlaced: 'ያንን ቦታ ማግኘት አልቻልንም። የከተማውን ስም ብቻ ይሞክሩ።',
    choose: 'ይምረጡ…',
    submit: 'ዋጋውን ያግኙ',
    working: 'እያሰላን ነው…',
    collectAt: 'የሚወሰድበት',
    readyBy: 'የሚዘጋጅበት',
    asLowAs: 'ሻጩ መንገዱን ከመረጠ እስከ {amount} ድረስ',
    crossesBorder: 'ድንበር ያቋርጣል — ለመላክ የይዘት ዝርዝርና ዋጋ ያስፈልጋል።',
    waitingFree: 'በመረከቢያው ቦታ ነፃ ቀናት፦ {days}።',
    waitingAfter: 'ከዚያ በኋላ ለሚጠብቅበት እያንዳንዱ ቀን {rate}፣ የሚረከበው ሰው በመደርደሪያው ይከፍላል — ቢበዛ {max} ቀናት፣ ከመላኪያው በፍጹም አይበልጥም።',
    noAreas: 'እስካሁን የትም አናደርስም።',
    offline: 'የመላኪያ አገልግሎቱን ማግኘት አልቻልንም። ግንኙነትዎን ያረጋግጡ።',
    retry: 'እንደገና ይሞክሩ',
    close: 'ዝጋ',
    followTitle: 'ጥቅልዎን መከታተል ይፈልጋሉ?',
    followBody: 'ለዚህ ሱቅ በሚሰጡት ስልክ ቁጥር ይመዝገቡ። ከተላከ በኋላ ጥቅልዎ በመለያዎ ይታያል፦ የት እንዳለና መቼ እንደሚወስዱት።',
    follow: 'ለመከታተል ይመዝገቡ',
    noPoint: 'እዚያ እስካሁን መውሰጃ ቦታ የለንም — በአቅራቢያ ያለ አካባቢ ይሞክሩ።',
    full: 'እዚያ ያሉት ሁሉም መውሰጃ ቦታዎች አሁን ሞልተዋል — በአቅራቢያ ያለ አካባቢ ይሞክሩ።',
    tooBig: 'ይህ ለመውሰጃ ቦታዎቻችን በጣም ትልቅ ነው። ሻጩ የጭነት ማጓጓዣ ሊያዘጋጅለት ይችላል።',
    cannotPrice: 'ለዚያ መንገድ እስካሁን ዋጋ ማውጣት አንችልም። እባክዎ ሻጩን ይጠይቁ።',
    busy: 'አንድ ጊዜ — አሁን በጣም ብዙ ጥያቄዎች አሉ። ትንሽ ቆይተው እንደገና ይሞክሩ።',
    problem: 'ዋጋውን ማስላት አልቻልንም። እንደገና ይሞክሩ፣ ወይም ሻጩን ይጠይቁ።',
  },
  bg: {
    reputation: 'Вижте как доставя този магазин',
    cta: 'Изчислете цената за доставка',
    panelTitle: 'Къде да го изпратим?',
    country: 'Държава',
    area: 'Град или адрес',
    areaHint: 'Град, квартал или улица — каквото бихте казали на приятел.',
    notPlaced: 'Не намерихме това място. Опитайте само с името на града.',
    choose: 'Изберете…',
    submit: 'Вижте цената',
    working: 'Изчисляваме…',
    collectAt: 'Получаване от',
    readyBy: 'Готово до',
    asLowAs: 'само {amount}, ако продавачът избере маршрута',
    crossesBorder: 'Минава граница — за изпращане са нужни списък на съдържанието и стойност.',
    waitingFree: 'Безплатни дни в пункта за получаване: {days}.',
    waitingAfter: 'След това {rate} за всеки ден чакане, платими на гишето от този, който я получи — най-много {max} дни, никога повече от доставката.',
    noAreas: 'Все още не доставяме никъде.',
    offline: 'Не успяхме да се свържем с услугата за доставка. Проверете връзката си.',
    retry: 'Опитайте отново',
    close: 'Затвори',
    followTitle: 'Искате ли да следите пратката си?',
    followBody: 'Регистрирайте се с телефонния номер, който давате на този магазин. Щом бъде изпратена, пратката ви се вижда в профила ви: къде е и кога да я вземете.',
    follow: 'Регистрирайте се, за да я следите',
    noPoint: 'Все още нямаме пункт за получаване там — опитайте близък район.',
    full: 'Всички пунктове за получаване там са пълни в момента — опитайте близък район.',
    tooBig: 'Това е твърде голямо за нашата мрежа от пунктове. Продавачът може да уреди товарен превоз.',
    cannotPrice: 'Все още не можем да изчислим цена за този маршрут. Моля, попитайте продавача.',
    busy: 'Момент — в момента има твърде много заявки. Опитайте отново след малко.',
    problem: 'Не успяхме да изчислим цената. Опитайте отново или попитайте продавача.',
  },
  fr: {
    reputation: 'Voir le bilan de livraison de cette boutique',
    cta: 'Calculer vos frais de livraison',
    panelTitle: 'Où devons-nous l’envoyer\u00a0?',
    country: 'Pays',
    area: 'Ville ou adresse',
    areaHint: 'Une ville, un quartier ou une rue — ce que vous diriez à un ami.',
    notPlaced: 'Nous n’avons pas trouvé ce lieu. Essayez avec la ville seule.',
    choose: 'Choisir…',
    submit: 'Obtenir le prix',
    working: 'Calcul en cours…',
    collectAt: 'À retirer à',
    readyBy: 'Prêt au plus tard le',
    asLowAs: 'à partir de {amount} si le vendeur choisit l’itinéraire',
    crossesBorder: 'Passe une frontière — une liste du contenu et sa valeur sont nécessaires pour l’envoyer.',
    waitingFree: 'Jours gratuits au point relais\u00a0: {days}.',
    waitingAfter: 'Ensuite, {rate} par jour d’attente, payés au comptoir par la personne qui le retire — au plus {max} jours, jamais plus que la livraison.',
    noAreas: 'Nous ne livrons encore nulle part.',
    offline: 'Impossible de joindre le service de livraison. Vérifiez votre connexion.',
    retry: 'Réessayer',
    close: 'Fermer',
    followTitle: 'Vous voulez suivre votre colis\u00a0?',
    followBody: 'Inscrivez-vous avec le numéro de téléphone que vous donnez à cette boutique. Une fois envoyé, votre colis apparaît dans votre compte\u00a0: où il est, et quand le retirer.',
    follow: 'S’inscrire pour le suivre',
    noPoint: 'Nous n’avons pas encore de point relais à cet endroit — essayez une zone proche.',
    full: 'Tous les points relais de cette zone sont pleins pour le moment — essayez une zone proche.',
    tooBig: 'C’est trop grand pour notre réseau de points relais. Le vendeur peut organiser un transport de fret.',
    cannotPrice: 'Nous ne pouvons pas encore chiffrer cet itinéraire. Veuillez demander au vendeur.',
    busy: 'Un instant — trop de demandes en ce moment. Réessayez dans un moment.',
    problem: 'Nous n’avons pas pu calculer le prix. Réessayez ou demandez au vendeur.',
  },
  ar: {
    reputation: 'الاطّلاع على سجل التوصيل لهذا المتجر',
    cta: 'حساب رسوم الشحن',
    panelTitle: 'إلى أين نرسله؟',
    country: 'البلد',
    area: 'المدينة أو العنوان',
    areaHint: 'مدينة أو حيّ أو شارع — كما تصفه لصديق.',
    notPlaced: 'لم نعثر على هذا المكان. جرّب اسم المدينة وحده.',
    choose: 'اختر…',
    submit: 'معرفة السعر',
    working: 'جارٍ الحساب…',
    collectAt: 'الاستلام من',
    readyBy: 'جاهز بحلول',
    asLowAs: 'بسعر يبدأ من {amount} إذا اختار البائع المسار',
    crossesBorder: 'يعبر حدودًا — يلزم إرفاق قائمة بالمحتويات وقيمتها لإرساله.',
    waitingFree: 'الأيام المجانية في نقطة الاستلام: {days}.',
    waitingAfter: 'بعد ذلك، {rate} عن كل يوم انتظار، يدفعها عند الكاونتر من يستلم الطرد — والحد الأقصى للأيام {max}، ولا يتجاوز المبلغ أبدًا تكلفة الشحن.',
    noAreas: 'لا نوصّل إلى أي مكان بعد.',
    offline: 'تعذّر الوصول إلى خدمة الشحن. تحقّق من اتصالك.',
    retry: 'إعادة المحاولة',
    close: 'إغلاق',
    followTitle: 'هل تريد تتبّع طردك؟',
    followBody: 'سجّل برقم الهاتف الذي تعطيه لهذا المتجر. بعد إرسال طردك، يظهر في حسابك: أين هو، ومتى تستلمه.',
    follow: 'التسجيل للتتبّع',
    noPoint: 'ليست لدينا نقطة استلام هناك بعد — جرّب منطقة قريبة.',
    full: 'كل نقاط الاستلام هناك ممتلئة الآن — جرّب منطقة قريبة.',
    tooBig: 'هذا أكبر مما تستوعبه شبكة نقاط الاستلام لدينا. يمكن للبائع ترتيب شحنه كبضائع.',
    cannotPrice: 'لا يمكننا تسعير هذا المسار بعد. يُرجى سؤال البائع.',
    busy: 'لحظة من فضلك — الطلبات كثيرة جدًا الآن. حاول مجددًا بعد قليل.',
    problem: 'تعذّر علينا حساب السعر. حاول مجددًا أو اسأل البائع.',
  },
};

/** The pack for a locale, matched on the LANGUAGE alone: sw-KE, SW and sw all read Swahili, because a
 *  region tag says where somebody is and not what they read. Unknown languages get nothing, and nothing
 *  means English. */
export function packFor(locale?: string): Partial<Strings> {
  const lang = (locale ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return (lang && PACKS[lang]) || {};
}

/**
 * The strings to render with: English, then the locale's pack, then the merchant's own overrides.
 *
 * THE MERCHANT WINS, always and last. It is their checkout and their brand voice, and somebody who has
 * written their own wording for one line should not have it replaced because a buyer's browser asked for
 * a language we happen to ship.
 */
export function strings(overrides?: unknown, locale?: string): Strings {
  const out = { ...EN, ...packFor(locale) };
  if (overrides && typeof overrides === 'object') {
    for (const [k, v] of Object.entries(overrides as Record<string, unknown>)) {
      if (k in out && typeof v === 'string' && v.trim()) out[k as keyof Strings] = v;
    }
  }
  return out;
}

/* ------------------------------------------------------------- rendering -- */

/** The price a buyer is shown: the ceiling, formatted in the currency the API named. */
export function priceLine(q: QuoteResponse, locale?: string): string {
  return money(q.price.amount, q.price.currency, locale);
}

/**
 * The second line, when there is one worth saying.
 *
 * Only when the two figures actually differ — "as little as 32.13" under a headline of 32.13 is noise, and
 * a sandbox with one carrier rate produces exactly that.
 */
/**
 * 2026-12-18 — WHAT WAITING AT THE COLLECTION POINT COSTS, said under the price before the buyer buys (the owner: "make sure it is
 * communicated … that waiting costs money"): the days free, then a day's rate, who pays, the most days. The API's figures; none, nothing.
 */
export function waitingLines(q: QuoteResponse, s: Strings, locale?: string): string[] {
  const w = q.waiting;
  if (!w || !(w.perDay > 0)) return [];
  return [s.waitingFree.replace('{days}', String(w.freeDays)), s.waitingAfter.replace('{rate}', money(w.perDay, w.currency, locale)).replace('{max}', String(w.maxDays))];
}

export function savingLine(q: QuoteResponse, s: Strings, locale?: string): string | null {
  if (!(q.price.minimum < q.price.amount)) return null;
  return s.asLowAs.replace('{amount}', money(q.price.minimum, q.price.currency, locale));
}

export function money(amount: number, currency: string, locale?: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    // An unknown or malformed currency code must not blank the price — the number is the point.
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** "Ready by Fri 28 Aug" — a date a person can plan around, not an ISO timestamp. */
export function readyLine(q: QuoteResponse, locale?: string): string {
  const at = new Date(q.eta.readyAt);
  if (Number.isNaN(at.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/** Where they would collect it, named the way they would look for it — and how far that is. */
export function collectLine(q: QuoteResponse): string {
  const near = typeof q.to.distanceKm === 'number' ? `${q.to.distanceKm} km away` : undefined;
  return [q.to.name, q.to.landmark, near ?? q.to.area].filter(Boolean).join(' · ');
}

/**
 * What to tell a BUYER when a quote fails.
 *
 * Deliberately not the server's `detail`, which is written for a developer and can name our internals. The
 * stable `code` is mapped to a sentence about their situation; anything unrecognised falls back to the
 * server's title, and a dead network falls back to the one thing that is certainly true.
 */
export function errorLine(problem: Problem | null, s: Strings): string {
  if (!problem) return s.offline;
  switch (problem.code) {
    case 'NOT_FOUND':
      // The server says either "could not place that" or "no point there yet". Both mean the same thing to
      // somebody standing at a checkout: the words they used did not get them anywhere, try different ones.
      return /could not place/i.test(problem.detail ?? '') ? s.notPlaced : s.noPoint;
    case 'NO_CAPACITY_AVAILABLE':
      return s.full;
    case 'CARGO_REQUIRES_DEDICATED':
      return s.tooBig;
    case 'FX_REQUIRED':
      return s.cannotPrice;
    case 'RATE_LIMITED':
      return s.busy;
    default:
      // In the buyer's words (2026-12-08): the server's title was English on every checkout, whatever its language.
      return s.problem;
  }
}

/** Countries and their areas, sorted the way a picker should read. Anything malformed is dropped. */
export function parseAreas(raw: unknown): Array<{ country: string; areas: string[] }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is { country: string; areas: string[] } => Boolean(r) && typeof (r as { country?: unknown }).country === 'string' && Array.isArray((r as { areas?: unknown }).areas))
    .map((r) => ({ country: r.country, areas: [...r.areas].filter((a) => typeof a === 'string').sort() }))
    .filter((r) => r.areas.length > 0)
    .sort((a, b) => a.country.localeCompare(b.country));
}
