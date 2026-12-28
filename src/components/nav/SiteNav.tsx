"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { navItems } from "@/lib/portfolio-data";
import { gsap, useGSAP } from "@/lib/gsap";
import ColumnDropdown from "./ColumnDropdown";

export default function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  const tl = useRef<gsap.core.Timeline>(null);

  // close the panel on route change
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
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
      t.set("[data-nav-panel]", { autoAlpha: 1 }).fromTo(
        "[data-nav-text]",
        { yPercent: 100 },
        { yPercent: 0, duration: 0.25 * m, ease: "power2.out", stagger: 0.04 * m },
      );
      tl.current = t;
    },
    { dependencies: [pathname], revertOnUpdate: true },
  );

  useEffect(() => {
    if (open) tl.current?.play();
    else tl.current?.reverse();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <nav
        aria-label="Primary"
        className="fixed top-4 right-4 left-4 z-(--z-overlay) sm:top-8 sm:right-8 sm:left-8"
      >
        <ul className="flex flex-col font-body font-extrabold text-sm gap-2">
          {navItems.map(({ label, href }) => {
            if (label === "Experience") {
              return (
                <li key={href}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls="experience-panel"
                    onClick={() => setOpen((o) => !o)}
                    className={`cursor-pointer ${open ? "" : "opacity-60"}`}
                  >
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
                  className={active ? "" : "opacity-60"}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <ColumnDropdown open={open} />
    </>
  );
}
