import type { EN_COUNTER_PAY } from '../en/counter-pay';

/** 2026-12-27 — ../en/counter-pay.ts says what these are for. */
export const BG_COUNTER_PAY: Record<keyof typeof EN_COUNTER_PAY, string> = {
  'refuse.counterPay.notHere': 'В {shopName} още никой не може да плаща с телефон или QR код',
  'refuse.counterPay.nothingToPay': 'За {parcelId} тук няма нищо за плащане',
  'refuse.counterPay.used': 'Това плащане вече е използвано за {parcelId} и не се връща тук. Първо отменете пратката, докато това още е възможно.',
  'refuse.counterPay.givenBack': 'Това плащане е върнато: поискайте ново',
  'refuse.counterPay.notPaid': 'Това плащане не е направено, така че няма какво да се върне',
  'refuse.counterPay.cashOffHere': '{shopName} не приема пари в брой: първо се плаща с телефон или QR код',
  'refuse.counterPay.carrierNoCash': 'Тук не се приемат пари в брой за {carrier}: подателят плаща направо на {carrier}, а Вие въвеждате номера на плащането',
  'scanNote.dropOffPaidCounter': 'оставена от лице · платена на гишето с телефон или QR код',
};
