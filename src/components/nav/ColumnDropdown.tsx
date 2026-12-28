import { projects } from "@/lib/portfolio-data";
import styles from "./ColumnDropdown.module.css";

// Always mounted so SiteNav's GSAP timeline can animate it in and out.
export default function ColumnDropdown({ open }: { open: boolean }) {
  return (
    <>
      <div
        id="experience-panel"
        data-nav-panel
        data-pond-avoid
        inert={!open}
        className={`${styles.panel} invisible fixed right-4 bottom-10 left-4 z-(--z-overlay) opacity-0 sm:right-8 sm:left-8`}
      >
        <div data-nav-row className={styles.head}>
          <span className={styles.cell}>Title</span>
          <span className={`${styles.cell} ${styles.wide}`}>Experience</span>
          <span className={`${styles.cell} ${styles.year}`}>Year</span>
        </div>
        {projects.map(({ title, type, year }) => (
          <div key={title} data-nav-row className={styles.row}>
            <span className={styles.cell}>{title}</span>
            <span className={`${styles.cell} ${styles.wide}`}>{type}</span>
            <span className={`${styles.cell} ${styles.year}`}>{year}</span>
          </div>
        ))}
      </div>
    </>
  );
}
