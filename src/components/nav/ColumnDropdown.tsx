import { projects } from "@/lib/portfolio-data";
import styles from "./ColumnDropdown.module.css";

// Title | Experience (hidden on phones) | Year
const cellClass = [styles.cell, `${styles.cell} ${styles.wide}`, `${styles.cell} ${styles.year}`];

function Cells({ values }: { values: string[] }) {
  return values.map((v, i) => (
    <span key={i} className={cellClass[i]}>
      <span data-nav-text className={styles.text}>
        {v}
      </span>
    </span>
  ));
}

// Always mounted so SiteNav's GSAP timeline can animate it in and out.
export default function ColumnDropdown({ open }: { open: boolean }) {
  return (
    <div
      id="experience-panel"
      data-nav-panel
      data-pond-avoid
      inert={!open}
      className={`${styles.panel} invisible fixed right-4 bottom-10 left-4 z-(--z-overlay) opacity-0 sm:right-8 sm:left-8`}
    >
      <div className={styles.head}>
        <Cells values={["Title", "Experience", "Year"]} />
      </div>
      {projects.map(({ title, type, year }) => (
        <div key={title} className={styles.row}>
          <Cells values={[title, type, year]} />
        </div>
      ))}
    </div>
  );
}
