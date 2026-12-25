import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { useT } from '../i18n';
import { CameraCapture, canCaptureLive } from './CameraCapture';

/**
 * 2026-12-25 — A PHOTO IS TAKEN WITHOUT LEAVING THE PAGE (the owner, signing up a fleet: "loosing the filled data when I take a
 * picture from within the app. It closes the sign up procedure and opens the homepage. I have to start all over again").
 *
 * A file input with `capture` opens the phone's OWN camera app. This page then sits in the background, and a phone short of memory
 * throws it away to make room for the camera; coming back, the app starts again at its first page and everything typed is gone.
 * So on a phone the photo is taken with the page's own camera (CameraCapture), over the page, and nothing is ever left.
 *
 * Put on the input itself, whatever opens it — a button calling `click()`, or a label around it: `onClick={camera.tap}`, and
 * `{camera.view}` beside it (never inside the label: a tap on the camera would open the input again). The phone's own camera stays the way out where
 * the camera is blocked or missing. At a desk nothing changes: there `capture` opens the file chooser, which is what is wanted.
 */
export function cameraOnPage(): boolean {
  return canCaptureLive() && typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(pointer: coarse)').matches;
}

export interface PageCamera {
  /** For the file input's `onClick`. */
  tap: (e: Event) => void;
  /** The camera, while it is open. */
  view: ComponentChildren;
}

export function usePageCamera(onPhoto: (file: File) => void, { title, facing }: { title?: string; facing?: 'user' } = {}): PageCamera {
  const t = useT();
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  const ownCamera = useRef(false);

  const tap = (e: Event) => {
    if (ownCamera.current || !cameraOnPage()) return;
    e.preventDefault();
    input.current = e.currentTarget as HTMLInputElement;
    setOpen(true);
  };
  const useOwn = () => {
    setOpen(false);
    ownCamera.current = true;
    try {
      input.current?.click();
    } finally {
      ownCamera.current = false;
    }
  };

  return {
    tap,
    view: open ? (
      <CameraCapture
        open
        facing={facing}
        title={title ?? t('common.chat.photo.camera.title')}
        onTaken={(blob) => {
          setOpen(false);
          onPhoto(new File([blob], 'taken.jpg', { type: blob.type || 'image/jpeg' }));
        }}
        onUseGallery={useOwn}
        instead={{ label: t('photo.ownCamera'), detail: t('photo.ownCameraDetail') }}
        onClose={() => setOpen(false)}
      />
    ) : null,
  };
}
