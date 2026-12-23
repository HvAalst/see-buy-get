/**
 * 2026-12-23 — THE LABELS OF THE CONSIGNMENT NOTE (consignment-note.page.ts): its title, and the name of each box of the CMR form. The note
 * is printed in English, with the languages its reader ticks beside it (the owner: "Add the languages but keep them optionally
 * to be selected by the user"). The words are those of the printed forms, not free translations.
 */
export const EN_NOTE_BOXES = {
  'cmr.title.international': 'International consignment note',
  'cmr.title.national': 'Consignment note',
  'cmr.box.sender': 'Sender (name, address, country)',
  'cmr.box.consignee': 'Consignee (name, address, country)',
  'cmr.box.delivery': 'Place of delivery of the goods (place, country)',
  'cmr.box.takingOver': 'Place and date of taking over the goods (place, country, date)',
  'cmr.box.documents': 'Documents attached',
  'cmr.box.marks': 'Marks and numbers',
  'cmr.box.packages': 'Number of packages',
  'cmr.box.packing': 'Method of packing',
  'cmr.box.nature': 'Nature of the goods',
  'cmr.box.statistical': 'Statistical number',
  'cmr.box.gross': 'Gross weight',
  'cmr.box.volume': 'Volume',
  'cmr.box.seals': 'Seals on the load — their numbers and what became of each',
  'cmr.box.gpsWatch': 'Positions for RO e-Transport — the GPS watch of each vehicle that carried it',
  'cmr.box.instructions': 'Sender’s instructions',
  'cmr.box.payment': 'Instructions as to payment for carriage',
  'cmr.box.established': 'Established in / on',
  'cmr.box.carrier': 'Carrier (name, address, country)',
  'cmr.box.successive': 'Successive carriers',
  'cmr.box.reservations': 'Carrier’s reservations and observations',
  'cmr.box.agreements': 'Special agreements',
  'cmr.box.paidBy': 'To be paid by',
  'cmr.box.cod': 'Cash on delivery',
  'cmr.box.signSender': 'Signature and stamp of the sender',
  'cmr.box.signCarrier': 'Signature and stamp of the carrier',
  'cmr.box.signConsignee': 'Goods received — signature and stamp of the consignee',
} as const;
