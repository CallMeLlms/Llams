"use client";

import { useEffect, useRef } from "react";
import { useLenis } from "lenis/react";
import { gsap } from "@/lib/gsap";
import { throwBall, wakeAny } from "@/components/visuals/pond/dog.js";
import { preloader, preloading, whenLoaded, PRELOADED_KEY } from "@/lib/preloader";
import styles from "./Preloader.module.css";

const MIN = 2.5; // seconds before the counter may reach 100
const MAX = 8; // after this, finish regardless
const SIGNALS = 4; // hydration, fonts, the pond's first frame, window load
const NOISE = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+=";

/**
 * "Wake up", once per browser session: the pond at night with every dog asleep, and a counter that
 * can't reach 100 before the page is ready. Then a parallax pull-back, the wipe to day from the
 * counter, and the page settles in. Repeat visits skip it (the root layout's head script).
 */
export default function Preloader() {
  const root = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLSpanElement>(null);
  const lenis = useLenis();

  // no scrolling while it plays
  useEffect(() => {
    if (!lenis || !preloading()) return;
    lenis.stop();
    const cancel = whenLoaded(() => lenis.start());
    return () => {
      cancel();
      lenis.start();
    };
  }, [lenis]);

  // useEffect, not useGSAP: a layout effect would run before PondBackground's effect mounts the pond.
  useEffect(() => {
    const html = document.documentElement;
    const inst = preloader.pond;
    // Without a pond there's nothing to play; leaving data-alive unset lets the CSS fallback clear the overlay.
    if (!preloading() || !inst) return;
    html.dataset.alive = "";

    const { pond, canvas } = inst;
    const overlay = root.current!;
    const page = document.querySelector<HTMLElement>("[data-page]")!;
    const digits = [...overlay.querySelectorAll<HTMLElement>("[data-digit]")];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: number[] = [];
    const later = (s: number, fn: () => void) => timers.push(window.setTimeout(fn, s * 1000));
    let live = true; // stops the rAF loops on cleanup
    page.inert = true;

    // Readiness: hydration (this effect ran), fonts, the pond's first frame, window load.
    let ready = 1, drawn = false, dawn = false, day = false;
    const count = () => ready++;
    document.fonts.ready.then(count);
    if (document.readyState === "complete") count();
    else addEventListener("load", count, { once: true });

    // The canvas is transparent between wipes: flip the page to day only once the wipe paints all of it.
    const toDay = () => {
      if (day) return;
      day = true;
      document.body.style.background = "var(--background)";
    };
    preloader.onFrame = (i) => {
      if (!drawn) {
        drawn = true;
        count();
      }
      if (dawn && i.renderer.reveal) toDay();
    };

    // The camera starts close on the sleeping pond; the exit pulls it back.
    if (!reduce) gsap.set(canvas, { scale: 1.1 });

    const t0 = performance.now();
    const elapsed = () => (performance.now() - t0) / 1000;
    const wakeAt = [15, 30, 45, 60, 75, 90];
    let current = [0, 0, 0], shown = 0, spoken = -1;

    const tick = () => {
      if (elapsed() > MAX) ready = SIGNALS;
      const cap = Math.floor(Math.min(ready / SIGNALS, elapsed() / MIN, 1) * 100);
      if (shown < cap) {
        shown = Math.min(cap, shown + 2 + ((Math.random() * 9) | 0));
        setCounter(shown);
        while (wakeAt.length && shown >= wakeAt[0]) {
          wakeAt.shift();
          wakeAny(pond);
        }
      }
      // let the last roll land on 100 before the exit
      if (shown >= 100) later(0.45, finish);
      else later((110 + Math.random() * 140) / 1000, tick);
    };

    // Odometer: each changed digit slides up out of its mask while the new one rises in.
    const setCounter = (v: number) => {
      const next = String(v).padStart(3, "0").split("").map(Number);
      next.forEach((d, i) => d !== current[i] && roll(digits[i], d));
      current = next;
      const quarter = Math.floor(v / 25) * 25;
      if (quarter !== spoken) {
        spoken = quarter;
        status.current!.textContent = `Loading, ${quarter}%`;
      }
    };
    const roll = (el: HTMLElement, d: number) => {
      const old = el.lastElementChild;
      const fresh = document.createElement("span");
      fresh.textContent = String(d);
      el.append(fresh);
      if (reduce) return old?.remove();
      gsap.fromTo(fresh, { yPercent: 100 }, { yPercent: 0, duration: 0.35, ease: "power2.out" });
      if (old) gsap.to(old, { yPercent: -100, duration: 0.35, ease: "power2.out", overwrite: true, onComplete: () => old.remove() });
    };

    const finish = () => {
      const r = digits[0].parentElement!.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      preloader.night = false;
      try {
        sessionStorage.setItem(PRELOADED_KEY, "1");
      } catch {}
      const sunrise = () => {
        dawn = true;
        // the engine's circle wipe from the counter, mapped through the pond's current zoom
        const [cx, cy] = inst.toCanvas(x, y);
        inst.setTheme(true, { x: cx, y: cy });
        throwBall(pond, pond.width * 0.5, pond.height * 0.62);
      };

      if (reduce) {
        sunrise(); // the engine skips the wipe under reduced motion
        toDay();
        handoff();
        gsap.to(overlay, { opacity: 0, duration: 0.3, onComplete: end });
        return;
      }

      // Parallax pull-back: every layer recedes on its own clock. Each digit falls away to its own
      // depth, the later ones further and slower; the pond, held close all night, settles slowest.
      const tl = gsap.timeline();
      digits.forEach((d, i) =>
        tl.to(d, { scale: 0.6 - i * 0.11, opacity: 0, filter: "blur(8px)", duration: 0.95 + i * 0.15, ease: "power3.inOut" }, i * 0.07),
      );
      tl.to(canvas, { scale: 1, duration: 1.8, ease: "power3.inOut" }, 0)
        .call(() => { sunrise(); cutOverlay(x, y); }, undefined, 0.55)
        .call(handoff, undefined, 0.85);
      // safety net: if the engine skipped its wipe, still end on the day colour
      later(1.6, toDay);
    };

    // Mirrors the renderer's wipe (800ms, smoothstep, 64px feather) in canvas pixels, scaled by the
    // pond's current zoom so the cut lines up with it on screen.
    const cutOverlay = (x: number, y: number) => {
      const [cx, cy] = inst.toCanvas(x, y);
      const far = Math.hypot(Math.max(cx, pond.width - cx), Math.max(cy, pond.height - cy));
      const FEATHER = 64, start = performance.now();
      requestAnimationFrame(function step(now) {
        if (!live) return;
        const u = Math.min(1, Math.max(0, (now - start) / 800));
        const zoom = Number(gsap.getProperty(canvas, "scale"));
        const radius = u * u * (3 - 2 * u) * (far + FEATHER), inner = Math.max(0, radius - FEATHER);
        overlay.style.maskImage = `radial-gradient(circle at ${x}px ${y}px, transparent ${inner * zoom}px, #000 ${Math.max(radius, inner + 0.01) * zoom}px)`;
        if (u < 1) requestAnimationFrame(step);
        else end();
      });
    };

    // Handoff: the page settles in from slightly closer, each layer on its own timing, while the nav
    // and date mask up and the name forms out of a glyph wave.
    const handoff = () => {
      page.style.visibility = "visible";
      page.inert = false;
      preloader.loaded = true;
      window.dispatchEvent(new Event("preloaded"));
      if (reduce) return gsap.from(page, { opacity: 0, duration: 0.4 });

      const ease = "power3.out";
      const name = document.querySelector<HTMLElement>("[data-hero-name]");
      const date = document.querySelector<HTMLElement>("[data-hero-date]");
      const nav = document.querySelector<HTMLElement>('nav[aria-label="Primary"]');
      if (name) {
        gsap.from(name, { scale: 1.2, transformOrigin: "0% 100%", duration: 1.5, ease });
        shuffleIn(name, 0.1);
      }
      if (date) {
        gsap.fromTo(date.children, { yPercent: 100 }, { yPercent: 0, duration: 0.6, ease });
        gsap.from(date, { scale: 1.12, transformOrigin: "0% 100%", duration: 1.25, ease, delay: 0.08 });
      }
      if (nav) {
        // each link rises behind its own mask, clipped only while it does so focus rings aren't
        // (the links are inline, which transforms skip, so inline-block while they rise)
        const items = nav.querySelectorAll("li");
        const links = [...items].map((li) => li.firstElementChild);
        gsap.set(items, { overflow: "hidden" });
        gsap.set(links, { display: "inline-block" });
        gsap.fromTo(links, { yPercent: 100 }, {
          yPercent: 0, duration: 0.6, ease, stagger: 0.06,
          onComplete: () => {
            gsap.set(items, { clearProps: "overflow" });
            gsap.set(links, { clearProps: "display" });
          },
        });
        gsap.from(nav, { scale: 1.08, transformOrigin: "0% 0%", duration: 1.1, ease, delay: 0.12 });
      }
    };

    // codrops TypeShuffleAnimation: letters appear left to right as noise, then settle.
    const shuffleIn = (el: HTMLElement, delay: number) => {
      const text = el.textContent ?? "";
      el.textContent = "";
      // spaces stay text, so the line still wraps where it did
      const spans = [...text].map((c) => {
        if (c === " ") {
          el.append(" ");
          return null;
        }
        const s = document.createElement("span");
        s.textContent = c;
        s.style.display = "inline-block";
        s.style.textAlign = "center";
        el.append(s);
        return s;
      });
      // Lock each slot to its final letter's width, so the noise doesn't make the line jitter.
      const widths = spans.map((s) => s?.offsetWidth);
      spans.forEach((s, i) => s && Object.assign(s.style, { width: `${widths[i]}px`, visibility: "hidden" }));
      const REACH = 0.04, SETTLE = 0.35, start = performance.now() + delay * 1000;
      let lastSwap = 0;
      requestAnimationFrame(function step(now) {
        if (!live) return;
        const e = (now - start) / 1000;
        if (e >= 0 && now - lastSwap > 45) {
          lastSwap = now;
          let busy = false;
          spans.forEach((s, i) => {
            if (!s) return;
            const from = i * REACH;
            if (e < from) busy = true;
            else if (e < from + SETTLE) {
              s.style.visibility = "visible";
              s.textContent = NOISE[(Math.random() * NOISE.length) | 0];
              s.style.opacity = "0.45";
              busy = true;
            } else {
              s.style.visibility = "visible";
              s.textContent = text[i];
              s.style.opacity = "1";
            }
          });
          if (!busy) {
            el.textContent = text; // back to plain text, as React rendered it
            return;
          }
        }
        requestAnimationFrame(step);
      });
    };

    // Mark the session as seen and take the overlay down.
    const end = () => {
      html.dataset.preloaded = "";
      document.body.style.background = "";
      page.style.visibility = "";
      preloader.onFrame = null;
    };

    tick();

    return () => {
      live = false;
      timers.forEach(clearTimeout);
      removeEventListener("load", count);
      preloader.onFrame = null;
      page.inert = false;
    };
  }, []);

  return (
    <div ref={root} className={`${styles.overlay} z-(--z-loader)`}>
      <div data-pond-avoid className={styles.center}>
        <div aria-hidden="true" className={styles.counter}>
          {[0, 1, 2].map((i) => (
            <span key={i} data-digit className={styles.digit}>
              <span>0</span>
            </span>
          ))}
        </div>
      </div>
      <span ref={status} role="status" aria-live="polite" className="sr-only" />
    </div>
  );
}
