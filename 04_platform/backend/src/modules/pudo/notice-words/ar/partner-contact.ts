import type { EN_PARTNER_CONTACT } from '../en/partner-contact';

export const AR_PARTNER_CONTACT: Record<keyof typeof EN_PARTNER_CONTACT, string> = {
  'refuse.partnerContact.notHere': 'اختر موظفًا يعمل في بلد الشريك',
  'refuse.partnerContact.tooMany': 'اختر {most} آخرين على الأكثر',
  'refuse.partnerContact.anotherApproves': 'أنت جهة اتصال هذا الشريك: يوافق عليه موظف آخر',
  'refuse.partnerLook.ownSignIn': 'سجّل الدخول إلى وحدة التحكم باسمك لفتح تطبيق الشريك',
  'refuse.partnerLook.notYours': 'لا يمكن أن يفتح تطبيق هذا الشريك إلا جهات اتصاله والموظفون المسؤولون عن المال في بلده',
  'refuse.partnerLook.ended': 'انتهت هذه المشاهدة. افتحها من جديد من وحدة التحكم.',
  'refuse.partnerLook.readOnly': 'أنت تشاهد بصفتك من فريق SeeBuyGet: لا يمكن تغيير أي شيء هنا',
  'refuse.partnerMember.staffNumber': 'هذا الرقم لموظف في SeeBuyGet. يفتح الموظفون تطبيق الشريك من وحدة التحكم.',
  'partner.contact.title': '{name} جهة اتصالك في SeeBuyGet',
  'partner.contact.body': 'يتولى {name} متابعة {partner} ويساعد في وثائقكم وأسعاركم ومدفوعاتكم. تبيّن «الإعدادات» كيف تصلون إلى مكتبنا: اسألوا هناك عن {name}.',
  'staffNotice.partnerYours.title': 'أنت جهة اتصال أحد الشركاء',
  'staffNotice.partnerYours.body': 'أنت الآن تتابع شريكًا في {country}. افتحه لترى إلى أين وصل، ولترى تطبيقه كما يراه الشريك.',
  'staffNotice.partnerStuck.title': 'شريك لا يتقدم',
  'staffNotice.partnerStuck.body': 'لم يحدث شيء منذ أسبوع أو أكثر لدى شريك تتابعه في {country}، وهو لا يعمل بعد. افتحه لترى الخطوة التالية، ثم اتصل به.',
};
