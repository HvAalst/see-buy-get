import type { EN_LEFT_ABOARD } from '../en/left-aboard';

/** Français — version 1 of en/left-aboard.ts (2026-12-22), key for key. Generated from translations/fr: edit there, not here. */
export const FR_LEFT_ABOARD: Record<keyof typeof EN_LEFT_ABOARD, string> = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {Le sac {bags} est encore à bord. Dites pourquoi il reste avec vous avant de terminer votre service.} other {# sacs sont encore à bord ({bags}). Dites pourquoi ils restent avec vous avant de terminer votre service.}}',
  'refuse.leftAboard.otherNeedsWords': 'Dites en quelques mots pourquoi les sacs restent à bord',
  'refuse.leftAboard.workedSince': 'Votre service a continué après que vous l’avez terminé : vous avez traité un chargement ou un sac à {time}. Terminez-le maintenant.',
  'leftAboard.reason.several_days': 'un départ sur plusieurs jours',
  'leftAboard.reason.breakdown': 'une panne',
  'leftAboard.reason.closed': 'le hub ou le point relais était fermé',
  'leftAboard.reason.other': 'une autre raison donnée par le chauffeur',
  'leftAboard.reason.staff': 'le service a été terminé par l’équipe SeeBuyGet',
  'leftAboard.reason.system': 'le service a été terminé pour le chauffeur',
  'scanNote.leftAboard': 'gardé à bord de son véhicule à la fin du service : {reason}',
  'leftAboard.place.title': '{count, plural, one {Un sac pour vous reste dans son véhicule} other {# sacs pour vous restent dans leur véhicule}}',
  'leftAboard.place.body': '{driver} a terminé son service avec {bags} encore à bord : {reason}. Attendez-vous à {count, plural, one {le recevoir} other {les recevoir}} lors d’un service ultérieur.',
  'leftAboard.place.staffBody': '{bags} {count, plural, one {est} other {sont}} dans un véhicule qui ne roule plus pour le moment. L’équipe SeeBuyGet {count, plural, one {vous le fait} other {vous les fait}} apporter autrement.',
  'refuse.leftAboard.notAllowed': '{count, plural, one {Le sac {bags} est encore à bord.} other {# sacs sont encore à bord ({bags}).}} Dans ce pays, les sacs ne peuvent pas rester à bord pendant la nuit : déposez-les dans un hub ou un point relais, puis terminez votre service.',
  'refuse.leftAboard.whereKept': 'Dites où les sacs sont gardés pendant la nuit avant de terminer votre service',
};
