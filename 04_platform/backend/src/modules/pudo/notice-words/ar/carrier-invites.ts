import type { EN_CARRIER_INVITES } from '../en/carrier-invites';

export const AR_CARRIER_INVITES: Record<keyof typeof EN_CARRIER_INVITES, string> = {
  'carrierInvite.signedUp.title': 'سجّلت {name} بدعوتك',
  'carrierInvite.signedUp.body': 'سجّلت شركة النقل التي دعوتها باسم {name}. يتحقق فريق SeeBuyGet من مستنداتها أولًا. نخبرك عندما يُسمح لها بالعمل، وعندها تستطيع أن تعرض عليك عقدها. ليس عليك فعل شيء.',
  'carrierInvite.ready.title': 'يمكن لـ{name} العمل الآن',
  'carrierInvite.ready.body': 'تحقق فريق SeeBuyGet من {name}، شركة النقل التي دعوتها. طُلب منها تسجيل عقدها معك. ستقرؤه في «الناقلون»، ويقبله هناك مالك نشاطك التجاري.',
  'carrierInvite.ask.title': '{name} في انتظار عقدك',
  'carrierInvite.ask.body': 'سجّلت بدعوة من {name}، وأصبح بإمكان أسطولك العمل الآن. سجّل عقدك مع {name} من هذا الإشعار، أو من الطلبات › العقود. يُعرض على {name} في التطبيق، ويقبله مالك الحساب هناك. لا يتم الاتفاق على شيء قبل ذلك.',
  'refuse.carrierInvite.notCheckedYet': 'يمكنك دعوة شركة نقل بعد أن يتحقق فريقنا من نشاطك التجاري، لتثق بالاسم المكتوب في الدعوة',
  'refuse.carrierInvite.nameTheCarrier': 'اكتب اسم شركة النقل',
  'refuse.carrierInvite.tooManyOpen': 'لديك {most} دعوة مفتوحة: اسحب أولًا ما لا تحتاج إليه',
  'refuse.carrierInvite.tooManyToday': 'أنشأت {most} دعوة اليوم: أنشئ المزيد غدًا',
  'refuse.carrierInvite.noSuchInvitation': 'لم تعد هذه الدعوة موجودة',
  'refuse.carrierInvite.usedAlready': 'استخدمت {name} هذه الدعوة بالفعل: عندما تعرض عليك عقدًا يمكنك رفضه',
  'refuse.carrierInvite.codeUnknown': 'هذا الرمز غير معروف. ربما فيه حرف خاطئ، أو استُخدم من قبل، أو انتهت مدته: اطلب رمزًا جديدًا ممن أرسله',
  'refuse.carrierInvite.tooManyCodes': 'رموز كثيرة جدًا لم تتطابق: انتظر ساعة، أو اطلب من النشاط التجاري رابطًا جديدًا',
  'refuse.carrierInvite.businessOnly': 'النشاط التجاري هو من يدعو شركة النقل: سجّل الدخول إلى نشاطك التجاري',
  'refuse.carrierInvite.viewer': 'المُشاهد يقرأ هذا؛ ويقوم به أحد موظفي الشركة ممن يحق لهم التصرف',
};
