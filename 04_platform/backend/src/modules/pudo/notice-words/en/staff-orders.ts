/**
 * 2026-12-09 — what SeeBuyGet staff order, and who is told (w2-fleet): one vehicle out of service and back (../../vehicle.service.ts),
 * a fleet's sign-in code given anew by staff (../../fleet-manager.service.ts), and a person taken out of a partner by staff
 * (../../partner-member.service.ts). Who is told reads "SeeBuyGet staff" and, where the country set one, its office — never the
 * name of who of staff did it. English; the other languages beside it (../<lang>/staff-orders.ts).
 */
export const EN_STAFF_ORDERS = {
  'vehicle.offRoad.outOfService': 'Out of service — SeeBuyGet staff: “{reason}”',
  'refuse.vehicle.outOfServiceRetired': '{plate} is retired: there is nothing to take out of service',
  'refuse.vehicle.alreadyOutOfService': '{plate} is out of service already',
  'refuse.vehicle.outOfServiceNeedsWhy': 'Say why this vehicle is out of service: its fleet and its driver are shown your words',
  'refuse.vehicle.notOutOfService': '{plate} is not out of service: there is nothing to lift',
  'refuse.vehicle.outOfServiceAgainSince': '{plate} was taken out of service again since you read it, for a reason you have not seen: read it again before you put it back in service',
  'refuse.vehicle.backInServiceNeedsWhy': 'Say why this vehicle may be used again: its fleet and its driver are shown your words',
  'refuse.driver.offRoad.vehicleOutOfService': 'the vehicle of this shift, {plate}, is out of service by SeeBuyGet staff’s order — what is aboard is still delivered; nothing new is taken on in it',
  'refuse.vehicleCare.outOfServiceByStaff': 'SeeBuyGet staff took {plate} out of service. They wrote: “{reason}” Only SeeBuyGet staff put it back in service: to answer, write to SeeBuyGet from the help.',
  'refuse.controller.vehicleOrderNamed': 'Only SeeBuyGet staff take a vehicle out of service or put it back, from their own staff sign-in — the shared operator key cannot say who is at the keyboard',
  'refuse.fleetManager.codeRotateNeedsWhy': 'Say why this fleet gets a new sign-in code: the fleet is told your words',
  'vehicleOrder.out.title': 'SeeBuyGet staff took {plate} out of service',
  'vehicleOrder.out.body': 'Staff wrote: “{reason}” What is aboard {plate} is still delivered. It starts no new shift, takes on no new work and is put on no new run until staff put it back in service. To answer, write to SeeBuyGet from the help.',
  'vehicleOrder.back.title': '{plate} is back in service',
  'vehicleOrder.back.body': 'SeeBuyGet staff put {plate} back in service. They wrote: “{reason}”',
  'fleetCode.staff.title': 'SeeBuyGet staff gave your fleet a new sign-in code',
  'fleetCode.staff.body': 'They wrote: “{reason}” The old code no longer works. Read the new one in Dashboard, then Fleet sign-in code. Managers keep signing in with their own phone and PIN.',
  'fleetCode.staff.bodyOffice': 'They wrote: “{reason}” The old code no longer works. Read the new one in Dashboard, then Fleet sign-in code. Managers keep signing in with their own phone and PIN. Questions: {office}.',
  'partner.removed.title': 'You were taken out of {partner}',
  'partner.removed.what': 'SeeBuyGet staff took you out of {partner}. You can no longer open it in the Partner app.',
  'partner.removed.next': 'If you think this is a mistake, write to SeeBuyGet from the help.',
  'partner.removed.nextOffice': 'If you think this is a mistake, ask the SeeBuyGet office: {office}.',
} as const;
