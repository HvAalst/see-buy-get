import type { EN_COUNTER_PAY } from '../en/counter-pay';

/** 2026-12-27 — ../en/counter-pay.ts says what these are for. */
export const SW_COUNTER_PAY: Record<keyof typeof EN_COUNTER_PAY, string> = {
  'refuse.counterPay.notHere': 'Bado hakuna anayeweza kulipa kwa simu au msimbo wa QR katika {shopName}',
  'refuse.counterPay.nothingToPay': 'Hakuna cha kulipa hapa kwa ajili ya {parcelId}',
  'refuse.counterPay.used': 'Malipo haya tayari yametumika kwa {parcelId}, kwa hiyo hayarudishwi hapa. Tengua kifurushi kwanza, wakati bado inawezekana.',
  'refuse.counterPay.givenBack': 'Malipo haya yalirudishwa: omba mapya',
  'refuse.counterPay.notPaid': 'Malipo haya hayakufanyika, kwa hiyo hakuna cha kurudisha',
  'refuse.counterPay.cashOffHere': '{shopName} haipokei pesa taslimu: malipo hufanyika kwanza, kwa simu au msimbo wa QR',
  'refuse.counterPay.carrierNoCash': 'Hapa hakupokelewi pesa taslimu kwa ajili ya {carrier}: mtumaji humlipa {carrier} moja kwa moja, nawe unaandika kumbukumbu ya malipo',
  'scanNote.dropOffPaidCounter': 'kimeletwa na mtu · kimelipwa kaunta kwa simu au msimbo wa QR',
};
