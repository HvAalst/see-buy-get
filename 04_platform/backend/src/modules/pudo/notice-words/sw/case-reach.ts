import type { EN_CASE_REACH } from '../en/case-reach';

export const SW_CASE_REACH: Record<keyof typeof EN_CASE_REACH, string> = {
  'caseReach.ask.title': '{code} unafika lini?',
  'caseReach.ask.body': 'Wafanyakazi wa SeeBuyGet wanauliza kuhusu mzigo wako wa {dest}. Ufungue ili uufikishe, au sema kwa mguso mmoja unafika lini.',
  'caseReach.record.title': 'Rekodi kufikishwa kwa {code}',
  'caseReach.record.body': 'Uliwaambia wafanyakazi wa SeeBuyGet kwamba umefikishwa {dest}. Ufungue na urekodi hapo: hadi ufanye hivyo, kwa aliyeutuma bado uko njiani.',
  'refuse.caseReach.askedAMomentAgo': 'Dereva aliulizwa kutoka kesi hii chini ya dakika {minutes} zilizopita: mpigie simu, au uulize tena baadaye',
  'refuse.caseReach.theCaseIsClosed': 'Kesi hii imefungwa: nambari hutafutwa kwa kesi iliyo bado wazi',
  'refuse.caseReach.nobodyOfThatKind': 'Hakuna mtu wa aina hiyo kwenye kesi hii',
  'refuse.caseReach.notALateLoad': 'Hii ni kwa mzigo ulio njiani na dereva ambao bado haujafika',
  'refuse.caseReach.namedSignIn': 'Ingia kwa jina lako mwenyewe ili utafute nambari: utafutaji huhifadhiwa pamoja na aliyeomba',
};
