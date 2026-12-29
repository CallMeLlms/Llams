"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useLenis } from "lenis/react";
import { navItems } from "@/lib/portfolio-data";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import AboutPanel from "./AboutPanel";
import ColumnDropdown from "./ColumnDropdown";

export default function SiteNav() {
  const pathname = usePathname();
  const lenis = useLenis();
  const [open, setOpen] = useState(false);
  const [about, setAbout] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  const tl = useRef<gsap.core.Timeline>(null);
  const takeover = useRef<gsap.core.Timeline>(null);
  const scrollStart = useRef(0);

  // close the panels on route change
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
    setAbout(false);
  }

  // Part 1 of the experience reveal: hero fades out, cells mask-reveal up one by one.
  // Rebuilt per route because the hero only exists on the home page.
  useGSAP(
    () => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;
      const hero = gsap.utils.toArray<HTMLElement>("[data-hero-content]");
      const t = gsap.timeline({ paused: true });
      // hero fades out first, then each cell's text rises into view behind its own mask
      if (hero.length) t.to(hero, { autoAlpha: 0, duration: 0.2 * m, ease: "power2.out" });
      // meanwhile the button's ink blob swells in and pushes its label right
      t.fromTo(
        '[data-nav-blob="experience"]',
        { width: 0, marginRight: 0, scale: 0 },
        { width: 10, marginRight: 8, scale: 1, duration: 0.45 * m, ease: "back.out(2.5)" },
        0,
      );
      t.set("[data-nav-panel]", { autoAlpha: 1 }).fromTo(
        "[data-nav-panel] > :not([data-more]) [data-nav-text]",
        { yPercent: 100 },
        { yPercent: 0, duration: 0.25 * m, ease: "power2.out", stagger: 0.04 * m },
      );
      tl.current = t;

      // Part 2, scrubbed by scroll: the pond zooms out, a white sheet wipes up over it while the list
      // slides to the top, then the rows past the collapsed ones rise in. Durations are only
      // proportions of the scroll distance, so reduced motion doesn't zero them.
      const more = gsap.utils.toArray<HTMLElement>("[data-more] [data-nav-text]");
      const x = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });
      // PondBackground's canvas overscans to cover this zoom; change both together
      x.to("[data-pond]", { scale: 0.95, duration: 0.3 })
        .fromTo(
          "[data-nav-sheet]",
          { clipPath: "inset(100% 0% 0% 0%)" },
          { clipPath: "inset(0% 0% 0% 0%)", duration: 0.4 },
        )
        .to("[data-nav-panel]", { "--p": 0, duration: 0.4 }, "<")
        .set("[data-more]", { autoAlpha: 1 })
        .fromTo(
          more,
          { yPercent: 100 },
          // the spread is capped so a long list's reveal doesn't take up most of the scroll
          { yPercent: 0, duration: 0.25, stagger: Math.min(0.04, 0.4 / more.length) },
        );
      takeover.current = x;
    },
    { dependencies: [pathname], revertOnUpdate: true },
  );

  useEffect(() => {
    if (open) tl.current?.play();
    else tl.current?.reverse();
  }, [open]);

  // Part 2 rides real, Lenis-smoothed scroll: while the panel is open the page gets extra room.
  // Its first screen height steers the takeover; the rest scrolls a list longer than the screen.
  useEffect(() => {
    if (!open) return;
    const m = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;
    const x = takeover.current!;
    const list = document.getElementById("experience-panel")!;
    const y0 = (scrollStart.current = window.scrollY);
    const overflow = list.scrollHeight - list.clientHeight;
    // shortcut: the room is measured on open, so resizing while open can leave it off; recompute on ScrollTrigger "refreshInit" if that matters
    document.body.style.paddingBottom = `${window.innerHeight + overflow}px`;
    lenis?.resize();
    const triggers = [
      ScrollTrigger.create({
        start: y0,
        end: () => y0 + window.innerHeight,
        // scroll only sets where the takeover heads; it travels there at its own real-time speed,
        // so a fast flick still gets the full designed reveal
        onUpdate: ({ progress }) => {
          const to = progress * x.duration();
          gsap.to(x, { time: to, duration: Math.abs(to - x.time()) * m, ease: "none", overwrite: true });
        },
      }),
    ];
    if (overflow > 0) {
      triggers.push(
        ScrollTrigger.create({
          animation: gsap.to(list, { scrollTop: overflow, ease: "none", paused: true }),
          start: () => y0 + window.innerHeight,
          end: `+=${overflow}`,
          scrub: true,
        }),
      );
    }
    return () => {
      triggers.forEach((t) => t.kill());
      // a route change closes without scrolling back, so reset here too
      gsap.killTweensOf(x);
      x.progress(0);
      list.scrollTop = 0;
      document.body.style.paddingBottom = "";
    };
  }, [open, lenis]);

  // Closing while scrolled glides back up first, so the takeover visibly reverses.
  const close = useCallback(() => {
    // the reverse runs at its own speed and can outlast the glide, so wait it out before closing
    const done = () => gsap.delayedCall(takeover.current?.time() ?? 0, () => setOpen(false));
    if (lenis && window.scrollY > scrollStart.current) {
      // glide at the takeover's own pace (one screen height per its duration), so the two move together
      const distance = (window.scrollY - scrollStart.current) / window.innerHeight;
      lenis.scrollTo(scrollStart.current, {
        duration: distance * (takeover.current?.duration() ?? 1),
        easing: gsap.parseEase("sine.inOut"),
        immediate: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        lock: true,
        onComplete: done,
      });
    } else {
      done();
    }
  }, [lenis]);

  // one panel at a time: opening either closes the other
  const toggleExperience = () => {
    if (open) return close();
    setAbout(false);
    setOpen(true);
  };
  const toggleAbout = () => {
    if (open) close();
    setAbout((a) => !a);
  };

  useEffect(() => {
    if (!open && !about) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (about) setAbout(false);
      else close();
    };
    // a press anywhere outside the About panel closes it (its own button toggles it instead)
    const onDown = (e: PointerEvent) => {
      if (about && !(e.target as Element).closest("#about-panel, [aria-controls='about-panel']")) setAbout(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, about, close]);

  return (
    <>
      {/* the expanded list's white sheet; before the nav so the nav stays on top */}
      <div
        data-nav-sheet
        aria-hidden="true"
        className="fixed inset-0 z-(--z-overlay) bg-background [clip-path:inset(100%_0_0_0)]"
      />
      {/* above both panels; clicks outside its links pass through, and over the blue About
          panel (full width on phones) it turns white */}
      <nav
        aria-label="Primary"
        className={`pointer-events-none fixed top-4 right-4 left-4 z-[calc(var(--z-overlay)+1)] sm:top-8 sm:right-8 sm:left-8 ${about ? "max-md:text-white" : ""}`}
      >
        <ul className="flex flex-col font-body tracking-wide text-sm gap-2">
          {navItems.map(({ label, href }) => {
            // the two panel toggles: About slides in from the right, Experience rises from the bottom
            if (label === "About" || label === "Experience") {
              const isAbout = label === "About";
              const active = isAbout ? about : open;
              return (
                <li key={href}>
                  <button
                    type="button"
                    aria-expanded={active}
                    aria-controls={isAbout ? "about-panel" : "experience-panel"}
                    onClick={isAbout ? toggleAbout : toggleExperience}
                    className={`pointer-events-auto cursor-pointer ${active ? "" : "opacity-60"}`}
                  >
                    <span
                      data-nav-blob={isAbout ? "about" : "experience"}
                      aria-hidden="true"
                      className="inline-block h-2.5 w-0 bg-current align-middle animate-nav-blob motion-reduce:animate-none"
                    />
                    {label}
                  </button>
                </li>
              );
            }
            const active = pathname === href;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`pointer-events-auto ${active ? "" : "opacity-60"}`}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <ColumnDropdown open={open} />
      <AboutPanel open={about} />
    </>
  );
}
