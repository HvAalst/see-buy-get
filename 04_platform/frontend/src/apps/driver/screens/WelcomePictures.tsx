import type { ComponentChildren } from 'preact';
import { PALETTE } from '../../../shared/palette';

/**
 * 2026-12-30 — THE FOUR THINGS A NEW DRIVER DOES, IN PICTURES (WelcomeScreen.tsx): the owner, of the drivers a fleet invites: "they might be
 * less literate". No word and no letter in any of them, so they say the same in every language; the sentence beside each says it too, and
 * the speaker reads them out. Drawn as the pictures for installing the app are (shared/ui/InstallPictures.tsx): navy lines, and orange for
 * the one thing it is about — which is also the only thing inside the phone, the only one with digits or the only one on the vehicle.
 */
const NAVY = PALETTE.navy;
const ORANGE = PALETTE.org;
const GREY = PALETTE.signal;
const WHITE = '#FFFFFF';

function Frame({ children }: { children: ComponentChildren }) {
  return (
    <svg class="welcome__svg" viewBox="0 0 120 96" aria-hidden="true" focusable="false" fill="none" stroke={NAVY} stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
      <rect x="0" y="0" width="120" height="96" rx="14" fill={WHITE} stroke="none" />
      {children}
    </svg>
  );
}

const Phone = ({ x = 38 }: { x?: number }) => (
  <>
    <rect x={x} y="8" width="44" height="80" rx="8" fill={WHITE} />
    <path d={`M${x + 17} 81h10`} />
  </>
);

/** A message arrives with a code in it. */
export function CodePicture() {
  return (
    <Frame>
      <Phone x={14} />
      <path d="M44 26h56a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H62l-10 10V58h-8a6 6 0 0 1-6-6V32a6 6 0 0 1 6-6z" fill={WHITE} />
      {[48, 57, 66, 77, 86, 95].map((x) => (
        <rect key={x} x={x - 3} y="37" width="6" height="10" rx="1.5" fill={ORANGE} stroke="none" />
      ))}
    </Frame>
  );
}

/** Five boxes, one for each digit, and a finger. */
export function PinPicture() {
  return (
    <Frame>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect x={9 + i * 21} y="22" width="18" height="24" rx="4" fill={WHITE} />
          {i < 3 ? <circle cx={18 + i * 21} cy="34" r="3.6" fill={ORANGE} stroke="none" /> : null}
        </g>
      ))}
      <path d="M81 47v-6a4 4 0 0 1 8 0v18l9 2c4 1 6 4 5 8l-3 15H80L70 70c-2-3 1-7 5-5l6 4z" fill={WHITE} />
    </Frame>
  );
}

/** The app among the others on the phone's first screen. */
export function HomePicture() {
  return (
    <Frame>
      <Phone />
      {[0, 1, 2].map((r) =>
        [0, 1].map((c) =>
          r === 1 && c === 1 ? null : <rect key={`${r}${c}`} x={46 + c * 16} y={18 + r * 18} width="12" height="12" rx="3" stroke={GREY} />,
        ),
      )}
      <rect x="60" y="34" width="17" height="17" rx="4" fill={ORANGE} />
      <path d="M96 24v24M87 39l9 9 9-9" />
    </Frame>
  );
}

/** The code on the vehicle, read with the phone. */
export function VehiclePicture() {
  return (
    <Frame>
      <path d="M8 66V34a5 5 0 0 1 5-5h38v37M51 42h15l11 12v12h-7M52 66H31M12 66H8" fill="none" />
      <circle cx="22" cy="68" r="7" fill={WHITE} />
      <circle cx="61" cy="68" r="7" fill={WHITE} />
      <g stroke="none" fill={ORANGE}>
        <rect x="20" y="37" width="7" height="7" />
        <rect x="31" y="37" width="7" height="7" />
        <rect x="20" y="48" width="7" height="7" />
        <rect x="32" y="49" width="5" height="5" />
      </g>
      <rect x="86" y="24" width="26" height="46" rx="5" fill={WHITE} />
      <path d="M94 40v-5h4M104 35h0M94 48v5h4M104 35v5M104 53v-5M104 53h-2" />
    </Frame>
  );
}

export const WELCOME_PICTURES = [CodePicture, PinPicture, HomePicture, VehiclePicture] as const;
