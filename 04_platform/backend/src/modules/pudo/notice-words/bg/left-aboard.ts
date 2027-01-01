import type { EN_LEFT_ABOARD } from '../en/left-aboard';

export const BG_LEFT_ABOARD: Record<keyof typeof EN_LEFT_ABOARD, string> = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {Чувал {bags} все още е в превозното средство. Кажете защо остава при вас, преди да приключите смяната си.} other {# чувала все още са в превозното средство ({bags}). Кажете защо остават при вас, преди да приключите смяната си.}}',
  'refuse.leftAboard.otherNeedsWords': 'Кажете с няколко думи защо чувалите остават в превозното средство',
  'refuse.leftAboard.workedSince': 'Смяната ви продължи, след като я приключихте: работихте с товар или чувал в {time}. Приключете я сега.',
  'leftAboard.reason.several_days': 'курс от няколко дни',
  'leftAboard.reason.breakdown': 'повреда',
  'leftAboard.reason.closed': 'хъбът или магазинът беше затворен',
  'leftAboard.reason.other': 'друга причина, посочена от шофьора',
  'leftAboard.reason.staff': 'смяната беше приключена от служители на SeeBuyGet',
  'leftAboard.reason.system': 'смяната беше приключена вместо шофьора',
  'scanNote.leftAboard': 'остана в превозното средство при края на смяната: {reason}',
  'leftAboard.place.title': '{count, plural, one {Чувал за вас остава в превозното средство} other {# чувала за вас остават в превозното средство}}',
  'leftAboard.place.body': '{driver} приключи смяната си с {bags} все още в превозното средство: {reason}. {count, plural, one {Очаквайте го} other {Очаквайте ги}} при следваща смяна.',
  'leftAboard.place.staffBody': '{bags} {count, plural, one {е} other {са}} в превозно средство, което сега не продължава. Служителите на SeeBuyGet ще уредят да {count, plural, one {Ви го} other {Ви ги}} донесат по друг начин.',
  'refuse.leftAboard.notAllowed': '{count, plural, one {Чанта {bags} все още е в превозното средство.} other {# чанти все още са в превозното средство ({bags}).}} В тази държава чантите не може да остават в превозното средство през нощта: предайте ги в хъб или магазин, след това приключете смяната си.',
  'refuse.leftAboard.whereKept': 'Кажете къде ще стоят чантите през нощта, преди да приключите смяната си',
};
