import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MediaService } from './media.service';
import { UploadPaperDto } from './pudo.dto';
import { bodyLimitFor } from '../../body-limits';
import { UPLOAD_LIMITS } from '../../foundation/media/upload-limits';

/**
 * 2026-11-03 — A PERSON'S PAPER AS A PHOTO OR A PDF (the owner, of a shop's ID and trading licence: "photo or pdf for both
 * docs"): kept as photos are, up to a company paper's size; a PDF's small copy is a tile that says PDF.
 */
describe('a paper, a photo or a PDF', () => {
  const pdf = `data:application/pdf;base64,${Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF').toString('base64')}`;

  it('takes a PDF for an ID or a licence, and shows it in the strip as a PDF tile', () => {
    const media = new MediaService();
    const { mediaId } = media.uploadPaper({ ownerDid: 'did:glos:pudo-agent:x', kind: 'kyc_id', dataUrl: pdf });
    expect(media.blob(mediaId).contentType).toBe('application/pdf');
    const thumb = media.blob(mediaId, 'thumb');
    expect(thumb.contentType).toBe('image/svg+xml');
    expect(thumb.bytes.toString()).toMatch(/>PDF</);
    expect(thumb.bytes.toString()).not.toMatch(/<script|onload|href/i);
  });

  it('refuses a PDF where only a photo is taken, and what is not a paper at all', () => {
    const media = new MediaService();
    expect(() => media.upload({ ownerDid: 'did:x', kind: 'kyc_id', dataUrl: pdf })).toThrow();
    expect(() => media.uploadPaper({ ownerDid: 'did:x', kind: 'kyc_licence', dataUrl: 'data:text/html;base64,PGgxPmhpPC9oMT4=' })).toThrow();
  });

  it('takes the shop’s front as a PDF too, and says until when an upload nobody has used is kept — and nothing once it is', () => {
    const media = new MediaService();
    const shop = 'did:glos:pudo-agent:front';
    const { mediaId } = media.uploadPaper({ ownerDid: shop, kind: 'shop', dataUrl: pdf });
    expect(media.blob(mediaId).contentType).toBe('application/pdf');
    const [unused] = media.listForOwner(shop);
    expect(Date.parse(unused.unusedUntil!) - Date.parse(unused.createdAt)).toBe(48 * 3_600_000);
    media.link(mediaId, { type: 'agent', id: shop }, 'shop');
    expect(media.listForOwner(shop)[0].unusedUntil).toBeUndefined();
  });

  it('takes a fleet’s certificate and proof of address too, as a PDF — and no other kind of picture through this door (2026-12-25)', async () => {
    const media = new MediaService();
    for (const kind of ['kyc_registration', 'kyc_licence', 'kyc_id', 'kyc_address'] as const) {
      const { mediaId } = media.uploadPaper({ ownerDid: 'did:glos:person:owner', kind, dataUrl: pdf });
      expect([kind, media.blob(mediaId).contentType]).toEqual([kind, 'application/pdf']);
    }
    const refused = async (kind: string) => (await validate(plainToInstance(UploadPaperDto, { kind, dataUrl: pdf }))).length > 0;
    expect([await refused('kyc_registration'), await refused('kyc_address'), await refused('avatar'), await refused('hazard')]).toEqual([false, false, true, true]);
  });

  it('is sent to a door that takes a company paper’s size', () => {
    expect(bodyLimitFor('/v1/sbg/media/paper').most).toBe(UPLOAD_LIMITS.document);
    expect(bodyLimitFor('/v1/sbg/media').most).toBe(UPLOAD_LIMITS.photo);
  });
});
