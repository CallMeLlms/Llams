import type { mount } from "@/components/visuals/pond/pond.js";

export type PondInstance = ReturnType<typeof mount>;

/** sessionStorage flag for "already saw the preloader"; the root layout's head script reads it before first paint. */
export const PRELOADED_KEY = "jl:preloaded";

/** Shared between PondBackground and Preloader. */
export const preloader: {
  pond: PondInstance | null;
  /** Dogs stay asleep, and a tap wakes one instead of throwing the ball. */
  night: boolean;
  /** The page has been handed over (the preloader's exit reached it). */
  loaded: boolean;
  /** The preloader's per-frame hook, called from the pond's onFrame. */
  onFrame: ((pond: PondInstance) => void) | null;
} = { pond: null, night: false, loaded: false, onFrame: null };

/** Whether this page load plays the preloader: <html data-preloaded> is set on repeat visits and once it's done. */
export const preloading = () => !("preloaded" in document.documentElement.dataset);

/** Runs `fn` once the page is handed over (right away if the preloader isn't playing); returns a cancel. */
export function whenLoaded(fn: () => void) {
  if (preloader.loaded || !preloading()) {
    fn();
    return () => {};
  }
  window.addEventListener("preloaded", fn, { once: true });
  return () => window.removeEventListener("preloaded", fn);
}
