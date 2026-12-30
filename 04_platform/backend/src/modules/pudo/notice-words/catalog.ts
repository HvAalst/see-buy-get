/*
 * 2026-11-26 — THE NOTICE CATALOGUE: every phrase a notice is said in (say.ts), English and each language beside it, one file
 * for each part of the system in each language. A phrase is in every language in the same commit (notice-words.spec.ts).
 */
import { PL_AREAS } from './pl';
import { RU_AREAS } from './ru';
import { EN_BELL } from './en/bell';
import { EN_DISPATCHER_A } from './en/dispatcher-a';
import { EN_DISPATCHER_B } from './en/dispatcher-b';
import { EN_SERVICES_A } from './en/services-a';
import { EN_SERVICES_B } from './en/services-b';
import { EN_SERVICES_C } from './en/services-c';
import { EN_SERVICES_D } from './en/services-d';
import { EN_SAFETY } from './en/safety';
import { EN_DETAILS } from './en/details';
import { EN_MAIL_ACCOUNT } from './en/mail-account';
import { EN_MAIL_STAFF } from './en/mail-staff';
import { EN_MAIL_COMPANIES } from './en/mail-companies';
import { EN_MAIL_GOODS } from './en/mail-goods';
import { EN_REFUSALS_PERSONS } from './en/refusals-persons';
import { EN_REFUSALS_IDENTITY } from './en/refusals-identity';
import { EN_REFUSALS_PAYOUTS } from './en/refusals-payouts';
import { EN_REFUSALS_ACCOUNTS } from './en/refusals-accounts';
import { EN_REFUSALS_PAYMENTS } from './en/refusals-payments';
import { EN_CODES } from './en/codes';
import { EN_FORM } from './en/form';
import { EN_REFUSALS_DISPATCH } from './en/refusals-dispatch';
import { EN_REFUSALS_PARCELS } from './en/refusals-parcels';
import { EN_REFUSALS_PEOPLE } from './en/refusals-people';
import { EN_REFUSALS_CONTROLLER } from './en/refusals-controller';
import { EN_REFUSALS_HUBS } from './en/refusals-hubs';
import { EN_REFUSALS_IMPORTS } from './en/refusals-imports';
import { EN_REFUSALS_EXPORTS } from './en/refusals-exports';
import { EN_REFUSALS_LOADS } from './en/refusals-loads';
import { EN_REFUSALS_CHECKS } from './en/refusals-checks';
import { EN_REFUSALS_DEPARTURES } from './en/refusals-departures';
import { EN_REFUSALS_VEHICLES } from './en/refusals-vehicles';
import { EN_REFUSALS_BUSINESS } from './en/refusals-business';
import { EN_BOARD } from './en/board';
import { EN_REFUSALS_CARRIERS } from './en/refusals-carriers';
import { EN_REFUSALS_COUNTERS } from './en/refusals-counters';
import { EN_REFUSALS_STORES } from './en/refusals-stores';
import { EN_REFUSALS_COMPANIES } from './en/refusals-companies';
import { EN_REFUSALS_MACHINE } from './en/refusals-machine';
import { EN_VALUES_CARRIERS } from './en/values-carriers';
import { EN_VALUES_COUNTERS } from './en/values-counters';
import { EN_VALUES_TRADE } from './en/values-trade';
import { EN_VALUES_STORES } from './en/values-stores';
import { EN_VALUES_MORE } from './en/values-more';
import { EN_LINES } from './en/lines';
import { EN_CARRIERS_SELL } from './en/carriers-sell';
import { EN_CLEARING_JOBS } from './en/clearing-jobs';
import { EN_CARRIER_INVITES } from './en/carrier-invites';
import { EN_CASE_REACH } from './en/case-reach';
import { EN_PARTNER_CONTACT } from './en/partner-contact';
import { EN_LEGAL } from './en/legal';
import { EN_SALE } from './en/sale';
import { EN_PARTNER_BANK } from './en/partner-bank';
import { EN_PARTNER_MAIL } from './en/partner-mail';
import { EN_PARTNERS } from './en/partners';
import { EN_PAY_WAYS } from './en/pay-ways';
import { EN_COUNTER_PAY } from './en/counter-pay';
import { EN_SITE_STOP } from './en/site-stop';
import { EN_STAFF_ORDERS } from './en/staff-orders';
import { EN_BUYER_RETURNS } from './en/buyer-returns';
import { EN_SHOP_HOURS } from './en/shop-hours';
import { EN_CLOSED_BOX } from './en/closed-box';
import { EN_LEFT_ABOARD } from './en/left-aboard';
import { EN_SHIFT_BREAKS } from './en/shift-breaks';
import { EN_NOTE_BOXES } from './en/note-boxes';
import { EN_SHIFT_EXPORT } from './en/shift-export';
import { EN_FIGURES } from './en/figures';
import { EN_RATING_REVIEW } from './en/rating-review';
import { EN_EXCHANGE_RATES } from './en/exchange-rates';
import { EN_ASK } from './en/ask';
import { SW_BELL } from './sw/bell';
import { SW_DISPATCHER_A } from './sw/dispatcher-a';
import { SW_DISPATCHER_B } from './sw/dispatcher-b';
import { SW_SERVICES_A } from './sw/services-a';
import { SW_SERVICES_B } from './sw/services-b';
import { SW_SERVICES_C } from './sw/services-c';
import { SW_SERVICES_D } from './sw/services-d';
import { SW_SAFETY } from './sw/safety';
import { SW_DETAILS } from './sw/details';
import { SW_MAIL_ACCOUNT } from './sw/mail-account';
import { SW_MAIL_STAFF } from './sw/mail-staff';
import { SW_MAIL_COMPANIES } from './sw/mail-companies';
import { SW_MAIL_GOODS } from './sw/mail-goods';
import { SW_REFUSALS_PERSONS } from './sw/refusals-persons';
import { SW_REFUSALS_IDENTITY } from './sw/refusals-identity';
import { SW_REFUSALS_PAYOUTS } from './sw/refusals-payouts';
import { SW_REFUSALS_ACCOUNTS } from './sw/refusals-accounts';
import { SW_REFUSALS_PAYMENTS } from './sw/refusals-payments';
import { SW_CODES } from './sw/codes';
import { SW_FORM } from './sw/form';
import { SW_REFUSALS_DISPATCH } from './sw/refusals-dispatch';
import { SW_REFUSALS_PARCELS } from './sw/refusals-parcels';
import { SW_REFUSALS_PEOPLE } from './sw/refusals-people';
import { SW_REFUSALS_CONTROLLER } from './sw/refusals-controller';
import { SW_REFUSALS_HUBS } from './sw/refusals-hubs';
import { SW_REFUSALS_IMPORTS } from './sw/refusals-imports';
import { SW_REFUSALS_EXPORTS } from './sw/refusals-exports';
import { SW_REFUSALS_LOADS } from './sw/refusals-loads';
import { SW_REFUSALS_CHECKS } from './sw/refusals-checks';
import { SW_REFUSALS_DEPARTURES } from './sw/refusals-departures';
import { SW_REFUSALS_VEHICLES } from './sw/refusals-vehicles';
import { SW_REFUSALS_BUSINESS } from './sw/refusals-business';
import { SW_BOARD } from './sw/board';
import { SW_REFUSALS_CARRIERS } from './sw/refusals-carriers';
import { SW_REFUSALS_COUNTERS } from './sw/refusals-counters';
import { SW_REFUSALS_STORES } from './sw/refusals-stores';
import { SW_REFUSALS_COMPANIES } from './sw/refusals-companies';
import { SW_REFUSALS_MACHINE } from './sw/refusals-machine';
import { SW_VALUES_CARRIERS } from './sw/values-carriers';
import { SW_VALUES_COUNTERS } from './sw/values-counters';
import { SW_VALUES_TRADE } from './sw/values-trade';
import { SW_VALUES_STORES } from './sw/values-stores';
import { SW_VALUES_MORE } from './sw/values-more';
import { SW_LINES } from './sw/lines';
import { SW_CARRIERS_SELL } from './sw/carriers-sell';
import { SW_CLEARING_JOBS } from './sw/clearing-jobs';
import { SW_CARRIER_INVITES } from './sw/carrier-invites';
import { SW_CASE_REACH } from './sw/case-reach';
import { SW_PARTNER_CONTACT } from './sw/partner-contact';
import { SW_LEGAL } from './sw/legal';
import { SW_SALE } from './sw/sale';
import { SW_PARTNER_BANK } from './sw/partner-bank';
import { SW_PARTNER_MAIL } from './sw/partner-mail';
import { SW_PARTNERS } from './sw/partners';
import { SW_PAY_WAYS } from './sw/pay-ways';
import { SW_COUNTER_PAY } from './sw/counter-pay';
import { SW_SITE_STOP } from './sw/site-stop';
import { SW_STAFF_ORDERS } from './sw/staff-orders';
import { SW_BUYER_RETURNS } from './sw/buyer-returns';
import { SW_SHOP_HOURS } from './sw/shop-hours';
import { SW_CLOSED_BOX } from './sw/closed-box';
import { SW_LEFT_ABOARD } from './sw/left-aboard';
import { SW_SHIFT_BREAKS } from './sw/shift-breaks';
import { SW_NOTE_BOXES } from './sw/note-boxes';
import { SW_SHIFT_EXPORT } from './sw/shift-export';
import { SW_FIGURES } from './sw/figures';
import { SW_RATING_REVIEW } from './sw/rating-review';
import { SW_EXCHANGE_RATES } from './sw/exchange-rates';
import { SW_ASK } from './sw/ask';
import { NL_BELL } from './nl/bell';
import { NL_DISPATCHER_A } from './nl/dispatcher-a';
import { NL_DISPATCHER_B } from './nl/dispatcher-b';
import { NL_SERVICES_A } from './nl/services-a';
import { NL_SERVICES_B } from './nl/services-b';
import { NL_SERVICES_C } from './nl/services-c';
import { NL_SERVICES_D } from './nl/services-d';
import { NL_SAFETY } from './nl/safety';
import { NL_DETAILS } from './nl/details';
import { NL_MAIL_ACCOUNT } from './nl/mail-account';
import { NL_MAIL_STAFF } from './nl/mail-staff';
import { NL_MAIL_COMPANIES } from './nl/mail-companies';
import { NL_MAIL_GOODS } from './nl/mail-goods';
import { NL_REFUSALS_PERSONS } from './nl/refusals-persons';
import { NL_REFUSALS_IDENTITY } from './nl/refusals-identity';
import { NL_REFUSALS_PAYOUTS } from './nl/refusals-payouts';
import { NL_REFUSALS_ACCOUNTS } from './nl/refusals-accounts';
import { NL_REFUSALS_PAYMENTS } from './nl/refusals-payments';
import { NL_CODES } from './nl/codes';
import { NL_FORM } from './nl/form';
import { NL_REFUSALS_DISPATCH } from './nl/refusals-dispatch';
import { NL_REFUSALS_PARCELS } from './nl/refusals-parcels';
import { NL_REFUSALS_PEOPLE } from './nl/refusals-people';
import { NL_REFUSALS_CONTROLLER } from './nl/refusals-controller';
import { NL_REFUSALS_HUBS } from './nl/refusals-hubs';
import { NL_REFUSALS_IMPORTS } from './nl/refusals-imports';
import { NL_REFUSALS_EXPORTS } from './nl/refusals-exports';
import { NL_REFUSALS_LOADS } from './nl/refusals-loads';
import { NL_REFUSALS_CHECKS } from './nl/refusals-checks';
import { NL_REFUSALS_DEPARTURES } from './nl/refusals-departures';
import { NL_REFUSALS_VEHICLES } from './nl/refusals-vehicles';
import { NL_REFUSALS_BUSINESS } from './nl/refusals-business';
import { NL_BOARD } from './nl/board';
import { NL_REFUSALS_CARRIERS } from './nl/refusals-carriers';
import { NL_REFUSALS_COUNTERS } from './nl/refusals-counters';
import { NL_REFUSALS_STORES } from './nl/refusals-stores';
import { NL_REFUSALS_COMPANIES } from './nl/refusals-companies';
import { NL_REFUSALS_MACHINE } from './nl/refusals-machine';
import { NL_VALUES_CARRIERS } from './nl/values-carriers';
import { NL_VALUES_COUNTERS } from './nl/values-counters';
import { NL_VALUES_TRADE } from './nl/values-trade';
import { NL_VALUES_STORES } from './nl/values-stores';
import { NL_VALUES_MORE } from './nl/values-more';
import { NL_LINES } from './nl/lines';
import { NL_CARRIERS_SELL } from './nl/carriers-sell';
import { NL_CLEARING_JOBS } from './nl/clearing-jobs';
import { NL_CARRIER_INVITES } from './nl/carrier-invites';
import { NL_CASE_REACH } from './nl/case-reach';
import { NL_PARTNER_CONTACT } from './nl/partner-contact';
import { NL_LEGAL } from './nl/legal';
import { NL_SALE } from './nl/sale';
import { NL_PARTNER_BANK } from './nl/partner-bank';
import { NL_PARTNER_MAIL } from './nl/partner-mail';
import { NL_PARTNERS } from './nl/partners';
import { NL_PAY_WAYS } from './nl/pay-ways';
import { NL_COUNTER_PAY } from './nl/counter-pay';
import { NL_SITE_STOP } from './nl/site-stop';
import { NL_STAFF_ORDERS } from './nl/staff-orders';
import { NL_BUYER_RETURNS } from './nl/buyer-returns';
import { NL_SHOP_HOURS } from './nl/shop-hours';
import { NL_CLOSED_BOX } from './nl/closed-box';
import { NL_LEFT_ABOARD } from './nl/left-aboard';
import { NL_SHIFT_BREAKS } from './nl/shift-breaks';
import { NL_NOTE_BOXES } from './nl/note-boxes';
import { NL_SHIFT_EXPORT } from './nl/shift-export';
import { NL_FIGURES } from './nl/figures';
import { NL_RATING_REVIEW } from './nl/rating-review';
import { NL_EXCHANGE_RATES } from './nl/exchange-rates';
import { NL_ASK } from './nl/ask';
import { AM_BELL } from './am/bell';
import { AM_DISPATCHER_A } from './am/dispatcher-a';
import { AM_DISPATCHER_B } from './am/dispatcher-b';
import { AM_SERVICES_A } from './am/services-a';
import { AM_SERVICES_B } from './am/services-b';
import { AM_SERVICES_C } from './am/services-c';
import { AM_SERVICES_D } from './am/services-d';
import { AM_SAFETY } from './am/safety';
import { AM_DETAILS } from './am/details';
import { AM_MAIL_ACCOUNT } from './am/mail-account';
import { AM_MAIL_STAFF } from './am/mail-staff';
import { AM_MAIL_COMPANIES } from './am/mail-companies';
import { AM_MAIL_GOODS } from './am/mail-goods';
import { AM_REFUSALS_PERSONS } from './am/refusals-persons';
import { AM_REFUSALS_IDENTITY } from './am/refusals-identity';
import { AM_REFUSALS_PAYOUTS } from './am/refusals-payouts';
import { AM_REFUSALS_ACCOUNTS } from './am/refusals-accounts';
import { AM_REFUSALS_PAYMENTS } from './am/refusals-payments';
import { AM_CODES } from './am/codes';
import { AM_FORM } from './am/form';
import { AM_REFUSALS_DISPATCH } from './am/refusals-dispatch';
import { AM_REFUSALS_PARCELS } from './am/refusals-parcels';
import { AM_REFUSALS_PEOPLE } from './am/refusals-people';
import { AM_REFUSALS_CONTROLLER } from './am/refusals-controller';
import { AM_REFUSALS_HUBS } from './am/refusals-hubs';
import { AM_REFUSALS_IMPORTS } from './am/refusals-imports';
import { AM_REFUSALS_EXPORTS } from './am/refusals-exports';
import { AM_REFUSALS_LOADS } from './am/refusals-loads';
import { AM_REFUSALS_CHECKS } from './am/refusals-checks';
import { AM_REFUSALS_DEPARTURES } from './am/refusals-departures';
import { AM_REFUSALS_VEHICLES } from './am/refusals-vehicles';
import { AM_REFUSALS_BUSINESS } from './am/refusals-business';
import { AM_BOARD } from './am/board';
import { AM_REFUSALS_CARRIERS } from './am/refusals-carriers';
import { AM_REFUSALS_COUNTERS } from './am/refusals-counters';
import { AM_REFUSALS_STORES } from './am/refusals-stores';
import { AM_REFUSALS_COMPANIES } from './am/refusals-companies';
import { AM_REFUSALS_MACHINE } from './am/refusals-machine';
import { AM_VALUES_CARRIERS } from './am/values-carriers';
import { AM_VALUES_COUNTERS } from './am/values-counters';
import { AM_VALUES_TRADE } from './am/values-trade';
import { AM_VALUES_STORES } from './am/values-stores';
import { AM_VALUES_MORE } from './am/values-more';
import { AM_LINES } from './am/lines';
import { AM_CARRIERS_SELL } from './am/carriers-sell';
import { AM_CLEARING_JOBS } from './am/clearing-jobs';
import { AM_CARRIER_INVITES } from './am/carrier-invites';
import { AM_CASE_REACH } from './am/case-reach';
import { AM_PARTNER_CONTACT } from './am/partner-contact';
import { AM_LEGAL } from './am/legal';
import { AM_SALE } from './am/sale';
import { AM_PARTNER_BANK } from './am/partner-bank';
import { AM_PARTNER_MAIL } from './am/partner-mail';
import { AM_PARTNERS } from './am/partners';
import { AM_PAY_WAYS } from './am/pay-ways';
import { AM_COUNTER_PAY } from './am/counter-pay';
import { AM_SITE_STOP } from './am/site-stop';
import { AM_STAFF_ORDERS } from './am/staff-orders';
import { AM_BUYER_RETURNS } from './am/buyer-returns';
import { AM_SHOP_HOURS } from './am/shop-hours';
import { AM_CLOSED_BOX } from './am/closed-box';
import { AM_LEFT_ABOARD } from './am/left-aboard';
import { AM_SHIFT_BREAKS } from './am/shift-breaks';
import { AM_NOTE_BOXES } from './am/note-boxes';
import { AM_SHIFT_EXPORT } from './am/shift-export';
import { AM_FIGURES } from './am/figures';
import { AM_RATING_REVIEW } from './am/rating-review';
import { AM_EXCHANGE_RATES } from './am/exchange-rates';
import { AM_ASK } from './am/ask';
import { BG_BELL } from './bg/bell';
import { BG_DISPATCHER_A } from './bg/dispatcher-a';
import { BG_DISPATCHER_B } from './bg/dispatcher-b';
import { BG_SERVICES_A } from './bg/services-a';
import { BG_SERVICES_B } from './bg/services-b';
import { BG_SERVICES_C } from './bg/services-c';
import { BG_SERVICES_D } from './bg/services-d';
import { BG_SAFETY } from './bg/safety';
import { BG_DETAILS } from './bg/details';
import { BG_MAIL_ACCOUNT } from './bg/mail-account';
import { BG_MAIL_STAFF } from './bg/mail-staff';
import { BG_MAIL_COMPANIES } from './bg/mail-companies';
import { BG_MAIL_GOODS } from './bg/mail-goods';
import { BG_REFUSALS_PERSONS } from './bg/refusals-persons';
import { BG_REFUSALS_IDENTITY } from './bg/refusals-identity';
import { BG_REFUSALS_PAYOUTS } from './bg/refusals-payouts';
import { BG_REFUSALS_ACCOUNTS } from './bg/refusals-accounts';
import { BG_REFUSALS_PAYMENTS } from './bg/refusals-payments';
import { BG_CODES } from './bg/codes';
import { BG_FORM } from './bg/form';
import { BG_REFUSALS_DISPATCH } from './bg/refusals-dispatch';
import { BG_REFUSALS_PARCELS } from './bg/refusals-parcels';
import { BG_REFUSALS_PEOPLE } from './bg/refusals-people';
import { BG_REFUSALS_CONTROLLER } from './bg/refusals-controller';
import { BG_REFUSALS_HUBS } from './bg/refusals-hubs';
import { BG_REFUSALS_IMPORTS } from './bg/refusals-imports';
import { BG_REFUSALS_EXPORTS } from './bg/refusals-exports';
import { BG_REFUSALS_LOADS } from './bg/refusals-loads';
import { BG_REFUSALS_CHECKS } from './bg/refusals-checks';
import { BG_REFUSALS_DEPARTURES } from './bg/refusals-departures';
import { BG_REFUSALS_VEHICLES } from './bg/refusals-vehicles';
import { BG_REFUSALS_BUSINESS } from './bg/refusals-business';
import { BG_BOARD } from './bg/board';
import { BG_REFUSALS_CARRIERS } from './bg/refusals-carriers';
import { BG_REFUSALS_COUNTERS } from './bg/refusals-counters';
import { BG_REFUSALS_STORES } from './bg/refusals-stores';
import { BG_REFUSALS_COMPANIES } from './bg/refusals-companies';
import { BG_REFUSALS_MACHINE } from './bg/refusals-machine';
import { BG_VALUES_CARRIERS } from './bg/values-carriers';
import { BG_VALUES_COUNTERS } from './bg/values-counters';
import { BG_VALUES_TRADE } from './bg/values-trade';
import { BG_VALUES_STORES } from './bg/values-stores';
import { BG_VALUES_MORE } from './bg/values-more';
import { BG_LINES } from './bg/lines';
import { BG_CARRIERS_SELL } from './bg/carriers-sell';
import { BG_CLEARING_JOBS } from './bg/clearing-jobs';
import { BG_CARRIER_INVITES } from './bg/carrier-invites';
import { BG_CASE_REACH } from './bg/case-reach';
import { BG_PARTNER_CONTACT } from './bg/partner-contact';
import { BG_LEGAL } from './bg/legal';
import { BG_SALE } from './bg/sale';
import { BG_PARTNER_BANK } from './bg/partner-bank';
import { BG_PARTNER_MAIL } from './bg/partner-mail';
import { BG_PARTNERS } from './bg/partners';
import { BG_PAY_WAYS } from './bg/pay-ways';
import { BG_COUNTER_PAY } from './bg/counter-pay';
import { BG_SITE_STOP } from './bg/site-stop';
import { BG_STAFF_ORDERS } from './bg/staff-orders';
import { BG_BUYER_RETURNS } from './bg/buyer-returns';
import { BG_SHOP_HOURS } from './bg/shop-hours';
import { BG_CLOSED_BOX } from './bg/closed-box';
import { BG_LEFT_ABOARD } from './bg/left-aboard';
import { BG_SHIFT_BREAKS } from './bg/shift-breaks';
import { BG_NOTE_BOXES } from './bg/note-boxes';
import { BG_SHIFT_EXPORT } from './bg/shift-export';
import { BG_FIGURES } from './bg/figures';
import { BG_RATING_REVIEW } from './bg/rating-review';
import { BG_EXCHANGE_RATES } from './bg/exchange-rates';
import { BG_ASK } from './bg/ask';
import { FR_BELL } from './fr/bell';
import { FR_DISPATCHER_A } from './fr/dispatcher-a';
import { FR_DISPATCHER_B } from './fr/dispatcher-b';
import { FR_SERVICES_A } from './fr/services-a';
import { FR_SERVICES_B } from './fr/services-b';
import { FR_SERVICES_C } from './fr/services-c';
import { FR_SERVICES_D } from './fr/services-d';
import { FR_SAFETY } from './fr/safety';
import { FR_DETAILS } from './fr/details';
import { FR_MAIL_ACCOUNT } from './fr/mail-account';
import { FR_MAIL_STAFF } from './fr/mail-staff';
import { FR_MAIL_COMPANIES } from './fr/mail-companies';
import { FR_MAIL_GOODS } from './fr/mail-goods';
import { FR_REFUSALS_PERSONS } from './fr/refusals-persons';
import { FR_REFUSALS_IDENTITY } from './fr/refusals-identity';
import { FR_REFUSALS_PAYOUTS } from './fr/refusals-payouts';
import { FR_REFUSALS_ACCOUNTS } from './fr/refusals-accounts';
import { FR_REFUSALS_PAYMENTS } from './fr/refusals-payments';
import { FR_CODES } from './fr/codes';
import { FR_FORM } from './fr/form';
import { FR_REFUSALS_DISPATCH } from './fr/refusals-dispatch';
import { FR_REFUSALS_PARCELS } from './fr/refusals-parcels';
import { FR_REFUSALS_PEOPLE } from './fr/refusals-people';
import { FR_REFUSALS_CONTROLLER } from './fr/refusals-controller';
import { FR_REFUSALS_HUBS } from './fr/refusals-hubs';
import { FR_REFUSALS_IMPORTS } from './fr/refusals-imports';
import { FR_REFUSALS_EXPORTS } from './fr/refusals-exports';
import { FR_REFUSALS_LOADS } from './fr/refusals-loads';
import { FR_REFUSALS_CHECKS } from './fr/refusals-checks';
import { FR_REFUSALS_DEPARTURES } from './fr/refusals-departures';
import { FR_REFUSALS_VEHICLES } from './fr/refusals-vehicles';
import { FR_REFUSALS_BUSINESS } from './fr/refusals-business';
import { FR_BOARD } from './fr/board';
import { FR_REFUSALS_CARRIERS } from './fr/refusals-carriers';
import { FR_REFUSALS_COUNTERS } from './fr/refusals-counters';
import { FR_REFUSALS_STORES } from './fr/refusals-stores';
import { FR_REFUSALS_COMPANIES } from './fr/refusals-companies';
import { FR_REFUSALS_MACHINE } from './fr/refusals-machine';
import { FR_VALUES_CARRIERS } from './fr/values-carriers';
import { FR_VALUES_COUNTERS } from './fr/values-counters';
import { FR_VALUES_TRADE } from './fr/values-trade';
import { FR_VALUES_STORES } from './fr/values-stores';
import { FR_VALUES_MORE } from './fr/values-more';
import { FR_LINES } from './fr/lines';
import { FR_CARRIERS_SELL } from './fr/carriers-sell';
import { FR_CLEARING_JOBS } from './fr/clearing-jobs';
import { FR_CARRIER_INVITES } from './fr/carrier-invites';
import { FR_CASE_REACH } from './fr/case-reach';
import { FR_PARTNER_CONTACT } from './fr/partner-contact';
import { FR_LEGAL } from './fr/legal';
import { FR_SALE } from './fr/sale';
import { FR_PARTNER_BANK } from './fr/partner-bank';
import { FR_PARTNER_MAIL } from './fr/partner-mail';
import { FR_PARTNERS } from './fr/partners';
import { FR_PAY_WAYS } from './fr/pay-ways';
import { FR_COUNTER_PAY } from './fr/counter-pay';
import { FR_SITE_STOP } from './fr/site-stop';
import { FR_STAFF_ORDERS } from './fr/staff-orders';
import { FR_BUYER_RETURNS } from './fr/buyer-returns';
import { FR_SHOP_HOURS } from './fr/shop-hours';
import { FR_CLOSED_BOX } from './fr/closed-box';
import { FR_LEFT_ABOARD } from './fr/left-aboard';
import { FR_SHIFT_BREAKS } from './fr/shift-breaks';
import { FR_NOTE_BOXES } from './fr/note-boxes';
import { FR_SHIFT_EXPORT } from './fr/shift-export';
import { FR_FIGURES } from './fr/figures';
import { FR_RATING_REVIEW } from './fr/rating-review';
import { FR_EXCHANGE_RATES } from './fr/exchange-rates';
import { FR_ASK } from './fr/ask';
import { AR_BELL } from './ar/bell';
import { AR_DISPATCHER_A } from './ar/dispatcher-a';
import { AR_DISPATCHER_B } from './ar/dispatcher-b';
import { AR_SERVICES_A } from './ar/services-a';
import { AR_SERVICES_B } from './ar/services-b';
import { AR_SERVICES_C } from './ar/services-c';
import { AR_SERVICES_D } from './ar/services-d';
import { AR_SAFETY } from './ar/safety';
import { AR_DETAILS } from './ar/details';
import { AR_MAIL_ACCOUNT } from './ar/mail-account';
import { AR_MAIL_STAFF } from './ar/mail-staff';
import { AR_MAIL_COMPANIES } from './ar/mail-companies';
import { AR_MAIL_GOODS } from './ar/mail-goods';
import { AR_REFUSALS_PERSONS } from './ar/refusals-persons';
import { AR_REFUSALS_IDENTITY } from './ar/refusals-identity';
import { AR_REFUSALS_PAYOUTS } from './ar/refusals-payouts';
import { AR_REFUSALS_ACCOUNTS } from './ar/refusals-accounts';
import { AR_REFUSALS_PAYMENTS } from './ar/refusals-payments';
import { AR_CODES } from './ar/codes';
import { AR_FORM } from './ar/form';
import { AR_REFUSALS_DISPATCH } from './ar/refusals-dispatch';
import { AR_REFUSALS_PARCELS } from './ar/refusals-parcels';
import { AR_REFUSALS_PEOPLE } from './ar/refusals-people';
import { AR_REFUSALS_CONTROLLER } from './ar/refusals-controller';
import { AR_REFUSALS_HUBS } from './ar/refusals-hubs';
import { AR_REFUSALS_IMPORTS } from './ar/refusals-imports';
import { AR_REFUSALS_EXPORTS } from './ar/refusals-exports';
import { AR_REFUSALS_LOADS } from './ar/refusals-loads';
import { AR_REFUSALS_CHECKS } from './ar/refusals-checks';
import { AR_REFUSALS_DEPARTURES } from './ar/refusals-departures';
import { AR_REFUSALS_VEHICLES } from './ar/refusals-vehicles';
import { AR_REFUSALS_BUSINESS } from './ar/refusals-business';
import { AR_BOARD } from './ar/board';
import { AR_REFUSALS_CARRIERS } from './ar/refusals-carriers';
import { AR_REFUSALS_COUNTERS } from './ar/refusals-counters';
import { AR_REFUSALS_STORES } from './ar/refusals-stores';
import { AR_REFUSALS_COMPANIES } from './ar/refusals-companies';
import { AR_REFUSALS_MACHINE } from './ar/refusals-machine';
import { AR_VALUES_CARRIERS } from './ar/values-carriers';
import { AR_VALUES_COUNTERS } from './ar/values-counters';
import { AR_VALUES_TRADE } from './ar/values-trade';
import { AR_VALUES_STORES } from './ar/values-stores';
import { AR_VALUES_MORE } from './ar/values-more';
import { AR_LINES } from './ar/lines';
import { AR_CARRIERS_SELL } from './ar/carriers-sell';
import { AR_CLEARING_JOBS } from './ar/clearing-jobs';
import { AR_CARRIER_INVITES } from './ar/carrier-invites';
import { AR_CASE_REACH } from './ar/case-reach';
import { AR_PARTNER_CONTACT } from './ar/partner-contact';
import { AR_LEGAL } from './ar/legal';
import { AR_SALE } from './ar/sale';
import { AR_PARTNER_BANK } from './ar/partner-bank';
import { AR_PARTNER_MAIL } from './ar/partner-mail';
import { AR_PARTNERS } from './ar/partners';
import { AR_PAY_WAYS } from './ar/pay-ways';
import { AR_COUNTER_PAY } from './ar/counter-pay';
import { AR_SITE_STOP } from './ar/site-stop';
import { AR_STAFF_ORDERS } from './ar/staff-orders';
import { AR_BUYER_RETURNS } from './ar/buyer-returns';
import { AR_SHOP_HOURS } from './ar/shop-hours';
import { AR_CLOSED_BOX } from './ar/closed-box';
import { AR_LEFT_ABOARD } from './ar/left-aboard';
import { AR_SHIFT_BREAKS } from './ar/shift-breaks';
import { AR_NOTE_BOXES } from './ar/note-boxes';
import { AR_SHIFT_EXPORT } from './ar/shift-export';
import { AR_FIGURES } from './ar/figures';
import { AR_RATING_REVIEW } from './ar/rating-review';
import { AR_EXCHANGE_RATES } from './ar/exchange-rates';
import { AR_ASK } from './ar/ask';

