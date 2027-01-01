import type { EN_LEFT_ABOARD } from '../en/left-aboard';

export const NL_LEFT_ABOARD: Record<keyof typeof EN_LEFT_ABOARD, string> = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {Zak {bags} ligt nog in je voertuig. Zeg waarom hij bij je blijft voordat je je dienst beëindigt.} other {Er liggen nog # zakken in je voertuig ({bags}). Zeg waarom ze bij je blijven voordat je je dienst beëindigt.}}',
  'refuse.leftAboard.otherNeedsWords': 'Zeg in een paar woorden waarom de zakken in het voertuig blijven',
  'refuse.leftAboard.workedSince': 'Je dienst ging door nadat je hem beëindigde: je werkte om {time} aan een lading of een zak. Beëindig hem nu.',
  'leftAboard.reason.several_days': 'een rit van meerdere dagen',
  'leftAboard.reason.breakdown': 'pech onderweg',
  'leftAboard.reason.closed': 'de hub of winkel was dicht',
  'leftAboard.reason.other': 'een andere reden die de chauffeur gaf',
  'leftAboard.reason.staff': 'de dienst werd beëindigd door medewerkers van SeeBuyGet',
  'leftAboard.reason.system': 'de dienst werd voor de chauffeur beëindigd',
  'scanNote.leftAboard': 'in het voertuig gebleven toen de dienst eindigde: {reason}',
  'leftAboard.place.title': '{count, plural, one {Een zak voor jou blijft in het voertuig} other {# zakken voor jou blijven in het voertuig}}',
  'leftAboard.place.body': '{driver} beëindigde de dienst met {bags} nog in het voertuig: {reason}. Verwacht {count, plural, one {hem} other {ze}} bij een volgende dienst.',
  'leftAboard.place.staffBody': '{bags} {count, plural, one {ligt} other {liggen}} in een voertuig dat nu niet verder rijdt. Medewerkers van SeeBuyGet laten {count, plural, one {hem} other {ze}} op een andere manier bij je brengen.',
  'refuse.leftAboard.notAllowed': '{count, plural, one {Zak {bags} ligt nog in je voertuig.} other {Er liggen nog # zakken in je voertuig ({bags}).}} In dit land mogen zakken niet \'s nachts in het voertuig blijven: geef ze af bij een hub of een winkel en beëindig dan je dienst.',
  'refuse.leftAboard.whereKept': 'Zeg waar de zakken vannacht blijven voordat je je dienst beëindigt',
};
