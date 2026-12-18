import type { EN_SHIFT_BREAKS } from '../en/shift-breaks';

export const BG_SHIFT_BREAKS: Record<keyof typeof EN_SHIFT_BREAKS, string> = {
  'refuse.fleet.breakRange': 'Почивката трае от {min} до {max} минути',
  'shiftBreak.due.title': 'Време е за почивка',
  'shiftBreak.due.bodyAfterBreak': 'На смяна сте от {h, plural, one {# час} other {# часа}} и {m, plural, one {# минута} other {# минути}} след последната си почивка. Починете си, щом можете да спрете безопасно: докато трае, нищо ново не стига до вас.',
  'shiftBreak.due.bodyFromStart': 'На смяна сте от {h, plural, one {# час} other {# часа}} и {m, plural, one {# минута} other {# минути}} без почивка. Починете си, щом можете да спрете безопасно: докато трае, нищо ново не стига до вас.',
  'shiftBreak.over.title': 'Почивката ви свърши',
  'shiftBreak.over.body': '{count, plural, =0 {Отсега предложенията отново стигат до вас.} one {Чака ви едно предложение.} other {Чакат ви # предложения.}}',
  'shiftBreak.idle.title': 'Смяната ви беше приключена вместо вас',
  'shiftBreak.idle.body': 'Смяната ви продължи след границата от {limit} часа без товар на борда и без признак на работа в продължение на {idle} часа, затова беше приключена в {time} — последния ви признак на работа. Почивката ви се брои оттогава.',
  'shiftBreak.idle.office.title': 'Смяната на {name} беше приключена от SeeBuyGet',
  'shiftBreak.idle.office.body': 'Тя продължи след границата от {limit} часа без товар на борда и без признак на работа в продължение на {idle} часа, затова SeeBuyGet я приключи в {time} — последния признак на работа. Почивката на {name} се брои оттогава.',
};
