import type { CSSProperties, PointerEvent } from "react";
import { gsap } from "@/lib/gsap";
import { projects } from "@/lib/portfolio-data";
import styles from "./ColumnDropdown.module.css";

// Title | Experience (hidden on phones) | Year
const cellClass = [styles.cell, `${styles.cell} ${styles.wide}`, `${styles.cell} ${styles.year}`];
// rows shown before a scroll expands the list
const COLLAPSED = 5;

// Hover: the blue fill rises through the row and leaves out the top; CSS fades the text to white.
// Mouse only, so a tap can't leave a row stuck blue.
function hover(e: PointerEvent<HTMLDivElement>, enter: boolean) {
  if (e.pointerType !== "mouse") return;
  const row = e.currentTarget;
  row.toggleAttribute("data-hover", enter);
  const m = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;
  const vars = { duration: 0.25 * m, ease: "power2.out", overwrite: true };
  const fill = row.querySelector(`.${styles.fill}`);
  // the fill parks just below the row, so -100 covers it and -200 is out the top
  if (enter) gsap.fromTo(fill, { yPercent: 0 }, { yPercent: -100, ...vars });
  else gsap.to(fill, { yPercent: -200, ...vars });
}

// Each cell is a mask; its text slides inside it.
function Row({ values, head, more }: { values: string[]; head?: boolean; more?: boolean }) {
  return (
    <div
      data-more={more || undefined}
      className={`${styles.grid} ${head ? styles.head : styles.row}`}
      onPointerEnter={head ? undefined : (e) => hover(e, true)}
      onPointerLeave={head ? undefined : (e) => hover(e, false)}
    >
      {values.map((v, i) => (
        <span key={i} className={cellClass[i]}>
          <span data-nav-text className={styles.text}>
            {v}
          </span>
        </span>
      ))}
      {!head && <span className={styles.fill} />}
    </div>
  );
}

// Always mounted so SiteNav's GSAP timeline can animate it in and out.
export default function ColumnDropdown({ open }: { open: boolean }) {
  return (
    <div
      id="experience-panel"
      data-nav-panel
      data-pond-avoid
      inert={!open}
      style={{ "--rows": Math.min(projects.length, COLLAPSED) } as CSSProperties}
      className={`${styles.panel} tracking-wider invisible fixed right-4 left-4 z-(--z-overlay) opacity-0 sm:right-8 sm:left-8`}
    >
      <Row head values={["Title", "Experience", "Year"]} />
      {projects.map(({ title, type, year }, i) => (
        <Row key={title} more={i >= COLLAPSED} values={[title, type, year]} />
      ))}
    </div>
  );
}
