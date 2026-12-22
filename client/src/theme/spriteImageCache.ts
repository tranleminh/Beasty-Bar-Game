/**
 * Shared synchronous cache for preloaded & decoded sprite-sheet HTMLImageElements.
 * Prevents 1–2 frame flashes back to legacy 8-bit sprites during fast clip transitions
 * (e.g., idle -> move -> roar_front -> dash -> idle, or idle -> roar_rear -> flee).
 */

export type CachedImageStatus = "idle" | "loading" | "ready" | "error";

const imageCache = new Map<string, HTMLImageElement>();
const failedUrls = new Set<string>();
const pendingListeners = new Map<string, Set<() => void>>();

function notify(url: string): void {
  const listeners = pendingListeners.get(url);
  if (!listeners) return;
  pendingListeners.delete(url);
  listeners.forEach((cb) => cb());
}

/** Preload & decode a sprite URL into the shared synchronous cache. */
export function preloadSpriteImage(url: string): HTMLImageElement {
  const existing = imageCache.get(url);
  if (existing) return existing;

  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    failedUrls.delete(url);
    notify(url);
  };
  img.onerror = () => {
    failedUrls.add(url);
    notify(url);
  };
  imageCache.set(url, img);
  img.src = url;

  // Kick off eager decode so WebP bitmap is already ready in RAM/GPU on first transition frame
  if (typeof img.decode === "function") {
    img.decode().catch(() => {
      // onerror/onload handlers above handle readiness & failure tracking
    });
  }

  return img;
}

/** Synchronous readiness check safe to call directly during React render. */
export function getSpriteImageStatus(url: string | null | undefined): CachedImageStatus {
  if (!url) return "idle";
  if (failedUrls.has(url)) return "error";
  const img = imageCache.get(url);
  if (img && img.complete) {
    return img.naturalWidth > 0 ? "ready" : "error";
  }
  return "loading";
}

export function isSpriteImageReady(url: string | null | undefined): boolean {
  return getSpriteImageStatus(url) === "ready";
}

/**
 * Subscribe to a URL's load completion without resetting any React state to "loading".
 * Returns an unsubscribe function. If already ready/error, calls nothing and returns a noop.
 */
export function subscribeSpriteImage(
  url: string,
  onSettled: () => void,
): () => void {
  const status = getSpriteImageStatus(url);
  if (status === "ready" || status === "error") {
    return () => {};
  }

  let set = pendingListeners.get(url);
  if (!set) {
    set = new Set();
    pendingListeners.set(url, set);
  }
  set.add(onSettled);
  preloadSpriteImage(url);

  return () => {
    const current = pendingListeners.get(url);
    if (!current) return;
    current.delete(onSettled);
    if (current.size === 0) {
      pendingListeners.delete(url);
    }
  };
}
