/**
 * 2026-12-18 — A DRIVER'S SHIFTS AS A SPREADSHEET FILE (the owner: "1 to 4 it is"; ../../shift-export.ts): the file's column names,
 * the kind of each row, how a shift ended and how a break did — in the language the app asks in, as every word a person reads is.
 * Times stay ISO 8601 and the columns keep their order whatever the language, so a sheet built on the file reads every language.
 * English; the other languages beside it (../<lang>/shift-export.ts).
 */
export const EN_SHIFT_EXPORT = {
  'shiftFile.col.row': 'Row',
  'shiftFile.col.shift': 'Shift',
  'shiftFile.col.driver': 'Driver',
  'shiftFile.col.from': 'From',
  'shiftFile.col.to': 'To',
  'shiftFile.col.howEnded': 'How it ended',
  'shiftFile.col.hoursOnShift': 'Hours on shift',
  'shiftFile.col.hoursOnBreak': 'Hours on break',
  'shiftFile.col.vehicle': 'Vehicle',
  'shiftFile.col.bagsKept': 'Bags kept aboard',
  'shiftFile.col.whyKept': 'Why bags stayed aboard',
  'shiftFile.row.shift': 'Shift',
  'shiftFile.row.break': 'Break',
  'shiftFile.row.rest': 'Rest (a new working day after it)',
  'shiftFile.ended.driver': 'By the driver',
  'shiftFile.ended.office': 'By the fleet office',
  'shiftFile.ended.staff': 'By SeeBuyGet staff',
  'shiftFile.ended.staffStop': 'By SeeBuyGet staff, who stopped the driver from driving',
  'shiftFile.ended.papers': 'By SeeBuyGet: a paper of the driver ran out',
  'shiftFile.ended.idle': 'By SeeBuyGet at the last sign of work',
  'shiftFile.ended.leftFleet': 'As the driver left the fleet',
  'shiftFile.ended.running': 'On shift now',
  'shiftFile.ended.unknown': 'Not recorded',
  'shiftFile.break.asPlanned': 'As planned',
  'shiftFile.break.endedEarly': 'Ended early by the driver (planned until {until})',
  'shiftFile.break.running': 'On a break now',
  'shiftFile.rest.stood': 'The vehicle stood still and no work was done',
  'shiftFile.rest.said': 'Said by the driver',
} as const;
