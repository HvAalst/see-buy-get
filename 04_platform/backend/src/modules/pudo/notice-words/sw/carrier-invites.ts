import type { EN_CARRIER_INVITES } from '../en/carrier-invites';

export const SW_CARRIER_INVITES: Record<keyof typeof EN_CARRIER_INVITES, string> = {
  'carrierInvite.signedUp.title': '{name} amejisajili kwa mwaliko wako',
  'carrierInvite.signedUp.body': 'Msafirishaji uliyemwalika amejisajili kwa jina la {name}. Wafanyakazi wa SeeBuyGet hukagua hati zake kwanza. Utajulishwa atakaporuhusiwa kufanya kazi, na hapo ataweza kukupa mkataba wake. Huna la kufanya.',
  'carrierInvite.ready.title': '{name} sasa anaweza kufanya kazi',
  'carrierInvite.ready.body': 'Wafanyakazi wa SeeBuyGet wamemkagua {name}, msafirishaji uliyemwalika. Ameombwa kurekodi mkataba wake nawe. Utausoma chini ya Wasafirishaji, na mmiliki wa biashara yako ataukubali hapo.',
  'carrierInvite.ask.title': '{name} anasubiri mkataba wako',
  'carrierInvite.ask.body': 'Ulijisajili kwa mwaliko wa {name}, na kundi lako sasa linaweza kufanya kazi. Rekodi mkataba wako na {name} kupitia taarifa hii, au kupitia Oda › Mikataba. Unatolewa kwa {name} kwenye programu yake, na mmiliki wake anaukubali. Hakuna kilichokubaliwa hadi hapo.',
  'refuse.carrierInvite.notCheckedYet': 'Unaweza kumwalika msafirishaji baada ya wafanyakazi wetu kukagua biashara yako, ili aweze kuamini jina lililo kwenye mwaliko',
  'refuse.carrierInvite.nameTheCarrier': 'Andika jina la msafirishaji wako',
  'refuse.carrierInvite.tooManyOpen': 'Una mialiko {most} iliyo wazi: ondoa kwanza ile usiyoihitaji',
  'refuse.carrierInvite.tooManyToday': 'Umetengeneza mialiko {most} leo: tengeneza mingine kesho',
  'refuse.carrierInvite.noSuchInvitation': 'Mwaliko huo haupo tena',
  'refuse.carrierInvite.usedAlready': '{name} tayari ametumia mwaliko huu: atakapokupa mkataba, unaweza kuukataa',
  'refuse.carrierInvite.codeUnknown': 'Msimbo huu haujulikani. Huenda herufi moja imekosewa, umeshatumiwa, au muda wake umeisha: mwombe aliyeutuma mpya',
  'refuse.carrierInvite.tooManyCodes': 'Misimbo mingi mno isiyolingana: subiri saa moja, au omba biashara ikupe kiungo kipya',
  'refuse.carrierInvite.businessOnly': 'Biashara ndiyo humwalika msafirishaji wake: ingia kwenye biashara yako',
  'refuse.carrierInvite.viewer': 'Mtazamaji husoma hili; mmoja wa watu wa kampuni anayeruhusiwa kutenda ndiye hufanya',
};
