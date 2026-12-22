"use client";

import { useEffect, useRef } from "react";
import { mount } from "./pond.js";
import { dog, ball, throwBall } from "./dog.js";

// Portfolio palette: Electric/Deep Cobalt, Muted Blue, Soft Periwinkle, Pale Blue.
const COBALT = [38, 62, 232];
const DEEP = [34, 52, 206];
const MUTED = [97, 106, 174];
const PERIWINKLE = [150, 158, 216];
const PALE = [216, 221, 249];

const LIGHT = {
  page: [255, 255, 255],
  bg: [255, 255, 255],
  water: MUTED,
  shadow: MUTED,
  pellet: DEEP,
  dogFur: PERIWINKLE,
  dogPale: PALE,
  dogMuted: MUTED,
  dogCobalt: COBALT,
  dogDeep: DEEP,
};

export default function PondBackground() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    // Clicks throw the ball (the engine applies its own guards: links/buttons, text, outside the canvas).
    const pond = mount(canvas.current, {
      theme: "light",
      palette: { light: LIGHT },
      species: [dog({ count: 6 }), ball()],
      feed: false,
      onClick: (x: number, y: number, p: Parameters<typeof throwBall>[0]) => throwBall(p, x, y),
    });
    return () => pond.destroy();
  }, []);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
}
