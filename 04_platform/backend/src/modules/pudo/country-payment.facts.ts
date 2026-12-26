import type { CountryPaymentFacts } from './country-payment.types';

/**
 * MADE BY 05_engineering/payments/build.cjs — never edited here. The research with every source is in 05_engineering/payments/countries,
 * and how far each country is stands on financial-progress.html. A figure staff correct in the console is kept over these.
 */
export const COUNTRY_PAYMENT_FACTS: CountryPaymentFacts[] = [
  {
    country: 'NL',
    example: 6,
    readOn: '2026-12-26',
    ways: [
      {
        id: 'bank-qr',
        name: 'Rabobank payment request (QR)',
        step: 1,
        fixed: 0.17,
        payer: 0,
        from: 'official',
        link: 'https://www.rabobank.nl/bedrijven/betalen/klanten-laten-betalen/rabo-betaalverzoek-zakelijk/qr',
        note: 'Rabobank’s price. A code used again and again is good for two years; another bank has its own price.'
      },
      {
        id: 'mollie-connect',
        name: 'Mollie Connect',
        step: 2,
        fixed: 0.32,
        payer: 0,
        several: true,
        from: 'official',
        link: 'https://www.mollie.com/pricing',
        note: 'The carrier connects its own Mollie account; Mollie works in the whole European Economic Area.'
      },
      {
        id: 'mollie',
        name: 'Mollie',
        step: 3,
        fixed: 0.32,
        payer: 0,
        several: true,
        from: 'official',
        link: 'https://www.mollie.com/pricing',
        note: 'No fee per month. A card costs 1.8% and €0.25.'
      },
      {
        id: 'stripe',
        name: 'Stripe',
        step: 3,
        fixed: 0.29,
        payer: 0,
        several: true,
        from: 'official',
        link: 'https://stripe.com/nl/pricing/local-payment-methods',
        note: 'A payment by Wero costs €0.32.'
      },
      {
        id: 'pay-nl',
        name: 'Pay.nl Professional',
        step: 3,
        fixed: 0.19,
        monthly: 35,
        payer: 0,
        from: 'official',
        link: 'https://www.pay.nl/tarieven',
        note: 'Cheaper than Mollie from 270 payments a month.'
      },
      {
        id: 'pay-nl-business',
        name: 'Pay.nl Business',
        step: 3,
        fixed: 0.17,
        monthly: 89,
        payer: 0,
        from: 'official',
        link: 'https://www.pay.nl/tarieven',
        note: 'Cheaper than Pay.nl Professional from 2,700 payments a month.'
      },
      {
        id: 'cm-com',
        name: 'CM.com',
        step: 3,
        fixed: 0.29,
        payer: 0,
        several: true,
        from: 'official',
        link: 'https://www.cm.com/payments/pricing/',
        note: 'The lowest invoice is €50 a month.'
      }
    ]
  },
  {
    country: 'KE',
    example: 700,
    readOn: '2026-12-26',
    ways: [
      {
        id: 'mpesa-till',
        name: 'M-Pesa Buy Goods till',
        step: 1,
        pct: 0.55,
        freeUpTo: 500,
        most: 200,
        payer: 0,
        from: 'press',
        link: 'https://businessradar.co.ke/mpesa-bank-fees-tracker/',
        note: 'Since 7 August 2026. Two newspapers say the same; Safaricom’s own page still shows an older price.'
      },
      {
        id: 'mpesa-till-daraja',
        name: 'M-Pesa Buy Goods till + Daraja',
        step: 2,
        pct: 0.55,
        freeUpTo: 500,
        most: 200,
        payer: 0,
        from: 'press',
        link: 'https://paybillke.com/guides/mpesa-daraja-api-complete-guide-2026',
        note: 'Safaricom’s messages are free; the carrier shares its till’s keys with us.'
      },
      {
        id: 'mpesa-paybill',
        name: 'M-Pesa PayBill + Daraja',
        step: 3,
        from: 'not_found',
        link: 'https://paybillke.com/guides/mpesa-paybill-charges-business-2026',
        note: 'About KES 5 on KES 500 and KES 20 on KES 2,500; when the PayBill is opened, its owner chooses who pays that.'
      },
      {
        id: 'paystack-ke',
        name: 'Paystack',
        step: 3,
        pct: 1.5,
        payer: 0,
        several: true,
        from: 'official',
        link: 'https://paystack.com/ke/pricing',
        note: 'M-Pesa and bank transfers; the money reaches the account in two days.'
      },
      {
        id: 'pawapay-ke',
        name: 'pawaPay',
        step: 3,
        several: true,
        from: 'not_found',
        link: 'https://pawapay.io/plans',
        note: '1% and Safaricom’s own fee; M-Pesa in Kenya only on request. One connection for many African countries.'
      }
    ]
  },
  {
    country: 'UG',
    example: 20000,
    readOn: '2026-12-26',
    ways: [
      {
        id: 'mtn-code',
        name: 'MTN MoMo merchant code',
        step: 1,
        pct: 0,
        payer: 500,
        from: 'official',
        link: 'https://mtn.co.ug/momo/merchant/',
        note: 'Six digits; the sender dials *165*3#. A larger, registered business may pay up to 2.5% instead.'
      },
      {
        id: 'airtel-code',
        name: 'Airtel Money merchant',
        step: 1,
        from: 'not_found',
        note: 'Airtel’s price for merchants is not on its pages.'
      },
      {
        id: 'mtn-api',
        name: 'MTN MoMo Open API',
        step: 2,
        from: 'not_found',
        link: 'https://momoapi.mtn.com/faqs',
        note: 'MTN’s test environment is open to everybody and free; its price per payment is not on the page.'
      },
      {
        id: 'pawapay-ug',
        name: 'pawaPay',
        step: 3,
        pct: 3,
        several: true,
        from: 'official',
        link: 'https://pawapay.io/fees',
        note: '3% on MTN and 2.5% on Airtel. One connection for many African countries.'
      },
      {
        id: 'yo-ug',
        name: 'Yo! Payments',
        step: 3,
        pct: 3,
        from: 'official',
        link: 'http://paymentsweb.yo.co.ug/pricing/fees/',
        note: 'Uganda only.'
      }
    ]
  },
  {
    country: 'TZ',
    example: 15000,
    readOn: '2026-12-26',
    ways: [
      {
        id: 'tanqr',
        name: 'TANQR (Lipa Namba)',
        step: 1,
        pct: 0,
        from: 'press',
        link: 'https://www.ifc.org/content/dam/ifc/doc/2024/evolution-of-the-mobile-money-payment-market-in-tanzania.pdf',
        note: 'Prices of 2022: nothing for the carrier, up to 2% for the sender. Today’s price list was not found.'
      },
      {
        id: 'clickpesa',
        name: 'ClickPesa',
        step: 2,
        pct: 2,
        from: 'official',
        link: 'https://clickpesa.com/pricing',
        note: 'Reads TANQR and tells when money came. Opening it costs TZS 250,000 once. It has no test environment.'
      },
      {
        id: 'selcom',
        name: 'Selcom',
        step: 2,
        from: 'not_found',
        link: 'https://www.selcom.net/',
        note: 'Reads TANQR; its prices are not on its pages.'
      },
      {
        id: 'pawapay-tz',
        name: 'pawaPay',
        step: 3,
        pct: 2.18,
        several: true,
        from: 'official',
        link: 'https://pawapay.io/fees',
        note: 'The price for Airtel; phone wallets only, no TANQR. On request.'
      }
    ]
  },
  {
    country: 'ET',
    example: 500,
    readOn: '2026-12-26',
    ways: [
      {
        id: 'ethqr',
        name: 'EthQR',
        step: 1,
        from: 'not_found',
        link: 'https://ethswitch.com/wp-content/uploads/2024/12/ETHQR-Brand-Usage-Standard-Identity-Guideline.pdf',
        note: 'One code for all wallets and banks, on the national switch.'
      },
      {
        id: 'telebirr-code',
        name: 'telebirr merchant',
        step: 1,
        from: 'not_found',
        link: 'https://www.ethiotelecom.et/?p=390669',
        note: 'Ethio telecom says a fee applies and names no figure. An unofficial page says 0.8%.'
      },
      {
        id: 'chapa',
        name: 'Chapa',
        step: 2,
        pct: 3,
        from: 'press',
        link: 'https://developer.chapa.co/docs/webhooks',
        note: '3% in the example on its own pages; a newspaper wrote 3.5% in 2024. Pays into a carrier’s own sub-account.'
      },
      {
        id: 'santimpay',
        name: 'SantimPay',
        step: 2,
        from: 'not_found',
        link: 'https://shega.co/post/rising-ethiopian-fintech-startup-santimpay-processes-13-million-br-daily',
        note: 'Listed by the National Bank; its prices are not on its pages.'
      }
    ]
  },
  {
    country: 'ZA',
    example: 80,
    readOn: '2026-12-26',
    ways: [
      {
        id: 'payshap',
        name: 'PayShap',
        step: 1,
        payer: 2,
        from: 'not_found',
        link: 'https://techcentral.co.za/standard-bank-slashes-payshap-fees/275120/',
        note: 'No price for whoever is paid was found. The sender pays R0 to R2, depending on the bank.'
      },
      {
        id: 'zapper',
        name: 'Zapper',
        step: 1,
        pct: 2.9,
        payer: 0,
        from: 'official',
        link: 'https://www.zapper.com/pricing',
        note: 'Without VAT. With R220 a month: 2.5%.'
      },
      {
        id: 'snapscan',
        name: 'SnapScan',
        step: 1,
        pct: 3.5,
        fixed: 2,
        payer: 0,
        from: 'press',
        link: 'https://payfast.io/fees',
        note: 'Read in a search result; the page itself could not be opened.'
      },
      {
        id: 'ozow',
        name: 'Ozow',
        step: 2,
        pct: 1.5,
        least: 1,
        payer: 0,
        from: 'official',
        link: 'https://ozow.com/pricing',
        note: 'Tells when money came. New accounts again from 5 January 2027.'
      },
      {
        id: 'paystack-za',
        name: 'Paystack (Capitec Pay)',
        step: 3,
        pct: 2,
        payer: 0,
        several: true,
        from: 'official',
        link: 'https://paystack.com/za/pricing',
        note: 'A card costs 2.9% and R1, without VAT.'
      }
    ]
  },
  {
    country: 'IN',
    example: 300,
    readOn: '2026-12-26',
    ways: [
      {
        id: 'upi',
        name: 'UPI',
        step: 1,
        pct: 0,
        payer: 0,
        from: 'press',
        link: 'https://www.cashfree.com/blog/upi-charges-new-mdr-rules/',
        note: 'Straight into its bank account. Every payment app in India reads it.'
      },
      {
        id: 'cashfree',
        name: 'Cashfree',
        step: 2,
        pct: 0,
        payer: 0,
        from: 'official',
        link: 'https://www.cashfree.com/payment-gateway-charges/',
        note: 'Nothing on UPI today. Splitting a payment over several accounts costs 0.25% at most, plus 18% tax on the fee.'
      },
      {
        id: 'razorpay-qr',
        name: 'Razorpay QR',
        step: 2,
        pct: 1.17,
        payer: 0,
        from: 'official',
        link: 'https://razorpay.com/pricing',
        note: '0.99% and 18% tax on the fee. An open test environment.'
      }
    ]
  },
  {
    country: 'RU',
    example: 400,
    readOn: '2026-12-26',
    lawyerFirst: true,
    ways: [
      {
        id: 'sbp',
        name: 'SBP',
        step: 1,
        pct: 0.7,
        payer: 0,
        from: 'press',
        link: 'https://kommersant.ru/doc/8954302',
        note: 'For information only: since 25 January 2026 a company in the European Union may not connect to SBP or Mir (Regulation 833/2014, art. 5ac).'
      }
    ]
  },
  {
    country: 'BY',
    example: 0,
    lawyerFirst: true,
    ways: []
  },
  {
    country: 'IR',
    example: 0,
    lawyerFirst: true,
    ways: []
  },
  {
    country: 'KP',
    example: 0,
    lawyerFirst: true,
    ways: []
  }
];
