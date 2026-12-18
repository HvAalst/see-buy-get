/**
 * 2026-12-18 — A DRIVER'S BREAK WITHIN A SHIFT, AND A SHIFT LEFT RUNNING (the owner: "build 1 to 5"; ../../shift-breaks.ts): the
 * refusal of a break of no sensible length, the quiet bell that a break is due, the bell at a break's end, and the bell that a shift
 * left running was ended at its last sign of work. Said to the driver only — never to a sender or a receiver.
 * English; the other languages beside it (../<lang>/shift-breaks.ts).
 */
export const EN_SHIFT_BREAKS = {
  'refuse.fleet.breakRange': 'A break lasts from {min} to {max} minutes',
  'shiftBreak.due.title': 'Time for a break',
  'shiftBreak.due.bodyAfterBreak': 'You have been on shift for {h, plural, one {# hour} other {# hours}} and {m, plural, one {# minute} other {# minutes}} since your last break. Take one when you can stop safely: nothing new reaches you while it lasts.',
  'shiftBreak.due.bodyFromStart': 'You have been on shift for {h, plural, one {# hour} other {# hours}} and {m, plural, one {# minute} other {# minutes}} without a break. Take one when you can stop safely: nothing new reaches you while it lasts.',
  'shiftBreak.over.title': 'Your break is over',
  'shiftBreak.over.body': '{count, plural, =0 {Offers reach you again from now.} one {One offer is waiting for you.} other {# offers are waiting for you.}}',
  'shiftBreak.idle.title': 'Your shift was ended for you',
  'shiftBreak.idle.body': 'Your shift ran past its limit of {limit} hours with nothing aboard and no sign of work for {idle} hours, so it was ended at {time}, your last sign of work. Your rest counts from then.',
  'shiftBreak.idle.office.title': 'The shift of {name} was ended by SeeBuyGet',
  'shiftBreak.idle.office.body': 'It ran past its limit of {limit} hours with nothing aboard and no sign of work for {idle} hours, so SeeBuyGet ended it at {time}, the last sign of work. The rest of {name} counts from then.',
  'refuse.fleet.weeklyRestFirst': 'Rest first: there was no unbroken rest of {needed} hours in the last 7 days. You can start from {time}; we will tell you then.',
  'refuse.dispatch.weekHoursOver': 'On shift {hours} h this week — over the week’s {limit} h. Deliver what is aboard; nothing new until the week starts again on Sunday',
  'shiftWeek.near.title': 'Your week’s hours are nearly reached',
  'shiftWeek.near.body': 'You have been on shift {hours} hours this week, and the week’s limit is {limit}. After it you deliver what is aboard and take nothing new until Sunday.',
  'shiftWeek.over.title': 'Your week’s hours are reached',
  'shiftWeek.over.body': 'You have been on shift {hours} hours this week, over the limit of {limit}. Deliver what is aboard; nothing new reaches you until the week starts again on Sunday.',
  'shiftWeek.office.title': '{name} has reached the week’s hours',
  'shiftWeek.office.body': '{name} has been on shift {hours} hours this week; the limit is {limit}. They deliver what is aboard and take nothing new until Sunday. Plan no new load for them until then.',
  'shiftBreak.idle.office.manyTitle': '{n, plural, one {# shift was ended by SeeBuyGet} other {# shifts were ended by SeeBuyGet}}',
  'shiftBreak.idle.office.manyBody': 'The shifts of {names}{more, plural, =0 {} one { and one more driver} other { and # more drivers}} ran past their limit with nothing aboard and no sign of work for {idle} hours, so SeeBuyGet ended each at its last sign of work. Their rest counts from then.',
} as const;
