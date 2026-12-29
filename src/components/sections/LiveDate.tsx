"use client";

import { Fragment, useEffect, useRef } from "react";
import { roll } from "@/lib/roll";

// each digit is a mask its numbers roll through (the rolled-in spans are created by roll())
const MASK =
  "relative inline-block h-[1lh] w-[1ch] overflow-hidden align-top [&>span]:absolute [&>span]:inset-0 [&>span]:text-center";

// DD / MM / YY / SS in UTC. Every digit re-rolls each second, left to right, slot-machine style.
export default function LiveDate() {
  const root = useRef<HTMLParagraphElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const masks = [...root.current!.querySelectorAll<HTMLElement>("[data-digit]")];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer = 0;
    const tick = () => {
      const now = new Date();
      // skipped while hidden: paused animations would never clear the spans each tick adds
      if (!document.hidden) {
        const digits = [now.getUTCDate(), now.getUTCMonth() + 1, now.getUTCFullYear() % 100, now.getUTCSeconds()]
          .map((n) => String(n).padStart(2, "0"))
          .join("");
        masks.forEach((m, i) => roll(m, digits[i], { reduce, delay: i * 0.04 }));
        label.current!.textContent = now.toUTCString().slice(0, 16);
      }
      // aim at the next whole second each time, so ticks never drift or skip
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, []);

  return (
    // line-height 1 keeps each mask tight to its glyph; the padding restores the row's old 1.75rem height
    <p ref={root} className="py-1 font-body text-xl leading-none font-semibold">
      <span aria-hidden="true">
        {[0, 1, 2, 3].map((pair) => (
          <Fragment key={pair}>
            {pair > 0 && " / "}
            {[0, 1].map((i) => (
              <span key={i} data-digit className={MASK}>
                <span>0</span>
              </span>
            ))}
          </Fragment>
        ))}
      </span>
      <span ref={label} className="sr-only" />
    </p>
  );
}
