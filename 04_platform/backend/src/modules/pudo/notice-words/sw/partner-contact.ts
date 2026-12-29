import type { EN_PARTNER_CONTACT } from '../en/partner-contact';

export const SW_PARTNER_CONTACT: Record<keyof typeof EN_PARTNER_CONTACT, string> = {
  'refuse.partnerContact.notHere': 'Chagua mfanyakazi anayefanya kazi katika nchi ya mshirika',
  'refuse.partnerContact.tooMany': 'Chagua wengine wasiozidi {most}',
  'refuse.partnerContact.anotherApproves': 'Wewe ndiye mtu wa mawasiliano wa mshirika huyu: mfanyakazi mwingine ndiye anayeidhinisha',
  'refuse.partnerLook.ownSignIn': 'Ingia kwenye konsoli kwa jina lako mwenyewe ili kufungua programu ya mshirika',
  'refuse.partnerLook.notYours': 'Ni watu wa mawasiliano wa mshirika huyu tu, na wafanyakazi wenye jukumu la fedha katika nchi yake, wanaoweza kufungua programu yake',
  'refuse.partnerLook.ended': 'Muda wa kuangalia umeisha. Ifungue tena kutoka kwenye konsoli.',
  'refuse.partnerLook.readOnly': 'Unaangalia pamoja kama mfanyakazi wa SeeBuyGet: hakuna kinachoweza kubadilishwa hapa',
  'refuse.partnerMember.staffNumber': 'Namba hii ni ya mfanyakazi wa SeeBuyGet. Wafanyakazi hufungua programu ya mshirika kutoka kwenye konsoli.',
  'partner.contact.title': '{name} ndiye mtu wako wa mawasiliano SeeBuyGet',
  'partner.contact.body': '{name} anaihudumia {partner} na anasaidia kuhusu hati zako, bei zako na malipo yako. Mipangilio inaonyesha jinsi ya kufikia ofisi yetu: muulizie hapo.',
  'staffNotice.partnerYours.title': 'Wewe ni mtu wa mawasiliano wa mshirika',
  'staffNotice.partnerYours.body': 'Sasa unamhudumia mshirika nchini {country}. Mfungue uone amefika wapi, na uone programu yake kama mshirika anavyoiona.',
  'staffNotice.partnerStuck.title': 'Mshirika hasongi mbele',
  'staffNotice.partnerStuck.body': 'Hakuna kilichofanyika kwa wiki moja au zaidi kwa mshirika unayemhudumia nchini {country}, na bado hafanyi kazi. Mfungue uone hatua inayofuata, kisha umpigie simu.',
};
