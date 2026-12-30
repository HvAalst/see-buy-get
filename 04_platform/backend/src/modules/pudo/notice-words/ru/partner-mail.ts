import type { EN_PARTNER_MAIL } from '../en/partner-mail';

/** Русский — version 1 of en/partner-mail.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_PARTNER_MAIL: Partial<Record<keyof typeof EN_PARTNER_MAIL, string>> = {
  'mail.footer.write': 'Не отвечайте на это письмо: этот адрес никто не читает. Напишите вместо этого на {address}.',
  'mail.footer.reply': 'Вы можете ответить на это письмо: SeeBuyGet в {country} ответит вам.',
  'mail.footer.replyTo': 'Вы можете ответить на это письмо: {company} отвечает вам от имени SeeBuyGet в {country}, и SeeBuyGet читает переписку.',
  'mail.footer.company': 'SeeBuyGet в {country}: {company}.',
  'mail.footer.companyNumber': 'SeeBuyGet в {country}: {company}, регистрационный номер {number}.',
  'mail.support-received.byMail.preheader': 'Мы отвечаем вам по электронной почте в течение одного рабочего дня.',
  'mail.support-received.byMail.lede': 'Мы читаем его и отвечаем на этот адрес в течение одного рабочего дня. Хотите что-то добавить? Ответьте на это письмо, и оно присоединится к вашему сообщению.',
  'mail.support-first.heading': 'Сообщение от SeeBuyGet',
  'mail.support-first.reason': 'Вы получили это письмо, потому что вы работаете с SeeBuyGet.',
  'refuse.support.answerOrPassOn': 'На это сообщение пока никто не ответил: ответьте на него или передайте SeeBuyGet',
  'refuse.support.sayWhyPassedOn': 'Скажите в нескольких словах, почему это для SeeBuyGet',
  'refuse.support.addressNotOn': 'Адреса электронной почты вашей страны пока не включены',
  'refuse.support.weAnswerThisOne': 'SeeBuyGet отвечает на это сообщение. Вы можете прочитать, что написано.',
};
