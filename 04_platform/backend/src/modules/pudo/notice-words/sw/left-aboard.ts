import type { EN_LEFT_ABOARD } from '../en/left-aboard';

export const SW_LEFT_ABOARD: Record<keyof typeof EN_LEFT_ABOARD, string> = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {Mfuko {bags} bado uko garini. Sema kwa nini unabaki nawe kabla ya kumaliza zamu yako.} other {Mifuko # bado iko garini ({bags}). Sema kwa nini inabaki nawe kabla ya kumaliza zamu yako.}}',
  'refuse.leftAboard.otherNeedsWords': 'Sema kwa maneno machache kwa nini mifuko inabaki garini',
  'refuse.leftAboard.workedSince': 'Zamu yako iliendelea baada ya kuimaliza: ulishughulikia mzigo au mfuko saa {time}. Imalize sasa.',
  'leftAboard.reason.several_days': 'safari ya siku kadhaa',
  'leftAboard.reason.breakdown': 'gari kuharibika',
  'leftAboard.reason.closed': 'kituo au duka lilikuwa limefungwa',
  'leftAboard.reason.other': 'sababu nyingine aliyoitoa dereva',
  'leftAboard.reason.staff': 'zamu ilimalizwa na wafanyakazi wa SeeBuyGet',
  'leftAboard.reason.system': 'zamu ilimalizwa kwa niaba ya dereva',
  'scanNote.leftAboard': 'kimebaki garini zamu ilipoisha: {reason}',
  'leftAboard.place.title': '{count, plural, one {Mfuko wako unabaki garini} other {Mifuko yako # inabaki garini}}',
  'leftAboard.place.body': '{driver} alimaliza zamu akiwa bado na {bags} garini: {reason}. {count, plural, one {Utaufikia} other {Utaifikia}} katika zamu inayofuata.',
  'leftAboard.place.staffBody': '{bags} {count, plural, one {umo} other {imo}} kwenye gari ambalo haliendelei na safari sasa. Wafanyakazi wa SeeBuyGet wanahakikisha {count, plural, one {unaletwa} other {inaletwa}} kwako kwa njia nyingine.',
  'refuse.leftAboard.notAllowed': '{count, plural, one {Mfuko {bags} bado uko ndani ya gari.} other {Mifuko # bado iko ndani ya gari ({bags}).}} Katika nchi hii mifuko haiwezi kukaa ndani ya gari usiku kucha: ikabidhi kwenye kituo au duka, kisha umalize zamu yako.',
  'refuse.leftAboard.whereKept': 'Sema mifuko itahifadhiwa wapi usiku kabla ya kumaliza zamu yako',
};
