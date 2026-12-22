import type { EN_STAFF_ORDERS } from '../en/staff-orders';

/** Français — version 1 of en/staff-orders.ts (2026-12-22), key for key. Generated from translations/fr: edit there, not here. */
export const FR_STAFF_ORDERS: Record<keyof typeof EN_STAFF_ORDERS, string> = {
  'vehicle.offRoad.outOfService': 'Hors service — l’équipe SeeBuyGet : “{reason}”',
  'refuse.vehicle.outOfServiceRetired': '{plate} est retiré : il n’y a rien à mettre hors service',
  'refuse.vehicle.alreadyOutOfService': '{plate} est déjà hors service',
  'refuse.vehicle.outOfServiceNeedsWhy': 'Indiquez pourquoi ce véhicule est hors service : le transporteur et le chauffeur voient vos mots',
  'refuse.vehicle.notOutOfService': '{plate} n’est pas hors service : il n’y a rien à lever',
  'refuse.vehicle.outOfServiceAgainSince': '{plate} a été de nouveau mis hors service depuis votre lecture, pour un motif que vous n’avez pas vu : relisez-le avant de le remettre en service',
  'refuse.vehicle.backInServiceNeedsWhy': 'Indiquez pourquoi ce véhicule peut de nouveau être utilisé : le transporteur et le chauffeur voient vos mots',
  'refuse.driver.offRoad.vehicleOutOfService': 'le véhicule de ce service, {plate}, est hors service sur ordre de l’équipe SeeBuyGet — ce qui est à bord est toujours livré ; rien de nouveau n’y est pris en charge',
  'refuse.vehicleCare.outOfServiceByStaff': 'L’équipe SeeBuyGet a mis {plate} hors service. Elle a écrit : “{reason}” Seule l’équipe SeeBuyGet le remet en service : pour répondre, écrivez à SeeBuyGet depuis l’aide.',
  'refuse.controller.vehicleOrderNamed': 'Seule l’équipe SeeBuyGet met un véhicule hors service ou le remet en service, depuis sa propre connexion d’équipe — la clé d’exploitation partagée ne dit pas qui est au clavier',
  'refuse.fleetManager.codeRotateNeedsWhy': 'Indiquez pourquoi ce transporteur reçoit un nouveau code de connexion : le transporteur est informé de vos mots',
  'vehicleOrder.out.title': 'L’équipe SeeBuyGet a mis {plate} hors service',
  'vehicleOrder.out.body': 'L’équipe a écrit : “{reason}” Ce qui est à bord de {plate} est toujours livré. Il ne commence aucun nouveau service, ne prend en charge aucun nouveau travail et n’est mis sur aucun nouveau départ tant que l’équipe ne l’a pas remis en service. Pour répondre, écrivez à SeeBuyGet depuis l’aide.',
  'vehicleOrder.back.title': '{plate} est de nouveau en service',
  'vehicleOrder.back.body': 'L’équipe SeeBuyGet a remis {plate} en service. Elle a écrit : “{reason}”',
  'fleetCode.staff.title': 'L’équipe SeeBuyGet a donné un nouveau code de connexion à votre transporteur',
  'fleetCode.staff.body': 'Elle a écrit : “{reason}” L’ancien code ne fonctionne plus. Lisez le nouveau dans Tableau de bord, puis Code de connexion du transporteur. Les responsables continuent de se connecter avec leur propre téléphone et leur code PIN.',
  'fleetCode.staff.bodyOffice': 'Elle a écrit : “{reason}” L’ancien code ne fonctionne plus. Lisez le nouveau dans Tableau de bord, puis Code de connexion du transporteur. Les responsables continuent de se connecter avec leur propre téléphone et leur code PIN. Questions : {office}.',
  'partner.removed.title': 'Vous avez été retiré de {partner}',
  'partner.removed.what': 'L’équipe SeeBuyGet vous a retiré de {partner}. Vous ne pouvez plus l’ouvrir dans l’application Partner.',
  'partner.removed.next': 'Si vous pensez que c’est une erreur, écrivez à SeeBuyGet depuis l’aide.',
  'partner.removed.nextOffice': 'Si vous pensez que c’est une erreur, contactez le bureau SeeBuyGet : {office}.',
};
