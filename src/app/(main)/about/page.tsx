"use client";

import { useRef } from "react";
import { gsap } from "@/lib/gsap";
import { aboutMock } from "@/lib/portfolio-data";
import usePageEnter from "@/components/transition/usePageEnter";

export default function AboutPage() {
  const root = useRef<HTMLElement>(null);

  usePageEnter(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-intro]",
        { autoAlpha: 0, y: 16 },
        { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.08, ease: "power2.out" },
      );
    }, root);
    return () => ctx.revert();
  });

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
