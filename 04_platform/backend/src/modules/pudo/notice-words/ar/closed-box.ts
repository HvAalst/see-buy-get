import type { EN_CLOSED_BOX } from '../en/closed-box';

/** العربية — version 1 of en/closed-box.ts (2026-12-22), key for key. Generated from translations/ar: edit there, not here. */
export const AR_CLOSED_BOX: Record<keyof typeof EN_CLOSED_BOX, string> = {
  'refuse.closedBox.notGoingToAHub': 'الطرد {parcel} ليس صندوقًا مغلقًا في طريقه إلى مركز فرز',
  'refuse.closedBox.notAtThisShop': 'الصندوق {parcel} ليس في هذا المحل',
  'refuse.closedBox.noneScanned': 'امسح الصندوق المغلق الذي تسلّمه',
  'refuse.closedBox.notOurDriver': 'لا يُسلَّم الصندوق المغلق إلا لسائق من SeeBuyGet في وردية: امسح البطاقة على هاتفه',
  'refuse.closedBox.driverNotForHub': 'هذا السائق لا ينقل الآن كيسًا إلى {hub}: سلّم الصندوق للسائق الذي ينقله',
  'refuse.closedBox.notForThisHub': 'الصندوق {parcel} متجه إلى {hub} وليس إلى هنا',
  'refuse.closedBox.notWithADriver': 'لم يُمسح الصندوق {parcel} خروجًا إلى سائق في محله: على المحل أن يمسحه أولًا إلى السائق',
  'refuse.closedBox.atHubAlready': 'تم قبول الصندوق {parcel} هنا من قبل',
  'refuse.closedBox.notAtHubYet': 'الصندوق {parcel} لم يصل إلى {hub} بعد: سجّل ما تم بشأنه بعد أن يقبله المركز',
  'refuse.closedBox.doneAlready': 'تم تسجيل ما جرى بشأن الصندوق {parcel} من قبل',
  'scanNote.closedBoxForHub': 'الصندوق متجه إلى {hub}: يسلّمه محله إلى السائق التالي المتجه إلى ذلك المركز · ويبقى ملكًا لصاحبه',
  'scanNote.closedBoxToDriver': 'صندوق مغلق سلّمه {shop} إلى السائق {driver}، متجه إلى {hub}',
  'scanNote.closedBoxAtHub': 'صندوق مغلق تم قبوله في {hub} · محفوظ للتصرف فيه',
  'scanNote.closedBoxDone': 'ما جرى بشأن الصندوق بموجب قانون {country}: {after} · سجّله فريق SeeBuyGet',
  'closedBox.driver.title': 'صندوق مغلق لتنقله إلى {hub}',
  'closedBox.driver.body': 'لدى {shop} الصندوق المغلق {parcel} المتجه إلى {hub}، حيث تنقل كيسًا. اطلبه عند استلام الكيس: يمسح المحل بطاقتك ليسلّمه لك.',
  'closedBox.hub.title': '{count, plural, one {صندوق مغلق في طريقه إليك} two {صندوقان مغلقان في طريقهما إليك} few {# صناديق مغلقة في طريقها إليك} many {# صندوقًا مغلقًا في طريقها إليك} other {# صندوق مغلق في طريقها إليك}}',
  'closedBox.hub.body': 'مع {driver} الطرود {parcels} من {shop}، أغلقها فريق SeeBuyGet. امسح كلًّا منها من السائق ضمن “الصناديق المغلقة” في تسليم كيس، وأبقه بعيدًا عن الفرز.',
  'refuse.closedBox.endShiftWithBox': '{count, plural, one {ما زال معك الصندوق المغلق {parcels} المتجه إلى {hub}. انقله إلى هناك واجعلهم يمسحونه قبل إنهاء الوردية.} two {ما زال معك صندوقان مغلقان ({parcels}) متجهان إلى {hub}. انقلهما إلى هناك واجعلهم يمسحونهما قبل إنهاء الوردية.} few {ما زال معك # صناديق مغلقة ({parcels}) متجهة إلى {hub}. انقلها إلى هناك واجعلهم يمسحونها قبل إنهاء الوردية.} many {ما زال معك # صندوقًا مغلقًا ({parcels}) متجهة إلى {hub}. انقلها إلى هناك واجعلهم يمسحونها قبل إنهاء الوردية.} other {ما زال معك # صندوق مغلق ({parcels}) متجهة إلى {hub}. انقلها إلى هناك واجعلهم يمسحونها قبل إنهاء الوردية.}}',
};
