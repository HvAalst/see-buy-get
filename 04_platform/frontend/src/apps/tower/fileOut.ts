import { tabAtTheTap } from '../../shared/openPage';

/**
 * A FILE THE CONSOLE HOLDS BEHIND A SIGN-IN, SHOWN OR SAVED (2026-12-13, the staff library). Its bytes are asked with the
 * reader's own session, so a plain link cannot reach them: they are read first, then handed to the browser.
 *
 * Shown in a tab opened AT the tap and filled when the bytes are here (shared/openPage.ts says why); saved under the name
 * the server made for it, never the name it had on somebody's computer.
 */
export async function showFile(read: () => Promise<Blob | null>): Promise<boolean> {
  const tab = tabAtTheTap();
  try {
    const blob = await read();
    if (blob) tab.show(blob);
    return Boolean(blob);
  } finally {
    tab.cancel();
  }
}

export async function saveFile(read: () => Promise<Blob | null>, name: string): Promise<boolean> {
  const blob = await read();
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
}