/** Each part's English, by its file: a key is in one part only. */
export const NOTICE_AREAS = {
  'bell': EN_BELL,
  'dispatcher-a': EN_DISPATCHER_A,
  'dispatcher-b': EN_DISPATCHER_B,
  'services-a': EN_SERVICES_A,
  'services-b': EN_SERVICES_B,
  'services-c': EN_SERVICES_C,
  'services-d': EN_SERVICES_D,
  'safety': EN_SAFETY,
  'details': EN_DETAILS,
  'mail-account': EN_MAIL_ACCOUNT,
  'mail-staff': EN_MAIL_STAFF,
  'mail-companies': EN_MAIL_COMPANIES,
  'mail-goods': EN_MAIL_GOODS,
  'refusals-persons': EN_REFUSALS_PERSONS,
  'refusals-identity': EN_REFUSALS_IDENTITY,
  'refusals-payouts': EN_REFUSALS_PAYOUTS,
  'refusals-accounts': EN_REFUSALS_ACCOUNTS,
  'refusals-payments': EN_REFUSALS_PAYMENTS,
  'codes': EN_CODES,
  'form': EN_FORM,
  'refusals-dispatch': EN_REFUSALS_DISPATCH,
  'refusals-parcels': EN_REFUSALS_PARCELS,
  'refusals-people': EN_REFUSALS_PEOPLE,
  'refusals-controller': EN_REFUSALS_CONTROLLER,
  'refusals-hubs': EN_REFUSALS_HUBS,
  'refusals-imports': EN_REFUSALS_IMPORTS,
  'refusals-exports': EN_REFUSALS_EXPORTS,
  'refusals-loads': EN_REFUSALS_LOADS,
  'refusals-checks': EN_REFUSALS_CHECKS,
  'refusals-departures': EN_REFUSALS_DEPARTURES,
  'refusals-vehicles': EN_REFUSALS_VEHICLES,
  'refusals-business': EN_REFUSALS_BUSINESS,
  'board': EN_BOARD,
  'refusals-carriers': EN_REFUSALS_CARRIERS,
  'refusals-counters': EN_REFUSALS_COUNTERS,
  'refusals-stores': EN_REFUSALS_STORES,
  'refusals-companies': EN_REFUSALS_COMPANIES,
  'refusals-machine': EN_REFUSALS_MACHINE,
  'values-carriers': EN_VALUES_CARRIERS,
  'values-counters': EN_VALUES_COUNTERS,
  'values-trade': EN_VALUES_TRADE,
  'values-stores': EN_VALUES_STORES,
  'values-more': EN_VALUES_MORE,
  'lines': EN_LINES,
  'carriers-sell': EN_CARRIERS_SELL,
  'clearing-jobs': EN_CLEARING_JOBS,
  'carrier-invites': EN_CARRIER_INVITES,
  'case-reach': EN_CASE_REACH,
  'partner-contact': EN_PARTNER_CONTACT,
  legal: EN_LEGAL,
  sale: EN_SALE,
  'partner-bank': EN_PARTNER_BANK,
  'partner-mail': EN_PARTNER_MAIL,
  partners: EN_PARTNERS,
  'pay-ways': EN_PAY_WAYS,
  'counter-pay': EN_COUNTER_PAY,
  'site-stop': EN_SITE_STOP,
  'staff-orders': EN_STAFF_ORDERS,
  'buyer-returns': EN_BUYER_RETURNS,
  'shop-hours': EN_SHOP_HOURS,
  'closed-box': EN_CLOSED_BOX,
  'left-aboard': EN_LEFT_ABOARD,
  'shift-breaks': EN_SHIFT_BREAKS,
  'note-boxes': EN_NOTE_BOXES,
  'shift-export': EN_SHIFT_EXPORT,
  'figures': EN_FIGURES,
  ratingReview: EN_RATING_REVIEW,
  'exchange-rates': EN_EXCHANGE_RATES,
  ask: EN_ASK,
} as const;

