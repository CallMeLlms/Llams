import { useEffect, useState, type CSSProperties, type PointerEvent } from "react";
import Image from "next/image";
import { gsap } from "@/lib/gsap";
import { projects } from "@/lib/portfolio-data";
import styles from "./ColumnDropdown.module.css";

// Title | Experience (hidden on phones) | Year
const cellClass = [styles.cell, `${styles.cell} ${styles.wide}`, `${styles.cell} ${styles.year}`];
// rows shown before a scroll expands the list
const COLLAPSED = 5;

const motion = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1);

// Hover: the blue fill rises through the row and leaves out the top; CSS fades the text to white.
// The gallery card grows in on a row and shrinks away off the list; between rows only its strip slides.
// Mouse only, so a tap can't leave a row stuck blue.
function hover(e: PointerEvent<HTMLElement>, enter: boolean, index: number) {
  if (e.pointerType !== "mouse") return;
  const row = e.currentTarget;
  row.toggleAttribute("data-hover", enter);
  const m = motion();
  const vars = { duration: 0.25 * m, ease: "power2.out", overwrite: true };
  const fill = row.querySelector(`.${styles.fill}`);
  // the fill parks just below the row, so -100 covers it and -200 is out the top
  if (enter) gsap.fromTo(fill, { yPercent: 0 }, { yPercent: -100, ...vars });
  else gsap.to(fill, { yPercent: -200, ...vars });

  // "auto" overwrite, so the scale tween doesn't kill the card's mouse-follow tweens
  gsap.to("[data-gallery]", {
    scale: enter ? 1 : 0,
    duration: 0.4 * m,
    ease: enter ? "power4.inOut" : "power3.in",
    overwrite: "auto",
  });
  if (enter) gsap.to("[data-gallery-strip]", { yPercent: -100 * index, duration: 0.5 * m, ease: "power4.inOut", overwrite: true });
}

type RowProps = { values: string[]; head?: boolean; more?: boolean; index?: number; href?: string };

// Each cell is a mask; its text slides inside it. A project with an href is a link to it.
function Row({ values, head, more, index = 0, href }: RowProps) {
  const Tag = href ? "a" : "div";
  return (
    <Tag
      {...(href ? { href, target: "_blank", rel: "noopener noreferrer" } : {})}
      data-more={more || undefined}
      className={`${styles.grid} ${head ? styles.head : styles.row}`}
      onPointerEnter={head ? undefined : (e: PointerEvent<HTMLElement>) => hover(e, true, index)}
      onPointerLeave={head ? undefined : (e: PointerEvent<HTMLElement>) => hover(e, false, index)}
    >
      {values.map((v, i) => (
        <span key={i} className={cellClass[i]}>
          <span data-nav-text className={styles.text}>
            {v}
          </span>
        </span>
      ))}
      {!head && <span className={styles.fill} />}
    </Tag>
  );
}

// Always mounted so SiteNav's GSAP timeline can animate it in and out.
export default function ColumnDropdown({ open }: { open: boolean }) {
  // gallery images load on the panel's first open, not with the page
  const [seen, setSeen] = useState(false);
  if (open && !seen) setSeen(true);

  // centred on its own point, and hidden until a row is hovered
  useEffect(() => {
    gsap.set("[data-gallery]", { xPercent: -50, yPercent: -50, scale: 0, visibility: "visible" });
  }, []);

  // while open, the gallery card trails the mouse, centred on it but kept on screen
  useEffect(() => {
    if (!open) return;
    const card = document.querySelector<HTMLElement>("[data-gallery]")!;
    const m = motion();
    const x = gsap.quickTo(card, "x", { duration: 0.8 * m, ease: "power3" });
    const y = gsap.quickTo(card, "y", { duration: 0.8 * m, ease: "power3" });
    let placed = false;
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const w = card.offsetWidth / 2, h = card.offsetHeight / 2;
      const px = gsap.utils.clamp(w, window.innerWidth - w, e.clientX);
      const py = gsap.utils.clamp(h, window.innerHeight - h, e.clientY);
      // the first move places it outright, so it never flies in from a stale spot
      if (placed) {
        x(px);
        y(py);
      } else {
        x(px, px);
        y(py, py);
        placed = true;
      }
    };
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointermove", move);
      gsap.to(card, { scale: 0, duration: 0.4 * m, ease: "power3.in", overwrite: "auto" });
    };
  }, [open]);

  return (
    <>
      <div
        id="experience-panel"
        data-nav-panel
        data-pond-avoid
        inert={!open}
        style={{ "--rows": Math.min(projects.length, COLLAPSED) } as CSSProperties}
        className={`${styles.panel} tracking-wider invisible fixed right-4 left-4 z-(--z-overlay) opacity-0 sm:right-8 sm:left-8`}
      >
        <Row head values={["Title", "Experience", "Year"]} />
        {projects.map(({ title, type, year, href }, i) => (
          <Row key={title} index={i} href={href} more={i >= COLLAPSED} values={[title, type, year]} />
        ))}
      </div>
      {/* hover gallery: one slide per project, stacked in a strip */}
      <div data-gallery aria-hidden="true" className={`${styles.gallery} z-(--z-overlay)`}>
        <div data-gallery-strip className={styles.strip}>
          {projects.map(({ title, image }) => (
            <div key={title} className={styles.slide}>
              {image ? (
                seen && <Image src={image} alt="" sizes="320px" loading="eager" className={styles.shot} />
              ) : (
                <span className={styles.slideTitle}>{title}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
