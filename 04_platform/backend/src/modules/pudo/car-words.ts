import type { MessageView, QuickReply } from './conversation.types';

/**
 * WHAT THE CAR READS ALOUD (05_engineering/android-auto-messages.md; the owner, 2026-11-02: "we start with 2").
 *
 * A message from the other side of a driver's chat, as the chat shows it: its words; a quick reply ("On my way") in the
 * DRIVER's language, as the Driver app renders it — the chat stores a quick reply as a key, and each reader's app says it
 * in its own language; for anything that is not words — a voice message, a photo, a price, a settlement — a sentence that
 * says what it is and to open the app when they have stopped. Never a voice message's audio: a decision, or something to
 * look at, does not belong at the wheel.
 *
 * THE WORDS MIRROR THE DRIVER APP'S OWN (frontend/src/shared/i18n/words/<lang>/base.ts, `common.chat.*`). car-words.spec.ts
 * reads those files and fails when the two part, so "as the chat renders it" stays true. Until 2026-12-30 it read the short
 * catalogs the words had moved out of, and the car spoke English in every language.
 */
export const CAR_LANGS = ['en', 'sw', 'am', 'nl', 'bg', 'fr', 'ar', 'pl', 'ru'] as const;
export type CarLang = (typeof CAR_LANGS)[number];

export interface CarWords {
  /** How the chat names the poster to a driver (`common.chat.poster`): "the poster". Said with a capital as a sender. */
  poster: string;
  /** `common.chat.quick.*`. */
  quick: Record<QuickReply, string>;
  /** `common.chat.blocked` / `common.chat.blockedByMe`: why a reply cannot go. */
  closed: string;
  closedByMe: string;
  /** What is not words, said for the car. These are the car's own sentences: the app shows a card instead. */
  voice: string;
  photo: string;
  price: string;
  settlement: string;
  report: string;
  other: string;
}

