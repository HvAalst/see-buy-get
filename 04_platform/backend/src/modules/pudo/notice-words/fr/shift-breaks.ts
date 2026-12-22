import type { EN_SHIFT_BREAKS } from '../en/shift-breaks';

/** Français — version 1 of en/shift-breaks.ts (2026-12-22), key for key. Generated from translations/fr: edit there, not here. */
export const FR_SHIFT_BREAKS: Record<keyof typeof EN_SHIFT_BREAKS, string> = {
  'refuse.fleet.breakRange': 'Une pause dure de {min} à {max} minutes',
  'shiftBreak.due.title': 'C’est l’heure de la pause',
  'shiftBreak.due.bodyAfterBreak': 'Vous êtes en service depuis {h, plural, one {# heure} other {# heures}} et {m, plural, one {# minute} other {# minutes}} depuis votre dernière pause. Faites-en une dès que vous pouvez vous arrêter en toute sécurité : rien de nouveau ne vous parvient pendant ce temps.',
  'shiftBreak.due.bodyFromStart': 'Vous êtes en service depuis {h, plural, one {# heure} other {# heures}} et {m, plural, one {# minute} other {# minutes}} sans pause. Faites-en une dès que vous pouvez vous arrêter en toute sécurité : rien de nouveau ne vous parvient pendant ce temps.',
  'shiftBreak.over.title': 'Votre pause est terminée',
  'shiftBreak.over.body': '{count, plural, =0 {Les offres vous parviennent de nouveau dès maintenant.} one {Une offre vous attend.} other {# offres vous attendent.}}',
  'shiftBreak.idle.title': 'Votre service a été terminé pour vous',
  'shiftBreak.idle.body': 'Votre service a dépassé sa limite de {limit} heures, sans rien à bord et sans signe d’activité depuis {idle} heures : il a donc été terminé à {time}, votre dernier signe d’activité. Votre repos compte à partir de ce moment.',
  'shiftBreak.idle.office.title': 'Le service de {name} a été terminé par SeeBuyGet',
  'shiftBreak.idle.office.body': 'Il a dépassé sa limite de {limit} heures, sans rien à bord et sans signe d’activité depuis {idle} heures : SeeBuyGet l’a donc terminé à {time}, le dernier signe d’activité. Le repos de {name} compte à partir de ce moment.',
  'refuse.fleet.weeklyRestFirst': 'Reposez-vous d’abord : il n’y a pas eu de repos ininterrompu de {needed} heures au cours des 7 derniers jours. Vous pouvez commencer à partir de {time} ; nous vous le dirons alors.',
  'refuse.dispatch.weekHoursOver': 'En service {hours} h cette semaine — au-delà des {limit} h de la semaine. Livrez ce qui est à bord ; rien de nouveau avant que la semaine recommence le dimanche',
  'shiftWeek.near.title': 'Vos heures de la semaine sont presque atteintes',
  'shiftWeek.near.body': 'Vous avez été en service {hours} heures cette semaine, et la limite de la semaine est de {limit}. Ensuite, vous livrez ce qui est à bord et ne prenez rien de nouveau jusqu’à dimanche.',
  'shiftWeek.over.title': 'Vos heures de la semaine sont atteintes',
  'shiftWeek.over.body': 'Vous avez été en service {hours} heures cette semaine, au-delà de la limite de {limit}. Livrez ce qui est à bord ; rien de nouveau ne vous parvient avant que la semaine recommence le dimanche.',
  'shiftWeek.office.title': '{name} a atteint les heures de la semaine',
  'shiftWeek.office.body': '{name} a été en service {hours} heures cette semaine ; la limite est de {limit}. Il livre ce qui est à bord et ne prend rien de nouveau jusqu’à dimanche. Ne prévoyez aucun nouveau chargement pour lui d’ici là.',
  'shiftBreak.idle.office.manyTitle': '{n, plural, one {# service a été terminé par SeeBuyGet} other {# services ont été terminés par SeeBuyGet}}',
  'shiftBreak.idle.office.manyBody': 'Les services de {names}{more, plural, =0 {} one { et d’un autre chauffeur} other { et de # autres chauffeurs}} ont dépassé leur limite, sans rien à bord et sans signe d’activité depuis {idle} heures : SeeBuyGet a donc terminé chacun à son dernier signe d’activité. Leur repos compte à partir de ce moment.',
};
