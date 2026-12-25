/**
 * A SITE'S DAYS AND HOURS — when a depot or a yard is open, said the same way in the Fleet app that sets them and the
 * Business app that reads them. Kept under their fleet.* names; the Fleet app has them through its own catalog
 * (en.fleet.ts), the Business app adds them on its own (apps/business/english.ts).
 */
export const enSiteHours = {
  'fleet.sites.opens': 'Opens',
  'fleet.sites.closes': 'Closes',
  'fleet.sites.dayRun': '{from}–{to}',
  'fleet.sites.openRun': '{days} {hours}',
  'fleet.sites.closedRun': '{days} closed',
  'fleet.sites.baysCount': '{n, plural, one {# bay} other {# bays}}',
  'fleet.sites.loadsLine': 'Loading: {what}',
  'fleet.sites.receives': 'Receives goods: {hours}',
  'fleet.sites.closedDays': 'Closed on {days}',
  'fleet.sites.closedDaysMore': 'Closed on {days} and {n, plural, one {# more day} other {# more days}}',
};
