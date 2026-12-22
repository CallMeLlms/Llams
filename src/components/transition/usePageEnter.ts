import { useEffect, useRef } from "react";

/**
 * Runs `callback` on mount and on every "page:enter" (fired when the dither reveal starts).
 * It can run twice per navigation, so make it restartable (gsap.fromTo, gsap.context + revert).
 * Return a cleanup function to undo the previous run.
 */
export default function usePageEnter(callback: () => void | (() => void)) {
  const latest = useRef(callback);

  useEffect(() => {
    latest.current = callback;
  });

  useEffect(() => {
    let cleanup: void | (() => void);
    const run = () => {
      if (typeof cleanup === "function") cleanup();
      cleanup = latest.current();
    };
    run();
    window.addEventListener("page:enter", run);
    return () => {
      window.removeEventListener("page:enter", run);
      if (typeof cleanup === "function") cleanup();
    };
  }, []);
}
