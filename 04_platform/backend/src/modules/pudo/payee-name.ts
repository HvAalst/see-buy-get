import type { AgentService } from './agent.service';
import type { DriverService } from './driver.service';
import type { FleetManagerService } from './fleet-manager.service';
import type { MdpService } from './mdp.service';
import type { PartnerPayeeKind } from './partner-ledger.service';

/** Who keeps the names of the hands a partner pays. */
export interface PayeeNames {
  agents?: AgentService;
  mdps?: MdpService;
  drivers?: DriverService;
  fleets?: FleetManagerService;
}

/** A hand by the name the partner knows it by — it contracts them — and never a phone number. Nothing for one this server no longer knows. */
export function payeeNameOf(from: PayeeNames, kind: PartnerPayeeKind, id: string): string | undefined {
  try {
    if (kind === 'shop') return from.agents?.get(id).shopName;
    if (kind === 'hub') return from.mdps?.require(id).name;
    if (kind === 'driver') return from.drivers?.get(id).displayName;
    const fleet = from.fleets?.get(id);
    return fleet?.tradingName ?? fleet?.companyName;
  } catch {
    return undefined;
  }
}
