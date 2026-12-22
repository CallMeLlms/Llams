"use client";

import { createContext, useCallback, useContext, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { gsap } from "@/lib/gsap";
import type { OverlayApi } from "./DitherOverlay";

// Keeps the WebGL code out of the initial bundle; it is only needed once a link is clicked.
const DitherOverlay = dynamic(() => import("./DitherOverlay"), { ssr: false });

type Navigate = (
  href: string,
  origin?: { clientX: number; clientY: number },
) => void;

const DitherContext = createContext<Navigate | null>(null);

/** null outside the provider; callers should then let Link navigate normally */
export const useDitherNavigate = () => useContext(DitherContext);

const COVER_S = 0.45;
const HOLD_S = 0.05;
const REVEAL_S = 0.55;
const ROUTE_TIMEOUT_MS = 3000;

export default function DitherTransition({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const router = useRouter();
  const pathname = usePathname();
  const overlay = useRef<OverlayApi | null>(null);
  const pathRef = useRef(pathname);
  const waiter = useRef<(() => void) | null>(null);
  const busy = useRef(false);
  const state = useRef({ value: 0, x: 0.5, y: 0.5 });

  useEffect(() => {
    pathRef.current = pathname;
    waiter.current?.();
  }, [pathname]);

  useEffect(() => {
    const tweenState = state.current;
    return () => {
      gsap.killTweensOf(tweenState);
    };
  }, []);

  const onReady = useCallback((api: OverlayApi | null) => {
    overlay.current = api;
  }, []);

  const navigate = useCallback<Navigate>(
    (href, origin) => {
      if (busy.current) return;
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin) {
        window.location.assign(url.href);
        return;
      }
      if (url.pathname === pathRef.current) return;

      const api = overlay.current;
      if (!api || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        router.push(href);
        return;
      }

      busy.current = true;
      const p = state.current;
      p.x = origin ? origin.clientX / window.innerWidth : 0.5;
      p.y = origin ? origin.clientY / window.innerHeight : 0.5;
      const draw = () => api.render(p.value, p);

      const reveal = () => {
        window.dispatchEvent(new CustomEvent("page:enter"));
        gsap.to(p, {
          value: 0,
          duration: REVEAL_S,
          ease: "power2.out",
          onUpdate: draw,
          onComplete: () => {
            draw();
            api.setActive(false);
            busy.current = false;
          },
        });
      };

      // resolves when the pathname changes, or after the safety timeout
      const routeChanged = new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          waiter.current = null;
          resolve();
        };
        const timer = setTimeout(done, ROUTE_TIMEOUT_MS);
        waiter.current = done;
      });

      api.setActive(true);
      gsap.to(p, {
        value: 1,
        duration: COVER_S,
        ease: "power2.in",
        onUpdate: draw,
        onComplete: () => {
          router.push(href);
          routeChanged.then(() => gsap.delayedCall(HOLD_S, reveal));
        },
      });
    },
    [router],
  );

  return (
    <DitherContext.Provider value={navigate}>
      {children}
      <DitherOverlay onReady={onReady} />
    </DitherContext.Provider>
  );
}
