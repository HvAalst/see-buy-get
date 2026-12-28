import type { EN_CASE_REACH } from '../en/case-reach';

export const BG_CASE_REACH: Record<keyof typeof EN_CASE_REACH, string> = {
  'caseReach.ask.title': 'Кога ще дойде {code}?',
  'caseReach.ask.body': 'Служители на SeeBuyGet питат за товара ви за {dest}. Отворете го, за да го доставите, или съобщете с едно докосване кога ще дойде.',
  'caseReach.record.title': 'Запишете доставката на {code}',
  'caseReach.record.body': 'Казахте на служители на SeeBuyGet, че е доставен в {dest}. Отворете го и запишете доставката там: дотогава за изпращача той още е на път.',
  'refuse.caseReach.askedAMomentAgo': 'Шофьорът е попитан от този случай преди по-малко от {minutes} минути: обадете се или попитайте отново по-късно',
  'refuse.caseReach.theCaseIsClosed': 'Този случай е приключен: номер се търси за случай, който още е отворен',
  'refuse.caseReach.nobodyOfThatKind': 'По този случай няма такъв участник',
  'refuse.caseReach.notALateLoad': 'Това е за товар, който е на път с шофьор и още не е пристигнал',
  'refuse.caseReach.namedSignIn': 'Влезте с вашето име, за да потърсите номер: търсенето се пази с това кой го е поискал',
};
