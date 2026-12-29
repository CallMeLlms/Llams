"use client";

import { useEffect, useRef } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import { about, navigationItems } from "@/lib/portfolio-data";
import styles from "./AboutPanel.module.css";

// The curve hanging off the panel's left edge: a quadratic bulge whose control point moves from
// x -100 (bowed out 100px) to 100 (flat), so the edge straightens as the panel arrives.
const curve = (cx: number) => {
  const h = window.innerHeight;
  return `M100 0 L100 ${h} Q${cx} ${h / 2} 100 0`;
};

// Always mounted so its timeline can play in and reverse out, like the Experience panel.
export default function AboutPanel({ open }: { open: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline>(null);

  useGSAP(
    () => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;
      const path = root.current!.querySelector("path")!;
      const bend = { cx: -100 };
      // the button's ink blob lives in the nav, outside this component
      const blob = document.querySelector('[data-nav-blob="about"]');
      // power3.inOut is the reference's cubic-bezier(0.76, 0, 0.24, 1)
      tl.current = gsap
        .timeline({ paused: true, defaults: { ease: "power3.inOut" } })
        .set(root.current, { visibility: "visible" })
        // slides in from fully off-screen, plus the curve's 100px
        .fromTo(root.current, { xPercent: 100, x: 100 }, { xPercent: 0, x: 0, duration: 0.8 * m }, 0)
        // the edge settles a beat after the panel stops
        .fromTo(
          bend,
          { cx: -100 },
          { cx: 100, duration: 1 * m, onUpdate: () => path.setAttribute("d", curve(bend.cx)) },
          0,
        )
        .fromTo("[data-about-item]", { x: 80 }, { x: 0, duration: 0.8 * m, stagger: 0.05 * m }, 0)
        .fromTo(
          blob,
          { width: 0, marginRight: 0, scale: 0 },
          { width: 10, marginRight: 8, scale: 1, duration: 0.45 * m, ease: "back.out(2.5)" },
          0,
        );
    },
    { scope: root },
  );

  useEffect(() => {
    if (open) tl.current?.play();
    else tl.current?.reverse();
  }, [open]);

  return (
    <div
      ref={root}
      id="about-panel"
      data-pond-avoid
      data-lenis-prevent
      inert={!open}
      className={`${styles.panel} z-(--z-overlay)`}
    >
      <svg aria-hidden="true" className={styles.curve}>
        <path />
      </svg>
      <div className={styles.body}>
        <div>
          <h2 data-about-item className={styles.label}>
            About
          </h2>
          <p data-about-item className={styles.intro}>
            {about.intro}
          </p>
          <dl className={styles.facts}>
            {about.facts.map(([term, value]) => (
              <div key={term} data-about-item className={styles.fact}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <ul className={styles.links}>
          {navigationItems.map(({ label, href }) => (
            <li key={href} data-about-item>
              <a href={href} target="_blank" rel="noopener noreferrer">
                {label} ↗
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
