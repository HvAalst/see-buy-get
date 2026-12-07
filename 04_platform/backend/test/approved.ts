import type { INestApplication } from '@nestjs/common';
import { DriverService } from '../src/modules/pudo/driver.service';

/**
 * A driver staff have vetted: their papers sent and approved, their record clear — on the road.
 *
 * Since 2026-12-07 a driver who may not drive takes on nothing new: a load a test sets on a driver by hand is taken over
 * only by a driver who could have claimed it. A truck driver onboarded over the wire starts as a draft until this.
 */
export function approved(app: INestApplication, did: string): void {
  const drivers = app.get(DriverService);
  drivers.submitKyc(did, { idCopyRef: 'id.jpg', licenceCopyRef: 'licence.jpg' });
  drivers.decideKyc(did, true, 'Test', undefined, true);
}
