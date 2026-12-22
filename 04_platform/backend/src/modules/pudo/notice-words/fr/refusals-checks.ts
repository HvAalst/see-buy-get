import type { EN_REFUSALS_CHECKS } from '../en/refusals-checks';

/** Français — version 1 of en/refusals-checks.ts (2026-12-22), key for key. Generated from translations/fr: edit there, not here. */
export const FR_REFUSALS_CHECKS: Record<keyof typeof EN_REFUSALS_CHECKS, string> = {
  'refuse.check.thisRider': 'Ce coursier',
  'refuse.check.capUnseenShop': '{who} détient {holds, plural, one {# colis} other {# colis}} ; un coursier dont la pièce d’identité n’a pas encore été vue en porte au plus {cap} ici. Envoyez une photo de votre carte d’identité depuis l’écran d’accueil de l’application Driver : une fois que SeeBuyGet l’a vue, la limite augmente à chaque colis remis.',
  'refuse.check.capUnseenRider': '{who} porte {holds, plural, one {# colis} other {# colis}} ; un coursier dont la pièce d’identité n’a pas encore été vue en porte au plus {cap} ici. Envoyez une photo de votre carte d’identité depuis l’écran d’accueil de l’application Driver : une fois que SeeBuyGet l’a vue, la limite augmente à chaque colis remis.',
  'refuse.check.capShop': '{who} détient {holds, plural, one {# colis} other {# colis}} ; un nouveau point relais en détient au plus {cap} ici pour le moment. La limite augmente de un à chaque colis remis ({completed} jusqu’ici) et est levée après {liftedAfter}.',
  'refuse.check.capRider': '{who} porte {holds, plural, one {# colis} other {# colis}} ; un nouveau coursier indépendant en porte au plus {cap} ici pour le moment. La limite augmente de un à chaque colis remis ({completed} jusqu’ici) et est levée après {liftedAfter}.',
  'refuse.check.codesPaused': 'Trop de codes ont été demandés ces derniers temps : leur envoi par SMS est suspendu. Réessayez plus tard.',
  'refuse.check.codeToNumber': 'Le code n’a pas pu être envoyé par SMS au numéro de {party}. Réessayez dans une minute.',
  'refuse.check.codeNotTexted': 'Le code n’a pas pu être envoyé par SMS. Réessayez dans une minute.',
  'refuse.check.codeNotSentThatWay': 'Le code n’a pas pu être envoyé de cette façon. Réessayez dans une minute.',
  'refuse.check.codeNotTextedToNumber': 'Le code n’a pas pu être envoyé par SMS à ce numéro. Réessayez dans une minute.',
  'refuse.check.codeNotSent': 'Nous n’avons pas pu envoyer le code à l’instant. Réessayez dans un moment.',
  'refuse.check.towNotCarOrVan': 'Une remorque est tractée par une voiture ou une camionnette, pas par un véhicule de type {vehicleClass}',
  'refuse.check.towSayLimits': 'Indiquez d’abord ce que {plate} peut tracter, avec et sans freins, d’après sa carte grise',
  'refuse.check.towUnbrakedTooHeavy': 'Une remorque sans freins pèse au plus {max} kg chargée : celle-ci pèse {kg} kg',
  'refuse.check.towOverLimitBraked': '{plate} peut tracter {may} kg avec freins : cette remorque pèse {kg} kg',
  'refuse.check.towOverLimitUnbraked': '{plate} peut tracter {may} kg sans freins : cette remorque pèse {kg} kg',
  'refuse.check.towSayGross': 'Indiquez le poids maximal de {plate} elle-même, d’après sa carte grise : la validité de votre permis pour cette remorque dépend des deux ensemble',
  'refuse.check.towNlBe': 'La camionnette et la remorque pèsent ensemble {total} kg : aux Pays-Bas, cela exige la catégorie BE sur votre permis',
  'refuse.check.towNlBeOr96': 'La camionnette et la remorque pèsent ensemble {total} kg : aux Pays-Bas, cela exige la catégorie BE, ou B avec le code 96, sur votre permis',
  'refuse.check.towUgBe': 'Une remorque de plus de 750 kg en Ouganda exige la catégorie BE sur votre permis',
  'refuse.check.towElsewhere': 'En {country}, une voiture ou une camionnette tracte une remorque jusqu’à 750 kg avec le permis ordinaire ; une remorque plus lourde attend que la loi soit confirmée',
  'refuse.check.bagPlacesWrong': 'Indiquez combien de sacs peuvent tenir au sol chez vous en même temps : un nombre entier de {min} à {max}',
  'refuse.check.sortPerDayWrong': 'Indiquez combien de colis vous triez par jour : un nombre entier de {min} à {max}',
  'refuse.check.dangerousGoodsGap': 'Ces marchandises sont déclarées dangereuses : indiquez leur numéro ONU, leur désignation officielle de transport et leur classe, comme sur leur fiche de données de sécurité — la lettre de voiture les imprime et les documents du chauffeur en ont besoin.',
};
