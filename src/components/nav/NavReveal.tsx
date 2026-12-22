"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import TransitionLink from "@/components/transition/TransitionLink";
import {
  createNavDitherRenderer,
  type NavBox,
  type NavDitherRenderer,
} from "@/components/transition/nav-dither-gl";
import { gsap } from "@/lib/gsap";
import { navigationItems, navItems } from "@/lib/portfolio-data";
import { shuffled, textVisible } from "./reveal";

type Phase = "closed" | "opening" | "open" | "closing";

const items = [...navItems, ...navigationItems];

// Fixed [column, row] on the 6x4 desktop grid; only the reveal order is random.
const SPOTS: Record<string, [number, number]> = {
  "/": [4, 1],
  "/projects": [2, 2],
  "/about": [3, 4],
  "/experience": [1, 3],
  [navigationItems[0].href]: [5, 2],
  [navigationItems[1].href]: [5, 4],
};

const STAGGER_S = 0.12;
const DURATION_S = 0.45;

export default function NavReveal() {
  const pathname = usePathname();
  const [phase, setPhaseState] = useState<Phase>("closed");
  const phaseRef = useRef<Phase>("closed");
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const renderer = useRef<NavDitherRenderer | null>(null);
  const progress = useRef(items.map(() => ({ value: 0 })));
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const focusHome = useRef(false);

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const paint = useCallback(() => {
    const boxes: NavBox[] = [];
    links.current.forEach((el, i) => {
      if (!el) return;
      const { value } = progress.current[i];
      el.style.opacity = textVisible(value) ? "1" : "0";
      boxes.push({ rect: el.getBoundingClientRect(), progress: value });
    });
    renderer.current?.render(boxes);
  }, []);

  // The timeline ends at `dest` going forward, or at the opposite going back.
  const settle = useCallback(
    (open: boolean) => {
      timeline.current = null;
      setPhase(open ? "open" : "closed");
    },
    [setPhase],
  );

  const play = useCallback(
    (dest: 0 | 1) => {
      timeline.current?.kill();
      const bars = progress.current;
      if (!renderer.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        bars.forEach((b) => (b.value = dest));
        paint();
        settle(dest === 1);
        return;
      }
      setPhase(dest === 1 ? "opening" : "closing");
      timeline.current = gsap
        .timeline({
          onUpdate: paint,
          onComplete: () => settle(dest === 1),
          onReverseComplete: () => settle(dest !== 1),
        })
        .to(shuffled(items.length).map((i) => bars[i]), {
          value: dest,
          duration: DURATION_S,
          ease: "power2.inOut",
          stagger: { each: STAGGER_S },
        });
    },
    [paint, settle, setPhase],
  );

  const reverse = useCallback(() => {
    const t = timeline.current;
    if (!t) return;
    if (t.reversed()) t.play();
    else t.reverse();
    setPhase(phaseRef.current === "opening" ? "closing" : "opening");
  }, [setPhase]);

  const toggle = useCallback(() => {
    const p = phaseRef.current;
    if (p === "closed") {
      focusHome.current = true;
      play(1);
    } else if (p === "open") play(0);
    else reverse();
  }, [play, reverse]);

  // Esc / click outside: only ever closes (a toggle mid-close would reopen).
  const requestClose = useCallback(() => {
    const p = phaseRef.current;
    if (p === "open") play(0);
    else if (p === "opening") reverse();
  }, [play, reverse]);

  const closeNow = useCallback(() => {
    timeline.current?.kill();
    timeline.current = null;
    progress.current.forEach((b) => (b.value = 0));
    renderer.current?.render([]);
    setPhase("closed");
  }, [setPhase]);

  // Back/forward while open; link clicks already close in onClick.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    closeNow();
  }, [pathname, closeNow]);

  useEffect(() => {
    const r = canvas.current && createNavDitherRenderer(canvas.current);
    renderer.current = r || null;
    return () => {
      timeline.current?.kill();
      r?.dispose();
      renderer.current = null;
    };
  }, []);

  useEffect(() => {
    const open = phase !== "closed";
    const root = document.documentElement;
    const content = document.querySelector("[data-page-content]");
    root.toggleAttribute("data-nav-open", open);
    content?.toggleAttribute("inert", open);
    return () => {
      root.removeAttribute("data-nav-open");
      content?.removeAttribute("inert");
    };
  }, [phase]);

  // Labels have just mounted (or changed phase): sync their opacity and focus the first link.
  useEffect(() => {
    if (phase === "closed") return;
    paint();
    if (focusHome.current) {
      focusHome.current = false;
      links.current[0]?.focus({ preventScroll: true });
    }
  }, [phase, paint]);

  useEffect(() => {
    if (phase === "closed") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      requestClose();
      button.current?.focus();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (nav.current?.contains(target) || button.current?.contains(target)) return;
      requestClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [phase, requestClose]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="Menu"
        aria-expanded={phase === "open" || phase === "opening"}
        aria-controls="primary-nav"
        onClick={toggle}
        className="fixed top-4 left-4 z-(--z-overlay) size-10 border border-current sm:top-8 sm:left-8"
      />
      {phase !== "closed" && (
        <nav id="primary-nav" ref={nav} aria-label="Primary">
          <ul className="pointer-events-none fixed inset-0 z-(--z-overlay) flex flex-col items-start gap-4 px-4 pt-20 sm:grid sm:grid-cols-6 sm:grid-rows-4 sm:gap-0 sm:p-8">
            {items.map(({ label, href }, i) => {
              const [col, row] = SPOTS[href];
              return (
                <li
                  key={href}
                  className="sm:[grid-column:var(--col)] sm:[grid-row:var(--row)]"
                  style={{ "--col": col, "--row": row } as React.CSSProperties}
                >
                  <TransitionLink
                    ref={(el) => {
                      links.current[i] = el;
                    }}
                    href={href}
                    data-pond-avoid
                    aria-current={pathname === href ? "page" : undefined}
                    onClick={closeNow}
                    className="pointer-events-auto inline-block border-b border-current font-body text-lg font-extralight opacity-0"
                  >
                    <span className="mr-3">{String(i + 1).padStart(2, "0")}</span>
                    {label}
                  </TransitionLink>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      <canvas
        ref={canvas}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-(--z-modal) h-full w-full [image-rendering:pixelated]"
      />
    </>
  );
}
