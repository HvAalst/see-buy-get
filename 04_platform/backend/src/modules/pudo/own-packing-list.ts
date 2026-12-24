import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import type { Freight } from './dispatch.types';

/**
 * 2026-12-24 — THE PACKING LIST A SENDER ALREADY HAS (the owner: "more advanced that companies put their packing list"). A company's own
 * system prints one, and it was typed over here or left out. Now the file goes with the load, a PDF or a photograph: beside our own list
 * where there is one, named in box 5 of the consignment note, and opened by whoever reads that note — the sender, the driver who has the
 * load and their fleet, and the business it was sent to.
 *
 * The sender's to add, change or take off until the goods are taken over; from then on it is a paper that travelled with them, and it is
 * kept and deleted with the load's photographs. Never on the board: whoever only looks at a load is not told what is in it.
 */
export class OwnPackingList {
  mediaId!: string;
  contentType!: string;
  at!: string;
  /** Who added it. */
  by!: string;
}

/** What its readers are told: that there is one, since when, and whether it is a PDF. The file itself is opened through the load. */
export class OwnPackingListView {
  @ApiProperty() at!: string;
  @ApiProperty() pdf!: boolean;
}

export class OwnPackingListDto {
  /** The file: a PDF, or a photograph of the list, as data:application/pdf;base64,… */
  @ApiProperty() @IsString() dataUrl!: string;
}

export function ownPackingListOf(f: Pick<Freight, 'ownPackingList'>): OwnPackingListView | undefined {
  return f.ownPackingList ? { at: f.ownPackingList.at, pdf: f.ownPackingList.contentType === 'application/pdf' } : undefined;
}

/** Box 5 of the consignment note: what accompanies the goods. */
export function ownPackingListLine(f: Pick<Freight, 'ownPackingList'>): string | undefined {
  const own = ownPackingListOf(f);
  return own ? `The sender’s own packing list (${own.pdf ? 'a PDF' : 'a photograph of it'})` : undefined;
}
