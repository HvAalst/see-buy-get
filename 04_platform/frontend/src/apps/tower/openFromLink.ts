import { useEffect, useRef } from 'preact/hooks';
import { onLaunch } from '../../shared/launch';

/**
 * 2026-12-05 — A NOTICE OPENS THE CONSOLE AT ITS SCREEN: tapped on the computer (the worker opens the console at
 * `?go=<screen>`, and a console opened signed out keeps it until somebody signs in), or "Open" in the bell
 * (shared/launch.ts followLink, no page loaded again). Only a screen this person is offered opens; any other is left
 * where it is, and nothing is said: a notice is never the way to a screen somebody does not reach.
 */
export function useOpenFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void): void {
  // The latest way to go, whichever render it came from; the listener itself changes only with what is offered.
  const latest = useRef(go);
  latest.current = go;
  const offeredHere = offered.join(' ');
  useEffect(
    () =>
      onLaunch('go', (screen) => {
        if (offeredHere.split(' ').includes(screen)) latest.current(screen as S);
      }),
    [offeredHere],
  );
}

/**
 * 2026-12-09 — A NOTICE ABOUT ONE HUB OPENS ITS CARD (w-stop 1: a hub stopped by staff has held bags more than a day). The
 * link `?go=network&hub=<mdpId>` opens the network screen and asks it for that hub: one tap from the bell, or from the
 * notice on the computer. Only for somebody offered the network screen; anybody else is left where they are.
 */
export function useOpenHubFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, ask: (mdpId: string) => void): void {
  const latest = useRef({ go, ask });
  latest.current = { go, ask };
  const reaches = offered.includes('network' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('hub', (mdpId) => {
      latest.current.go('network' as S);
      latest.current.ask(mdpId);
    });
  }, [reaches]);
}

/**
 * 2026-12-16 — A NOTICE ABOUT ONE COUNTRY'S TICK LIST OPENS IT (an answer on it waits for a second person): the link
 * `?go=presence&checklist=<country>` opens Where we operate with that country's row open, its tick list in it — one tap from the
 * bell, or from the notice on the computer. Only for somebody offered that screen; anybody else is left where they are.
 */
export function useOpenChecklistFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (country: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('presence' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('checklist', (country) => {
      latest.current.go('presence' as S);
      latest.current.open(country);
    });
  }, [reaches]);
}

/**
 * 2026-12-17 (y6) — A NOTICE ABOUT ONE COMPANY'S TAKE-OUTS OPENS THEM (a night's look brought some in line with their payouts): the link
 * `?go=money&takeouts=<company>` opens Money at that company, its take-outs brought into sight and marked — one tap from the bell, or
 * from the notice on the computer. Only for somebody offered Money; anybody else is left where they are.
 */
export function useOpenTakeOutsFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (entityId: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('money' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('takeouts', (entityId) => {
      latest.current.go('money' as S);
      latest.current.open(entityId);
    });
  }, [reaches]);
}

/**
 * 2026-12-29 — A NOTICE ABOUT ONE COMPANY OPENS ITS PAGES (a partner without a contact, one that stands still, one that is yours now): the
 * link `?go=companies&company=<company>` opens the company's first page. Only for somebody offered the companies; anybody else is left
 * where they are.
 */
export function useOpenCompanyFromLink<S extends string>(offered: readonly S[], open: (entityId: string) => void): void {
  const latest = useRef(open);
  latest.current = open;
  const reaches = offered.includes('companies' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('company', (entityId) => latest.current(entityId));
  }, [reaches]);
}

/**
 * 2026-12-29 — A NOTICE ABOUT ONE MESSAGE OPENS IT (an email to a country's address that a partner did not answer in time, or passed on): the
 * link `?go=messages&message=<reference>` opens Messages with that one open. Only for somebody offered the messages; anybody else is left
 * where they are.
 */
export function useOpenMessageFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (reference: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('messages' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('message', (reference) => {
      latest.current.go('messages' as S);
      latest.current.open(reference);
    });
  }, [reaches]);
}

/**
 * 2026-12-31 — A NOTICE THAT A PRICE CARD WAITS OPENS THE STEPS AT IT (somebody made it ready, and somebody else approves it): the link
 * `?go=zoneprices&steps=<company>` opens that company's Prices page with the steps for zones and prices open. Only for somebody offered
 * the prices; anybody else is left where they are.
 */
export function useOpenStepsFromLink<S extends string>(offered: readonly S[], open: (entityId: string) => void): void {
  const latest = useRef(open);
  latest.current = open;
  const reaches = offered.includes('zoneprices' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('steps', (entityId) => latest.current(entityId));
  }, [reaches]);
}

/**
 * 2026-12-31 — A NOTICE THAT A PARTNER'S BANK ACCOUNT OR PAYMENT KEY WAITS OPENS THE STEPS AT IT: the link
 * `?go=companies&partnermoney=<company>` opens that partner's first page with the steps for its money open. Only for somebody offered the
 * companies; anybody else is left where they are.
 */
