/**
 * New versions of the installed game. The service worker (sw.ts) downloads one
 * by itself when the game opens; the game on screen stays the old one until it
 * restarts. This knows when one is waiting, and can look for one now.
 */

/**
 * "ready": a new version is downloaded, and a restart switches to it.
 * "dev": a dev build, which has no service worker and nothing to download.
 */
export type UpdateState = "idle" | "checking" | "latest" | "ready" | "failed" | "dev";

let state: UpdateState = "idle";

// Undefined where the browser has none (an insecure page, some private windows).
const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
// On the very first visit a worker takes over too, but that isn't an update.
let hadWorker = Boolean(workers?.controller);
workers?.addEventListener("controllerchange", () => {
  if (hadWorker) state = "ready";
  hadWorker = true;
});

export function updateState(): UpdateState {
  return state;
}

/** Resolves once a worker is running, or was thrown away because its download failed. */
function settled(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (worker.state === "activated" || worker.state === "redundant") resolve();
    };
    worker.addEventListener("statechange", check);
    check();
  });
}

/** Looks for a new version and downloads it. */
export async function checkForUpdate(): Promise<void> {
  if (process.env.NODE_ENV !== "production") {
    state = "dev";
    return;
  }
  if (state === "checking" || state === "ready") return;
  state = "checking";
  let found: UpdateState = "failed";
  try {
    const registration = await workers?.getRegistration();
    if (registration) {
      const before = registration.active;
      await registration.update();
      const next = registration.installing ?? registration.waiting;
      if (next) await settled(next);
      if (next?.state !== "redundant") {
        found = registration.active === before ? "latest" : "ready";
      }
    }
  } catch {
    // Offline, or the site can't be reached.
  }
  // The worker may have taken over (and said so) while this waited.
  if (updateState() === "checking") state = found;
}
