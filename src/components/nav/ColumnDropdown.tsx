import { projects } from "@/lib/portfolio-data";
import styles from "./ColumnDropdown.module.css";

export default function ColumnDropdown({ open }: { open: boolean }) {
  if (!open) return null;

  return (
    <div
      id="experience-panel"
      data-pond-avoid
      className={`${styles.panel} fixed right-4 bottom-10 left-4 z-(--z-overlay) sm:right-8 sm:left-8`}
    >
      <div className={styles.head}>
        <span className={styles.cell}>Title</span>
        <span className={`${styles.cell} ${styles.wide}`}>Experience</span>
        <span className={`${styles.cell} ${styles.year}`}>Year</span>
      </div>
      {projects.map(({ title, type, year }) => (
        <div key={title} className={styles.row}>
          <span className={styles.cell}>{title}</span>
          <span className={`${styles.cell} ${styles.wide}`}>{type}</span>
          <span className={`${styles.cell} ${styles.year}`}>{year}</span>
        </div>
      ))}
    </div>
  );
}