export function useOpenPartnerMoneyFromLink<S extends string>(offered: readonly S[], open: (entityId: string) => void): void {
  const latest = useRef(open);
  latest.current = open;
  const reaches = offered.includes('companies' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('partnermoney', (entityId) => latest.current(entityId));
  }, [reaches]);
}

/**
 * 2026-12-24 — A NOTICE ABOUT ONE CURRENCY'S RATE OPENS IT: the link `?go=fxrates&rate=KES` opens Exchange rates with that currency brought
 * into sight and marked. Only for somebody offered that screen; anybody else is left where they are.
 */
export function useOpenRateFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (currency: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('fxrates' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('rate', (currency) => {
      latest.current.go('fxrates' as S);
      latest.current.open(currency);
    });
  }, [reaches]);
}

/**
 * 2027-01-01 — A NOTICE ABOUT ONE TEXT OPENS ITS STEPS (a version waits for a second person, or whoever wrote one is told what became of it):
 * the link `?go=documents&doc=terms@KE` opens Terms and notices at that text. Only for somebody offered that screen; anybody else is left
 * where they are.
 */
export function useOpenTextFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (key: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('documents' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('doc', (key) => {
      latest.current.go('documents' as S);
      latest.current.open(key);
    });
  }, [reaches]);
}

/**
 * 2027-01-01 — A NOTICE ABOUT A NEW COLLEAGUE OPENS THEIR STEPS (one waits for a second person, or whoever asked is told what became of it):
 * the link `?go=staff&newcomer=<request>` opens Network staff at that one. Only for somebody offered that screen; anybody else is left where
 * they are.
 */
export function useOpenNewcomerFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (id: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('staff' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('newcomer', (id) => {
      latest.current.open(id);
      latest.current.go('staff' as S);
    });
  }, [reaches]);
}

/**
 * 2027-01-01 — A NOTICE ABOUT ONE STOP OPENS IT: somebody we stopped answered, or the day to look again has come. `?go=stopped&stop=shop~<did>`
 * opens Stopped by us at that one. Only for somebody offered that screen; anybody else is left where they are.
 */
export function useOpenStopFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (who: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('stopped' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('stop', (who) => {
      latest.current.open(who);
      latest.current.go('stopped' as S);
    });
  }, [reaches]);
}

/**
 * 2027-01-01 — A NOTICE ABOUT SOMEBODY WHO ASKS TO JOIN OPENS THEIR STEPS (they wait for one of us, or for a second person):
 * `?go=approvals&joining=shop~<did>` opens Joining the network at that one. Only for somebody offered that screen; anybody else is left where
 * they are.
 */
export function useOpenJoiningFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (who: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('approvals' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('joining', (who) => {
      latest.current.open(who);
      latest.current.go('approvals' as S);
    });
  }, [reaches]);
}

/**
 * 2027-01-02 — A NOTICE ABOUT AN ACCOUNT SOMEBODY WANTS MOVED OPENS ITS STEPS: `?go=accountmoves&moving=<request>` opens Account moves at that
 * one. Only for somebody offered that screen; anybody else is left where they are.
 */
export function useOpenMovingFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (moveId: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('accountmoves' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('moving', (moveId) => {
      latest.current.open(moveId);
      latest.current.go('accountmoves' as S);
    });
  }, [reaches]);
}

/**
 * 2027-01-01 — A NOTICE ABOUT A PAYMENT WITHOUT A NAME OPENS ITS STEPS (whose it is, or the second person): `?go=money&naming=<payment>` opens
 * Money at that one. Only for somebody offered Money; anybody else is left where they are.
 */
export function useOpenNamingFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (id: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('money' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('naming', (id) => {
      latest.current.open(id);
      latest.current.go('money' as S);
    });
  }, [reaches]);
}

/**
 * 2027-01-02 — A NOTICE ABOUT A PAYMENT WE MADE OPENS WHAT BECAME OF IT (the second person's part, or why it stands open again):
 * `?go=money&payout=<payment>`. Only for somebody offered Money; anybody else is left where they are.
 */
export function useOpenPayoutFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (id: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('money' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('payout', (id) => {
      latest.current.open(id);
      latest.current.go('money' as S);
    });
  }, [reaches]);
}

/**
 * 2026-12-23 — A NOTICE ABOUT THE INVOICE DETAILS OF THOSE WE PAY OPENS WHO THEY ARE: the link `?go=money&invoices=<company>` opens Money at
 * that company, its list brought into sight. Only for somebody offered Money; anybody else is left where they are.
 */
export function useOpenInvoiceDetailsFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void, open: (entityId: string) => void): void {
  const latest = useRef({ go, open });
  latest.current = { go, open };
  const reaches = offered.includes('money' as S);
  useEffect(() => {
    if (!reaches) return undefined;
    return onLaunch('invoices', (entityId) => {
      latest.current.go('money' as S);
      latest.current.open(entityId);
    });
  }, [reaches]);
}