export const NOTICE_EN = {
  ...EN_BELL,
  ...EN_DISPATCHER_A,
  ...EN_DISPATCHER_B,
  ...EN_SERVICES_A,
  ...EN_SERVICES_B,
  ...EN_SERVICES_C,
  ...EN_SERVICES_D,
  ...EN_SAFETY,
  ...EN_DETAILS,
  ...EN_MAIL_ACCOUNT,
  ...EN_MAIL_STAFF,
  ...EN_MAIL_COMPANIES,
  ...EN_MAIL_GOODS,
  ...EN_REFUSALS_PERSONS,
  ...EN_REFUSALS_IDENTITY,
  ...EN_REFUSALS_PAYOUTS,
  ...EN_REFUSALS_ACCOUNTS,
  ...EN_REFUSALS_PAYMENTS,
  ...EN_CODES,
  ...EN_FORM,
  ...EN_REFUSALS_DISPATCH,
  ...EN_REFUSALS_PARCELS,
  ...EN_REFUSALS_PEOPLE,
  ...EN_REFUSALS_CONTROLLER,
  ...EN_REFUSALS_HUBS,
  ...EN_REFUSALS_IMPORTS,
  ...EN_REFUSALS_EXPORTS,
  ...EN_REFUSALS_LOADS,
  ...EN_REFUSALS_CHECKS,
  ...EN_REFUSALS_DEPARTURES,
  ...EN_REFUSALS_VEHICLES,
  ...EN_REFUSALS_BUSINESS,
  ...EN_BOARD,
  ...EN_REFUSALS_CARRIERS,
  ...EN_REFUSALS_COUNTERS,
  ...EN_REFUSALS_STORES,
  ...EN_REFUSALS_COMPANIES,
  ...EN_REFUSALS_MACHINE,
  ...EN_VALUES_CARRIERS,
  ...EN_VALUES_COUNTERS,
  ...EN_VALUES_TRADE,
  ...EN_VALUES_STORES,
  ...EN_VALUES_MORE,
  ...EN_LINES,
  ...EN_CARRIERS_SELL,
  ...EN_CLEARING_JOBS,
  ...EN_CARRIER_INVITES,
  ...EN_CASE_REACH,
  ...EN_PARTNER_CONTACT,
  ...EN_LEGAL,
  ...EN_SALE,
  ...EN_PARTNER_BANK,
  ...EN_PARTNER_MAIL,
  ...EN_PARTNERS,
  ...EN_PAY_WAYS,
  ...EN_COUNTER_PAY,
  ...EN_SITE_STOP,
  ...EN_STAFF_ORDERS,
  ...EN_BUYER_RETURNS,
  ...EN_SHOP_HOURS,
  ...EN_CLOSED_BOX,
  ...EN_LEFT_ABOARD,
  ...EN_SHIFT_BREAKS,
  ...EN_NOTE_BOXES,
  ...EN_SHIFT_EXPORT,
  ...EN_FIGURES,
  ...EN_RATING_REVIEW,
  ...EN_EXCHANGE_RATES,
  ...EN_ASK,
} as const;

