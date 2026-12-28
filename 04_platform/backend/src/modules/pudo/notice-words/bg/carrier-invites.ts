import type { EN_CARRIER_INVITES } from '../en/carrier-invites';

export const BG_CARRIER_INVITES: Record<keyof typeof EN_CARRIER_INVITES, string> = {
  'carrierInvite.signedUp.title': '{name} се регистрира с вашата покана',
  'carrierInvite.signedUp.body': 'Превозвачът, когото поканихте, се регистрира като {name}. Екипът на SeeBuyGet първо проверява документите му. Ще ви кажем, когато може да работи; тогава ще може да ви предложи своя договор. Не е нужно да правите нищо.',
  'carrierInvite.ready.title': '{name} вече може да работи',
  'carrierInvite.ready.body': 'Екипът на SeeBuyGet провери {name}, превозвача, когото поканихте. Помолен е да запише договора си с вас. Ще го прочетете в Превозвачи и собственик на фирмата ви ще го приеме там.',
  'carrierInvite.ask.title': '{name} чака вашия договор',
  'carrierInvite.ask.body': 'Регистрирахте се с поканата на {name} и автопаркът ви вече може да работи. Запишете договора си с {name} от това известие или от Поръчки › Договори. Той се предлага на {name} в приложението и собственик там го приема. Дотогава нищо не е договорено.',
  'refuse.carrierInvite.notCheckedYet': 'Можете да поканите превозвач, след като екипът ни провери фирмата ви, за да може той да се довери на името в поканата',
  'refuse.carrierInvite.nameTheCarrier': 'Напишете името на вашия превозвач',
  'refuse.carrierInvite.tooManyOpen': 'Имате {most} отворени покани: първо оттеглете тези, които не са ви нужни',
  'refuse.carrierInvite.tooManyToday': 'Днес направихте {most} покани: направете още утре',
  'refuse.carrierInvite.noSuchInvitation': 'Тази покана вече я няма',
  'refuse.carrierInvite.usedAlready': '{name} вече използва тази покана: когато ви предложи договор, можете да го откажете',
  'refuse.carrierInvite.codeUnknown': 'Този код не е познат. Може да има грешна буква, вече да е използван или срокът му да е изтекъл: поискайте нов от този, който ви го изпрати',
  'refuse.carrierInvite.tooManyCodes': 'Твърде много кодове, които не съвпаднаха: изчакайте един час или поискайте нова връзка от фирмата',
  'refuse.carrierInvite.businessOnly': 'Фирма кани своя превозвач: влезте във вашата фирма',
  'refuse.carrierInvite.viewer': 'Наблюдател чете това; прави го някой от хората на фирмата, който може да действа',
};
