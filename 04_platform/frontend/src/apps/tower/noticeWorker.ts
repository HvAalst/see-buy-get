/**
 * 2026-12-05 — THE CONSOLE'S WORKER, FOR NOTICES ONLY (the owner: "We need notification of staff when they do not have
 * their console open. One way to do it is to install it on desktop and send push notices").
 *
 * The build writes it (vite.config.ts, AppSpec.installable 'notices'): scripts/push-sw.js alone, taking no share. It shows
 * a notice and opens the console at the screen the notice names, and it handles no request — so registering it changes
 * nothing about what the console reads, and a console without a connection is the browser's offline page, as before.
 * Registered on a build only: in development there is no worker to register, and turning notices on says so.
 */
export interface WorkerEnv {
  PROD: boolean;
  BASE_URL?: string;
}

type Registers = { serviceWorker?: { register(url: string, opts: { scope: string }): Promise<unknown> } };

/** Register it where the build wrote it, at the console's own address. Whether it was asked for. */
export function registerNoticeWorker(env: WorkerEnv = import.meta.env, nav: Registers | undefined = globalThis.navigator as Registers | undefined): boolean {
  const worker = nav?.serviceWorker;
  if (!env.PROD || !worker) return false;
  const base = env.BASE_URL ?? '/';
  void worker.register(`${base}push-sw.js`, { scope: base }).catch(() => undefined);
  return true;
}
