import { gsap } from "@/lib/gsap";

/** Odometer roll: the mask's current text slides up and out while `text` rises in from below. */
export function roll(mask: HTMLElement, text: string, { reduce = false, delay = 0 } = {}) {
  const old = mask.lastElementChild;
  const fresh = document.createElement("span");
  fresh.textContent = text;
  mask.append(fresh);
  if (reduce) return old?.remove();
  gsap.fromTo(fresh, { yPercent: 100 }, { yPercent: 0, duration: 0.35, ease: "power2.out", delay });
  if (old) gsap.to(old, { yPercent: -100, duration: 0.35, ease: "power2.out", delay, overwrite: true, onComplete: () => old.remove() });
}
