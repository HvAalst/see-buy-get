import type { EN_CLOSED_BOX } from '../en/closed-box';

export const SW_CLOSED_BOX: Record<keyof typeof EN_CLOSED_BOX, string> = {
  'refuse.closedBox.notGoingToAHub': 'Kifurushi {parcel} si kisanduku kilichofungwa kinachoenda kwa hub',
  'refuse.closedBox.notAtThisShop': 'Kisanduku {parcel} hakiko katika duka hili',
  'refuse.closedBox.noneScanned': 'Changanua kisanduku kilichofungwa unachokabidhi',
  'refuse.closedBox.notOurDriver': 'Kisanduku kilichofungwa kinakabidhiwa tu kwa dereva wa SeeBuyGet aliye kazini: changanua pasi kwenye simu yake',
  'refuse.closedBox.driverNotForHub': 'Dereva huyu hapeleki mfuko kwa {hub} sasa: mpe kisanduku dereva anayepeleka',
  'refuse.closedBox.notForThisHub': 'Kisanduku {parcel} kinaenda kwa {hub}, si hapa',
  'refuse.closedBox.notWithADriver': 'Kisanduku {parcel} hakikuchanganuliwa kwa dereva katika duka lake: duka kwanza linakichanganua kwa dereva',
  'refuse.closedBox.atHubAlready': 'Kisanduku {parcel} kilishapokelewa hapa',
  'refuse.closedBox.notAtHubYet': 'Kisanduku {parcel} bado hakijafika {hub}: andika kilichofanywa baada ya hub kukipokea',
  'refuse.closedBox.doneAlready': 'Kilichofanywa na kisanduku {parcel} kilishaandikwa',
  'scanNote.closedBoxForHub': 'kisanduku kinaenda kwa {hub}: duka lake linakikabidhi kwa dereva anayefuata wa hub hiyo · bado ni cha mwenyewe',
  'scanNote.closedBoxToDriver': 'kisanduku kilichofungwa kimekabidhiwa na {shop} kwa dereva {driver}, kwa ajili ya {hub}',
  'scanNote.closedBoxAtHub': 'kisanduku kilichofungwa kimepokelewa katika {hub} · kinahifadhiwa hadi kishughulikiwe',
  'scanNote.closedBoxDone': 'kilichofanywa na kisanduku chini ya sheria ya {country}: {after} · kimeandikwa na wafanyakazi wa SeeBuyGet',
  'closedBox.driver.title': 'Kisanduku kilichofungwa cha kupeleka {hub}',
  'closedBox.driver.body': '{shop} ina kisanduku kilichofungwa {parcel} kwa ajili ya {hub}, unakopeleka mfuko. Kiombe unapochukua mfuko: duka litachanganua pasi yako ili kukukabidhi.',
  'closedBox.hub.title': '{count, plural, one {Kisanduku kilichofungwa kiko njiani kuja kwako} other {Visanduku # vilivyofungwa viko njiani kuja kwako}}',
  'closedBox.hub.body': '{driver} ana {parcels} kutoka {shop}, vilivyofungwa na wafanyakazi wa SeeBuyGet. Changanua kila kimoja kikiingia kutoka kwa dereva chini ya “Visanduku vilivyofungwa” katika Shusha mfuko, na ukiweke kando ya upangaji.',
  'refuse.closedBox.endShiftWithBox': '{count, plural, one {Bado umebeba kisanduku kilichofungwa {parcels} kwa ajili ya {hub}. Kipeleke huko na kichanganuliwe kabla ya kumaliza zamu yako.} other {Bado umebeba visanduku # vilivyofungwa ({parcels}) kwa ajili ya {hub}. Vipeleke huko na vichanganuliwe kabla ya kumaliza zamu yako.}}',
};
