"use client";

import { useEffect, useRef } from "react";
import { mount } from "./pond.js";
import { dog, ball, throwBall, sleepAll, wakeNearest } from "./dog.js";
import { preloader, preloading, type PondInstance } from "@/lib/preloader";

// Portfolio palette: Electric/Deep Cobalt, Muted Blue, Soft Periwinkle, Pale Blue.
const COBALT = [38, 62, 232];
const DEEP = [34, 52, 206];
const MUTED = [97, 106, 174];
const PERIWINKLE = [150, 158, 216];
const PALE = [216, 221, 249];

const LIGHT = {
  // --background, oklch(0.9761 0 0): the preloader's wipe to day ends on the site background.
  page: [247, 247, 247],
  bg: [247, 247, 247],
  water: MUTED,
  shadow: MUTED,
  pellet: DEEP,
  dogFur: PERIWINKLE,
  dogPale: PALE,
  dogMuted: MUTED,
  dogCobalt: COBALT,
  dogDeep: DEEP,
};

// The preloader's night: the same cobalt family, sunk into a deep navy (page = --night).
const NIGHT = {
  page: [10, 13, 40],
  bg: [10, 13, 40],
  fg: PALE,
  water: [70, 80, 150],
  shadow: [0, 0, 0],
  pellet: PALE,
  dogFur: [120, 130, 200],
  dogPale: PALE,
  dogMuted: [90, 100, 170],
  dogCobalt: [110, 128, 255],
  dogDeep: [80, 98, 240],
};

export default function PondBackground() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const night = (preloader.night = preloading());
    // Clicks throw the ball (the engine applies its own guards: links/buttons, text, outside the canvas);
    // at night they wake the nearest sleeping dog instead.
    const pond = mount(canvas.current, {
      theme: night ? "dark" : "light",
      palette: { light: LIGHT, dark: NIGHT },
      species: [dog({ count: 6 }), ball()],
      feed: false,
      onClick: (x: number, y: number, p: Parameters<typeof throwBall>[0]) =>
        preloader.night ? wakeNearest(p, x, y, 280) : throwBall(p, x, y),
      onFrame: (inst: PondInstance) => {
        if (preloader.night) sleepAll(inst.pond);
        preloader.onFrame?.(inst);
      },
    });
    if (night) sleepAll(pond.pond);
    preloader.pond = pond;
    return () => {
      pond.destroy();
      preloader.pond = null;
    };
  }, []);

  // 2.7% past every edge: SiteNav zooms the pond to 0.95, and the canvas edge must never come on screen.
  return (
    <canvas
      ref={canvas}
      data-pond
      aria-hidden="true"
      className="pointer-events-none fixed -top-[2.7%] -left-[2.7%] -z-10 h-[105.4%] w-[105.4%]"
    />
  );
}