export type NoticeKey = keyof typeof NOTICE_EN;

/** Each language, by part, as written. */
export const NOTICE_TRANSLATION_AREAS: Record<'sw' | 'nl' | 'am' | 'bg' | 'fr' | 'ar', Record<keyof typeof NOTICE_AREAS, Record<string, string>>> = {
  sw: {
    'bell': SW_BELL,
    'dispatcher-a': SW_DISPATCHER_A,
    'dispatcher-b': SW_DISPATCHER_B,
    'services-a': SW_SERVICES_A,
    'services-b': SW_SERVICES_B,
    'services-c': SW_SERVICES_C,
    'services-d': SW_SERVICES_D,
    'safety': SW_SAFETY,
    'details': SW_DETAILS,
    'mail-account': SW_MAIL_ACCOUNT,
    'mail-staff': SW_MAIL_STAFF,
    'mail-companies': SW_MAIL_COMPANIES,
    'mail-goods': SW_MAIL_GOODS,
    'refusals-persons': SW_REFUSALS_PERSONS,
    'refusals-identity': SW_REFUSALS_IDENTITY,
    'refusals-payouts': SW_REFUSALS_PAYOUTS,
    'refusals-accounts': SW_REFUSALS_ACCOUNTS,
    'refusals-payments': SW_REFUSALS_PAYMENTS,
    'codes': SW_CODES,
    'form': SW_FORM,
    'refusals-dispatch': SW_REFUSALS_DISPATCH,
    'refusals-parcels': SW_REFUSALS_PARCELS,
    'refusals-people': SW_REFUSALS_PEOPLE,
    'refusals-controller': SW_REFUSALS_CONTROLLER,
    'refusals-hubs': SW_REFUSALS_HUBS,
    'refusals-imports': SW_REFUSALS_IMPORTS,
    'refusals-exports': SW_REFUSALS_EXPORTS,
    'refusals-loads': SW_REFUSALS_LOADS,
    'refusals-checks': SW_REFUSALS_CHECKS,
    'refusals-departures': SW_REFUSALS_DEPARTURES,
    'refusals-vehicles': SW_REFUSALS_VEHICLES,
    'refusals-business': SW_REFUSALS_BUSINESS,
    'board': SW_BOARD,
    'refusals-carriers': SW_REFUSALS_CARRIERS,
    'refusals-counters': SW_REFUSALS_COUNTERS,
    'refusals-stores': SW_REFUSALS_STORES,
    'refusals-companies': SW_REFUSALS_COMPANIES,
    'refusals-machine': SW_REFUSALS_MACHINE,
    'values-carriers': SW_VALUES_CARRIERS,
    'values-counters': SW_VALUES_COUNTERS,
    'values-trade': SW_VALUES_TRADE,
    'values-stores': SW_VALUES_STORES,
    'values-more': SW_VALUES_MORE,
    'lines': SW_LINES,
    'carriers-sell': SW_CARRIERS_SELL,
    'clearing-jobs': SW_CLEARING_JOBS,
    'carrier-invites': SW_CARRIER_INVITES,
    'case-reach': SW_CASE_REACH,
    'partner-contact': SW_PARTNER_CONTACT,
    legal: SW_LEGAL,
    sale: SW_SALE,
    'partner-bank': SW_PARTNER_BANK,
    'partner-mail': SW_PARTNER_MAIL,
    partners: SW_PARTNERS,
    'pay-ways': SW_PAY_WAYS,
    'counter-pay': SW_COUNTER_PAY,
    'site-stop': SW_SITE_STOP,
    'staff-orders': SW_STAFF_ORDERS,
    'buyer-returns': SW_BUYER_RETURNS,
    'shop-hours': SW_SHOP_HOURS,
    'closed-box': SW_CLOSED_BOX,
    'left-aboard': SW_LEFT_ABOARD,
    'shift-breaks': SW_SHIFT_BREAKS,
    'note-boxes': SW_NOTE_BOXES,
    'shift-export': SW_SHIFT_EXPORT,
    'figures': SW_FIGURES,
    ratingReview: SW_RATING_REVIEW,
    'exchange-rates': SW_EXCHANGE_RATES,
    ask: SW_ASK,
  },
  nl: {
    'bell': NL_BELL,
    'dispatcher-a': NL_DISPATCHER_A,
    'dispatcher-b': NL_DISPATCHER_B,
    'services-a': NL_SERVICES_A,
    'services-b': NL_SERVICES_B,
    'services-c': NL_SERVICES_C,
    'services-d': NL_SERVICES_D,
    'safety': NL_SAFETY,
    'details': NL_DETAILS,
    'mail-account': NL_MAIL_ACCOUNT,
    'mail-staff': NL_MAIL_STAFF,
    'mail-companies': NL_MAIL_COMPANIES,
    'mail-goods': NL_MAIL_GOODS,
    'refusals-persons': NL_REFUSALS_PERSONS,
    'refusals-identity': NL_REFUSALS_IDENTITY,
    'refusals-payouts': NL_REFUSALS_PAYOUTS,
    'refusals-accounts': NL_REFUSALS_ACCOUNTS,
    'refusals-payments': NL_REFUSALS_PAYMENTS,
    'codes': NL_CODES,
    'form': NL_FORM,
    'refusals-dispatch': NL_REFUSALS_DISPATCH,
    'refusals-parcels': NL_REFUSALS_PARCELS,
    'refusals-people': NL_REFUSALS_PEOPLE,
    'refusals-controller': NL_REFUSALS_CONTROLLER,
    'refusals-hubs': NL_REFUSALS_HUBS,
    'refusals-imports': NL_REFUSALS_IMPORTS,
    'refusals-exports': NL_REFUSALS_EXPORTS,
    'refusals-loads': NL_REFUSALS_LOADS,
    'refusals-checks': NL_REFUSALS_CHECKS,
    'refusals-departures': NL_REFUSALS_DEPARTURES,
    'refusals-vehicles': NL_REFUSALS_VEHICLES,
    'refusals-business': NL_REFUSALS_BUSINESS,
    'board': NL_BOARD,
    'refusals-carriers': NL_REFUSALS_CARRIERS,
    'refusals-counters': NL_REFUSALS_COUNTERS,
    'refusals-stores': NL_REFUSALS_STORES,
    'refusals-companies': NL_REFUSALS_COMPANIES,
    'refusals-machine': NL_REFUSALS_MACHINE,
    'values-carriers': NL_VALUES_CARRIERS,
    'values-counters': NL_VALUES_COUNTERS,
    'values-trade': NL_VALUES_TRADE,
    'values-stores': NL_VALUES_STORES,
    'values-more': NL_VALUES_MORE,
    'lines': NL_LINES,
    'carriers-sell': NL_CARRIERS_SELL,
    'clearing-jobs': NL_CLEARING_JOBS,
    'carrier-invites': NL_CARRIER_INVITES,
    'case-reach': NL_CASE_REACH,
    'partner-contact': NL_PARTNER_CONTACT,
    legal: NL_LEGAL,
    sale: NL_SALE,
    'partner-bank': NL_PARTNER_BANK,
    'partner-mail': NL_PARTNER_MAIL,
    partners: NL_PARTNERS,
    'pay-ways': NL_PAY_WAYS,
    'counter-pay': NL_COUNTER_PAY,
    'site-stop': NL_SITE_STOP,
    'staff-orders': NL_STAFF_ORDERS,
    'buyer-returns': NL_BUYER_RETURNS,
    'shop-hours': NL_SHOP_HOURS,
    'closed-box': NL_CLOSED_BOX,
    'left-aboard': NL_LEFT_ABOARD,
    'shift-breaks': NL_SHIFT_BREAKS,
    'note-boxes': NL_NOTE_BOXES,
    'shift-export': NL_SHIFT_EXPORT,
    'figures': NL_FIGURES,
    ratingReview: NL_RATING_REVIEW,
    'exchange-rates': NL_EXCHANGE_RATES,
    ask: NL_ASK,
  },
  am: {
    'bell': AM_BELL,
    'dispatcher-a': AM_DISPATCHER_A,
    'dispatcher-b': AM_DISPATCHER_B,
    'services-a': AM_SERVICES_A,
    'services-b': AM_SERVICES_B,
    'services-c': AM_SERVICES_C,
    'services-d': AM_SERVICES_D,
    'safety': AM_SAFETY,
    'details': AM_DETAILS,
    'mail-account': AM_MAIL_ACCOUNT,
    'mail-staff': AM_MAIL_STAFF,
    'mail-companies': AM_MAIL_COMPANIES,
    'mail-goods': AM_MAIL_GOODS,
    'refusals-persons': AM_REFUSALS_PERSONS,
    'refusals-identity': AM_REFUSALS_IDENTITY,
    'refusals-payouts': AM_REFUSALS_PAYOUTS,
    'refusals-accounts': AM_REFUSALS_ACCOUNTS,
    'refusals-payments': AM_REFUSALS_PAYMENTS,
    'codes': AM_CODES,
    'form': AM_FORM,
    'refusals-dispatch': AM_REFUSALS_DISPATCH,
    'refusals-parcels': AM_REFUSALS_PARCELS,
    'refusals-people': AM_REFUSALS_PEOPLE,
    'refusals-controller': AM_REFUSALS_CONTROLLER,
    'refusals-hubs': AM_REFUSALS_HUBS,
    'refusals-imports': AM_REFUSALS_IMPORTS,
    'refusals-exports': AM_REFUSALS_EXPORTS,
    'refusals-loads': AM_REFUSALS_LOADS,
    'refusals-checks': AM_REFUSALS_CHECKS,
    'refusals-departures': AM_REFUSALS_DEPARTURES,
    'refusals-vehicles': AM_REFUSALS_VEHICLES,
    'refusals-business': AM_REFUSALS_BUSINESS,
    'board': AM_BOARD,
    'refusals-carriers': AM_REFUSALS_CARRIERS,
    'refusals-counters': AM_REFUSALS_COUNTERS,
    'refusals-stores': AM_REFUSALS_STORES,
    'refusals-companies': AM_REFUSALS_COMPANIES,
    'refusals-machine': AM_REFUSALS_MACHINE,
    'values-carriers': AM_VALUES_CARRIERS,
    'values-counters': AM_VALUES_COUNTERS,
    'values-trade': AM_VALUES_TRADE,
    'values-stores': AM_VALUES_STORES,
    'values-more': AM_VALUES_MORE,
    'lines': AM_LINES,
    'carriers-sell': AM_CARRIERS_SELL,
    'clearing-jobs': AM_CLEARING_JOBS,
    'carrier-invites': AM_CARRIER_INVITES,
    'case-reach': AM_CASE_REACH,
    'partner-contact': AM_PARTNER_CONTACT,
    legal: AM_LEGAL,
    sale: AM_SALE,
    'partner-bank': AM_PARTNER_BANK,
    'partner-mail': AM_PARTNER_MAIL,
    partners: AM_PARTNERS,
    'pay-ways': AM_PAY_WAYS,
    'counter-pay': AM_COUNTER_PAY,
    'site-stop': AM_SITE_STOP,
    'staff-orders': AM_STAFF_ORDERS,
    'buyer-returns': AM_BUYER_RETURNS,
    'shop-hours': AM_SHOP_HOURS,
    'closed-box': AM_CLOSED_BOX,
    'left-aboard': AM_LEFT_ABOARD,
    'shift-breaks': AM_SHIFT_BREAKS,
    'note-boxes': AM_NOTE_BOXES,
    'shift-export': AM_SHIFT_EXPORT,
    'figures': AM_FIGURES,
    ratingReview: AM_RATING_REVIEW,
    'exchange-rates': AM_EXCHANGE_RATES,
    ask: AM_ASK,
  },
  bg: {
    'bell': BG_BELL,
    'dispatcher-a': BG_DISPATCHER_A,
    'dispatcher-b': BG_DISPATCHER_B,
    'services-a': BG_SERVICES_A,
    'services-b': BG_SERVICES_B,
    'services-c': BG_SERVICES_C,
    'services-d': BG_SERVICES_D,
    'safety': BG_SAFETY,
    'details': BG_DETAILS,
    'mail-account': BG_MAIL_ACCOUNT,
    'mail-staff': BG_MAIL_STAFF,
    'mail-companies': BG_MAIL_COMPANIES,
    'mail-goods': BG_MAIL_GOODS,
    'refusals-persons': BG_REFUSALS_PERSONS,
    'refusals-identity': BG_REFUSALS_IDENTITY,
    'refusals-payouts': BG_REFUSALS_PAYOUTS,
    'refusals-accounts': BG_REFUSALS_ACCOUNTS,
    'refusals-payments': BG_REFUSALS_PAYMENTS,
    'codes': BG_CODES,
    'form': BG_FORM,
    'refusals-dispatch': BG_REFUSALS_DISPATCH,
    'refusals-parcels': BG_REFUSALS_PARCELS,
    'refusals-people': BG_REFUSALS_PEOPLE,
    'refusals-controller': BG_REFUSALS_CONTROLLER,
    'refusals-hubs': BG_REFUSALS_HUBS,
    'refusals-imports': BG_REFUSALS_IMPORTS,
    'refusals-exports': BG_REFUSALS_EXPORTS,
    'refusals-loads': BG_REFUSALS_LOADS,
    'refusals-checks': BG_REFUSALS_CHECKS,
    'refusals-departures': BG_REFUSALS_DEPARTURES,
    'refusals-vehicles': BG_REFUSALS_VEHICLES,
    'refusals-business': BG_REFUSALS_BUSINESS,
    'board': BG_BOARD,
    'refusals-carriers': BG_REFUSALS_CARRIERS,
    'refusals-counters': BG_REFUSALS_COUNTERS,
    'refusals-stores': BG_REFUSALS_STORES,
    'refusals-companies': BG_REFUSALS_COMPANIES,
    'refusals-machine': BG_REFUSALS_MACHINE,
    'values-carriers': BG_VALUES_CARRIERS,
    'values-counters': BG_VALUES_COUNTERS,
    'values-trade': BG_VALUES_TRADE,
    'values-stores': BG_VALUES_STORES,
    'values-more': BG_VALUES_MORE,
    'lines': BG_LINES,
    'carriers-sell': BG_CARRIERS_SELL,
    'clearing-jobs': BG_CLEARING_JOBS,
    'carrier-invites': BG_CARRIER_INVITES,
    'case-reach': BG_CASE_REACH,
    'partner-contact': BG_PARTNER_CONTACT,
    legal: BG_LEGAL,
    sale: BG_SALE,
    'partner-bank': BG_PARTNER_BANK,
    'partner-mail': BG_PARTNER_MAIL,
    partners: BG_PARTNERS,
    'pay-ways': BG_PAY_WAYS,
    'counter-pay': BG_COUNTER_PAY,
    'site-stop': BG_SITE_STOP,
    'staff-orders': BG_STAFF_ORDERS,
    'buyer-returns': BG_BUYER_RETURNS,
    'shop-hours': BG_SHOP_HOURS,
    'closed-box': BG_CLOSED_BOX,
    'left-aboard': BG_LEFT_ABOARD,
    'shift-breaks': BG_SHIFT_BREAKS,
    'note-boxes': BG_NOTE_BOXES,
    'shift-export': BG_SHIFT_EXPORT,
    'figures': BG_FIGURES,
    ratingReview: BG_RATING_REVIEW,
    'exchange-rates': BG_EXCHANGE_RATES,
    ask: BG_ASK,
  },
  fr: {
    'bell': FR_BELL,
    'dispatcher-a': FR_DISPATCHER_A,
    'dispatcher-b': FR_DISPATCHER_B,
    'services-a': FR_SERVICES_A,
    'services-b': FR_SERVICES_B,
    'services-c': FR_SERVICES_C,
    'services-d': FR_SERVICES_D,
    'safety': FR_SAFETY,
    'details': FR_DETAILS,
    'mail-account': FR_MAIL_ACCOUNT,
    'mail-staff': FR_MAIL_STAFF,
    'mail-companies': FR_MAIL_COMPANIES,
    'mail-goods': FR_MAIL_GOODS,
    'refusals-persons': FR_REFUSALS_PERSONS,
    'refusals-identity': FR_REFUSALS_IDENTITY,
    'refusals-payouts': FR_REFUSALS_PAYOUTS,
    'refusals-accounts': FR_REFUSALS_ACCOUNTS,
    'refusals-payments': FR_REFUSALS_PAYMENTS,
    'codes': FR_CODES,
    'form': FR_FORM,
    'refusals-dispatch': FR_REFUSALS_DISPATCH,
    'refusals-parcels': FR_REFUSALS_PARCELS,
    'refusals-people': FR_REFUSALS_PEOPLE,
    'refusals-controller': FR_REFUSALS_CONTROLLER,
    'refusals-hubs': FR_REFUSALS_HUBS,
    'refusals-imports': FR_REFUSALS_IMPORTS,
    'refusals-exports': FR_REFUSALS_EXPORTS,
    'refusals-loads': FR_REFUSALS_LOADS,
    'refusals-checks': FR_REFUSALS_CHECKS,
    'refusals-departures': FR_REFUSALS_DEPARTURES,
    'refusals-vehicles': FR_REFUSALS_VEHICLES,
    'refusals-business': FR_REFUSALS_BUSINESS,
    'board': FR_BOARD,
    'refusals-carriers': FR_REFUSALS_CARRIERS,
    'refusals-counters': FR_REFUSALS_COUNTERS,
    'refusals-stores': FR_REFUSALS_STORES,
    'refusals-companies': FR_REFUSALS_COMPANIES,
    'refusals-machine': FR_REFUSALS_MACHINE,
    'values-carriers': FR_VALUES_CARRIERS,
    'values-counters': FR_VALUES_COUNTERS,
    'values-trade': FR_VALUES_TRADE,
    'values-stores': FR_VALUES_STORES,
    'values-more': FR_VALUES_MORE,
    'lines': FR_LINES,
    'carriers-sell': FR_CARRIERS_SELL,
    'clearing-jobs': FR_CLEARING_JOBS,
    'carrier-invites': FR_CARRIER_INVITES,
    'case-reach': FR_CASE_REACH,
    'partner-contact': FR_PARTNER_CONTACT,
    legal: FR_LEGAL,
    sale: FR_SALE,
    'partner-bank': FR_PARTNER_BANK,
    'partner-mail': FR_PARTNER_MAIL,
    partners: FR_PARTNERS,
    'pay-ways': FR_PAY_WAYS,
    'counter-pay': FR_COUNTER_PAY,
    'site-stop': FR_SITE_STOP,
    'staff-orders': FR_STAFF_ORDERS,
    'buyer-returns': FR_BUYER_RETURNS,
    'shop-hours': FR_SHOP_HOURS,
    'closed-box': FR_CLOSED_BOX,
    'left-aboard': FR_LEFT_ABOARD,
    'shift-breaks': FR_SHIFT_BREAKS,
    'note-boxes': FR_NOTE_BOXES,
    'shift-export': FR_SHIFT_EXPORT,
    'figures': FR_FIGURES,
    ratingReview: FR_RATING_REVIEW,
    'exchange-rates': FR_EXCHANGE_RATES,
    ask: FR_ASK,
  },
  ar: {
    'bell': AR_BELL,
    'dispatcher-a': AR_DISPATCHER_A,
    'dispatcher-b': AR_DISPATCHER_B,
    'services-a': AR_SERVICES_A,
    'services-b': AR_SERVICES_B,
    'services-c': AR_SERVICES_C,
    'services-d': AR_SERVICES_D,
    'safety': AR_SAFETY,
    'details': AR_DETAILS,
    'mail-account': AR_MAIL_ACCOUNT,
    'mail-staff': AR_MAIL_STAFF,
    'mail-companies': AR_MAIL_COMPANIES,
    'mail-goods': AR_MAIL_GOODS,
    'refusals-persons': AR_REFUSALS_PERSONS,
    'refusals-identity': AR_REFUSALS_IDENTITY,
    'refusals-payouts': AR_REFUSALS_PAYOUTS,
    'refusals-accounts': AR_REFUSALS_ACCOUNTS,
    'refusals-payments': AR_REFUSALS_PAYMENTS,
    'codes': AR_CODES,
    'form': AR_FORM,
    'refusals-dispatch': AR_REFUSALS_DISPATCH,
    'refusals-parcels': AR_REFUSALS_PARCELS,
    'refusals-people': AR_REFUSALS_PEOPLE,
    'refusals-controller': AR_REFUSALS_CONTROLLER,
    'refusals-hubs': AR_REFUSALS_HUBS,
    'refusals-imports': AR_REFUSALS_IMPORTS,
    'refusals-exports': AR_REFUSALS_EXPORTS,
    'refusals-loads': AR_REFUSALS_LOADS,
    'refusals-checks': AR_REFUSALS_CHECKS,
    'refusals-departures': AR_REFUSALS_DEPARTURES,
    'refusals-vehicles': AR_REFUSALS_VEHICLES,
    'refusals-business': AR_REFUSALS_BUSINESS,
    'board': AR_BOARD,
    'refusals-carriers': AR_REFUSALS_CARRIERS,
    'refusals-counters': AR_REFUSALS_COUNTERS,
    'refusals-stores': AR_REFUSALS_STORES,
    'refusals-companies': AR_REFUSALS_COMPANIES,
    'refusals-machine': AR_REFUSALS_MACHINE,
    'values-carriers': AR_VALUES_CARRIERS,
    'values-counters': AR_VALUES_COUNTERS,
    'values-trade': AR_VALUES_TRADE,
    'values-stores': AR_VALUES_STORES,
    'values-more': AR_VALUES_MORE,
    'lines': AR_LINES,
    'carriers-sell': AR_CARRIERS_SELL,
    'clearing-jobs': AR_CLEARING_JOBS,
    'carrier-invites': AR_CARRIER_INVITES,
    'case-reach': AR_CASE_REACH,
    'partner-contact': AR_PARTNER_CONTACT,
    legal: AR_LEGAL,
    sale: AR_SALE,
    'partner-bank': AR_PARTNER_BANK,
    'partner-mail': AR_PARTNER_MAIL,
    partners: AR_PARTNERS,
    'pay-ways': AR_PAY_WAYS,
    'counter-pay': AR_COUNTER_PAY,
    'site-stop': AR_SITE_STOP,
    'staff-orders': AR_STAFF_ORDERS,
    'buyer-returns': AR_BUYER_RETURNS,
    'shop-hours': AR_SHOP_HOURS,
    'closed-box': AR_CLOSED_BOX,
    'left-aboard': AR_LEFT_ABOARD,
    'shift-breaks': AR_SHIFT_BREAKS,
    'note-boxes': AR_NOTE_BOXES,
    'shift-export': AR_SHIFT_EXPORT,
    'figures': AR_FIGURES,
    ratingReview: AR_RATING_REVIEW,
    'exchange-rates': AR_EXCHANGE_RATES,
    ask: AR_ASK,
  },
};