export const CAR_WORDS: Record<CarLang, CarWords> = {
  en: {
    poster: 'the poster',
    quick: {
      on_my_way: 'On my way',
      loaded: 'Loaded',
      arrived: 'Arrived',
      delivered: 'Delivered',
      paid: 'Paid',
      running_late: 'Running late',
      coming_today: 'Coming today',
      coming_tomorrow: 'Coming tomorrow',
      cannot_make_it: 'I cannot make it yet',
      still_here: 'Your parcel is still here',
      closing_soon: 'We close soon',
      where_now: 'Where are you now?',
      when_arrive: 'When will you arrive?',
      thank_you: 'Thank you',
    },
    closed: 'This conversation is closed.',
    closedByMe: 'You blocked this conversation.',
    voice: 'A voice message: open the app when you stop.',
    photo: 'A photo: open the app when you stop.',
    price: 'An answer about a price: open the app when you stop.',
    settlement: 'A way to settle was written down: open the app when you stop.',
    report: 'A report of this conversation was shared with the network: open the app when you stop.',
    other: 'Something to see in the app: open it when you stop.',
  },
  nl: {
    poster: 'de plaatser',
    quick: {
      on_my_way: 'Ik ben onderweg',
      loaded: 'Geladen',
      arrived: 'Aangekomen',
      delivered: 'Bezorgd',
      paid: 'Betaald',
      running_late: 'Ik ben te laat',
      coming_today: 'Komt vandaag',
      coming_tomorrow: 'Komt morgen',
      cannot_make_it: 'Ik kan het nog niet redden',
      still_here: 'Je pakket ligt hier nog',
      closing_soon: 'We sluiten bijna',
      where_now: 'Waar ben je nu?',
      when_arrive: 'Wanneer kom je aan?',
      thank_you: 'Bedankt',
    },
    closed: 'Dit gesprek is gesloten.',
    closedByMe: 'Je hebt dit gesprek geblokkeerd.',
    voice: 'Een spraakbericht: open de app als je stilstaat.',
    photo: 'Een foto: open de app als je stilstaat.',
    price: 'Een antwoord over een prijs: open de app als je stilstaat.',
    settlement: 'Er is opgeschreven hoe het wordt afgerekend: open de app als je stilstaat.',
    report: 'Een melding over dit gesprek is met het netwerk gedeeld: open de app als je stilstaat.',
    other: 'Er is iets te zien in de app: open die als je stilstaat.',
  },
  sw: {
    poster: 'aliyeweka mzigo',
    quick: {
      on_my_way: 'Niko njiani',
      loaded: 'Imepakiwa',
      arrived: 'Nimefika',
      delivered: 'Imefikishwa',
      paid: 'Imelipwa',
      running_late: 'Ninachelewa',
      coming_today: 'Ninakuja leo',
      coming_tomorrow: 'Ninakuja kesho',
      cannot_make_it: 'Siwezi kufika bado',
      still_here: 'Kifurushi chako bado kiko hapa',
      closing_soon: 'Tunafunga hivi karibuni',
      where_now: 'Uko wapi sasa?',
      when_arrive: 'Utafika lini?',
      thank_you: 'Asante',
    },
    closed: 'Mazungumzo haya yamefungwa.',
    closedByMe: 'Ulizuia mazungumzo haya.',
    voice: 'Ujumbe wa sauti: fungua programu ukisimama.',
    photo: 'Picha: fungua programu ukisimama.',
    price: 'Jibu kuhusu bei: fungua programu ukisimama.',
    settlement: 'Njia ya kulipana imeandikwa: fungua programu ukisimama.',
    report: 'Ripoti ya mazungumzo haya imeshirikiwa na mtandao: fungua programu ukisimama.',
    other: 'Kuna kitu cha kuona kwenye programu: ifungue ukisimama.',
  },
  am: {
    poster: 'ጭነቱን የለጠፈው',
    quick: {
      on_my_way: 'በመንገድ ላይ ነኝ',
      loaded: 'ተጭኗል',
      arrived: 'ደርሻለሁ',
      delivered: 'ደርሷል',
      paid: 'ተከፍሏል',
      running_late: 'እየዘገየሁ ነው',
      coming_today: 'ዛሬ እመጣለሁ',
      coming_tomorrow: 'ነገ እመጣለሁ',
      cannot_make_it: 'ገና መምጣት አልችልም',
      still_here: 'ጥቅልዎ አሁንም እዚህ ነው',
      closing_soon: 'በቅርቡ እንዘጋለን',
      where_now: 'አሁን የት ነዎት?',
      when_arrive: 'መቼ ይደርሳሉ?',
      thank_you: 'አመሰግናለሁ',
    },
    closed: 'ይህ ውይይት ተዘግቷል።',
    closedByMe: 'ይህን ውይይት አግደዋል።',
    voice: 'የድምፅ መልዕክት፦ ሲቆሙ መተግበሪያውን ይክፈቱ።',
    photo: 'ፎቶ፦ ሲቆሙ መተግበሪያውን ይክፈቱ።',
    price: 'ስለ ዋጋ የተሰጠ መልስ፦ ሲቆሙ መተግበሪያውን ይክፈቱ።',
    settlement: 'ሂሳቡ እንዴት እንደሚዘጋ ተጽፏል፦ ሲቆሙ መተግበሪያውን ይክፈቱ።',
    report: 'የዚህ ውይይት ሪፖርት ለኔትወርኩ ተጋርቷል፦ ሲቆሙ መተግበሪያውን ይክፈቱ።',
    other: 'በመተግበሪያው ውስጥ የሚታይ ነገር አለ፦ ሲቆሙ ይክፈቱት።',
  },
  bg: {
    poster: 'възложителя',
    quick: {
      on_my_way: 'На път съм',
      loaded: 'Натоварено',
      arrived: 'Пристигнах',
      delivered: 'Доставено',
      paid: 'Платено',
      running_late: 'Закъснявам',
      coming_today: 'Идвам днес',
      coming_tomorrow: 'Идвам утре',
      cannot_make_it: 'Още не мога да дойда',
      still_here: 'Пратката Ви още е тук',
      closing_soon: 'Скоро затваряме',
      where_now: 'Къде сте сега?',
      when_arrive: 'Кога ще пристигнете?',
      thank_you: 'Благодаря',
    },
    closed: 'Този разговор е затворен.',
    closedByMe: 'Блокирахте този разговор.',
    voice: 'Гласово съобщение: отворете приложението, когато спрете.',
    photo: 'Снимка: отворете приложението, когато спрете.',
    price: 'Отговор за цена: отворете приложението, когато спрете.',
    settlement: 'Записано е как да се уреди плащането: отворете приложението, когато спрете.',
    report: 'Сигнал за този разговор е споделен с мрежата: отворете приложението, когато спрете.',
    other: 'Има нещо за гледане в приложението: отворете го, когато спрете.',
  },
  fr: {
    poster: 'le donneur d’ordre',
    quick: {
      on_my_way: 'Je suis en route',
      loaded: 'Chargé',
      arrived: 'Arrivé',
      delivered: 'Livré',
      paid: 'Payé',
      running_late: 'En retard',
      coming_today: 'Je viens aujourd’hui',
      coming_tomorrow: 'Je viens demain',
      cannot_make_it: 'Je ne peux pas encore venir',
      still_here: 'Votre colis est toujours là',
      closing_soon: 'Nous fermons bientôt',
      where_now: 'Où êtes-vous maintenant ?',
      when_arrive: 'Quand arrivez-vous ?',
      thank_you: 'Merci',
    },
    closed: 'Cette conversation est fermée.',
    closedByMe: 'Vous avez bloqué cette conversation.',
    voice: 'Un message vocal : ouvrez l’application une fois à l’arrêt.',
    photo: 'Une photo : ouvrez l’application une fois à l’arrêt.',
    price: 'Une réponse sur un prix : ouvrez l’application une fois à l’arrêt.',
    settlement: 'Une façon de régler a été notée : ouvrez l’application une fois à l’arrêt.',
    report: 'Un signalement de cette conversation a été partagé avec le réseau : ouvrez l’application une fois à l’arrêt.',
    other: 'Quelque chose à voir dans l’application : ouvrez-la une fois à l’arrêt.',
  },
  ar: {
    poster: 'صاحب الحمولة',
    quick: {
      on_my_way: 'أنا في الطريق',
      loaded: 'تم التحميل',
      arrived: 'وصلت',
      delivered: 'تم التسليم',
      paid: 'تم الدفع',
      running_late: 'سأتأخر',
      coming_today: 'قادم اليوم',
      coming_tomorrow: 'قادم غدًا',
      cannot_make_it: 'لا أستطيع الحضور بعد',
      still_here: 'طردك لا يزال هنا',
      closing_soon: 'نغلق قريبًا',
      where_now: 'أين أنت الآن؟',
      when_arrive: 'متى ستصل؟',
      thank_you: 'شكرًا',
    },
    closed: 'هذه المحادثة مغلقة.',
    closedByMe: 'حظرت هذه المحادثة.',
    voice: 'رسالة صوتية: افتح التطبيق عندما تتوقف.',
    photo: 'صورة: افتح التطبيق عندما تتوقف.',
    price: 'رد بشأن سعر: افتح التطبيق عندما تتوقف.',
    settlement: 'كُتبت طريقة للتسوية: افتح التطبيق عندما تتوقف.',
    report: 'تمت مشاركة بلاغ عن هذه المحادثة مع الشبكة: افتح التطبيق عندما تتوقف.',
    other: 'هناك شيء لتراه في التطبيق: افتحه عندما تتوقف.',
  },
  pl: {
    poster: 'zleceniodawca',
    quick: {
      on_my_way: 'Jestem w drodze',
      loaded: 'Załadowano',
      arrived: 'Na miejscu',
      delivered: 'Dostarczono',
      paid: 'Zapłacono',
      running_late: 'Spóźnię się',
      coming_today: 'Przyjadę dziś',
      coming_tomorrow: 'Przyjadę jutro',
      cannot_make_it: 'Nie mogę jeszcze przyjechać',
      still_here: 'Twoja paczka jest nadal tutaj',
      closing_soon: 'Zamykamy wkrótce',
      where_now: 'Gdzie jesteś teraz?',
      when_arrive: 'Kiedy dotrzesz?',
      thank_you: 'Dziękuję',
    },
    closed: 'Ta rozmowa jest zamknięta.',
    closedByMe: 'Tę rozmowę zablokowano.',
    voice: 'Wiadomość głosowa: otwórz aplikację, gdy się zatrzymasz.',
    photo: 'Zdjęcie: otwórz aplikację, gdy się zatrzymasz.',
    price: 'Odpowiedź w sprawie ceny: otwórz aplikację, gdy się zatrzymasz.',
    settlement: 'Zapisano sposób rozliczenia: otwórz aplikację, gdy się zatrzymasz.',
    report: 'Zgłoszenie dotyczące tej rozmowy przekazano sieci: otwórz aplikację, gdy się zatrzymasz.',
    other: 'W aplikacji jest coś do obejrzenia: otwórz ją, gdy się zatrzymasz.',
  },
  ru: {
    poster: 'заказчик',
    quick: {
      on_my_way: 'Я в пути',
      loaded: 'Погружено',
      arrived: 'На месте',
      delivered: 'Доставлено',
      paid: 'Оплачено',
      running_late: 'Опаздываю',
      coming_today: 'Приеду сегодня',
      coming_tomorrow: 'Приеду завтра',
      cannot_make_it: 'Пока не смогу приехать',
      still_here: 'Ваша посылка всё ещё здесь',
      closing_soon: 'Скоро закрываемся',
      where_now: 'Где вы сейчас?',
      when_arrive: 'Когда вы приедете?',
      thank_you: 'Спасибо',
    },
    closed: 'Этот разговор закрыт.',
    closedByMe: 'Вы заблокировали этот разговор.',
    voice: 'Голосовое сообщение: откройте приложение, когда остановитесь.',
    photo: 'Фото: откройте приложение, когда остановитесь.',
    price: 'Ответ о цене: откройте приложение, когда остановитесь.',
    settlement: 'Записано, как рассчитаться: откройте приложение, когда остановитесь.',
    report: 'Жалоба на этот разговор передана сети: откройте приложение, когда остановитесь.',
    other: 'В приложении есть что посмотреть: откройте его, когда остановитесь.',
  },
};

/** A language the Driver app does not have is kept as English. */
export const carLangOf = (lang: unknown): CarLang => (CAR_LANGS as readonly unknown[]).includes(lang) ? (lang as CarLang) : 'en';

/** The words in this language. */
export const carWordsFor = (lang: string): CarWords => CAR_WORDS[carLangOf(lang)];

/** "The poster" — a name in the chat's own words, said as a sender's. */
export const asName = (words: string): string => (words ? words.charAt(0).toUpperCase() + words.slice(1) : words);

/** What the car says for one message. */
export function carLineOf(m: Pick<MessageView, 'kind' | 'body' | 'quick'>, words: CarWords): string {
  switch (m.kind) {
    case 'text':
      return m.body ?? '';
    case 'quick':
      return (m.quick && words.quick[m.quick]) || words.other;
    case 'voice':
      return words.voice;
    case 'photo':
      return words.photo;
    case 'proposal':
    case 'decision':
      return words.price;
    case 'settlement':
    case 'settlement_agreed':
      return words.settlement;
    case 'report_shared':
      return words.report;
    default:
      return words.other;
  }
}
