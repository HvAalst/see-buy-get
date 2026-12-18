import type { EN_SHIFT_BREAKS } from '../en/shift-breaks';

export const SW_SHIFT_BREAKS: Record<keyof typeof EN_SHIFT_BREAKS, string> = {
  'refuse.fleet.breakRange': 'Mapumziko huchukua kuanzia dakika {min} hadi {max}',
  'shiftBreak.due.title': 'Wakati wa kupumzika',
  'shiftBreak.due.bodyAfterBreak': 'Umekuwa kazini kwa {h, plural, one {saa #} other {saa #}} na {m, plural, one {dakika #} other {dakika #}} tangu mapumziko yako ya mwisho. Pumzika utakapoweza kusimama kwa usalama: hakuna kipya kitakachokufikia wakati huo.',
  'shiftBreak.due.bodyFromStart': 'Umekuwa kazini kwa {h, plural, one {saa #} other {saa #}} na {m, plural, one {dakika #} other {dakika #}} bila kupumzika. Pumzika utakapoweza kusimama kwa usalama: hakuna kipya kitakachokufikia wakati huo.',
  'shiftBreak.over.title': 'Mapumziko yako yameisha',
  'shiftBreak.over.body': '{count, plural, =0 {Ofa zitakufikia tena kuanzia sasa.} one {Ofa moja inakusubiri.} other {Ofa # zinakusubiri.}}',
  'shiftBreak.idle.title': 'Zamu yako imemalizwa kwa niaba yako',
  'shiftBreak.idle.body': 'Zamu yako ilipita kikomo chake cha saa {limit} bila mzigo ndani na bila dalili ya kazi kwa saa {idle}, kwa hiyo ilimalizwa saa {time}, dalili yako ya mwisho ya kazi. Mapumziko yako yanahesabiwa kuanzia wakati huo.',
  'shiftBreak.idle.office.title': 'Zamu ya {name} imemalizwa na SeeBuyGet',
  'shiftBreak.idle.office.body': 'Ilipita kikomo chake cha saa {limit} bila mzigo ndani na bila dalili ya kazi kwa saa {idle}, kwa hiyo SeeBuyGet iliimaliza saa {time}, dalili ya mwisho ya kazi. Mapumziko ya {name} yanahesabiwa kuanzia wakati huo.',
};
