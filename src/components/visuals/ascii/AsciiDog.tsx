"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";
import { createAsciiDogRenderer } from "./ascii-dog-gl";
import { asciiDogConfig } from "./config";
import { createGlyphAtlas } from "./glyph-atlas";

// Reduced motion shows the simulation's initial layout: the first render call never steps it.
const STILL_TIME = 1;

export default function AsciiDog() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    let cancelled = false;
    let teardown = () => {};

    createGlyphAtlas(asciiDogConfig).then((atlas) => {
      const renderer = cancelled ? null : createAsciiDogRenderer(canvas, asciiDogConfig, atlas);
      if (!renderer) return;

      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const minGap = 1 / asciiDogConfig.fps;
      let onScreen = true;
      let last = -Infinity;
      let ticking = false;

      const tick = (time: number) => {
        if (time - last < minGap) return;
        last = time;
        renderer.render(time * asciiDogConfig.speed);
      };

      // the ticker only runs while the dog is visible and motion is allowed
      const sync = () => {
        const run = onScreen && !document.hidden && !motion.matches;
        if (run && !ticking) gsap.ticker.add(tick);
        if (!run && ticking) gsap.ticker.remove(tick);
        ticking = run;
        if (motion.matches) renderer.render(STILL_TIME);
      };

      const io = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        sync();
      });
      io.observe(canvas);
      document.addEventListener("visibilitychange", sync);
      motion.addEventListener("change", sync);
      renderer.render(STILL_TIME);
      sync();

      teardown = () => {
        io.disconnect();
        document.removeEventListener("visibilitychange", sync);
        motion.removeEventListener("change", sync);
        gsap.ticker.remove(tick);
        renderer.dispose();
      };
    });

    return () => {
      cancelled = true;
      teardown();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
