import type { EN_PARTNER_CONTACT } from '../en/partner-contact';

export const BG_PARTNER_CONTACT: Record<keyof typeof EN_PARTNER_CONTACT, string> = {
  'refuse.partnerContact.notHere': 'Изберете служител, който работи в държавата на партньора',
  'refuse.partnerContact.tooMany': 'Изберете най-много {most} други',
  'refuse.partnerContact.anotherApproves': 'Вие сте лицето за контакт на този партньор: одобрява го друг служител',
  'refuse.partnerLook.ownSignIn': 'Влезте в конзолата с вашето име, за да отворите приложението на партньора',
  'refuse.partnerLook.notYours': 'Само лицата за контакт на този партньор и служителите с роля за парите в неговата държава могат да отворят приложението му',
  'refuse.partnerLook.ended': 'Този преглед приключи. Отворете го отново от конзолата.',
  'refuse.partnerLook.readOnly': 'Гледате заедно с партньора като служител на SeeBuyGet: тук нищо не може да се променя',
  'refuse.partnerMember.staffNumber': 'Този номер е на служител на SeeBuyGet. Служителите отварят приложението на партньора от конзолата.',
  'partner.contact.title': '{name} е вашето лице за контакт в SeeBuyGet',
  'partner.contact.body': '{name} се грижи за {partner} и помага с документите, цените и плащанията ви. В „Настройки“ пише как да се свържете с нашия офис: потърсете {name} там.',
  'staffNotice.partnerYours.title': 'Вие сте лицето за контакт на партньор',
  'staffNotice.partnerYours.body': 'Вече се грижите за партньор в {country}. Отворете го, за да видите докъде е стигнал и да видите приложението му така, както го вижда партньорът.',
  'staffNotice.partnerStuck.title': 'Партньор не напредва',
  'staffNotice.partnerStuck.body': 'При партньор в {country}, за когото се грижите, не се е случило нищо от седмица или повече и той още не работи. Отворете го, за да видите следващата стъпка, и се обадете.',
};
