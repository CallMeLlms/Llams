"use client";

import { useEffect, useRef } from "react";
import { createDitherRenderer, type DitherOrigin } from "./dither-gl";

export type OverlayApi = {
  render(progress: number, origin: DitherOrigin): void;
  setActive(active: boolean): void;
};

export default function DitherOverlay({
  onReady,
}: Readonly<{ onReady: (api: OverlayApi | null) => void }>) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const renderer = createDitherRenderer(canvas);
    if (!renderer) {
      onReady(null);
      return;
    }
    onReady({
      render: renderer.render,
      setActive: (active) => {
        canvas.dataset.active = String(active);
      },
    });
    return () => {
      onReady(null);
      renderer.dispose();
    };
  }, [onReady]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none invisible fixed inset-0 z-(--z-transition) h-full w-full [image-rendering:pixelated] data-[active=true]:pointer-events-auto data-[active=true]:visible"
    />
  );
}
