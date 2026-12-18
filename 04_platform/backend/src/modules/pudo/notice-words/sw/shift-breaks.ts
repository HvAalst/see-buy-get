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
  'refuse.fleet.weeklyRestFirst': 'Pumzika kwanza: katika siku 7 zilizopita hapakuwa na mapumziko yasiyokatizwa ya saa {needed}. Unaweza kuanza kuanzia {time}; tutakuambia wakati huo.',
  'refuse.dispatch.weekHoursOver': 'Zamuni saa {hours} wiki hii — zaidi ya saa {limit} za wiki. Fikisha kilicho ndani; hakuna kipya hadi wiki ianze tena Jumapili',
  'shiftWeek.near.title': 'Saa zako za wiki hii zinakaribia kufikiwa',
  'shiftWeek.near.body': 'Umekuwa zamuni saa {hours} wiki hii, na kikomo cha wiki ni {limit}. Baada yake utafikisha kilicho ndani na hutachukua kipya hadi Jumapili.',
  'shiftWeek.over.title': 'Saa zako za wiki hii zimefikiwa',
  'shiftWeek.over.body': 'Umekuwa zamuni saa {hours} wiki hii, zaidi ya kikomo cha {limit}. Fikisha kilicho ndani; hakuna kipya kitakachokufikia hadi wiki ianze tena Jumapili.',
  'shiftWeek.office.title': '{name} amefikia saa za wiki hii',
  'shiftWeek.office.body': '{name} amekuwa zamuni saa {hours} wiki hii; kikomo ni {limit}. Atafikisha kilicho ndani na hatachukua kipya hadi Jumapili. Usimpangie mzigo mpya hadi wakati huo.',
  'shiftBreak.idle.office.manyTitle': '{n, plural, one {Zamu # imemalizwa na SeeBuyGet} other {Zamu # zimemalizwa na SeeBuyGet}}',
  'shiftBreak.idle.office.manyBody': 'Zamu za {names}{more, plural, =0 {} one { na dereva mmoja zaidi} other { na madereva # zaidi}} zilipita kikomo chake bila mzigo ndani na bila dalili ya kazi kwa saa {idle}, kwa hiyo SeeBuyGet ilimaliza kila moja kwenye dalili yake ya mwisho ya kazi. Mapumziko yao yanahesabiwa kuanzia wakati huo.',
};
