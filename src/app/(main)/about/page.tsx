"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";
import { aboutMock } from "@/lib/portfolio-data";
import { whenLoaded } from "@/lib/preloader";

export default function AboutPage() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {}, root);
    // on a first visit, wait for the preloader to hand the page over
    const cancel = whenLoaded(() =>
      ctx.add(() => {
        gsap.fromTo(
          "[data-intro]",
          { autoAlpha: 0, y: 16 },
          { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.08, ease: "power2.out" },
        );
      }),
    );
    return () => {
      cancel();
      ctx.revert();
    };
  }, []);

  return (
    <section ref={root} className="min-h-screen px-4 py-20 sm:px-8">
      <h2 data-intro className="mb-6 text-4xl leading-none">
        About
      </h2>
      <ul className="divide-y border-y">
        {aboutMock.map((line) => (
          <li key={line} data-intro className="py-4">
            {line}
          </li>
        ))}
      </ul>
    </section>
  );
}
