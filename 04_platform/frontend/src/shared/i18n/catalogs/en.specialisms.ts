/**
 * WHAT A CLEARING AGENT SAYS THEY HANDLE — on the front door's agent pages and where a business picks an agent for an
 * import. Kept under their home.* names; the front door has them through its own catalog (en.home.ts), the Business
 * app adds them on its own (apps/business/english.ts).
 */
export const enSpecialisms = {
  'home.agents.spec.sea_container': 'Sea containers',
  'home.agents.spec.air_freight': 'Air freight',
  'home.agents.spec.vehicles': 'Vehicles and plant',
  'home.agents.spec.bulk_breakbulk': 'Bulk and breakbulk',
  'home.agents.spec.project_heavy_lift': 'Project and heavy lift',
  'home.agents.spec.perishables': 'Perishables',
  'home.agents.spec.livestock': 'Livestock',
  'home.agents.spec.pharma_cold_chain': 'Pharmaceuticals and cold chain',
  'home.agents.spec.dangerous_goods': 'Dangerous goods',
  'home.agents.spec.personal_effects': 'Personal effects and removals',
  'home.agents.spec.courier_express': 'Courier and express consignments',
  'home.agents.spec.bonded_transit': 'Goods in bonded transit',
  /* 2026-12-28 — WHERE GOODS ARE CLEARED, picked on a map (shared/ui/ClearancePlaceSheet.tsx): for whoever looks for an agent, and for
     the agent that says where it works. */
  'clearplace.kind.port': 'Port',
  'clearplace.kind.airport': 'Airport',
  'clearplace.kind.border': 'Border post',
  'clearplace.kind.inland': 'Inland customs station',
  'clearplace.searchPh': 'Name, town or country',
  'clearplace.mapLabel': 'Map of ports, airports, border posts and inland customs stations',
  'clearplace.idle': 'Search by name, or tap a place on the map. Closer in, the map shows more of them.',
  'clearplace.loading': 'Getting the list of places…',
  'clearplace.failed': 'The list of places did not load. You can still search with the words you type.',
  'clearplace.none': 'No place on the map is called “{q}”.',
  'clearplace.nearTap': 'Nearest to where you tapped',
  'clearplace.nearName': 'Nearest to {where}',
  'clearplace.away': '{km} km away',
  'clearplace.agents': '{n, plural, =0 {No clearing agent here yet} one {# clearing agent here} other {# clearing agents here}}',
  // 2026-12-28 — clearing work put out at a place, for agents to offer on.
  'clearplace.jobs': '{n, plural, one {# clearing job open} other {# clearing jobs open}}',
  'clearplace.words': 'Use “{q}” as I typed it',
  'clearplace.any': 'Any place',
  'clearplace.add': 'Add this place',
  'clearplace.drop': 'Take this place off',
  'clearplace.chosen': '{n, plural, one {# place chosen} other {# places chosen}}',
};
