import type { EN_COUNTER_PAY } from '../en/counter-pay';

/** 2026-12-27 — ../en/counter-pay.ts says what these are for. */
export const AR_COUNTER_PAY: Record<keyof typeof EN_COUNTER_PAY, string> = {
  'refuse.counterPay.notHere': 'لا يمكن لأحد الدفع بالهاتف أو برمز QR في {shopName} بعد',
  'refuse.counterPay.nothingToPay': 'لا يوجد ما يُدفع هنا عن {parcelId}',
  'refuse.counterPay.used': 'استُخدمت هذه الدفعة بالفعل للطرد {parcelId}، لذلك لا تُعاد هنا. تراجع عن الطرد أولًا ما دام ذلك ممكنًا.',
  'refuse.counterPay.givenBack': 'أُعيدت هذه الدفعة: اطلب دفعة جديدة',
  'refuse.counterPay.notPaid': 'لم تتم هذه الدفعة، لذلك لا يوجد ما يُعاد',
  'refuse.counterPay.cashOffHere': 'لا يقبل {shopName} النقد: يتم الدفع أولًا بالهاتف أو برمز QR',
  'refuse.counterPay.carrierNoCash': 'لا يُقبل النقد هنا لصالح {carrier}: يدفع المرسِل إلى {carrier} مباشرة، وتكتب أنت مرجع الدفعة',
  'scanNote.dropOffPaidCounter': 'تسليم طرد بين الأفراد في المحل · دُفع عند الكاونتر بالهاتف أو برمز QR',
};