/** 2026-12-30 — what a driver reads, in the two languages written for whoever drives (driver-phrases.ts). */
export const DRIVER_TRANSLATION_AREAS = { pl: PL_AREAS, ru: RU_AREAS };

/** Each language's phrases: every one of them, and in Polish and Russian a driver's. */
export const NOTICE_TRANSLATIONS: Record<'sw' | 'nl' | 'am' | 'bg' | 'fr' | 'ar' | 'pl' | 'ru', Partial<Record<NoticeKey, string>>> = {
  sw: Object.assign({}, ...Object.values(NOTICE_TRANSLATION_AREAS.sw)) as Partial<Record<NoticeKey, string>>,
  nl: Object.assign({}, ...Object.values(NOTICE_TRANSLATION_AREAS.nl)) as Partial<Record<NoticeKey, string>>,
  am: Object.assign({}, ...Object.values(NOTICE_TRANSLATION_AREAS.am)) as Partial<Record<NoticeKey, string>>,
  bg: Object.assign({}, ...Object.values(NOTICE_TRANSLATION_AREAS.bg)) as Partial<Record<NoticeKey, string>>,
  fr: Object.assign({}, ...Object.values(NOTICE_TRANSLATION_AREAS.fr)) as Partial<Record<NoticeKey, string>>,
  ar: Object.assign({}, ...Object.values(NOTICE_TRANSLATION_AREAS.ar)) as Partial<Record<NoticeKey, string>>,
  pl: Object.assign({}, ...Object.values(PL_AREAS)) as Partial<Record<NoticeKey, string>>,
  ru: Object.assign({}, ...Object.values(RU_AREAS)) as Partial<Record<NoticeKey, string>>,
};
