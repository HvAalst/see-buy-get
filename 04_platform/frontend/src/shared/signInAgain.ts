import { useEffect, useRef, useState } from 'preact/hooks';

/**
 * "PLEASE SIGN IN AGAIN" IS A DOOR (2026-12-31 — the owner, on a phone: "that box by itself should on click open the sign in page. Now
 * it's a bit of a process if you don't know where to navigate").
 *
 * A sign-in that ended is said wherever the call was made: on a dashboard, in the account menu, in a chat. The one who reads it has one
 * thing to do, so the box itself does it. The app that is signed in says here how it goes to its sign-in, and every ErrorNote that says
 * "Please sign in again." becomes a button (ui/ErrorNote.tsx). Where nobody is signed in — the sign-in page itself, our public pages —
 * no app says so, and the box is only words.
 */
type Go = () => void;

let doors: Array<{ current: Go }> = [];
const watching = new Set<() => void>();
const doorNow = () => doors[doors.length - 1] ?? null;
const tell = () => {
  for (const look of [...watching]) look();
};

/** The app's own way back to its sign-in, for as long as somebody is signed in. */
export function useSignInAgain(signedIn: boolean, go: Go): void {
  const latest = useRef(go);
  latest.current = go;
  useEffect(() => {
    if (!signedIn) return;
    doors = [...doors, latest];
    tell();
    return () => {
      doors = doors.filter((door) => door !== latest);
      tell();
    };
  }, [signedIn]);
}

/** What a box that says "Please sign in again." does when it is tapped, or null where there is no app to sign in to. */
export function useSignInDoor(): Go | null {
  const [door, setDoor] = useState(doorNow);
  useEffect(() => {
    const look = () => setDoor(doorNow());
    watching.add(look);
    look();
    return () => void watching.delete(look);
  }, []);
  return door ? () => door.current() : null;
}
