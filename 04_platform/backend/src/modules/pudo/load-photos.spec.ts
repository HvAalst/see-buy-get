import { loadPhotosOf } from './load-photos';

/** The photographs a load's note names, for the readers of the note (the owner, 2026-12-23: "I can't see the actual image"). */
describe('the photographs of a load', () => {
  const at = '2026-12-22T09:00:00.000Z';
  const later = '2026-12-22T09:40:00.000Z';
  const load = {
    inspection: { at, points: [{ point: 'left_side', photoRef: 'med_left' }, { point: 'doors', photoRef: 'med_doors' }] },
    loadSafety: { at, securementPhotoRef: 'med_secured' },
    proofOfDelivery: { at: later, receiverName: 'Achieng', photoRef: 'med_down', exceptions: [{ kind: 'damaged', photoRefs: ['med_dent', 'med_down'] }] },
  } as never;

  it('the sender reads every one the note names, in the order they were taken, each once', () => {
    expect(loadPhotosOf(load)).toEqual([
      { mediaId: 'med_left', of: 'inspected', at, point: 'left_side' },
      { mediaId: 'med_doors', of: 'inspected', at, point: 'doors' },
      { mediaId: 'med_secured', of: 'loaded', at },
      { mediaId: 'med_down', of: 'delivered', at: later },
      { mediaId: 'med_dent', of: 'found', at: later, found: 'damaged' },
    ]);
  });

  it('the business it was sent to reads how it came, never how it was loaded', () => {
    expect(loadPhotosOf(load, 'consignee').map((p) => p.mediaId)).toEqual(['med_down', 'med_dent']);
  });

  it('nothing taken: nothing', () => {
    expect(loadPhotosOf({} as never)).toEqual([]);
    expect(loadPhotosOf({ proofOfDelivery: { at, receiverName: 'Achieng' } } as never)).toEqual([]);
  });
});
